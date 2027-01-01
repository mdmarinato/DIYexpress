'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core'),{read}=require('./crawler.cjs')
const {readVisiblePriceCrop}=require('./offer-crop.cjs')
const chrome=process.env.CHROME_PATH
async function pageFor(t){
 const browser=await chromium.launch({executablePath:chrome,args:process.platform==='linux'?['--no-sandbox']:[]})
 t.after(()=>browser.close())
 return browser.newPage()
}
test('current price excludes order, discount and shipping amounts and preserves the separate unit label',{skip:!chrome},async t=>{
 const page=await pageFor(t)
 const body='<h1>Capacitor</h1><div data-role="sku-group"><button data-role="sku-option" aria-selected="true">47nF 10pcs<img hidden src="https://ae01.alicdn.com/kf/other.jpg"><img src="https://ae01.alicdn.com/kf/selected.jpg"></button></div>'+
  '<div class="price--container"><span class="price--current">R$ 0,59</span><span> / pieza</span></div>'+
  '<s><span class="price--current">R$ 22,00</span></s><div class="shipping--info">Frete: <span itemprop="price">R$ 5,00</span></div>'+
  '<div class="coupon"><span itemprop="price">R$ 3,00</span></div><div class="quantity--stock">Agotado</div>'+
  '<div data-role="product-description">47nF radial</div><div class="account"><div data-role="product-description">Private details</div></div>'
 await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html; charset=utf-8',body}):r.abort())
 const detail=await read(page,{id:'12345678'}),offer=detail.offers[0]
 assert.equal(offer.priceBasis,'unit')
 assert.equal(offer.unitPriceCents,59)
 assert.equal(offer.packPriceCents,null)
 assert.equal(offer.stockEvidence.availablePacks,0)
 assert.equal(offer.selectedVariantImage,'https://ae01.alicdn.com/kf/selected.jpg')
 assert.equal(detail.description,'47nF radial')
})
test('starting price, unlabelled SKU axis and multiple images cannot establish a package or selected photo',{skip:!chrome},async t=>{
 const page=await pageFor(t)
 const body='<h1>Resistor</h1><div>From <span class="price--current">R$ 1,20</span></div>'+
  '<div data-role="sku-group"><button data-role="sku-option" aria-selected="true">10K 10pcs<img src="https://ae01.alicdn.com/kf/a.jpg"><img src="https://ae01.alicdn.com/kf/b.jpg"></button></div>'+
  '<div data-role="sku-group"><button data-role="sku-option"><img src="https://ae01.alicdn.com/kf/c.jpg"></button></div>'
 await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html; charset=utf-8',body}):r.abort())
 const detail=await read(page,{id:'12345678'})
 assert.equal(detail.priceCents,null)
 assert.equal(detail.offers[0].packPriceCents,null)
 assert.equal(detail.offers[0].selectedVariantImage,null)
})
test('visible price crop rejects overlapping content, unrelated controls and verification prompts',{skip:!chrome},async t=>{
 const page=await pageFor(t)
 const price='<div data-role="product-current-price" style="width:125px;height:50px">R$ 2,00</div>'
 let attempts=0
 const ocr={status:()=>({ocr:{ready:true}}),analyse:async()=>{attempts++}}
 for(const html of [price+'<aside style="position:fixed;inset:0">Other details</aside>',price+'<input type="password">','<section class="address">'+price+'</section>',price.replace('R$ 2,00','<input value="private">'),price+'<dialog open>Verify</dialog>',price+' / piece','From '+price]){
  await page.setContent(html)
  await readVisiblePriceCrop(page,{ocr,guard:async()=>{}})
 }
 assert.equal(attempts,0)
})

test('Spanish pack and explicit availability stay distinct from units sold',()=>{
 const {normalizeOffer}=require('./offer-data.cjs')
 const raw={variant:'47nF 10 piezas',price:'R$ 4,90',priceEvidence:'variant',stockTexts:['3 paquetes disponibles']}
 const offer=normalizeOffer(raw)
 assert.equal(offer.stockEvidence.availablePacks,3)
 assert.equal(offer.quantity,10)
 assert.equal(offer.unitPriceCents,49)
 assert.equal(normalizeOffer({...raw,stockTexts:['3 piezas disponibles']}).stockEvidence,null)
 assert.equal(normalizeOffer({...raw,stockTexts:['3 paquetes vendidos']}).stockEvidence,null)
})

