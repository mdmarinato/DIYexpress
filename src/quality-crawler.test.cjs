'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {read,managedPage}=require('./crawler.cjs')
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
 const {read}=require('./crawler.cjs')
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
test('native SKU text wrappers under one unlabelled parent support exact nominal and image evidence',{skip:!chrome},async()=>{
 const {parseTarget}=require('./sku-target.cjs')
 await fixture('<h1>Resistor de filme metálico axial 1% 10K ou 100K, pacote 10pcs</h1><div class="price--current" id="price">R$ 9,00</div><div class="sku-item--title--AbC">Resistência</div><div class="sku-item--values--xyz"><div class="sku-item--text--xyz sku-item--selected--abc"><span title="100K 10pcs">100K 10pcs</span></div><div class="sku-item--text--xyz"><span title="10K 10pcs">10K 10pcs</span><img src="https://ae-pic-a1.aliexpress-media.com/kf/S0123456.jpg"></div></div><button id="cart">Comprar agora</button><script>document.querySelectorAll(".sku-item--text--xyz").forEach(b=>b.onclick=()=>{document.querySelectorAll(".sku-item--text--xyz").forEach(x=>x.classList.remove("sku-item--selected--abc"));b.classList.add("sku-item--selected--abc");document.querySelector("#price").textContent="R$ 3,00"});document.querySelector("#cart").onclick=()=>document.body.dataset.cart="true"</script>',async p=>{
  const d=await read(p,{id:'12345678',target:parseTarget('10k ohm metal film resistor axial 1/4W')})
  assert.equal(d.targetEvidence.status,'matched');assert.equal(d.priceCents,300);assert.equal(d.offers[0].variant,'10K 10pcs');assert.equal(d.offers[0].quantity,10);assert.equal(d.offers[0].selectedVariantImage,'https://ae-pic-a1.aliexpress-media.com/kf/S0123456.jpg');assert.equal(d.extractionEvidence.skuGroups,1);assert.equal(d.extractionEvidence.skuOptions,2);assert.equal(await p.locator('body').getAttribute('data-cart'),null)
 })
})
test('pack-only jack selector needs unambiguous title and chooses unique smallest pack, never a cart action',{skip:!chrome},async()=>{
 const {parseTarget}=require('./sku-target.cjs')
 await fixture('<h1>Jack 6.35mm TS mono fêmea montagem painel terminal solda</h1><div id="price" class="price--current">R$ 70,00</div><div class="sku-item--values--xyz"><div class="sku-item--text--xyz sku-item--selected--abc">100PCS</div><div class="sku-item--text--xyz">10PCS</div></div><button>Comprar</button><script>document.querySelectorAll(".sku-item--text--xyz").forEach(b=>b.onclick=()=>{document.querySelectorAll(".sku-item--text--xyz").forEach(x=>x.classList.remove("sku-item--selected--abc"));b.classList.add("sku-item--selected--abc");document.querySelector("#price").textContent="R$ 9,00"})</script>',async p=>{
 const d=await read(p,{id:'12345678',target:parseTarget('6.35mm mono TS female panel jack solder terminal')})
 assert.equal(d.targetEvidence.status,'matched');assert.equal(d.targetEvidence.selectionBasis,'exact-title-smallest-pack');assert.equal(d.offers[0].quantity,10);assert.equal(d.priceCents,900)
 })
})
test('native sibling groups remain multi-axis; unsupported or ambiguous options are not clicked',{skip:!chrome},async()=>{
 const {parseTarget}=require('./sku-target.cjs')
 await fixture('<h1>Capacitor 47nF</h1><div class="price--current">R$ 9,00</div><div class="sku-item--values--xyz"><div class="sku-item--text--xyz">47nF</div><div class="sku-item--text--xyz">470nF</div></div><div class="sku-item--values--xyz"><div class="sku-item--text--xyz">10pcs</div><div class="sku-item--text--xyz">20pcs</div></div><script>document.querySelectorAll(".sku-item--text--xyz").forEach(b=>b.onclick=()=>document.body.dataset.clicked="yes")</script>',async p=>{
 const d=await read(p,{id:'12345678',target:parseTarget('47nF film capacitor')});assert.equal(d.targetEvidence.status,'multi_axis');assert.equal(await p.locator('body').getAttribute('data-clicked'),null)
 })
})
test('visible native reviewer/shipping/product description/specification and selected image evidence are scoped',{skip:!chrome},async()=>{
 await fixture('<h1>Capacitor de filme</h1><div class="price--current">R$ 4,90</div><div data-role="sku-group"><button data-role="sku-option" aria-selected="true">10 pcs</button></div><div class="quantity--stock--abc">3 packs available</div><div class="reviewer--rating--abc">4,8</div><div class="reviewer--reviews--abc">Avaliações (92)</div><div class="reviewer--sold--abc">200+ vendidos</div><a class="store-info--name--abc">Loja Eletrônica</a><div class="store-info--positive--abc">98% avaliações positivas</div><div class="product-description--content--abc">Capacitor axial 100 nF, 50 V.</div><div class="specification--list--abc"><div class="specification--prop--abc"><span>Tensão nominal</span><span>50 V</span></div></div><div class="recommend--abc"><div class="reviewer--rating--abc">1</div><div class="product-description--content--abc">Unrelated product</div></div>',async p=>{
 const d=await read(p,{id:'12345678'});assert.equal(d.offers[0].stockEvidence.availablePacks,3);assert.equal(d.offers[0].stockEvidence.variant,'10 pcs');assert.equal(d.quality.rating,4.8);assert.equal(d.quality.reviewCount,92);assert.equal(d.quality.soldCountLowerBound,200);assert.equal(d.quality.sellerPositivePercent,98);assert.equal(d.shop,'Loja Eletrônica');assert.equal(d.extractionEvidence.visibleDescription,1);assert.equal(d.description,'Capacitor axial 100 nF, 50 V.');assert.deepEqual(d.specifications,[{name:'Tensão nominal',value:'50 V'}])
 })
})
test('separate image/title anchor and visible localized card metrics are associated only with one listing',{skip:!chrome},async()=>{
 await fixture('<div class="search-card-item--abc"><a href="/item/12345678.html"><img alt="Capacitor radial 47nF 50V"></a><a href="/item/12345678.html">Capacitor radial 47nF 50V</a><span class="multi--price-sale">R$ 4,95</span><span class="multi--star--abc">4,7</span><span class="multi--trade--abc">100+ vendidos</span></div><div class="search-card-item--abc"><a href="/item/12345679.html">Fio isolado para circuito</a><a href="/item/12345680.html">Produto diferente</a><span class="multi--price-sale">R$ 50,00</span></div>',async p=>{
 const d=await read(p,{q:'capacitor',group:'Circuito'}),first=d.find(x=>x.id==='12345678')
 assert.equal(first.priceCents,495);assert.equal(first.quality.rating,4.7);assert.equal(first.quality.soldCountLowerBound,100)
 assert.equal(d.find(x=>x.id==='12345679').priceCents,null)
 })
})
test('three visible result pages are collected, first occurrence deduplicated, and three per page inspected',{skip:!chrome},async()=>{
 const {createCrawler}=require('./crawler.cjs'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'diy-page-test-')),'state.json'),page=await browser.newPage(),pages=[],details=[]
 const cards=[[1,2,3,4,5],[1,6,7,8,9],[6,10,11,12,13],[14,15,16]],card=n=>'<a href="/item/123456'+String(n).padStart(2,'0')+'.html">Capacitor 47nF filme axial '+n+'</a>'
 try{
  await page.route('**/*',r=>{if(!r.request().isNavigationRequest())return r.abort();const u=new URL(r.request().url()),n=Number(u.searchParams.get('page')||1);pages.push(n);return r.fulfill({contentType:'text/html; charset=utf-8',body:cards[n-1].map(card).join('')+'<nav class="pagination"><a href="?page='+(n+1)+'">'+(n+1)+'</a><a rel="next" href="?page='+(n+1)+'">Próxima</a></nav>'})})
  const c=createCrawler({file,render:false,delay:0,reader:async(t,ctx)=>{if(t.id){details.push(t.id);return {name:'Capacitor 47nF',price:'R$ 2,00'}}return read(page,t,{...ctx,country:null})}})
  const s=await c.start({term:'47nF film capacitor axial'})
  assert.deepEqual(pages,[1,2,3]);assert.equal(details.length,9);assert.equal(new Set(details).size,9)
  const rows=c.db.search['47nF film capacitor axial'];assert.equal(rows.length,13)
  for(const i of [1,2,3])assert.equal(details.filter(id=>rows.find(x=>x.id===id).searchPage===i).length,3)
  assert.equal(s.progress.products.total,9)
 }finally{await browser.close();fs.rmSync(path.dirname(file),{recursive:true,force:true})}
})
test('marketplace block on second page preserves first-page cards and stops queue',{skip:!chrome},async()=>{
 const {createCrawler}=require('./crawler.cjs'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'diy-page-block-')),'state.json'),page=await browser.newPage(),pages=[]
 try{
 await page.route('**/*',r=>{if(!r.request().isNavigationRequest())return r.abort();const n=Number(new URL(r.request().url()).searchParams.get('page')||1);pages.push(n);return r.fulfill(n===2?{status:403,body:'Access Denied'}:{contentType:'text/html',body:'<a href="/item/12345678.html">Capacitor 47nF filme axial</a><a rel="next" href="?page=2">Next</a>'})})
 const c=createCrawler({file,render:false,delay:0,reader:(t,ctx)=>read(page,t,{...ctx,country:null})});const s=await c.start({term:'47nF film capacitor axial'})
 assert.deepEqual(pages,[1,2]);assert.equal(s.state,'blocked');assert.equal(c.db.search['47nF film capacitor axial'].length,1)
 }finally{await browser.close();fs.rmSync(path.dirname(file),{recursive:true,force:true})}
})
test('JS-only next navigation main-frame HTTP403 stops even without a standard error heading',{skip:!chrome},async()=>{
 const {createCrawler}=require('./crawler.cjs'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'diy-button-block-')),'state.json'),page=await browser.newPage(),pages=[],products=[]
 try{
 await page.route('**/*',r=>{if(!r.request().isNavigationRequest())return r.abort();const n=Number(new URL(r.request().url()).searchParams.get('page')||1);pages.push(n);return r.fulfill(n===2?{status:403,body:'Request failed (nonstandard heading)'}:{contentType:'text/html',body:'<a href="/item/12345678.html">Capacitor 47nF filme axial</a><nav class="pagination"><button onclick="setTimeout(()=>location.href=\'?page=2\',300)">Next</button></nav>'})})
 const c=createCrawler({file,render:false,delay:0,reader:(t,ctx)=>{if(t.id){products.push(t.id);return {name:'Capacitor',price:'R$ 2,00'}}return read(page,t,{...ctx,country:null})}});const s=await c.start({term:'47nF film capacitor axial'})
 assert.deepEqual(pages,[1,2]);assert.deepEqual(products,[]);assert.equal(s.state,'blocked');assert.equal(c.db.search['47nF film capacitor axial'].length,1)
 }finally{await browser.close();fs.rmSync(path.dirname(file),{recursive:true,force:true})}
})

