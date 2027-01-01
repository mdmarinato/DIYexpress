const test=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), cp=require('node:child_process')
function runnableChrome(){try{cp.execFileSync(process.env.CHROME_PATH||'/usr/bin/chromium',['--version'],{stdio:'ignore'});return true}catch{return false}}
const {createCrawler,categories,parsePrice,safeImage}=require('./crawler.cjs')
const make=opts=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'Patch Hound-áudio-'))
 return [createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,...opts}),dir]
}
const result=t=>t.id?{name:'Produto',price:'R$ 3,25',date:'2026-12-30T00:00:00Z'}:[{id:'12345678',title:'Produto de áudio',group:t.group}]
test('48 categories and 93 historical product candidates',()=>{
 assert.equal(categories?.length,48)
 const [c]=make({})
 assert.equal(c.catalog().length,93)
})
test('price parser rejects uncertain prices and parses verified-format BRL amounts to cents',()=>{
 assert.equal(parsePrice('R$ 1.234,56'),123456)
 assert.equal(parsePrice('R$ 3,25'),325)
 assert.equal(parsePrice('R$ 3,25 - R$ 5,00'),null)
 assert.equal(parsePrice('US $ 2.00'),null)
 assert.equal(parsePrice('R$ 0,00'),null)
})
test('product images cannot embed arbitrary endpoints or tracking queries',()=>{
 assert.equal(safeImage('https://ae01.alicdn.com/kf/o123.jpg?foo=bar'),'https://ae01.alicdn.com/kf/o123.jpg')
 assert.equal(safeImage('https://alicdn.com.bad.com/a.jpg'),null)
 assert.equal(safeImage('https://evil.com/private.jpg'),null)
 assert.equal(safeImage('https://user:pass@ae01.alicdn.com/kf/o123.jpg'),null)
})
test('isolated query failure persists, other query succeeds, retry skips completed work',async()=>{
 let fail=true, attempts=[]
 const options={reader:async t=>{attempts.push(t.q||t.id); if(fail&&t.q===categories[0].pt)throw Error('network'); return result(t)}}
 const [c,dir]=make(options)
 await c.start({groups:['Oscilador']})
 assert.equal(c.status().state,'complete')
 assert.equal(c.status().failed,1)
 assert.equal(c.status().done,2)
 assert.equal(c.status().total,3)
 const next=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,...options})
 fail=false;attempts=[]
 await next.start({retry:true})
 assert.deepEqual(attempts,[categories[0].pt])
 assert.equal(next.status().failed,0)
})
test('manual verification pause does not spin or lose task',async()=>{
 let n=0
 const [c]=make({reader:async t=>{if(++n===1)throw Error('VERIFICAR');return result(t)}})
 const p=c.start({term:'chip'})
 await new Promise(r=>setTimeout(r,30))
 assert.equal(c.status().state,'verification')
 assert.equal(n,1)
 c.resume()
 await p
 assert.equal(c.status().state,'complete')
 assert.equal(n,3)
})
test('cancellation stops after active work and restart resumes unfinished tasks',async()=>{
 let release
 const [c,dir]=make({reader:t=>new Promise(r=>release=()=>r(result(t)))})
 const p=c.start({groups:['Oscilador']})
 await new Promise(r=>setTimeout(r,30))
 c.cancel();release()
 await p
 assert.equal(c.status().state,'cancelled')
 assert.equal(c.status().done,1)
 const [calls]=[[]]
 const next=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,reader:async t=>{calls.push(t.q||t.id);return result(t)}})
 await next.start({groups:['Oscilador']})
 assert.equal(calls.length,2)
})
test('managed browser reports a helpful missing-Chrome error',async()=>{
 await assert.rejects(require('./browser.cjs')({managed:true,executable:'/not-real/chrome.exe'}),/Google Chrome not found/)
})
test('variant confirmations persist by listing, option, quantity, and date',()=>{
 const [c,dir]=make({})
 const id=c.catalog()[0].id
 c.recordVariant(id,{name:'Kit 5 peças',quantity:5,cents:1200})
 c.recordVariant(id,{name:'Kit 10 peças',quantity:10,cents:2100})
 const next=createCrawler({file:path.join(dir,'progress.json'),render:false})
 const variants=next.catalog().find(x=>x.id===id).variants
 assert.deepEqual(variants.map(x=>[x.name,x.quantity,x.cents]),[['Kit 5 peças',5,1200],['Kit 10 peças',10,2100]])
 assert(variants.every(x=>x.date&&x.source==='conferência manual'))
})
test('managed Chrome owns random CDP endpoint and removes temporary profile on close',{skip:!runnableChrome()},async()=>{
 const s=await require('./browser.cjs')({managed:true,executable:process.env.CHROME_PATH||'/usr/bin/chromium',headless:true})
 try{
  assert.match(s.endpoint,/^http:\/\/127\.0\.0\.1:\d+$/)
  assert.notEqual(s.endpoint,'http://127.0.0.1:9333')
  assert(fs.existsSync(s.profile))
  const data=await(await fetch(s.endpoint+'/json/version')).json()
  assert(data.webSocketDebuggerUrl)
 }finally{await s.close()}
 assert(!fs.existsSync(s.profile))
})
const fixture=({captcha=false,login=false,visibleOptional=false}={})=>{
 let url
 return {goto:async u=>{url=login?'https://login.aliexpress.com/login':u},url:()=>url,
  locator:s=>({count:async()=>s.includes('captcha')?Number(captcha):Number(visibleOptional)}),
  getByText:()=>({first:()=>({isVisible:async()=>false})}),
  evaluate:async()=>({name:'Componente de áudio',price:'R$ 3,25',image:'https://ae01.alicdn.com/kf/o123.jpg',options:['Kit 5']})}
}
test('CAPTCHA and actual login redirect halt without attempts to bypass',async()=>{
 const {read}=require('./crawler.cjs')
 await assert.rejects(read(fixture({captcha:true}),{id:'12345678'}),/VERIFICAR/)
 await assert.rejects(read(fixture({login:true}),{id:'12345678'}),/VERIFICAR/)
})
test('optional login prompt does not prevent reading visible product data',async()=>{
 const {read}=require('./crawler.cjs')
 const product=await read(fixture({visibleOptional:true}),{id:'12345678'})
 assert.equal(product.priceCents,325)
 assert.deepEqual(product.options,['Kit 5'])
 assert.equal(product.image,'https://ae01.alicdn.com/kf/o123.jpg')
})
test('resume option after cancellation restores previous scope without repeating completed queries',async()=>{
 let release
 const [c,dir]=make({reader:t=>new Promise(r=>release=()=>r(result(t)))})
 const promise=c.start({groups:['Oscilador']})
 await new Promise(r=>setTimeout(r,30));c.cancel();release();await promise
 const calls=[],next=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,reader:async t=>{calls.push(t.q||t.id);return result(t)}})
 await next.start({resume:true})
 assert.deepEqual(calls,[categories[0].en,'12345678'])
})
test('an empty result remains a failed query and never invents zero-priced products',async()=>{
 const [c]=make({reader:async()=>[]})
 await c.start({term:'no results'})
 assert.equal(c.status().failed,1)
 assert.equal(c.catalog().length,93)
 assert(c.getFailures().some(x=>x.reason==='Sem dados legíveis'))
})
test('pause between active requests prevents a subsequent request until the user resumes',async()=>{
 let release,calls=0
 const [c]=make({reader:t=>{calls++;return calls===1?new Promise(r=>release=()=>r(result(t))):Promise.resolve(result(t))}})
 const p=c.start({groups:['Oscilador']})
 await new Promise(r=>setTimeout(r,30));c.pause();release();await new Promise(r=>setTimeout(r,30))
 assert.equal(c.status().state,'paused');assert.equal(calls,1)
 c.resume();await p;assert.equal(calls,3)
})
test('refresh direto mantém fotos, variantes selecionadas, frete e histórico datado',async()=>{
 let cents=1200
 const id='12345678'
 const [c,dir]=make({reader:async()=>({name:'Kit',price:'R$ '+(cents/100).toFixed(2).replace('.',','),selectedVariant:'Kit 5 peças',shippingText:'Frete: R$ 2,00',images:['https://ae01.alicdn.com/kf/a.jpg','https://ae-pic-a1.aliexpress-media.com/kf/b.jpg'],date:new Date(1e12+cents*1000).toISOString()})})
 await c.start({ids:[id],refresh:true})
 cents=1500;await c.start({ids:[id],refresh:true})
 const row=c.catalog().find(x=>x.id===id)
 assert.equal(row.images.length,2);assert.equal(row.offers[0].quantity,5);assert.equal(row.offers[0].shippingCents,200)
 assert.equal(row.offers[0].totalCents,null);assert.deepEqual(row.history.map(x=>x.priceCents),[1200,1500])
 assert.equal(c.status().metrics.requests,1);assert.equal(c.status().metrics.offers,1)
 assert(!fs.readFileSync(path.join(dir,'progress.json'),'utf8').includes('cep'))
})
test('bloqueio explícito encerra a fila sem tentar outro anúncio ou repetir requisição',async()=>{
 let calls=0
 const [c]=make({reader:async()=>{calls++;throw Error('BLOQUEADO')}})
 await c.start({groups:['Oscilador']})
 assert.equal(c.status().state,'blocked');assert.equal(c.status().metrics.blocked,1);assert.equal(calls,1)
})
test('CEP em sessão é omitido no estado, métricas, histórico e arquivos',async()=>{
 const [c,dir]=make({reader:async(t,ctx)=>{assert.equal(ctx.cep,'87654321');ctx.onLocale('applied');return result(t)}})
 await c.start({term:'chip',cep:'87654-321'})
 assert.equal(c.status().locale.cep,'applied')
 assert(!JSON.stringify(c.status()).includes('87654321'))
 assert(!fs.readFileSync(path.join(dir,'progress.json'),'utf8').includes('87654321'))
 const raw=JSON.parse(fs.readFileSync(path.join(dir,'progress.json'),'utf8'))
 assert(!Object.hasOwn(raw.last,'cep'))
 assert(!JSON.stringify(raw.metrics).includes('87654321'))
})
test('read reconhece HTTP 403 antes de aguardar dados',async()=>{
 const p=fixture();const goto=p.goto
 p.goto=async u=>{await goto(u);return {status:()=>403}}
 await assert.rejects(require('./crawler.cjs').read(p,{id:'12345678'}),/BLOQUEADO/)
})
test('termos personalizados se combinam com categorias sem executar todas as categorias implicitamente',async()=>{
 const seen=[]
 const [c]=make({reader:async t=>{seen.push(t.q||t.id);return result(t)}})
 await c.start({groups:['Oscilador'],terms:['capacitor especial','capacitor especial']})
 // CD40106 now has a real exact SKU target, distinct from the unspecified capacitor query.
 assert.deepEqual(seen,[categories[0].pt,categories[0].en,'capacitor especial','12345678','12345678'])
 const [d]=make({reader:async t=>{seen.push(t.q||t.id);return result(t)}})
 seen.length=0;await d.start({terms:['resistor personalizado']})
 assert.deepEqual(seen,['resistor personalizado','12345678'])
})
test('retomada de refresh interrompido atualiza apenas consultas ainda não concluídas',async()=>{
 const [base,dir]=make({reader:async t=>result(t)})
 await base.start({groups:['Oscilador']})
 let release
 const interrupted=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,reader:t=>new Promise(r=>release=()=>r(result(t)))})
 const p=interrupted.start({groups:['Oscilador'],refresh:true})
 await new Promise(r=>setTimeout(r,30));interrupted.cancel();release();await p
 const calls=[],next=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,reader:async t=>{calls.push(t.q||t.id);return result(t)}})
 await next.start({resume:true})
 assert.deepEqual(calls,[categories[0].en,'12345678'])
})