// Run the actual browser callback in an isolated synthetic DOM. This
// models selected fields and inherited CSS visibility, not browser layout.
function syntheticProduct(fields){
 const vm=require('node:vm'),{productSnapshot}=require('./crawler.cjs')
 const element=(text,options={})=>({
  innerText:text,tagName:'DIV',checkVisibility:()=>!options.transparent,getClientRects:()=>[{}],
  closest:()=>null,getAttribute:key=>key==='title'?options.title||null:null,
  matches:selector=>!!options.context&&selector.includes(options.context),
  parentElement:options.parentText?element(options.parentText,{context:options.parentContext,beforeText:options.parentBeforeText,afterText:options.parentAfterText}):null,
  querySelector:()=>null,querySelectorAll:()=>options.hiddenChild?[element(text,{transparent:true})]:[],
  contains:()=>false,previousSibling:options.beforeText?{nodeType:3,textContent:options.beforeText}:null,nextSibling:options.afterText?{nodeType:3,textContent:options.afterText}:null,
 })
 const rules=[
  ['h1',[['Resistor 10K',{}]]],['price--current',fields.price||[]],['shipping--info',fields.shipping||[]],
  ['tax--info',fields.tax||[]],['total--price',fields.total||[]],['variant-stock',fields.stock||[]],
  ['pack-quantity',fields.quantity||[]],['aria-selected="true"',fields.selected||[]],
 ]
 const document={querySelector:()=>null,querySelectorAll(selector){
  const rule=rules.find(([key])=>selector.includes(key))
  return rule?rule[1].map(([text,opts])=>element(text,opts)):[]
 }}
 const info=vm.runInNewContext('('+productSnapshot.toString()+')()',{document,getComputedStyle:()=>({visibility:'visible',display:'block',textDecorationLine:'none'})},{timeout:1000})
 return JSON.parse(JSON.stringify(info))
}
test('the product extractor cannot promote transparent price or delivery evidence',()=>{
 for(const flags of [{transparent:true},{hiddenChild:true}]){
  const result=syntheticProduct({price:[['R$ 2,00',flags]],shipping:[['Free shipping',flags]],tax:[['Impostos R$ 0,00',flags]],total:[['Total com frete e impostos R$ 2,00',flags]],stock:[['2 packs available',flags]],quantity:[['Package quantity: 10 pcs',flags]],selected:[['10K 10pcs',flags]]})
  assert.equal(result.name,'Resistor 10K')
  assert.deepEqual(result.priceCandidates,[])
  assert.equal(result.shippingText,null)
  assert.equal(result.taxText,null)
  assert.equal(result.totalText,null)
  assert.deepEqual(result.stockTexts,[])
  assert.deepEqual(result.quantityTexts,[])
  assert.deepEqual(result.selectedMarkers,[])
 }
 const visible=syntheticProduct({price:[['R$ 2,00',{}]],shipping:[['Free shipping',{}]],tax:[['Impostos R$ 0,00',{}]],total:[['Total com frete e impostos R$ 2,00',{}]],stock:[['2 packs available',{}]],quantity:[['Package quantity: 10 pcs',{}]],selected:[['10K 10pcs',{}]]})
 assert.deepEqual(visible.priceCandidates,['R$ 2,00'])
 assert.equal(visible.shippingText,'Free shipping')
 assert.deepEqual(visible.stockTexts,['2 packs available'])
 assert.deepEqual(visible.quantityTexts,['Package quantity: 10 pcs'])
 assert.deepEqual(visible.selectedMarkers,['10K 10pcs'])
})
test('real DOM: product snapshot refuses transparent monetary and pack fields',{skip:!chrome},async t=>{
 const page=await pageFor(t),{productSnapshot}=require('./crawler.cjs')
 const fields='<h1>Resistor 10K</h1><section id="details"><div class="price--current"><span>R$ 2,00</span></div><div class="shipping--info"><span>Free shipping</span></div><div class="tax--info"><span>Impostos R$ 0,00</span></div><div class="total--price"><span>Total com frete e impostos R$ 2,00</span></div><div data-role="pack-quantity"><span>Package quantity: 10 pcs</span></div><div data-role="variant-stock"><span>2 packs available</span></div></section>'
 for(const style of ['#details{opacity:0}','#details span{opacity:0}']){
  await page.setContent(fields+'<style>'+style+'</style>')
  const info=await page.evaluate(productSnapshot)
  assert.equal(info.name,'Resistor 10K')
  assert.deepEqual(info.priceCandidates,[])
  assert.equal(info.shippingText,null)
  assert.equal(info.taxText,null)
  assert.equal(info.totalText,null)
  assert.deepEqual(info.quantityTexts,[])
  assert.deepEqual(info.stockTexts,[])
 }
 await page.setContent(fields)
 const visible=await page.evaluate(productSnapshot)
 assert.deepEqual(visible.priceCandidates,['R$ 2,00'])
 assert.equal(visible.shippingText,'Free shipping')
 assert.equal(visible.taxText,'Impostos R$ 0,00')
 assert.equal(visible.totalText,'Total com frete e impostos R$ 2,00')
 assert.deepEqual(visible.quantityTexts,['Package quantity: 10 pcs'])
 assert.deepEqual(visible.stockTexts,['2 packs available'])
})