test('visible unusual-traffic modal on a product stops all further navigation and preserves completed work',{skip:!chrome},async()=>{
 const {createCrawler}=require('./crawler.cjs'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'diy-traffic-block-')),file=path.join(dir,'state.json'),page=await browser.newPage(),visited=[]
 const ids=['87654321','87654322','87654323']
 try{
  await page.route('**/*',r=>{
   if(!r.request().isNavigationRequest())return r.abort()
   const id=new URL(r.request().url()).pathname.match(/\/item\/(\d+)\.html/)?.[1];visited.push(id)
   const modal=id===ids[1]?'<div role="dialog"><p>We have detected unusual traffic from your network, please try again later.</p><button>Close</button></div>':''
   return r.fulfill({contentType:'text/html',body:'<h1>Resistor 10k</h1><div class="product-price-value">R$ 2,00</div>'+modal})
  })
  const c=createCrawler({file,render:false,delay:0,reader:(t,ctx)=>read(page,t,{...ctx,country:null,postalCode:null})})
  const s=await c.start({ids})
  assert.deepEqual(visited,ids.slice(0,2));assert.equal(s.state,'blocked');assert.equal(s.errorCode,'unusual_traffic');assert.equal(s.done,1);assert.equal(s.failed,1);assert.equal(s.metrics.blocked,1);assert.equal(s.metrics.retries,0)
  const persisted=JSON.parse(fs.readFileSync(file,'utf8'))
  assert(persisted.details[ids[0]]);assert(!persisted.details[ids[1]]);assert(!persisted.details[ids[2]])
  assert.equal(persisted.failures['product:'+ids[1]].code,'unusual_traffic')
 }finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
})
test('hidden unusual-traffic message does not block a legitimate visible product',{skip:!chrome},async()=>{
 await fixture('<h1>Resistor 10k</h1><div class="product-price-value">R$ 2,00</div><p hidden>We have detected unusual traffic from your network, please try again later.</p>',async p=>{
  assert.equal((await read(p,{id:'87654321'})).priceCents,200)
 })
})
test('HTTP 429 is a specific terminal rate-limit, not a retryable read failure',{skip:!chrome},async()=>{
 await fixture('<h1>Resistor</h1>',async p=>{
  await p.unroute('**/*')
  await p.route('**/*',r=>r.fulfill({status:429,body:'Please try later'}))
  await assert.rejects(read(p,{id:'87654321'}),e=>e.message==='BLOQUEADO'&&e.code==='rate_limited')
 })
})
test('a visible store-owned iframe traffic notice also stops before product or postal reads',{skip:!chrome},async()=>{
 await fixture('<h1>Resistor 10k</h1><div class="product-price-value">R$ 2,00</div>',async p=>{
  await p.unroute('**/*')
  await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:new URL(r.request().url()).pathname==='/security/notice'?'<p>We have detected unusual traffic from your network, please try again later.</p>':'<h1>Resistor 10k</h1><div class="product-price-value">R$ 2,00</div><iframe src="https://pt.aliexpress.com/security/notice"></iframe>'}))
  await assert.rejects(read(p,{id:'87654321'},{country:'BR',postalCode:'87654321'}),e=>e.code==='unusual_traffic')
 })
})

