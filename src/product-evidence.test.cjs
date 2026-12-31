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