test('search discovery excludes hidden links, prices, images and quality readings',()=>{
 const vm=require('node:vm'),{searchCardSnapshot}=require('./crawler.cjs')
 function snapshot(flags={}){
  function element(text,transparent=false,hiddenChild=false){
   return {innerText:text,checkVisibility:()=>!transparent,getClientRects:()=>[{}],closest:()=>null,
    getAttribute:()=>null,querySelectorAll:()=>hiddenChild?[element(text,true)]:[]}
  }
  const price=element('R$ 1,00',flags.price,flags.fragment),rating=element('4.8 stars',flags.rating,flags.fragment)
  const img={...element('',flags.image),alt:'Resistor 10K',src:'https://ae01.alicdn.com/kf/a.jpg'}
  const link={...element('Resistor 10K',flags.link),href:'https://pt.aliexpress.com/item/12345678.html',title:'Resistor 10K',
   querySelector:()=>img,querySelectorAll:s=>s==='img'?[img]:s.includes('price--current')?[price]:s.includes('rating')?[rating]:[]}
  const result=vm.runInNewContext('('+searchCardSnapshot.toString()+')()',{URL,document:{links:[link]},getComputedStyle:()=>({visibility:'visible'})},{timeout:1000})
  return JSON.parse(JSON.stringify(result))
 }
 assert.deepEqual(snapshot({link:true}),[])
 const hidden=snapshot({price:true,rating:true,image:true})[0]
 assert.deepEqual(hidden.priceCandidates,[])
 assert.deepEqual(hidden.quality.rating,[])
 assert.equal(hidden.image,null)
 const fragments=snapshot({fragment:true})[0]
 assert.deepEqual(fragments.priceCandidates,[])
 assert.deepEqual(fragments.quality.rating,[])
 const visible=snapshot()[0]
 assert.deepEqual(visible.priceCandidates,['R$ 1,00'])
 assert.deepEqual(visible.quality.rating,['4.8 stars'])
 assert.equal(visible.image,'https://ae01.alicdn.com/kf/a.jpg')
})
test('real DOM: search cards ignore transparent links and ranking fields',{skip:!chrome},async t=>{
 const page=await pageFor(t),{searchCardSnapshot}=require('./crawler.cjs')
 await page.route('**/*',r=>r.abort())
 const card='<article data-role="product-card"><a href="https://pt.aliexpress.com/item/12345678.html" title="Resistor 10K axial">Resistor 10K axial<img width="40" height="40" src="https://ae01.alicdn.com/kf/a.jpg"></a><span class="price--current"><b>R$ 1,00</b></span><span data-role="product-rating"><b>4.8 stars</b></span></article>'
 await page.setContent(card+'<style>a{opacity:0}</style>')
 assert.deepEqual(await page.evaluate(searchCardSnapshot),[])
 for(const css of ['.price--current,[data-role="product-rating"],img{opacity:0}','.price--current b,[data-role="product-rating"] b{opacity:0}']){
  await page.setContent(card+'<style>'+css+'</style>')
  const [row]=await page.evaluate(searchCardSnapshot)
  assert.deepEqual(row.priceCandidates,[])
  assert.deepEqual(row.quality.rating,[])
  if(css.includes('img'))assert.equal(row.image,null)
 }
 await page.setContent(card)
 const [row]=await page.evaluate(searchCardSnapshot)
 assert.deepEqual(row.priceCandidates,['R$ 1,00'])
 assert.deepEqual(row.quality.rating,['4.8 stars'])
 assert.equal(row.image,'https://ae01.alicdn.com/kf/a.jpg')
})