test('chosen spec and separately explicit pack selectors yield exact combination and observed price', {skip:!chrome},async()=>{
 const {parseTarget}=require('./sku-target.cjs')
 await fixture('<h1>Capacitor film assortment</h1><div data-role="product-current-price" id="price">R$ 9,90</div><div data-role="sku-group"><button data-role="sku-option" aria-selected="true">470nF</button><button data-role="sku-option" aria-selected="false">47nF<img src="https://ae01.alicdn.com/kf/spec.jpg"></button></div><div data-role="sku-group"><button data-role="sku-option" aria-selected="false">10pcs</button><button data-role="sku-option" aria-selected="true">20pcs</button></div><button id="cart">Comprar</button><script>document.querySelectorAll("[data-role=sku-option]").forEach(b=>b.onclick=()=>{b.parentElement.querySelectorAll("button").forEach(x=>x.setAttribute("aria-selected","false"));b.setAttribute("aria-selected","true");const selected=[...document.querySelectorAll("[aria-selected=true]")].map(e=>e.innerText.trim()).join(" / ");document.querySelector("#price").textContent=selected==="47nF / 10pcs"?"R$ 3,90":selected==="47nF / 20pcs"?"R$ 6,90":"R$ 9,90"});document.querySelector("#cart").onclick=()=>document.body.dataset.cart="yes"</script>',async p=>{
  const d=await read(p,{id:'12345678',target:parseTarget('47nF film capacitor')})
  const offer=d.offers[0]
  assert.equal(d.targetEvidence.status,'matched');assert.equal(offer.variant,'47nF / 10pcs');assert.equal(offer.quantity,10);assert.equal(offer.packPriceCents,390);assert.equal(offer.unitPriceCents,39);assert.equal(offer.priceEvidence,'variant');assert.equal(offer.selectedVariantImage,'https://ae01.alicdn.com/kf/spec.jpg');assert.equal(await p.locator('body').getAttribute('data-cart'),null)
 })
})
test('explicit visible product pack label supplies quantity; order quantity and title do not prove pack content',{skip:!chrome},async()=>{
 const html='<h1>Resistor 10K pack of 100</h1><div data-role="product-current-price">R$ 9,90</div><div data-role="sku-group"><button data-role="sku-option" aria-selected="true">10K</button></div><div data-role="pack-quantity">Package quantity: 10 pieces</div><div class="quantity--selector"><input type="number" value="1"></div>'
 await fixture(html,async p=>{const o=(await read(p,{id:'12345678'})).offers[0];assert.equal(o.quantity,10);assert.equal(o.quantitySource,'explicit-product-pack');assert.equal(o.packPriceCents,990)})
 await fixture(html.replace('<div data-role="pack-quantity">Package quantity: 10 pieces</div>',''),async p=>{const o=(await read(p,{id:'12345678'})).offers[0];assert.equal(o.quantity,null);assert.equal(o.packPriceCents,null);assert.equal(o.unitPriceCents,null)})
})
test('late visible unusual-traffic modal after readable price halts before another product is navigated',{skip:!chrome},async()=>{
 const {createCrawler}=require('./crawler.cjs'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'diy-late-block-')),file=path.join(dir,'state.json'),page=await browser.newPage(),visited=[],ids=['87654321','87654322','87654323']
 try{
  await page.route('**/*',r=>{if(!r.request().isNavigationRequest())return r.abort();const id=new URL(r.request().url()).pathname.match(/\/item\/(\d+)\.html/)?.[1];visited.push(id)
   const warn=id===ids[1]?'<script>setTimeout(()=>{const d=document.createElement("div");d.setAttribute("role","dialog");d.textContent="We have detected unusual traffic from your network, please try again later.";document.body.append(d)},1100)</script>':''
   return r.fulfill({contentType:'text/html',body:'<h1>Resistor 10k</h1><div class="product-price-value">R$ 2,00</div>'+warn})})
  const c=createCrawler({file,render:false,delay:0,reader:(t,ctx)=>read(page,t,{...ctx,country:null,postalCode:null})}),s=await c.start({ids})
  assert.deepEqual(visited,ids.slice(0,2));assert.equal(s.state,'blocked');assert.equal(s.errorCode,'unusual_traffic');assert.equal(s.done,1);assert.equal(s.metrics.retries,0);assert.equal(s.metrics.blocked,1)
  const saved=JSON.parse(fs.readFileSync(file,'utf8'));assert(saved.details[ids[0]]);assert(!saved.details[ids[1]]);assert(!saved.details[ids[2]])
 }finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
})
test('fixed compatible listing needs a separately explicit pack field, not just quantity in title',{skip:!chrome},async()=>{
 const {parseTarget}=require('./sku-target.cjs'),target=parseTarget('47nF film capacitor')
 const html='<h1>47nF film capacitor 10pcs</h1><div data-role="product-current-price">R$ 3,90</div>'
 await fixture(html+'<div data-role="pack-quantity">10pcs</div>',async page=>{
  const d=await read(page,{id:'12345678',target}),o=d.offers[0]
  assert.equal(d.targetEvidence.status,'fixed_listing');assert.equal(o.variantEvidence,'fixed');assert.equal(o.quantitySource,'explicit-product-pack');assert.equal(o.quantity,10);assert.equal(o.packPriceCents,390)
 })
 await fixture(html,async page=>{
  const d=await read(page,{id:'12345678',target}),o=d.offers[0]
  assert.equal(d.targetEvidence.status,'not_found');assert.equal(o.priceEvidence,'display');assert.equal(o.packPriceCents,null)
 })
})

