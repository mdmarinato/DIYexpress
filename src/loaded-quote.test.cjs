'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const O=require('./optimizer'),K=require('./kit'),{read}=require('./crawler.cjs'),{parseTarget}=require('./sku-target.cjs')
const chrome=process.env.CHROME_PATH
test('Loaded RC ladder with BRL 200 cap: nine compatible part types from localized SKU controls, no oversized pack substitution',{skip:!chrome},async()=>{
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 const fixtures=[
 ['J','6.35mm mono TS female panel jack solder terminal','Jack fêmea 6,35mm TS mono montagem em painel','100PCS','10PCS',1290],
 ['R10','10k ohm metal film resistor axial 0.25W 1 percent','Resistor axial filme metálico 0,25W 1% 10K 100K','100K 10pcs','10K 10pcs',350],
 ['EXT_R_15EP3','15k ohm metal film resistor axial 0.25W 1 percent','Resistor axial filme metálico 0,25W 1% 15K 150K','150K 10pcs','15K 10pcs',400],
 ['C100','100nF 104 nonpolar capacitor through hole 50V','Capacitor filme radial não polar 50V 100nF 1uF','1uF 10pcs','100nF 10pcs',510],
 ['EXT_C_47EN9','47nF 473 nonpolar film capacitor through hole 50V','Capacitor filme radial não polar 50V 47nF 470nF','470nF 10pcs','47nF 10pcs',600],
 ['EXT_R_22EP3','22k ohm metal film resistor axial 0.25W 1 percent','Resistor axial filme metálico 0,25W 1% 22K 220K','220K 10pcs','22K 10pcs',380],
 ['PCB','universal PCB isolated pad perfboard 70x90mm 2.54mm through hole','Placa de circuito impresso universal ilhas isoladas 2,54mm','3x5cm','7x9cm',700],
 ['WIRE','22 AWG insulated solid core hookup wire electronics 1 meter','Fio rígido isolado 22 AWG 1m para eletrônica','28AWG 0.5m','22AWG 1m',420],
 ['SOLDER','electronics rosin flux core solder wire 10g','Fio de solda eletrônica com fluxo, núcleo de resina','5g','10g',650]
 ]
 const rows=[]
 try{
  const page=await browser.newPage()
  for(const [i,[code,query,title,wrong,right,price]] of fixtures.entries()){
   const id=String(90010000+i)
   const html='<h1>'+title+'</h1><div class="price--current">R$ 99,99</div><div class="sku-item--list"><div class="sku-item--item sku-item--selected"><span class="sku-item--text">'+wrong+'</span></div><div class="sku-item--item"><span class="sku-item--text">'+right+'</span></div></div>'+(['PCB','WIRE','SOLDER'].includes(code)?'<div data-role="pack-quantity">Package quantity: 1 unit</div>':'')+'<div class="product-rating">4.8 stars</div><div data-role="product-review-count">250 reviews</div><div data-role="product-sold">1000 sold</div><button id="cart">Add to cart</button><script>const opts=document.querySelectorAll(".sku-item--item");for(const el of opts)el.onclick=()=>{for(const x of opts)x.classList.remove("sku-item--selected");el.classList.add("sku-item--selected");document.querySelector(".price--current").textContent="R$ '+(price/100).toFixed(2).replace('.',',')+'"};document.getElementById("cart").onclick=()=>document.body.dataset.cart="yes"</script>'
   await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html; charset=utf-8',body:html}):r.abort())
   const detail=await read(page,{id,target:parseTarget(query)})
   await page.unroute('**/*')
   assert.equal(detail.offers[0].variant,right,code+' exact selected variant')
   assert.equal(detail.priceCents,price,code+' current variant price')
   assert.equal(detail.quality?.rating,4.8)
   assert.equal(await page.locator('body').getAttribute('data-cart'),null)
   rows.push({...detail,id,title,status:'read'})
  }
  // An unrelated industrial pack must not be substituted for a one-device component.
  rows.push({id:'90020000',title:'5000PCS capacitor filme radial 100nF 50V',status:'read',offers:[{variant:'100nF',priceCents:60799,currency:'BRL',source:'vitrine AliExpress',variantEvidence:'selected'}]})
  const need=O.needFor(['Loaded RC ladder'],'serial',{}, {},'pcb')
  const terms=Object.fromEntries(fixtures.map(([code,q])=>[code,q]))
  const input={need,rows,terms,requirements:O.partSpecs,country:'BR'}
  const quote=K.quoteEquipment({...input,budgetCents:20000})
  assert.equal(quote.portfolio.withinBudget,true)
  assert.equal(quote.totalCents,5300)
  assert.equal(K.quoteEquipment({...input,budgetCents:5299}).totalCents,null)
  assert.equal(quote.missingTypes,9)
  assert.equal(quote.pricedTypes,9)
  assert.equal(quote.merchandiseSubtotalCents,fixtures.reduce((a,x)=>a+x[5],0))
  assert.equal(quote.lines.find(x=>x.code==='C100').choice.quantity,10)
  assert.equal(quote.lines.find(x=>x.code==='PCB').choice.quantitySource,'explicit-product-pack');assert.equal(quote.lines.find(x=>x.code==='PCB').choice.quantity,1)
  assert.equal(quote.verifiedDeliveredTotalCents,null)
  assert.equal(quote.deliveryPending,true)
 }finally{await browser.close()}
})