test('product fee rows retain full visible context instead of title attributes or partial labels',()=>{
 const {normalizeOffer,parseShipping}=require('./offer-data.cjs')
 for(const [text,flags] of [
  ['Free shipping over BRL 50',{title:'Free shipping'}],
  ['Free shipping',{parentText:'Free shipping over BRL 50',parentContext:'shipping'}],
  ['Frete grátis',{afterText:'para compras acima de R$ 50'}],
  ['Envío gratis',{afterText:'en compras superiores a BRL 50'}],
  ['Free shipping',{parentText:'Free shipping '+('x'.repeat(170)),parentContext:'shipping'}],
 ]){
  const info=syntheticProduct({shipping:[[text,flags]]})
  assert.equal(parseShipping(info.shippingText),null,JSON.stringify([text,flags]))
 }
 const info=syntheticProduct({tax:[['Impostos R$ 0,00',{afterText:'estimated for another destination'}]],total:[['Total com frete e impostos R$ 15,00',{afterText:'per month'}]]})
 const pending=normalizeOffer({price:'R$ 10,00',taxText:info.taxText,totalText:info.totalText})
 assert.equal(pending.taxCents,null)
 assert.equal(pending.totalCents,null)
 assert.equal(parseShipping(syntheticProduct({shipping:[['Free shipping',{}],['Shipping BRL 3.00',{}]]}).shippingText),null)
 const confirmed=syntheticProduct({shipping:[['Free shipping',{afterText:'Impostos R$ 2,00'}]],tax:[['Impostos R$ 2,00',{}]],total:[['Total com frete e impostos R$ 12,00',{}]]})
 const valid=normalizeOffer({price:'R$ 10,00',shippingText:confirmed.shippingText,taxText:confirmed.taxText,totalText:confirmed.totalText})
 assert.equal(valid.shippingCents,0)
 assert.equal(valid.taxCents,200)
 assert.equal(valid.totalCents,1200)
})

test('real DOM: product fee qualifiers outside price fields are not unconditional amounts',{skip:!chrome},async t=>{
 const page=await pageFor(t),{productSnapshot}=require('./crawler.cjs'),{normalizeOffer}=require('./offer-data.cjs')
 const html='<h1>Resistor 10K</h1><div class="shipping--wrapper"><span class="price">Free shipping</span><small>over BRL 50</small></div><div class="tax--info" title="Impostos R$ 0,00">Impostos R$ 0,00 if eligible</div><div class="total--price">Total com frete e impostos R$ 10,00</div><small>per month</small>'
 await page.setContent(html)
 const pending=await page.evaluate(productSnapshot)
 const result=normalizeOffer({price:'R$ 10,00',shippingText:pending.shippingText,taxText:pending.taxText,totalText:pending.totalText})
 assert.equal(result.shippingCents,null)
 assert.equal(result.taxCents,null)
 assert.equal(result.totalCents,null)
 await page.setContent('<h1>Resistor 10K</h1><div class="shipping--info">Frete grátis</div><div class="tax--info">Impostos R$ 2,00</div><div class="total--price">Total com frete e impostos R$ 12,00</div>')
 const valid=await page.evaluate(productSnapshot)
 const offer=normalizeOffer({price:'R$ 10,00',shippingText:valid.shippingText,taxText:valid.taxText,totalText:valid.totalText})
 assert.equal(offer.shippingCents,0);assert.equal(offer.taxCents,200);assert.equal(offer.totalCents,1200)
})

test('nested current-price qualifiers cannot turn a unit or installment amount into a pack price',()=>{
 const {normalizeOffer,explicitPrice}=require('./offer-data.cjs')
 const unit=syntheticProduct({price:[['R$ 0,59',{parentText:'R$ 0,59',parentAfterText:'/ pieza'}]]})
 const observed=normalizeOffer({variant:'10 pcs',price:explicitPrice(unit.priceCandidates),priceEvidence:'variant'})
 assert.equal(observed.priceBasis,'unit')
 assert.equal(observed.unitPriceCents,59)
 assert.equal(observed.packPriceCents,null)
 for(const props of [{parentBeforeText:'From'},{parentAfterText:'12x'},{parentAfterText:'per month'},{parentAfterText:'to BRL 5.00'}]){
  const info=syntheticProduct({price:[['R$ 2,00',{parentText:'R$ 2,00',...props}]]})
  assert.equal(explicitPrice(info.priceCandidates),'',JSON.stringify(props))
 }
 const lot=syntheticProduct({price:[['R$ 4,90',{parentText:'R$ 4,90',parentAfterText:'/pack'}]]})
 assert.equal(normalizeOffer({variant:'10 pcs',price:explicitPrice(lot.priceCandidates),priceEvidence:'variant'}).packPriceCents,490)
})