test('material axes and shorthand B100K require an exact, stable selection',{skip:!chrome},async()=>{
 const {parseTarget,chooseSku}=require('./sku-target.cjs')
 await fixture('',async p=>{
  const select=async(term,title,groups)=>{
   await p.setContent(groups.map(g=>'<div data-role="sku-group">'+g.map((s,i)=>'<button aria-selected="'+(i===0)+'">'+s+'</button>').join('')+'</div>').join('')+
    '<script>document.querySelectorAll("button").forEach(b=>b.onclick=()=>{document.body.dataset.clicked="yes";for(const x of b.parentElement.children)x.setAttribute("aria-selected",String(b===x))})</script>')
   return chooseSku(p,parseTarget(term),async()=>{},{title})
  }
  const wire='22 AWG insulated solid core hookup wire 1 meter',title='Fio de cobre isolado 28/22 AWG'
  const axes=[['White','Red'],['3 Meters','1 Meter'],['28AWG','22AWG']]
  assert.equal((await select(wire,title,axes)).selectedVariant,'White / 1 Meter / 22AWG')
  for(const groups of [[['Unknown'],...axes.slice(1)],[axes[1],['28AWG','22AWG','22 AWG']],[['50 cm'],axes[2]]]){
   assert.equal((await select(wire,title,groups)).selectedVariant,null)
   assert.equal(await p.locator('body').getAttribute('data-clicked'),null)
  }
  const solder='rosin flux core solder wire 10g'
  assert.equal((await select(solder,'Fio de solda com núcleo de resina',[['10g'],['0.8mm Tin Wire']])).status,'already_selected')
  assert.equal((await select(solder,'Electronics solder wire',[['50g','10g'],['1pc-0.8mm','2pcs-0.8mm']])).selectedVariant,'10g / 1pc-0.8mm')
  assert.equal((await select(solder,'Pasta de solda com fluxo',[['50g','10g']])).selectedVariant,null)
  const pot='linear potentiometer B100K',values=[['50K','100K','1M']]
  assert.equal((await select(pot,'Linear WH148 B10K B100K B1M',values)).selectedVariant,'100K')
  assert.equal((await select(pot,'Linear WH148 A100K B100K',values)).selectedVariant,null)
  assert.equal((await select('10k ohm resistor','Resistors',[Array.from({length:180},(_,i)=>i===179?'10K':(i+50)+'K')])).selectedVariant,'10K')
 })
})

