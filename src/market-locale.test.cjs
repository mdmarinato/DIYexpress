'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process')
const {applyCep}=require('./market-locale.cjs'),{read}=require('./ali.cjs')
const chrome=process.env.CHROME_PATH||'/usr/bin/chromium'
let chromium
try{cp.execFileSync(chrome,['--version'],{stdio:'ignore'});({chromium}=require('playwright-core'))}catch{}
async function fixture(html,fn){
 const browser=await chromium.launch({executablePath:chrome,headless:true,args:process.platform==='linux'?['--no-sandbox']:[]})
 try{
  const page=await browser.newPage()
  await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html; charset=utf-8',body:html}):r.abort())
  await fn(page)
 }finally{await browser.close()}
}
const form='<label for="cep">CEP</label><input id="cep" placeholder="CEP"><button id="confirm">Aplicar</button>'
test('CEP só é declarado aplicado depois de confirmação no controle visível da loja',{skip:!chromium},async()=>{
 await fixture('<div id="switcher-info">Brasil</div>'+form+'<script>document.querySelector("#confirm").onclick=()=>{document.querySelector("#switcher-info").textContent="Entrega: "+document.querySelector("#cep").value}</script>',async p=>{
  await p.goto('https://pt.aliexpress.com/')
  assert.equal(await applyCep(p,'87654-321'),'applied')
 })
})
test('preenchimento e confirmação oculta não comprovam CEP aplicado',{skip:!chromium},async()=>{
 await fixture('<div id="switcher-info" hidden>87654321</div>'+form,async p=>{
  await p.goto('https://pt.aliexpress.com/')
  assert.equal(await applyCep(p,'87654-321'),'not_applied')
 })
})
test('DOM de anúncio controlado coleta apenas imagens CDN, variante, frete e total entregue explícito',{skip:!chromium},async()=>{
 const html='<meta property="og:image" content="https://ae01.alicdn.com/kf/a.jpg?utm_source=fixture"><h1>Kit DIY</h1><div class="price--current">R$ 12,00</div><div class="sku-item--selected" title="5 peças">Kit</div><div class="gallery"><img src="https://ae-pic-a1.aliexpress-media.com/kf/b.jpg" width="60" height="60"><img src="https://example.com/private.png" width="60" height="60"></div><div class="shipping--info">Frete: R$ 2,00</div><div class="total--price">Total com frete e impostos: R$ 15,00</div>'
 await fixture(html,async p=>{
  const data=await read(p,{id:'12345678'})
  assert.equal(data.name,'Kit DIY')
  assert.deepEqual(data.images,['https://ae01.alicdn.com/kf/a.jpg','https://ae-pic-a1.aliexpress-media.com/kf/b.jpg'])
  assert.equal(data.offers[0].quantity,5);assert.equal(data.offers[0].priceCents,1200)
  assert.equal(data.offers[0].shippingCents,200);assert.equal(data.offers[0].totalCents,1500)
 })
})

test('destination accepts selectable country then applies international postal code only to verified country',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 const html='<button id="switcher-info">Brazil BRL</button><dialog open><label for="country">Country</label><select id="country"><option value="BR">Brazil</option><option value="US">United States</option></select><label for="zip">Postal code</label><input id="zip"><button id="apply">Apply</button></dialog><script>document.querySelector("#apply").onclick=()=>{document.querySelector("#switcher-info").textContent=document.querySelector("#country").selectedOptions[0].textContent+" BRL "+document.querySelector("#zip").value}</script>'
 await fixture(html,async p=>{await p.goto('https://pt.aliexpress.com/');const r=await applyDestination(p,{country:'US',postalCode:'90210'});assert.equal(r.countryVerified,true);assert.equal(r.postal,'applied')})
})
test('destination never types a postal code for an unverified country',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 await fixture('<div id="switcher-info">Brasil</div><label for="zip">Postal code</label><input id="zip"><button>Apply</button>',async p=>{await p.goto('https://pt.aliexpress.com/');const r=await applyDestination(p,{country:'CA',postalCode:'H2B 1A0'});assert.equal(r.countryVerified,false);assert.equal(r.postal,'not_applied');assert.equal(await p.locator('#zip').inputValue(),'')})
})
test('DOM com dois valores de vitrine não atribui preço arbitrário; imposto explícito permanece separado',{skip:!chromium},async()=>{
 await fixture('<h1>Kit 5 peças</h1><div class="price--current">R$ 10,00</div><div class="price--current">R$ 20,00</div><div class="tax--info">Impostos: R$ 2,50</div>',async p=>{
  const data=await read(p,{id:'12345678'})
  assert.equal(data.offers[0].priceCents,null);assert.equal(data.offers[0].taxCents,250);assert.equal(data.offers[0].totalCents,null)
 })
})
test('retomada após intervenção mantém o anúncio atual em vez de recarregá-lo',{skip:!chromium},async()=>{
 await fixture('<h1>Componente</h1><div class="price--current">R$ 10,00</div>',async p=>{
  let nav=0;p.on('framenavigated',f=>{if(f===p.mainFrame())nav++})
  await p.goto('https://pt.aliexpress.com/item/12345678.html')
  const out=await read(p,{id:'12345678'},{resumeVerification:true})
  assert.equal(out.priceCents,1000);assert.equal(nav,1)
 })
})