test('real DOM: nested price wrappers preserve a separate unit or installment qualifier',{skip:!chrome},async t=>{
 const page=await pageFor(t),{productSnapshot}=require('./crawler.cjs'),{explicitPrice,priceBasis}=require('./offer-data.cjs')
 const wrap=tail=>'<h1>Resistor 10K</h1><div class="price--container"><span class="price-wrapper"><span class="price-inner"><b class="price--current">R$ 2,00</b></span></span><small>'+tail+'</small></div>'
 await page.setContent(wrap('/ pieza'))
 assert.equal(priceBasis(explicitPrice((await page.evaluate(productSnapshot)).priceCandidates)),'unit')
 for(const qualifier of ['per month','12x','to BRL 5.00']){
  await page.setContent(wrap(qualifier))
  assert.equal(explicitPrice((await page.evaluate(productSnapshot)).priceCandidates),'')
 }
 await page.setContent(wrap('/pack'))
 assert.equal(priceBasis(explicitPrice((await page.evaluate(productSnapshot)).priceCandidates)),'lot')
})

test('a qualified current-price candidate cannot disappear and leave a misleading exact amount',()=>{
 const {explicitPrice}=require('./offer-data.cjs')
 const info=syntheticProduct({price:[['R$ 2,00',{parentText:'R$ 2,00',parentBeforeText:'From'}],['R$ 5,00',{}]]})
 assert.equal(explicitPrice(info.priceCandidates),'')
 assert.equal(info.priceAmbiguous,true)
 assert.equal(info.extractionEvidence.ambiguousPriceFields,1)
 const two=syntheticProduct({price:[['R$ 2,00',{}],['R$ 5,00',{}]]})
 assert.equal(explicitPrice(two.priceCandidates),'')
 const same=syntheticProduct({price:[['R$ 2,00',{}],['BRL 2.00',{}]]})
 assert.equal(explicitPrice(same.priceCandidates),'R$ 2,00')
})
test('real DOM: mixed qualified and unqualified current-price fields remain unresolved',{skip:!chrome},async t=>{
 const page=await pageFor(t),{productSnapshot}=require('./crawler.cjs'),{explicitPrice}=require('./offer-data.cjs')
 await page.setContent('<h1>Resistor 10K</h1><section><div class="price--container"><small>From</small><span class="price--current">R$ 2,00</span></div></section><section><div class="price--current">R$ 5,00</div></section>')
 const ambiguous=await page.evaluate(productSnapshot)
 assert.equal(ambiguous.priceAmbiguous,true)
 assert.equal(ambiguous.extractionEvidence.ambiguousPriceFields,1)
 assert.equal(explicitPrice(ambiguous.priceCandidates),'')
 await page.setContent('<h1>Resistor 10K</h1><div class="price--current">R$ 2,00</div><div class="price--current">BRL 2.00</div>')
 const same=await page.evaluate(productSnapshot)
 assert.equal(same.priceAmbiguous,false)
 assert.equal(explicitPrice(same.priceCandidates),'R$ 2,00')
})

test('real DOM: dimensional SKU choices and standalone current prices do not qualify neighboring amounts',{skip:!chrome},async t=>{
 const page=await pageFor(t),{productSnapshot}=require('./crawler.cjs'),{explicitPrice}=require('./offer-data.cjs')
 const capture=async body=>{await page.setContent('<h1>PCB</h1>'+body);return page.evaluate(productSnapshot)}
 const price='<div class="price--current">R$ 7,00</div>',tax='<div class="tax--info">Impostos: R$ 2,50</div>'
 for(const group of ['class="sku-item--list"','data-role="sku-group"']){
  const dimensions='<div '+group+'><div>3x5cm</div><div>70 × 90 mm</div></div>'
  assert.equal(explicitPrice((await capture(price+dimensions)).priceCandidates),'R$ 7,00')
 }
 assert.equal((await capture(price+tax)).taxText,'Impostos: R$ 2,50')
 for(const suffix of ['<div>3x R$ 7,00</div>','<div data-role="sku-group">3x R$ 7,00</div>','<div class="sku-item--list">3x5cm 12x</div>']){
  assert.equal(explicitPrice((await capture(price+suffix)).priceCandidates),'')
 }
 for(const body of ['<small>R$ 50,00</small>'+tax,price+'<small>over BRL 50</small>'+tax,tax+'<small>R$ 1,00</small>']){
  assert.equal((await capture(body)).taxText,null)
 }
})