test('pagination refuses visually hidden controls and form-associated native buttons',()=>{
 const vm=require('node:vm'),{nextControl}=require('./crawler.cjs')
 const args={selector:'a[rel="next"],nav a,nav button',pagination:'nav',expected:2}
 function candidate(options={}){
  return {
   isConnected:true,tagName:options.anchor?'A':'BUTTON',className:'',innerText:options.label||'Next',href:options.anchor?'https://pt.aliexpress.com/w/wholesale-resistor.html?page=2':undefined,
   type:options.type||'button',form:options.form?{}:null,disabled:!!options.disabled,
   getClientRects:()=>[{}],checkVisibility:()=>!options.transparent,
   getAttribute:k=>k==='aria-label'?options.aria||null:null,hasAttribute:k=>options.attribute===k,
   querySelectorAll:()=>options.fragment?[{innerText:'Next',getClientRects:()=>[{}],checkVisibility:()=>false,closest:()=>null}]:[],
   closest:s=>s==='nav'?{}:options.hidden&&s.includes('[aria-hidden="true"]')?{}:options.form&&s.includes('form')?{}:null,
   matches:s=>s==='button'?!options.anchor:s==='a[rel="next"]'||s==='a[href]'?!!options.anchor:false,
  }
 }
 function read(...controls){
  return JSON.parse(JSON.stringify(vm.runInNewContext('('+nextControl.toString()+')(args)',{args,document:{querySelectorAll:()=>controls.map(candidate)},getComputedStyle:()=>({visibility:'visible'})},{timeout:1000})))
 }
 for(const flags of [{transparent:true},{anchor:true,transparent:true},{hidden:true},{fragment:true},{form:true},{attribute:'form'},{attribute:'formaction'},{type:'reset'},{disabled:true},{label:'Checkout',aria:'Next'}])assert.equal(read(flags),null,JSON.stringify(flags))
 assert.equal(read({},{}),null)
 assert.equal(read({label:'Next'},{label:'2'}).index,0)
 assert.equal(read({}).button,true)
 assert.equal(read({anchor:true}).href,'https://pt.aliexpress.com/w/wholesale-resistor.html?page=2')
 const original=read({})
 assert.equal(vm.runInNewContext('('+nextControl.toString()+')(args)',{args:{...args,expectedControl:original,asElement:true},document:{querySelectorAll:()=>[candidate({label:'Next page'})]}}),null)
})

