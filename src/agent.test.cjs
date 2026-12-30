'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),path=require('node:path')
const dir=__dirname
const {createAgent}=require('./agent.cjs')
const eq='Loaded RC ladder'
test('agent lists built-in equipment and PCB BOM without network',()=>{
 const a=createAgent({cacheLoader:()=>[]})
 assert(a.call('list_equipment',{}).equipment.some(x=>x.name===eq))
 const b=a.call('equipment_bom',{equipment:eq,assembly:'pcb'})
 assert.equal(b.parts.length,9)
 assert(b.parts.some(x=>x.code==='PCB'&&x.quantity===1))
 assert(!b.parts.some(x=>x.code==='BOARD'))
 assert(b.parts.every(x=>x.term&&x.searchUrl.startsWith('https://pt.aliexpress.com/')))
 assert.throws(()=>a.call('equipment_bom',{equipment:'not an equipment'}),/equipment/i)
 assert.throws(()=>a.call('equipment_bom',{equipment:eq,postalCode:'12345-678'}),/argument/i)
})
test('cache quote uses observed public evidence and does not return raw private state or delivery confirmation',()=>{
 const row={id:'123456789',title:'Jack P10 TS fêmea 2pcs',name:'Jack P10 TS fêmea 2pcs',country:'BR',date:'2026-12-30T00:00:00Z',status:'read',quality:{source:'AliExpress visible product',scope:'listing',observedAt:'2026-12-30T00:00:00Z',evidence:{rating:'4.8 / 5',reviewCount:'25 reviews',soldCount:'100 sold'}},image:'https://ae-pic-a1.aliexpress-media.com/kf/x.jpg?token=private-secret',postalCode:'12345-678',history:[{secret:'private-state'}],offers:[{country:'BR',source:'vitrine AliExpress',variant:'Jack P10 TS fêmea 2pcs',quantity:2,priceCents:1200,currency:'BRL',date:'2026-12-30T00:00:00Z',countryVerified:true,totalCents:1700}],variants:[{name:'private manual variant',cents:1,quantity:5}]}
 const a=createAgent({cacheLoader:()=>[row]})
 const q=a.call('quote_equipment',{equipment:eq,assembly:'pcb',country:'BR'})
 assert.equal(q.currency,'BRL');assert(q.cacheOnly);assert.equal(q.totalDeliveredCents,null)
 const s=JSON.stringify(q)
 assert(s.includes('123456789'));assert(!s.includes('private-secret'));assert(!s.includes('private-state'));assert(!s.includes('private manual'));assert(!s.includes('12345-678'));assert(!s.includes('postalCode'))
 assert(q.lines.some(l=>l.primary?.id==='123456789'||l.leads.some(x=>x.id==='123456789')))
 const lead=q.lines.flatMap(l=>[l.primary,...l.leads]).find(x=>x?.id==='123456789');assert.equal(lead.quality.rating,4.8);assert.equal(lead.quality.reviewCount,25);assert.equal(lead.quality.soldCount,100)
 assert.throws(()=>a.call('quote_equipment',{equipment:eq,budgetCents:-1}),/budgetCents/)
 assert.throws(()=>a.call('anything_write',{}),/Unknown tool/)
 assert.throws(()=>a.call('start_search',{equipment:eq}),/not enabled/)
})
test('live search opt-in controls known BOM job and manual attention only',async()=>{
 let running=false,resolve,called,attention=true
 const fake={start:o=>{called=o;running=true;return new Promise(r=>{resolve=r})},status:()=>({state:running?(attention?'verification':'running'):'complete',attention:attention?{kind:'captcha',message:'sensitive raw 12345-678'}:null,metrics:{requests:1,searchPages:2},current:{searchPage:2,searchPagesMax:3,searchListings:60},done:0,total:4}),resume:()=>{attention=false;return true},cancel:()=>{running=false;resolve({state:'cancelled'});return true},catalog:()=>[]}
 const a=createAgent({allowLive:true,cacheLoader:()=>[],crawlerFactory:()=>fake})
 const job=a.call('start_search',{equipment:eq,country:'BR'})
 await Promise.resolve()
 assert(job.jobId)
 assert(called.terms.length===9);assert(!('postalCode' in called));assert(!('cep' in called))
 assert.throws(()=>a.call('start_search',{equipment:eq}),/already running/)
 const s=a.call('search_status',{jobId:job.jobId})
 assert.equal(s.attention.kind,'captcha');assert.deepEqual(s.pages,{visited:2,current:2,maximum:3,listings:60});assert(!JSON.stringify(s).includes('12345-678'))
 assert.equal(a.call('resume_search',{jobId:job.jobId}).accepted,true)
 assert.equal(a.call('cancel_search',{jobId:job.jobId}).accepted,true)
 await a.close()
})
test('MCP subprocess has JSON-only stdio, lifecycle and tool errors',async()=>{
 const child=spawn(process.execPath,[path.join(dir,'mcp.cjs')],{stdio:['pipe','pipe','pipe']})
 const messages=[
  {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}},
  {jsonrpc:'2.0',method:'notifications/initialized'},
  {jsonrpc:'2.0',id:2,method:'tools/list'},
  {jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'equipment_bom',arguments:{equipment:eq}}},
  {jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'nope',arguments:{}}},
  {jsonrpc:'2.0',id:5,method:'tools/call',params:{name:'equipment_bom',arguments:{equipment:eq,unknown:1}}}
 ]
 let stdout='',stderr=''
 child.stdout.on('data',d=>{stdout+=d});child.stderr.on('data',d=>{stderr+=d})
 child.stdin.end(messages.map(JSON.stringify).join('\n')+'\n')
 const [code]=await new Promise(r=>child.once('close',(...x)=>r(x)))
 assert.equal(code,0,stderr)
 const rs=stdout.trim().split('\n').map(JSON.parse)
 assert.equal(rs.length,5);assert.equal(rs[0].result.protocolVersion,'2025-11-25')
 assert(rs[1].result.tools.some(t=>t.name==='quote_equipment'))
 assert(rs[2].result.structuredContent.parts.length>0)
 assert.equal(rs[3].error.code,-32602)
 assert(rs[4].result.isError)
})