test('changed destination forces fresh observations and does not retain postal code',async()=>{
 const seen=[]
 const [c,dir]=make({reader:async(t,ctx)=>{seen.push(ctx.country);if(ctx.country==='CA'){assert.equal(ctx.postalCode,'H2B 1A0');ctx.onMarket({countryVerified:true});ctx.onLocale('applied')}return result(t)}})
 await c.start({term:'chip',country:'BR'});const n=seen.length
 await c.start({term:'chip',country:'CA',postalCode:'H2B 1A0'})
 assert.ok(seen.length>n);assert.equal(c.status().locale.country,'CA');assert.equal(c.status().locale.postal,'applied')
 const raw=fs.readFileSync(path.join(dir,'progress.json'),'utf8');assert(!raw.includes('H2B 1A0'));assert(!JSON.stringify(c.status()).includes('H2B 1A0'))
})
test('progress counts finished attempts without presenting a final total during discovery',async()=>{
 let release
 const [c]=make({reader:t=>new Promise(r=>release=()=>r(result(t)))})
 const p=c.start({term:'chip'});await new Promise(r=>setTimeout(r,30))
 assert.equal(c.status().totalFinal,false);assert.equal(c.status().progress.completed,0)
 release();await new Promise(r=>setTimeout(r,30))
 assert.equal(c.status().totalFinal,true);assert.equal(c.status().progress.queries.completed,1);assert.equal(c.status().progress.products.total,1)
 release();await p;assert.equal(c.status().completed,2);assert.equal(c.status().progress.remaining,0)
})
test('captcha attention remains stable until user resumes; errors and failures are distinguishable',async()=>{
 let n=0
 const [c]=make({reader:async t=>{if(++n===1)throw Object.assign(Error('VERIFICAR'),{code:'captcha'});if(t.id)throw Object.assign(Error('Timeout'),{name:'TimeoutError'});return result(t)}})
 const p=c.start({term:'chip'});await new Promise(r=>setTimeout(r,30))
 const attention=c.status().attention;assert.equal(attention.kind,'captcha');assert.equal(c.status().attention.id,attention.id)
 c.resume();await p;assert.equal(c.status().attention,null);assert.equal(c.status().completed,2)
 assert.equal(c.status().recentFailures[0].code,'timeout');assert.equal(c.status().progress.products.completed,1)
})
test('quality evidence and generic listing price survive persisted detail with unreadable price',async()=>{
 const id='12345678'
 const [c,dir]=make({reader:async t=>t.id?{name:'Resistor 10k',price:'',quality:{rating:['4.8 stars'],reviews:['123 reviews']}}:[{id,title:'Resistor 100 pcs',price:'R$ 8,00',quality:{sold:['2k+ sold']}}]})
 await c.start({term:'resistor'})
 const next=createCrawler({file:path.join(dir,'progress.json'),render:false}),row=next.catalog().find(x=>x.id===id)
 assert.equal(row.priceCents,800);assert.equal(row.quality.rating,4.8);assert.equal(row.quality.reviewCount,123);assert.equal(row.quoteEvidence.status,'variant_unconfirmed');assert.equal(row.quoteEvidence.quantityFromTitle,100)
})
test('old observed /lote display price recovers price basis without inventing variant quantity',async()=>{
 const [c]=make({reader:async()=>({name:'Resistor',price:'R$6,40/lote',offers:[{variant:'470K',priceCents:null,quantity:null,source:'vitrine AliExpress'}]})})
 await c.start({ids:['12345678'],refresh:true})
 const r=c.catalog().find(x=>x.id==='12345678')
 assert.equal(r.priceCents,640);assert.equal(r.offers[0].priceCents,640);assert.equal(r.offers[0].priceBasis,'lot');assert.equal(r.quoteEvidence.status,'quantity_unknown')
})
test('same listing can be visited for two distinct nominal targets and both evidence snapshots retained',async()=>{
 const [c]=make({reader:async t=>t.id?{name:'Resistor kit',price:'R$ 10,00',selectedVariant:t.target.required===10000?'10K 10pcs':'15K 10pcs',targetEvidence:{signature:t.target.signature,status:'matched',term:t.target.term}}:[{id:'12345678',title:'Resistor kit'}]})
 await c.start({terms:['10k ohm resistor','15k ohm resistor']})
 const r=c.catalog().find(x=>x.id==='12345678');assert.equal(r.targetResults.length,2);assert.equal(r.offers.filter(o=>o.targetEvidence?.status==='matched').length,2)
})
test('product shortlist prioritizes exact THT resistor and skips incompatible SMD despite popularity',async()=>{
 const visited=[]
 const [c]=make({reader:async t=>{if(t.id){visited.push(t.id);return {name:'Resistor',price:'R$ 2,00'}}
 return [{id:'12345671',title:'10k ohm SMD resistor 1206',quality:{rating:['5 stars'],sold:['100000+ sold']}},{id:'12345672',title:'100k ohm axial resistor'},{id:'12345673',title:'10k ohm axial metal film resistor'},{id:'12345674',title:'Capacitor 10nF'},{id:'12345675',title:'Resistor assortment'}]}})
 await c.start({term:'10k ohm metal film resistor axial 1/4W'})
 assert.equal(visited[0],'12345673');assert(!visited.includes('12345671'));assert(!visited.includes('12345674'));assert(visited.length<=4)
})

