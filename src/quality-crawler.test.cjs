'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {read,managedPage}=require('./ali.cjs')
const chrome=process.env.CHROME_PATH
async function fixture(body,fn){
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 try{const page=await browser.newPage();await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html; charset=utf-8',body}):r.abort());await fn(page)}finally{await browser.close()}
}
test('controlled Chromium product rating, orders, seller and exact specifications stay distinct',{skip:!chrome},async()=>{
 await fixture('<h1>Resistor kit</h1><div class="product-price-value">BRL 12.34</div><div class="sku-item--selected">10 pcs</div><div class="product-rating">4.8 stars</div><div data-role="product-review-count">123 reviews</div><div data-role="product-sold">2k+ sold</div><div data-role="product-order-count">600 orders</div><div class="store--rating">4.9 stars</div><div class="store--positive">99% positive feedback</div><div class="product-rating" hidden>5 stars</div><table class="specification"><tr><th>Resistance</th><td>10 kΩ</td></tr></table>',async p=>{
  const d=await read(p,{id:'12345678'});assert.equal(d.priceCents,1234);assert.equal(d.offers[0].quantity,10)
  assert.equal(d.quality.rating,4.8);assert.equal(d.quality.reviewCount,123);assert.equal(d.quality.soldCountLowerBound,2000);assert.equal(d.quality.orderCount,600);assert.equal(d.quality.sellerRating,4.9);assert.equal(d.quality.sellerPositivePercent,99);assert.deepEqual(d.specifications,[{name:'Resistance',value:'10 kΩ'}])
 })
})
test('controlled Chromium listing retains sale price and quality as a lead only',{skip:!chrome},async()=>{
 await fixture('<a href="/item/12345678.html"><img alt="Resistor kit 100 pcs"><span class="multi--price-sale">R$ 4,95</span><span class="multi--rating">4.7</span><span class="multi--sold">1k+ sold</span><span class="store--rating">5</span></a>',async p=>{
  const d=(await read(p,{q:'resistor',group:'Resistores'}))[0];assert.equal(d.priceCents,495);assert.equal(d.quality.rating,4.7);assert.equal(d.quality.soldCountLowerBound,1000);assert.equal(d.quality.sellerRating,null)
 })
})
test('managed initial blank is reused; a nonblank user-opened page is untouched',async()=>{
 const initial={url:()=> 'about:blank',isClosed:()=>false},other={url:()=> 'https://example.com',isClosed:()=>false}
 let n=0;let ctx={pages:()=>[initial],newPage:async()=>{n++;return other}}
 assert.equal(await managedPage(ctx),initial);assert.equal(n,0)
 ctx.pages=()=>[other];assert.equal(await managedPage(ctx),other);assert.equal(n,1)
})
test('destination verification ignores dropdown options; visible selected country summary only',{skip:!chrome},async()=>{
 const {observeMarket}=require('./market-locale.cjs')
 await fixture('<button class="ship-to--menuItem">United States BRL</button><dialog open><div class="ship-to--summary">Brasil</div><select><option>Brazil</option></select></dialog>',async p=>{
  await p.goto('https://pt.aliexpress.com/');assert.equal((await observeMarket(p,'BR')).countryVerified,false);assert.equal((await observeMarket(p,'US')).countryVerified,true)
 })
})
test('visible ship-to class and labeled Brazilian postal controls can verify without hidden data',{skip:!chrome},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 await fixture('<button class="ship-to--menuItem" id="country">Brasil BRL</button><label for="postal">Informe seu CEP</label><input id="postal" placeholder="Digite seu CEP"><button id="apply">Aplicar</button><script>document.querySelector("#apply").onclick=()=>document.querySelector("#country").textContent="Brasil BRL "+document.querySelector("#postal").value</script>',async p=>{
  await p.goto('https://pt.aliexpress.com/');const o=await applyDestination(p,{country:'BR',postalCode:'12345-678'});assert.equal(o.countryVerified,true);assert.equal(o.postal,'applied');assert.equal(o.manualAction,null)
 })
})
test('exact wanted SKU is clicked only within one visible group; price reread after selection',{skip:!chrome},async()=>{
 const {parseTarget}=require('./sku-target.cjs')
 await fixture('<h1>Resistor assortment</h1><div class="price--current" id="price">R$ 9,00</div><div data-role="sku-group"><button data-role="sku-option" aria-selected="true">100K 10pcs</button><button data-role="sku-option" aria-selected="false">10K 10pcs</button></div><button id="cart">Add to cart</button><script>document.querySelectorAll("[data-role=sku-option]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-role=sku-option]").forEach(x=>x.setAttribute("aria-selected","false"));b.setAttribute("aria-selected","true");document.querySelector("#price").textContent="R$ 3,00"});document.querySelector("#cart").onclick=()=>document.body.dataset.cart="true"</script>',async p=>{
  const d=await read(p,{id:'12345678',target:parseTarget('10k ohm metal film resistor axial 1/4W')})
  assert.equal(d.targetEvidence.status,'matched');assert.equal(d.priceCents,300);assert.equal(d.offers[0].quantity,10);assert.equal(d.offers[0].variant,'10K 10pcs');assert.equal(await p.locator('body').getAttribute('data-cart'),null)
 })
})
test('multi-axis or duplicate exact SKU choices are left unresolved without clicking',{skip:!chrome},async()=>{
 const {parseTarget}=require('./sku-target.cjs')
 await fixture('<h1>Capacitor assortment</h1><div class="price--current">R$ 9,00</div><div data-role="sku-group"><button data-role="sku-option">47nF</button><button data-role="sku-option">470nF</button></div><div data-role="sku-group"><button data-role="sku-option">10pcs</button><button data-role="sku-option">20pcs</button></div><script>document.querySelectorAll("button").forEach(b=>b.onclick=()=>document.body.dataset.clicked="yes")</script>',async p=>{
  const d=await read(p,{id:'12345678',target:parseTarget('47nF film capacitor')})
  assert.equal(d.targetEvidence.status,'multi_axis');assert.equal(await p.locator('body').getAttribute('data-clicked'),null)
 })
})
test('unverified destination requests one manual pause and resume re-observes actual visible confirmation',{skip:!chrome},async()=>{
 const {read}=require('./ali.cjs')
 await fixture('<h1>resistor</h1><div class="price--current">R$ 10,00</div><div id="switcher-info">United States BRL</div>',async p=>{
  let attempted=false
  await assert.rejects(read(p,{id:'12345678'},{country:'BR',postalCode:'87654321',onLocale:()=>attempted=true}),e=>e.code==='destination')
  assert(attempted);await p.locator('#switcher-info').evaluate(e=>e.textContent='Brasil BRL 87654-321')
  let result;const d=await read(p,{id:'12345678'},{country:'BR',postalCode:'87654321',localeAttempted:true,resumeVerification:true,onLocale:x=>result=x})
  assert.equal(result,'applied');assert.equal(d.countryVerified,true)
 })
})
test('two matching options in a single SKU axis are ambiguous, with no click',{skip:!chrome},async()=>{
 const {parseTarget}=require('./sku-target.cjs')
 await fixture('<h1>Resistor</h1><div class="price--current">R$ 9,00</div><div data-role="sku-group"><button data-role="sku-option">10K 10pcs</button><button data-role="sku-option">10K 20pcs</button><button data-role="sku-option">100K 10pcs</button></div><script>document.querySelectorAll("button").forEach(b=>b.onclick=()=>document.body.dataset.clicked="yes")</script>',async p=>{
  const d=await read(p,{id:'12345678',target:parseTarget('10k ohm resistor')});assert.equal(d.targetEvidence.status,'no_unique_match');assert.equal(await p.locator('body').getAttribute('data-clicked'),null)
 })
})
