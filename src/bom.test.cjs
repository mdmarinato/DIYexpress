'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const B=require('./bom.js')
test('imports Circuit2DSP example and merges equivalent nominal values',()=>{
 const a=B.importCSV('\uFEFFtype,value,qty\r\nR,10k,1\r\nC,0.1uF,1\r\nC,100nF,2\r\nR,10000,3\r\n')
 assert.deepEqual(a.parts,{R10:4,C100:3})
 assert.equal(a.unmapped.length,0)
})
test('accepts headerless space and semicolon lists, with honest nominal review notes',()=>{
 const a=B.importCSV('VR 100k 2\nIC CD40106BE 1\nD 1N4148 3\nC 1uF 2\nC 10uF 1')
 assert.deepEqual(a.parts,{P:2,OSC:1,D:3,C1:2,E10:1})
 assert.ok(a.reviewRequired.some(x=>x.code==='C1'&&x.note.includes('polar')))
 assert.deepEqual(B.importCSV('type;value;qty\nR;100k;2').parts,{R100:2})
})
test('unsupported package/value cannot silently become matching inventory; unresolved rows remain visible',()=>{
 const a=B.importCSV('type,value,qty\nIC,CD40106BM,1\nR,10M,2\nR,1.2k,4\nC,100uF,2\nVR,10k,1\nIC,4017,1')
 assert.deepEqual(a.parts,{})
 assert.equal(a.unmapped.length,6)
})
test('rejects invalid quantities, too-long, broken quoting, malformed rows without partially importing',()=>{
 for(const input of ['R,10k,0','R,10k,-2','R,10k,1.5','R,10k,1000000','R,10k','R,"10k,2','R,10k,2,3'])assert.throws(()=>B.importCSV(input),/linha|CSV|quantidade/i)
})
test('default export includes supported Circuit2DSP rows only, explicitly reports omitted physical accessories',()=>{
 const x=B.exportReport({R10:3,C100:1,C1:2,OSC:1,BOARD:2,CELL:3})
 assert.match(x.csv,/type,value,qty/)
 assert.deepEqual(B.importCSV(x.csv).parts,{R10:3,C100:1,C1:2,OSC:1})
 assert.deepEqual(x.omitted,{BOARD:2,CELL:3})
 assert.equal(B.exportCSV({R10:1}),'type,value,qty\r\nR,10k,1\r\n')
})
test('explicit complete DIYexpress exchange includes physical accessories and normalizes legacy aliases',()=>{
 const x=B.exportReport({BB:1,BAT:2,J:3,P:2},{includeExtras:true})
 assert.deepEqual(B.importCSV(x.csv).parts,{BOARD:1,JUMP:1,HOLDER:2,CELL:6,J:3,P:2})
 assert.deepEqual(x.omitted,{})
})
test('new passive catalog nominal values and inductor units are conservative',()=>{
 const x=B.importCSV('R,15k,1\nR,22000,1\nC,0.047uF,1\nL,10mH,1\nL,0.01H,1\nL,10M,1\nL,10uH,1')
 assert.deepEqual(x.parts,{EXT_R_15EP3:1,EXT_R_22EP3:1,EXT_C_47EN9:1,EXT_L_1EN2:2})
 assert.equal(x.unmapped.length,2)
})
const readPortable=csv=>csv.trim().split(/\r?\n/).map(line=>line.match(/"(?:[^"]|"")*"/g)?.map(cell=>cell.slice(1,-1).replace(/""/g,'"'))||[])
const objRows=csv=>{const [headers,...rows]=readPortable(csv);return rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]])))}
test('InvenTree portable files separate requirements, local declared inventory, manufacturers and supplier mappings',()=>{
 const q={lines:[{code:'R10',required:3,choice:{id:'12345678901',variant:'10k 100PCS',quantity:100,quantityEvidence:'selected-variant',packs:1,priceCents:399,merchandiseCents:399,currency:'BRL',source:'vitrine AliExpress',confidence:'vitrine',seller:'Seller A',date:'2026-12-30T00:00:00Z',eligible:true,compatibility:{status:'provisório'}}}]}
 const r=B.exportInvenTree({parts:{R10:3,C100:2},stock:{R10:1},labels:{R10:'10k resistor'},rows:[{code:'R10',references:['R1','R2','R3'],footprint:'Resistor_THT:R_Axial_DIN0207',manufacturer:'Maker',mpn:'RES10K'}],quote:q})
 assert.equal(r.requiresReview,true);assert.equal(r.noFileWritten,true)
 const parts=objRows(r.partsCsv),inventory=objRows(r.inventoryCsv),manufacturers=objRows(r.manufacturerPartsCsv),suppliers=objRows(r.supplierPartsCsv)
 assert.equal(parts.length,2);assert.equal(parts.find(x=>x.part_ipn==='R10').required_quantity,'3')
 assert.equal(parts.find(x=>x.part_ipn==='R10').source_references,'R1, R2, R3')
 assert.equal(inventory.length,1);assert.equal(inventory[0].quantity,'1');assert.equal(inventory[0].quantity_source,'user-declared-local-stock');assert.equal(inventory[0].location_reference,'')
 assert.equal(manufacturers[0].manufacturer_name,'Maker');assert.equal(manufacturers[0].mpn,'RES10K')
 assert.equal(suppliers.length,1);assert.equal(suppliers[0].seller_name,'Seller A');assert.equal(suppliers[0].supplier_sku,'')
 assert.equal(suppliers[0].listing_id,'12345678901');assert.equal(suppliers[0].observed_pack_quantity,'100')
 assert.equal(suppliers[0].displayed_pack_price_cents,'399');assert.equal(suppliers[0].delivery_confirmed,'false')
})
test('InvenTree supplier export omits incompatible/imported offers and URL secrets; never estimates landed or supplier stock',()=>{
 const q={lines:[{code:'R10',required:2,primary:{id:'12345678901',url:'https://pt.aliexpress.com/item/12345678901.html?token=private-token',variant:'10K',quantity:100,quantityEvidence:'listing-title',packs:2,observedPriceCents:200,merchandiseCents:400,currency:'BRL',confidence:'vitrine',compatible:'provisório',seller:'=2+2'},backup:{id:'12345678902',variant:'10K',confidence:'importado',currency:'BRL'}},{code:'C100',required:1,choice:{id:'12345678903',variant:'100nF',currency:'BRL',confidence:'vitrine',compatibility:{status:'incompatível'}}}]}
 const r=B.exportInvenTree({quote:q,stock:{}})
 const supplier=objRows(r.supplierPartsCsv);assert.equal(supplier.length,1);assert.equal(supplier[0].listing_url,'https://pt.aliexpress.com/item/12345678901.html')
 assert.equal(supplier[0].seller_name,"'=2+2");assert.equal(supplier[0].observed_pack_quantity,'');assert.equal(supplier[0].estimated_pack_quantity,'100')
 assert.equal(supplier[0].displayed_pack_price_cents,'200');assert.equal(supplier[0].supplier_sku,'')
 assert.doesNotMatch(JSON.stringify(r),/private-token|12345678902|12345678903/)
 assert.equal(objRows(r.inventoryCsv).length,0)
})
test('conflicting source MPN or footprint metadata is never merged into manufacturer mapping',()=>{
 const r=B.exportInvenTree({parts:{R10:2},rows:[{code:'R10',references:['R1'],mpn:'ONE',manufacturer:'A',footprint:'one'},{code:'R10',references:['R2'],mpn:'TWO',manufacturer:'B',footprint:'two'}]})
 const p=objRows(r.partsCsv)[0];assert.equal(p.mpn,'');assert.equal(p.footprint,'');assert.equal(p.source_metadata_status,'conflicting')
 assert.equal(objRows(r.manufacturerPartsCsv).length,0)
})
test('portable CSV uses observed pack price not line total, preserves unknowns and avoids external domains',()=>{
 const r=B.exportInvenTree({parts:{R10:1,C100:1},quote:{lines:[
  {code:'R10',choice:{id:'12345678901',currency:'BRL',confidence:'vitrine',variant:'10K',merchandiseCents:500,packs:2,seller:'Unknown'}},
  {code:'C100',choice:{id:'12345678902',currency:'BRL',confidence:'vitrine',url:'https://example.org/item/12345678902.html',variant:'100nF'}}]}})
 const s=objRows(r.supplierPartsCsv);assert.equal(s.length,1);assert.equal(s[0].displayed_pack_price_cents,'')
 assert.equal(s[0].observed_pack_quantity,'');assert.equal(s[0].estimated_pack_quantity,'');assert.doesNotMatch(r.supplierPartsCsv,/example\.org/)
})