test('search URL for jack and fractional wattage never encodes a slash in the slug',async()=>{
 const {read}=require('./crawler.cjs');
 let seen;
 const p=fixture();p.goto=async u=>{seen=u;return {status:()=>403}};
 await assert.rejects(read(p,{q:'6.35mm 1/4 mono TS female panel jack solder terminal'}),/BLOQUEADO/);
 assert.equal(new URL(seen).pathname,'/w/wholesale-6.35mm-1-4-mono-TS-female-panel-jack-solder-terminal.html');
 await assert.rejects(read(p,{q:'10k resistor axial 1/4W 1%'}),/BLOQUEADO/);
 assert.match(new URL(seen).pathname,/0.25W/);assert.doesNotMatch(seen,/%2f|%25/i)
})
test('HTTP 404 and AliExpress error redirect fail before attempting destination verification',async()=>{
 const {read}=require('./crawler.cjs');
 for(const redirect of [false,true]){
  let countryCalls=0;const p=fixture(),go=p.goto;
  p.goto=async u=>{await go(redirect?'https://www.aliexpress.com/s/error/404':u);return {status:()=>redirect?200:404}}
  await assert.rejects(read(p,{q:'jack mono'},{country:'BR',postalCode:'12345678',onLocale:()=>countryCalls++,onMarket:()=>countryCalls++}),e=>e.code==='not_found');
  assert.equal(countryCalls,0)
 }
})
test('missing page is counted once and crawler continues the rest of the quote',async()=>{
 const seen=[];const [c]=make({reader:async t=>{seen.push(t.q||t.id);if(t.q==='missing jack')throw Object.assign(Error('Página não encontrada'),{code:'not_found'});return result(t)}})
 await c.start({terms:['missing jack','resistor axial']})
 const s=c.status();assert.equal(s.state,'complete');assert.equal(s.failed,1);assert.equal(seen.filter(x=>x==='missing jack').length,1);assert.equal(s.recentFailures[0].code,'not_found');assert.equal(s.metrics.verification,0)
})
test('verified destination evidence stays session-scoped; explicit conflicting country invalidates it',()=>{
 const {mergeMarketEvidence}=require('./crawler.cjs')
 assert.equal(mergeMarketEvidence({countryObserved:null,countryVerified:false},{countryObserved:'BR',countryVerified:true},'BR').countryVerified,true)
 assert.equal(mergeMarketEvidence({countryObserved:'US',countryVerified:false},{countryObserved:'BR',countryVerified:true},'BR').countryVerified,false)
 assert.equal(mergeMarketEvidence({countryObserved:null,countryVerified:false},{countryObserved:'CA',countryVerified:true},'BR').countryVerified,false)
 assert.equal(mergeMarketEvidence({countryObserved:null,countryVerified:false},{},'BR').countryVerified,false)
})
test('a manually resumed checkpoint after restored store access keeps successful reads and retries only unfinished products',async()=>{
 const ids=['87654321','87654322','87654323'],visited=[];let permitted=false
 const [c,dir]=make({reader:async t=>{visited.push(t.id);if(t.id===ids[1]&&!permitted)throw Object.assign(Error('BLOQUEADO'),{code:'unusual_traffic'});return result(t)}})
 try{
  const stopped=await c.start({ids,refresh:true});assert.equal(stopped.state,'blocked');assert.deepEqual(visited,ids.slice(0,2))
  permitted=true;visited.length=0
  const resumed=await c.start({resume:true,confirmAccessRestored:true});assert.equal(resumed.state,'complete');assert.deepEqual(visited,ids.slice(1));assert(ids.every(id=>c.db.details[id]))
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})


test('a persisted store block survives process restart; no new search or retry until explicit restored-access confirmation',async()=>{
 const ids=['87654321','87654322','87654323'],visited=[]
 let permitted=false
 const reader=async t=>{visited.push(t.id);if(t.id===ids[1]&&!permitted)throw Object.assign(Error('BLOQUEADO'),{code:'unusual_traffic'});return result(t)}
 const [first,dir]=make({reader})
 try{
  const before=await first.start({ids,refresh:true});assert.deepEqual(visited,ids.slice(0,2))
  const next=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,reader})
  assert.equal(next.status().state,'blocked');assert.equal(next.status().errorCode,'unusual_traffic');assert.equal(next.status().done,1);assert.equal(next.status().failed,1);assert.equal(next.status().total,3);assert.deepEqual(next.status().progress,before.progress);assert(!JSON.stringify(next.db.blocked).includes('postal'))
  visited.length=0
  await assert.rejects(next.start({resume:true}),e=>e.message==='BLOQUEADO')
  await assert.rejects(next.start({retry:true}),e=>e.message==='BLOQUEADO')
  await assert.rejects(next.start({ids:[ids[2]]}),e=>e.message==='BLOQUEADO')
  assert.deepEqual(visited,[])
  permitted=true
  assert.equal((await next.start({resume:true,confirmAccessRestored:true})).state,'complete')
  assert.deepEqual(visited,ids.slice(1))
  assert.equal(createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,reader}).status().state,'idle')
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