test('search grid reads visible split titles, short alt placeholders and unambiguous product cards',{skip:!chrome},async t=>{
 const page=await pageFor(t),{searchCardSnapshot}=require('./crawler.cjs')
 await page.setContent(`
 <div class="search-card-item--abc">
   <a href="https://pt.aliexpress.com/item/100000001.html?src=grid"><img width="40" height="40" alt="Image"></a>
   <h3>Potenciômetro B100K linear</h3><div class="multi--price-sale">R$ 5,30</div>
 </div>
 <a href="https://pt.aliexpress.com/item/100000002.html"><h3>Resistor 10k axial</h3><span hidden>ignored</span></a>
 <a href="https://www.aliexpress.com/i/100000003.html" aria-label="Capacitor radial 100 nF"><img width="40" height="40"></a>
 <div data-role="product-card" data-product-id="100000004"><h3>LED vermelho 5mm</h3><span data-role="product-current-price">R$ 2,80</span></div>
 <div class="product-card"><a href="https://pt.aliexpress.com/item/100000005.html" style="display:contents"><h3>Placa universal 5x7</h3></a></div>
 <a href="https://pt.aliexpress.com/item/100000006.html"><span>CD40106BE</span><span style="opacity:0">ignored</span></a>
 `)
 const rows=await page.evaluate(searchCardSnapshot)
 assert.deepEqual(rows.map(x=>x.title).sort(),['Potenciômetro B100K linear','Resistor 10k axial','Capacitor radial 100 nF','LED vermelho 5mm','Placa universal 5x7','CD40106BE'].sort())
 assert.deepEqual(rows.find(x=>x.id==='100000001').priceCandidates,['R$ 5,30'])
 assert.deepEqual(rows.find(x=>x.id==='100000004').priceCandidates,['R$ 2,80'])
})
test('search grid cannot join a hidden, foreign, conflicting or ambiguous offer',{skip:!chrome},async t=>{
 const page=await pageFor(t),{searchCardSnapshot}=require('./crawler.cjs')
 await page.setContent(`
 <article class="product-card"><a href="https://pt.aliexpress.com/item/100000001.html">Link</a>
 <a href="https://pt.aliexpress.com/item/100000002.html">Link</a><h3>Wrong seller and product</h3></article>
 <div class="product-card" data-product-id="100000003"><a href="https://evil.example/item/100000003.html">Other product</a><h3>External product</h3></div>
 <div data-role="product-card" hidden data-product-id="100000004"><h3>Invisible item</h3></div>
 <a href="https://pt.aliexpress.com/item/100000005.html"><h3 hidden>Hidden product</h3><span>More</span></a>
 <div class="product-card" data-product-id="100000006"><a href="https://pt.aliexpress.com/item/100000007.html">Link</a><h3>Conflicting identity</h3></div>
 <div class="recommendations"><article class="product-card" data-item-id="100000008"><h3>Related product</h3></article></div>
 `)
 assert.deepEqual(await page.evaluate(searchCardSnapshot),[])
})

test('localized fee metadata, pending controls and crossed-out fees never become an item price or free shipping',{skip:!chrome},async t=>{
 const page=await pageFor(t),{productSnapshot}=require('./crawler.cjs')
 await page.setContent('<div class="price--current">R$ 12,00</div>'+
  '<div data-testid="shipping-price">Custo de envio: <span itemprop="price">R$ 3,49</span></div>'+
  '<div data-role="tax-price">Impostos e taxas: <span itemprop="price">R$ 2,10</span></div>')
 const visible=await page.evaluate(productSnapshot)
 assert.deepEqual(visible.priceCandidates,['R$ 12,00'])
 assert.equal(visible.shippingText,'Custo de envio: R$ 3,49')
 assert.equal(visible.taxText,'Impostos e taxas: R$ 2,10')
 for(const html of ['<del><div data-role="shipping-price">Frete grátis</div></del>','<div data-role="shipping-price" aria-busy="true">Frete grátis</div>','<div data-role="shipping-price"><s>Frete grátis</s></div>']){
  await page.setContent(html)
  assert.equal((await page.evaluate(productSnapshot)).shippingText,null)
 }
})