test('CSV export returns sheet-safe data with primary and reserve links, no filesystem writes',()=>{
 const stamp='2026-12-30T00:00:00Z'
 const mk=(id,seller,packs,price,seen=stamp,variant='Jack P10 TS fêmea 2pcs')=>({id,title:'Jack P10 TS fêmea conector de áudio 6.35mm 2pcs',name:'Jack P10 TS fêmea conector de áudio 6.35mm 2pcs',country:'BR',date:stamp,status:'read',offers:[{variant,quantity:2,source:'vitrine AliExpress',variantEvidence:'selected',quantitySource:'selected-label',priceEvidence:'variant',packPriceCents:price,priceCents:price,currency:'BRL',country:'BR',date:stamp,seller,stockEvidence:{source:'AliExpress visible product',scope:'variant',variant,availablePacks:packs,observedAt:seen}}]})
 const a=createAgent({cacheLoader:()=>[mk('123456789','=HYPERLINK("danger")',2,1000),mk('123456790','Other seller',5,1100),mk('123456791','stale',100,1200,'2026-12-29T00:00:00Z')]})
 const quote=a.call('quote_equipment',{equipment:eq})
 const line=quote.lines.find(x=>x.code==='J')
 assert(line.primary);assert.equal(line.primary.stockEvidence.availablePacks,2);assert.equal(line.primary.stockVerified,false)
 assert(line.backup);assert(line.backup.stockEvidence);assert.equal(line.backup.stockEvidence.availablePacks,5)
 const stale=createAgent({cacheLoader:()=>[mk('123456791','stale',100,1200,'2026-12-29T00:00:00Z')]}).call('quote_equipment',{equipment:eq}).lines.find(x=>x.code==='J').primary;assert(stale);assert.equal(stale.stockEvidence,null);assert.equal(stale.stockStatus,'unknown')
 const csv=a.call('export_quote_csv',{equipment:eq})
 assert.equal(csv.format,'csv');assert.equal(csv.noFileWritten,true);assert.match(csv.content,/primary_url/);assert.match(csv.content,/reserve_url/);assert.match(csv.content,/https:\/\/pt\.aliexpress\.com\/item\/123456789\.html/);assert.match(csv.content,/https:\/\/pt\.aliexpress\.com\/item\/123456790\.html/);assert.match(csv.content,/"'=HYPERLINK\(""danger""\)"/)
 assert.throws(()=>a.call('export_quote_csv',{equipment:eq,path:'x.csv'}),/argument/)
})