test('manual quote persistence rejects a contradiction without changing prior saved state',()=>{
 const [c,dir]=make({}),id='12345678'
 try{
  const base={name:'10 pcs',quantity:10,cents:1000,shippingCents:300,taxCents:200,country:'BR',countryVerified:true}
  c.recordVariant(id,{...base,totalCents:1500})
  const original=fs.readFileSync(path.join(dir,'progress.json'),'utf8')
  assert.throws(()=>c.recordVariant(id,{...base,totalCents:1499}),/Total entregue/)
  assert.equal(fs.readFileSync(path.join(dir,'progress.json'),'utf8'),original)
  assert.equal(c.catalog().find(x=>x.id===id).offers.find(o=>o.priceEvidence==='manual').totalCents,1500)
  c.db.variants[id][0].totalCents=1100
  c.db.history[id][0].totalCents=1100
  const legacy=c.catalog().find(x=>x.id===id)
  assert.equal(legacy.variants[0].totalCents,null)
  assert.equal(legacy.offers.find(o=>o.priceEvidence==='manual').totalCents,null)
  assert.equal(legacy.history[0].totalCents,null)
  assert.equal(legacy.history[0].observedTotalCents,1100)
  assert.equal(c.db.variants[id][0].totalCents,1100,'do not mutate historical stored evidence')
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

test('product reader keeps conflicting numeric price pending and never invokes OCR fallback',async()=>{
 const crop=require('./offer-crop.cjs'),original=crop.readVisiblePriceCrop,{read}=require('./crawler.cjs')
 const page=fixture(),baseEval=page.evaluate
 let attempted=0
 crop.readVisiblePriceCrop=async()=>{attempted++;return {state:'observed',priceCents:500,confidence:99}}
 page.evaluate=async(fn,args)=>{
  if(fn.name==='productSnapshot')return {name:'Resistor 10K',price:'R$ 5,00',priceCandidates:['R$ 5,00','USD 2.00'],extractionEvidence:{visiblePriceFields:2}}
  if(fn.name==='skuSnapshot')return {groups:[[{label:'10K 10pcs',selected:true,disabled:false}]],overflow:false}
  return baseEval(fn,args)
 }
 try{
  const result=await read(page,{id:'12345678'})
  assert.equal(result.priceCents,null)
  assert.equal(result.priceAmbiguous,true)
  assert.equal(result.extractionEvidence.ambiguousPriceFields,2)
  assert.equal(result.ocrPriceEvidence,null)
  assert.equal(attempted,0)
 }finally{crop.readVisiblePriceCrop=original}
})

test('a proxy tunnel refusal stops the batch once, survives restart and never fabricates an offer',async t=>{
 const calls=[]
 const reader=async q=>{calls.push(q.q);throw Error('page.goto: net::ERR_TUNNEL_CONNECTION_FAILED at https://pt.aliexpress.com/private?secret=redact')}
 const [c,dir]=make({reader})
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const s=await c.start({terms:['10k resistor','47nF capacitor']})
 assert.equal(calls.length,1)
 assert.equal(s.state,'blocked')
 assert.equal(s.errorCode,'connection_blocked')
 assert.equal(s.metrics.retries,0)
 assert.equal(s.metrics.offers,0)
 const file=path.join(dir,'progress.json')
 assert(!fs.readFileSync(file,'utf8').includes('secret=redact'))
 const restored=createCrawler({file,render:false,reader})
 assert.equal(restored.status().errorCode,'connection_blocked')
 await assert.rejects(restored.start({resume:true}),/BLOQUEADO/)
 assert.equal(calls.length,1)
})

test('unreadable grids stop early with explicit remaining work and no automatic repeat',async()=>{
 let visits=0
 const [c,dir]=make({reader:async(t,context)=>{
  visits++
  context.onGrid?.({links:60,itemLinks:0,visibleLinks:0,visibleCards:24,readableCards:0,withPrice:0,withPhoto:0,privateText:'omit me'})
  throw Object.assign(Error('Sem dados legíveis'),{emptyGrid:true})
 }})
 const status=await c.start({terms:Array.from({length:13},(_,i)=>'component '+i)})
 assert.equal(visits,2)
 assert.equal(status.metrics.retries,0)
 assert.equal(status.state,'error')
 assert.equal(status.errorCode,'unreadable')
 assert.equal(status.progress.remaining,11)
 assert.equal(status.grid.visibleCards,24)
 assert.equal(status.grid.privateText,undefined)
 assert.ok(!fs.readFileSync(path.join(dir,'progress.json'),'utf8').includes('omit me'))
 assert.equal(c.getFailures().length,2)
})

test('a failed progress write reports storage instead of repeating the store request',async()=>{
 let visits=0
 const [c,dir]=make({reader:async t=>{visits++;return result(t)}})
 try{
  fs.mkdirSync(path.join(dir,'progress.json.tmp'))
  await assert.rejects(c.start({term:'resistor'}),e=>e.code==='storage')
  assert.equal(c.status().state,'error')
  assert.equal(c.status().errorCode,'storage')
  assert.equal(visits,1)
  assert.equal(c.diagnostics().storage.verified,false)
  assert.equal(c.diagnostics().trace.queries[0].outcome,'storage')
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

test('reader diagnostics count fresh verified shipping, tax and delivered observations without addresses or previous offers',async()=>{
 let available=true
 const [crawler,dir]=make({reader:async(t,ctx)=>{
  ctx.onMarket({countryVerified:true,currencyObserved:true})
  ctx.onLocale('applied')
  return {name:'Resistor',selectedVariant:available?'22K 1/4W 50pcs':'10K 10pcs',price:'R$ 5,00',priceEvidence:'variant',
   shippingText:available?'Frete grátis':'Frete grátis acima de R$ 50',taxText:available?'Impostos R$ 1,00':'Impostos incluídos',
   totalText:available?'Total com frete e impostos R$ 6,00':null}
 }})
 try{
  const opts={ids:['12345678'],country:'BR',postalCode:'87654321',refresh:true}
  await crawler.start(opts)
  const file=path.join(dir,'progress.json')
  const first=crawler.diagnostics().trace.products[0]
  for(const key of ['variantOffers','packOffers','verifiedOffers','shippingOffers','taxOffers','deliveredOffers'])assert.equal(first[key],1,key)
  available=false
  await crawler.start(opts)
  const report=createCrawler({file,render:false}).diagnostics()
  assert.equal(report.storage.verified,true)
  assert.equal(report.source,'previous')
  const next=report.trace.products[0]
  assert.equal(next.verifiedOffers,1)
  for(const key of ['shippingOffers','taxOffers','deliveredOffers'])assert.equal(next[key],0,key)
  assert.doesNotMatch(JSON.stringify(report)+fs.readFileSync(file,'utf8'),/87654-?321/)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