test('controlled Chromium pagination rejects transparent, form, reset and contradictory controls',{skip:!chrome},async()=>{
 const {nextControl}=require('./crawler.cjs'),args={selector:'nav button,nav a',pagination:'nav',expected:2}
 await fixture('',async page=>{
  for(const html of [
   '<nav style="opacity:0"><button>Next</button></nav>',
   '<nav><button aria-hidden="true">Next</button></nav>',
   '<nav><button><span style="opacity:0">Next</span></button></nav>',
   '<form><nav><button>Next</button></nav></form>',
   '<form id="other"></form><nav><button form="other">Next</button></nav>',
   '<nav><button formaction="/checkout">Next</button></nav>',
   '<nav><button type="reset">Next</button></nav>',
   '<nav><button aria-label="Next">Checkout</button></nav>'
  ]){
   await page.setContent(html)
   assert.equal(await page.evaluate(nextControl,args),null,html)
  }
  await page.setContent('<nav><button>Next</button><a href="?page=2">2</a></nav>')
  const original=await page.evaluate(nextControl,args)
  assert.equal(original.button,true)
  const handle=await page.evaluateHandle(nextControl,{...args,asElement:true,expectedControl:original})
  assert.equal(await handle.asElement().innerText(),'Next')
  await handle.dispose()
  await page.locator('button').evaluate(e=>e.textContent='Next page')
  assert.equal(await page.evaluate(nextControl,{...args,expectedControl:original}),null)
 })
})

test('a virtualized grid saves the first visible listings as well as the last ones',{skip:!chrome},async()=>{
 await fixture('<div style="min-height:3500px"><a id="row" href="/item/12345678.html">Resistor 10K 100pcs</a></div><script>addEventListener("scroll",()=>{const a=document.querySelector("#row");a.href="/item/12345679.html";a.innerText="Resistor 10K 50pcs"})</script>',async page=>{
  const items=await read(page,{q:'resistor'})
  assert.deepEqual(items.map(x=>x.id),['12345678','12345679'])
 })
})