test('visual and BOM study tools remain bounded and never expose arbitrary paths or unapproved image lookups',async()=>{
 const a=createAgent({cacheLoader:()=>[]})
 assert(a.tools().some(x=>x.name==='visual_tools_status'));assert(!a.tools().some(x=>x.name==='inspect_listing_photo'))
 assert.throws(()=>a.call('inspect_listing_photo',{listingId:'12345678',photoRef:'a'.repeat(64)}),/not enabled/)
 const parsed=a.call('parse_kicad_bom',{contents:'Reference,Value,Footprint,Qty\nR1,10k,Resistor_THT:R_Axial_DIN0207_L6.3mm_D2.5mm_P7.62mm_Horizontal,1',format:'kicad-csv'})
 assert.equal(parsed.completeNominal,true);assert.equal(parsed.parts.R10,1)
 assert.throws(()=>a.call('parse_kicad_bom',{path:'C:/private.txt'}),/argument/i)
 const mapping=a.call('export_inventory_mapping',{equipment:eq})
 assert.equal(mapping.requiresReview,true);assert.match(mapping.partsCsv,/part_ipn/)
 const allowed=createAgent({allowVisual:true,cacheLoader:()=>[]})
 assert(allowed.tools().some(x=>x.name==='inspect_listing_photo'));await assert.rejects(allowed.call('inspect_listing_photo',{listingId:'12345678',photoRef:'a'.repeat(64)}),/photo/i)
})

test('agent visual lookup consumes only a minted exact observed photo reference and sanitizes decoded text',async()=>{
 const id='123456789',variant='Jack P10 TS fêmea 2pcs',stamp='2026-12-30T00:00:00Z',key='["jack p10 ts fêmea 2pcs",2]',row={id,title:'Jack P10 TS fêmea conector de áudio 6.35mm 2pcs',status:'read',country:'BR',date:stamp,offers:[{variant,variantKey:key,source:'vitrine AliExpress',variantEvidence:'selected',quantity:2,priceEvidence:'variant',packPriceCents:1000,quantitySource:'selected-label',priceCents:1000,currency:'BRL',country:'BR',date:stamp,selectedVariantImage:'https://ae-pic-a1.aliexpress-media.com/kf/fixture.jpg'}]}
 let observed
 const a=createAgent({allowVisual:true,cacheLoader:()=>[row],visualFactory:({lookupListing})=>({isBusy:()=>false,status:()=>({}),analyse:async x=>{observed=x;assert.equal(lookupListing(id).offers[0].variantKey,key);return {source:'observed-selected-variant',ocr:{status:'observed',extractedMarkings:[{text:'100nF',confidence:98}],barcodes:[{format:'QR',value:'https://example.com/unsafe 12345-678'}]},physicalValidation:false}}})})
 const q=a.call('quote_equipment',{equipment:eq}),primary=q.lines.find(x=>x.code==='J').primary
 assert.match(primary.photoRef,/^[a-f0-9]{64}$/)
 const r=await a.call('inspect_listing_photo',{listingId:id,photoRef:primary.photoRef})
 assert.equal(observed.variantKey,key);assert.equal(observed.observedDate,stamp);assert.equal(r.ocr.extractedMarkings[0].text,'100nF');assert.doesNotMatch(JSON.stringify(r),/example.com|12345-678/)
})
test('public cache cannot promote a display, unit or unidentified pack price into an MCP quote',()=>{
 const date='2026-01-01T00:00:00Z',variant='Jack P10 TS fêmea 2pcs'
 const offer={date,variant,quantity:2,source:'vitrine AliExpress',currency:'BRL',variantEvidence:'selected',
  priceCents:500,priceEvidence:'variant',quantitySource:'selected-label',packPriceCents:500}
 const row={id:'900000000',title:variant,status:'read',date,country:'BR',image:'https://ae-pic-a1.aliexpress-media.com/kf/generic.jpg'}
 const quote=patch=>createAgent({cacheLoader:()=>[{...row,offers:[{...offer,...patch}]}]}).call('quote_equipment',{equipment:eq})
 for(const patch of [{priceEvidence:'display'},{priceEvidence:undefined},{priceBasis:'unit'},{packPriceCents:null},{quantitySource:null}]){
  const q=quote(patch)
  assert.equal(q.pricedTypes,0)
  assert.equal(q.quotedMerchandiseCents,null)
  assert.equal(q.completeMerchandiseCents,null)
 }
 const selected=quote({}).lines.find(x=>x.code==='J').primary
 assert.equal(selected.observedPriceCents,500)
 assert.equal(selected.photo,null)
})
