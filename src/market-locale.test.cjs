'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process')
const {applyCep}=require('./market-locale.cjs'),{read}=require('./crawler.cjs')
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
const cepPanel=(exact=true)=>'<button id="flag">EN/BRL</button><dialog id="panel"><label>CEP <button id="cepmenu" role="combobox" aria-label="CEP">Select CEP</button></label><div id="suggest" hidden><input aria-label="CEP"><div role="listbox"><button type="button" role="option" id="other">87654-320 Other</button>'+(exact?'<button type="button" role="option" id="exact">87654-321 City, State</button>':'')+'</div></div><label for="country">Ship to</label><select id="country"><option value="BR">Brazil</option><option value="US">United States</option></select><label>State <input id="state" readonly></label><label>City <input id="city" readonly></label><label for="currency">Currency</label><select id="currency"><option value="USD">USD (US Dollar)</option><option value="BRL">BRL (Brazilian Real)</option></select><button id="save">Save</button></dialog><script>let chosen="";flag.onclick=()=>panel.showModal();cepmenu.onclick=()=>{suggest.hidden=false};other.onclick=()=>{document.body.dataset.wrong="true";chosen="87654320"};'+(exact?'document.querySelector("#exact").onclick=()=>{chosen="87654321";cepmenu.textContent="87654-321";state.value="State";city.value="City";suggest.hidden=true};':'')+'save.onclick=()=>{document.body.dataset.saved="true";if(chosen){flag.textContent="EN/"+currency.value;let x=document.createElement("div");x.dataset.role="switcher-info";x.textContent=country.selectedOptions[0].textContent+" "+chosen+" "+currency.value;document.body.append(x)}panel.close()}</script>'
test('English header CEP dropdown selects exact suggestion and saves Brazil/BRL once',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 await fixture(cepPanel(true),async p=>{await p.goto('https://pt.aliexpress.com/');const r=await applyDestination(p,{country:'BR',postalCode:'87654-321'});assert.equal(r.countryVerified,true);assert.equal(r.postal,'applied');assert.equal(r.currencyObserved,true);assert.equal(await p.locator('body').getAttribute('data-wrong'),null);assert.equal(await p.locator('body').getAttribute('data-saved'),'true');assert.equal(await p.locator('#currency').inputValue(),'BRL')})
})
test('CEP dropdown with no exact suggestion never selects another or saves guessed state',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 await fixture(cepPanel(false),async p=>{await p.goto('https://pt.aliexpress.com/');const r=await applyDestination(p,{country:'BR',postalCode:'87654-321'});assert.equal(r.postal,'not_applied');assert.equal(await p.locator('body').getAttribute('data-wrong'),null);assert.equal(await p.locator('body').getAttribute('data-saved'),null)})
})
test('explicit saved-panel inspection reads locale controls when flag header does not disclose country or postal',{skip:!chromium},async()=>{
 const {verifyDestination,observeMarket}=require('./market-locale.cjs')
 const html='<button id="flag">EN/BRL</button><dialog id="panel"><button role="combobox" aria-label="CEP">87654-321</button><label for="c">Ship to</label><select id="c"><option>Brazil</option></select><label for="m">Currency</label><select id="m"><option>BRL (Brazilian Real)</option></select></dialog><script>flag.onclick=()=>panel.open?panel.close():panel.showModal()</script>'
 await fixture(html,async p=>{await p.goto('https://pt.aliexpress.com/');const initial=await observeMarket(p,'BR');assert.equal(initial.countryObserved,null);assert.equal(initial.currencyObserved,true);const v=await verifyDestination(p,'BR','87654321');assert.deepEqual(v,{countryObserved:'BR',countryVerified:true,postal:'applied',currencyObserved:true});assert.equal(await p.locator('#panel').isVisible(),false)})
})
test('explicit contradictory visible country cannot be overridden by uninformative flag',{skip:!chromium},async()=>{
 const {verifyDestination}=require('./market-locale.cjs')
 await fixture('<div id="switcher-info">United States BRL</div><button id="flag">EN/BRL</button><script>flag.onclick=()=>document.body.dataset.opened="true"</script>',async p=>{await p.goto('https://pt.aliexpress.com/');const v=await verifyDestination(p,'BR','87654321');assert.equal(v.countryObserved,'US');assert.equal(v.countryVerified,false);assert.equal(v.postal,'not_applied');assert.equal(await p.locator('body').getAttribute('data-opened'),null)})
})
test('market locale does not attempt any destination controls on a 404 path',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 await fixture('<button id="flag">EN/BRL</button><script>flag.onclick=()=>document.body.dataset.opened="true"</script>',async p=>{await p.goto('https://pt.aliexpress.com/s/error/404');await assert.rejects(applyDestination(p,{country:'BR',postalCode:'87654321'}),e=>e.code==='not_found');assert.equal(await p.locator('body').getAttribute('data-opened'),null)})
})
test('roleless bounded locale popover with exact labelled controls works without opening account dialog',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 const html=cepPanel(true).replace('<dialog id="panel">','<div id="panel" hidden>').replace('</dialog>','</div>').replace('panel.showModal()','panel.hidden=false').replace('panel.close()','panel.hidden=true')
 await fixture(html,async p=>{await p.goto('https://pt.aliexpress.com/');const r=await applyDestination(p,{country:'BR',postalCode:'87654-321'});assert.equal(r.countryVerified,true);assert.equal(r.postal,'applied');assert.equal(r.currencyObserved,true)})
})

function flagOnlyPanel(exact){
 return `<header><input placeholder="Search products"><button id="flag"><span class="country-flag"></span></button></header>
 <dialog id="panel"><div><span>Enviar para</span><select id="country"><option>Brazil</option></select></div>
 <div><span>CEP</span><div id="cep" class="select--selector" tabindex="0">Escolher</div>
 <div id="suggestions" class="select--dropdown" hidden><input id="postal"><div class="select--option" id="wrong">87654-320 Example</div>${exact?'<div class="select--option" id="exact">87654-321 Example</div>':''}</div></div>
 <div><span>Moeda</span><select id="currency"><option>R$ BRL</option></select></div><button id="save">Salvar</button></dialog>
 <script>flag.onclick=()=>panel.open?panel.close():panel.showModal();cep.onclick=()=>suggestions.hidden=false;wrong.onclick=()=>document.body.dataset.wrong='yes';if(document.querySelector('#exact'))document.querySelector('#exact').onclick=()=>{cep.textContent='87654-321';suggestions.hidden=true};save.onclick=()=>{document.body.dataset.saved='yes';panel.close()}</script>`
}
test('flag-only Portuguese menu with unlabeled CEP field selects exact suggestion',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 await fixture(flagOnlyPanel(true),async p=>{await p.goto('https://pt.aliexpress.com/');const r=await applyDestination(p,{country:'BR',postalCode:'87654-321'});assert.equal(r.countryVerified,true);assert.equal(r.postal,'applied');assert.equal(r.currencyObserved,true);assert.equal(await p.locator('body').getAttribute('data-wrong'),null);assert.equal(await p.locator('body').getAttribute('data-saved'),'yes');assert.equal(await p.locator('header input').inputValue(),'')})
})
test('flag-only menu without exact CEP does not select wrong item or save',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 await fixture(flagOnlyPanel(false),async p=>{await p.goto('https://pt.aliexpress.com/');const r=await applyDestination(p,{country:'BR',postalCode:'87654-321'});assert.equal(r.postal,'not_applied');assert.equal(await p.locator('body').getAttribute('data-wrong'),null);assert.equal(await p.locator('body').getAttribute('data-saved'),null)})
})

test('roleless destination menu reacquires dynamic country, CEP and BRL controls and scoped portals',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 const html=`<header><input id="shopsearch" placeholder="Buscar produtos"><button id="flag"><span class="country-flag"></span></button></header>
 <div id="panel" hidden><div><span>Enviar para</span><div id="country" class="select--selector"><span class="select--selected">United States</span></div></div>
 <div id="postalgroup"><span>CEP</span><div id="cep" class="select--selector">Choose CEP</div></div>
 <div id="currencygroup"><span>Moeda</span><div id="currency" class="select--selector">USD</div></div><button id="save">Salvar</button></div>
 <div id="countrydropdown" class="select--dropdown" hidden><div id="br" class="select--option"><span class="select--item">Brasil</span></div><div class="select--option">Canada</div></div>
 <div id="postaldropdown" class="select--dropdown" hidden><input id="entry" type="tel" placeholder="Buscar"><div id="results"></div></div>
 <div id="moneydropdown" class="select--dropdown" hidden><div id="brl" class="select--option">R$ BRL</div></div>
 <script>
 flag.onclick=()=>panel.hidden=!panel.hidden;
 country.onclick=()=>countrydropdown.hidden=false;
 br.onclick=()=>{countrydropdown.hidden=true;setTimeout(()=>{country.innerHTML='<span class="select--selected">Brasil</span>';postalgroup.innerHTML='<span>CEP</span><button id="cep" role="combobox" aria-label="CEP">Selecionar</button>';document.querySelector('#cep').onclick=()=>postaldropdown.hidden=false;currencygroup.innerHTML='<span>Moeda</span><button id="currency" role="combobox" aria-label="Moeda">USD</button>';document.querySelector('#currency').onclick=()=>moneydropdown.hidden=false;},250)};
 entry.oninput=()=>setTimeout(()=>{results.innerHTML='<div id="wrong" class="select--option">87654-320 Nearby</div><div id="postalmatch" class="select--option"><span class="select--item">CEP: 87654-321 Exact street</span></div>';wrong.onclick=()=>document.body.dataset.wrong='yes';postalmatch.onclick=()=>{postaldropdown.hidden=true;document.querySelector('#cep').textContent='87654-321'}},2400);
 brl.onclick=()=>{moneydropdown.hidden=true;setTimeout(()=>document.querySelector('#currency').textContent='R$ BRL',220)};
 save.onclick=()=>{document.body.dataset.saved='yes';panel.hidden=true}
 </script>`
 await fixture(html,async p=>{await p.goto('https://pt.aliexpress.com/');const r=await applyDestination(p,{country:'BR',postalCode:'87654-321'});assert.equal(r.countryVerified,true);assert.equal(r.postal,'applied');assert.equal(r.currencyObserved,true);assert.equal(await p.locator('body').getAttribute('data-saved'),'yes');assert.equal(await p.locator('body').getAttribute('data-wrong'),null);assert.equal(await p.locator('#shopsearch').inputValue(),'');assert.doesNotMatch(JSON.stringify(r.diagnostic),/87654/)})
})

test('visible store-created srcdoc and blank rate limit frames block; hidden notices do not',{skip:!chromium},async()=>{
 const {trafficBlocked}=require('./market-locale.cjs')
 await fixture('<iframe id="hidden" hidden srcdoc="<p>We have detected unusual traffic from your network, please try again later.</p>"></iframe><iframe id="local"></iframe>',async p=>{
  await p.goto('https://pt.aliexpress.com/item/12345678.html');assert.equal(await trafficBlocked(p),false)
  await p.locator('#local').evaluate(e=>e.contentDocument.body.innerHTML='<p>We have detected unusual traffic from your network, please try again later.</p>');assert.equal(await trafficBlocked(p),true)
  await p.locator('#local').evaluate(e=>e.hidden=true);assert.equal(await trafficBlocked(p),false)
  await p.locator('#hidden').evaluate(e=>e.hidden=false);assert.equal(await trafficBlocked(p),true)
 })
})

test('saved locale readback accepts explicit country ISO code and readonly direct CEP field',{skip:!chromium},async()=>{
 const {verifyDestination}=require('./market-locale.cjs')
 const html='<header><button id="flag"><span class="country-flag"></span></button></header><dialog id="panel"><label for="country">Enviar para</label><select id="country"><option>BR</option></select><label for="postal">CEP</label><input id="postal" value="87654-321" readonly><label for="currency">Moeda</label><select id="currency"><option>R$ BRL</option></select><button>Salvar</button></dialog><script>flag.onclick=()=>panel.open?panel.close():panel.showModal()</script>'
 await fixture(html,async p=>{await p.goto('https://pt.aliexpress.com/');assert.deepEqual(await verifyDestination(p,'BR','87654-321'),{countryVerified:true,countryObserved:'BR',postal:'applied',currencyObserved:true});assert.equal(await p.locator('#panel').isVisible(),false)})
})
test('a stale currency action that changes the selected country must not save',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 const html=cepPanel(true).replace('save.onclick=','currency.onchange=()=>{country.value="US"};save.onclick=')
 await fixture(html,async p=>{await p.goto('https://pt.aliexpress.com/');const r=await applyDestination(p,{country:'BR',postalCode:'87654-321'});assert.equal(r.countryVerified,false);assert.equal(r.postal,'not_applied');assert.equal(await p.locator('body').getAttribute('data-saved'),null)})
})

test('CEP dropdown that loads suggestions from keyboard input gets one exact postal entry',{skip:!chromium},async()=>{
 const {applyDestination}=require('./market-locale.cjs')
 const html=flagOnlyPanel(true).replace('id="exact"','id="exact" hidden').replace('cep.onclick=()=>suggestions.hidden=false;','cep.onclick=()=>suggestions.hidden=false;postal.onkeyup=()=>{if(postal.value==="87654321")document.querySelector("#exact").hidden=false};')
 await fixture(html,async p=>{await p.goto('https://pt.aliexpress.com/');const r=await applyDestination(p,{country:'BR',postalCode:'87654-321'});assert.equal(r.postal,'applied');assert.equal(r.countryVerified,true);assert.equal(r.currencyObserved,true);assert.equal(await p.locator('body').getAttribute('data-wrong'),null)})
})

test('unrelated external iframe text is not accepted as a store traffic notice',{skip:!chromium},async()=>{
 const {trafficBlocked}=require('./market-locale.cjs')
 await fixture('<div id="slot"></div>',async p=>{
  await p.route('https://example.test/**',r=>r.fulfill({contentType:'text/html',body:'<p>We have detected unusual traffic from your network, please try again later.</p>'}))
  await p.goto('https://pt.aliexpress.com/item/12345678.html')
  await p.locator('#slot').evaluate(e=>{const f=document.createElement('iframe');f.src='https://example.test/';e.append(f)})
  await p.frameLocator('iframe').getByText('We have detected unusual traffic',{exact:false}).waitFor()
  assert.equal(await trafficBlocked(p),false)
 })
})

// Synthetic browser boundary: execute the actual serializable summary reader
// without accessing a real marketplace, address, or account.
function syntheticSummary(rows){
 const vm=require('node:vm')
 function element(text,flags={}){
  return {innerText:text,getClientRects:()=>[{}],checkVisibility:()=>!flags.transparent,
   closest:s=>flags.hidden&&s.includes('[aria-hidden="true"]')?{}:null,querySelector:()=>null,
   getAttribute:()=>null,querySelectorAll:s=>s==='*'&&flags.fragment?[element(text,{transparent:true})]:[]}
 }
 const none={count:async()=>0}
 return {getByRole:()=>none,getByText:()=>none,locator:selector=>selector.includes('#switcher-info:visible')?
  {evaluateAll:async fn=>vm.runInNewContext('('+fn.toString()+')(elements)',{elements:rows.map(([text,flags])=>element(text,flags)),getComputedStyle:()=>({visibility:'visible'})},{timeout:1000})}:none}
}
test('visible delivery summary cannot be established by transparent or hidden textual evidence',async()=>{
 const {observeMarket}=require('./market-locale.cjs')
 for(const flags of [{transparent:true},{hidden:true},{fragment:true}]){
  const result=await observeMarket(syntheticSummary([['Brazil BRL 87654-321',flags]]),'BR','87654321')
  assert.equal(result.countryVerified,false,JSON.stringify(flags))
  assert.equal(result.currencyObserved,false)
  assert.equal(result.postal,'not_applied')
 }
 const visible=await observeMarket(syntheticSummary([['Brazil BRL 87654-321',{}]]),'BR','87654321')
 assert.equal(visible.countryVerified,true)
 assert.equal(visible.currencyObserved,true)
 assert.equal(visible.postal,'applied')
})
test('conflicting displayed country, postal or currency cannot inherit prior confirmation',async()=>{
 const {observeMarket,observePostal}=require('./market-locale.cjs'),{mergeMarketEvidence}=require('./crawler.cjs')
 const twoCountries=syntheticSummary([['Brazil BRL 87654-321',{}],['United States BRL 87654-321',{}]])
 const observed=await observeMarket(twoCountries,'BR','87654321')
 assert.equal(observed.countryConflict,true)
 assert.equal(mergeMarketEvidence(observed,{countryObserved:'BR',countryVerified:true,currencyObserved:true},'BR').countryVerified,false)
 const twoCodes=syntheticSummary([['Brazil BRL 87654-321',{}],['87654-320',{}]])
 assert.equal(await observePostal(twoCodes,'BR','87654321',{headerOnly:true}),'not_applied')
 const twoCurrencies=await observeMarket(syntheticSummary([['Brazil BRL USD 87654-321',{}]]),'BR','87654321')
 assert.equal(twoCurrencies.currencyConflict,true)
 assert.equal(mergeMarketEvidence(twoCurrencies,{currencyObserved:true},'BR').currencyObserved,false)
})

test('controlled Chromium delivery summary rejects hidden text and explicit conflicting locales',{skip:!chromium},async()=>{
 const {observeMarket,observePostal,verifyDestination}=require('./market-locale.cjs')
 await fixture('',async page=>{
  await page.goto('https://pt.aliexpress.com/')
  for(const html of [
   '<div style="opacity:0"><div id="switcher-info">Brazil BRL 87654-321</div></div>',
   '<div id="switcher-info"><span style="opacity:0">Brazil BRL 87654-321</span></div>',
   '<div id="switcher-info" aria-hidden="true">Brazil BRL 87654-321</div>'
  ]){
   await page.setContent(html)
   const r=await observeMarket(page,'BR','87654321')
   assert.equal(r.countryVerified,false);assert.equal(r.currencyObserved,false);assert.equal(r.postal,'not_applied')
  }
  await page.setContent('<div data-role="switcher-info">Brazil BRL 87654-321</div><div data-role="switcher-info">United States BRL 87654-321</div><button onclick="window.opened=true">EN/BRL</button>')
  const conflict=await verifyDestination(page,'BR','87654321')
  assert.equal(conflict.countryConflict,true);assert.equal(conflict.countryVerified,false)
  assert.equal(await page.evaluate(()=>window.opened===true),false)
  await page.setContent('<div id="switcher-info">Brazil BRL 87654-321</div><div data-role="switcher-info">87654-320</div>')
  assert.equal(await observePostal(page,'BR','87654321',{headerOnly:true}),'not_applied')
  await page.setContent('<div id="switcher-info">Brazil BRL 87654-321</div>')
  assert.equal((await observeMarket(page,'BR','87654321')).postal,'applied')
 })
})

test('locale action control and selected-label evidence require actual rendered controls',async()=>{
 const vm=require('node:vm'),{uniqueVisible,selectedLabel,exactOptions}=require('./market-locale.cjs')
 function control(text,flags={}){
  const element={
   tagName:flags.select?'SELECT':'BUTTON',innerText:text,value:flags.value,
   selectedOptions:flags.select?[{textContent:text,disabled:!!flags.disabledOption,hidden:!!flags.hiddenOption,closest:()=>null}]:[],
   getClientRects:()=>[{}],checkVisibility:()=>!flags.transparent,closest:s=>flags.hidden&&s.includes('[aria-hidden="true"]')?{}:null,
   querySelectorAll:s=>s==='*'&&flags.fragment?[{innerText:text,textContent:text,checkVisibility:()=>false,getClientRects:()=>[{}],closest:()=>null}]:[],
   getAttribute:()=>null
  }
  return {isVisible:async()=>true,isEnabled:async()=>true,innerText:async()=>text,
   evaluate:async fn=>vm.runInNewContext('('+fn.toString()+')(element)',{element,getComputedStyle:()=>({visibility:'visible'})},{timeout:1000})}
 }
 const fixture=(...controls)=>({count:async()=>controls.length,nth:i=>controls[i],evaluateAll:async(fn,hits)=>fn(controls.map(()=>({contains:()=>false})),hits),locator(){return this}})
 const hidden=control('Brasil',{transparent:true})
 assert.equal(await uniqueVisible(fixture(hidden)),null)
 assert.equal(await uniqueVisible(fixture(control('Save',{fragment:true}))),null)
 assert.equal(await selectedLabel(hidden),'')
 assert.equal(await selectedLabel(control('BRL',{hidden:true})), '')
 assert.equal(await selectedLabel(control('BRL',{fragment:true})), '')
 assert.equal(await selectedLabel(control('BRL',{select:true,hiddenOption:true})), '')
 assert.equal(await selectedLabel(control('BRL',{select:true,disabledOption:true})), '')
 const good=control('Brasil')
 assert.equal(await uniqueVisible(fixture(hidden,good)),good)
 assert.equal(await selectedLabel(good),'Brasil')
 assert.equal(await selectedLabel(control('BRL',{select:true})),'BRL')
 const exact=control('87654-321 Example')
 assert.equal((await exactOptions(fixture(control('87654-321 Example',{transparent:true})),null,s=>s.startsWith('87654-321'))).option,null)
 assert.equal((await exactOptions(fixture(control('87654-321 Example',{fragment:true})),null,s=>s.startsWith('87654-321'))).option,null)
 assert.equal((await exactOptions(fixture(exact),null,s=>s.startsWith('87654-321'))).option,exact)
})

test('controlled Chromium locale actions refuse hidden exact options and selected labels',{skip:!chromium},async()=>{
 const {uniqueVisible,selectedLabel,exactOptions}=require('./market-locale.cjs')
 await fixture('',async page=>{
  await page.goto('https://pt.aliexpress.com/')
  await page.setContent('<button id="hidden" style="opacity:0">Save</button><button id="fragment"><span style="opacity:0">Save</span></button><button id="good">Save</button><select id="select"><option hidden selected>BRL</option></select><div role="listbox"><button role="option" style="opacity:0">87654-321 Example</button><button role="option" id="hiddenfragment"><span style="opacity:0">87654-321 Example</span></button><button role="option" id="other">87654-320 Nearby</button></div>')
  assert.equal(await (await uniqueVisible(page.locator('#hidden,#fragment,#good'))).getAttribute('id'),'good')
  assert.equal(await selectedLabel(page.locator('#hidden')),'')
  assert.equal(await selectedLabel(page.locator('#fragment')),'')
  assert.equal(await selectedLabel(page.locator('#select')),'')
  const match=t=>t.startsWith('87654-321')
  assert.equal((await exactOptions(page,page.locator('[role="listbox"]'),match)).option,null)
  await page.locator('#hiddenfragment span').evaluate(e=>e.style.opacity='1')
  assert.equal(await (await exactOptions(page,page.locator('[role="listbox"]'),match)).option.getAttribute('id'),'hiddenfragment')
 })
})

test('explicit ISO currency changes beyond the old short list invalidate prior BRL evidence',async()=>{
 const {observeMarket,currencyMatches}=require('./market-locale.cjs'),{mergeMarketEvidence}=require('./crawler.cjs')
 for(const currency of ['CHF','SEK','AED','NZD','KRW','ZAR','EN/chf','€','£','US$']){
  const result=await observeMarket(syntheticSummary([['Brazil '+currency+' 87654-321',{}]]),'BR','87654321')
  assert.equal(result.currencyConflict,true,currency)
  assert.equal(mergeMarketEvidence(result,{currencyObserved:true},'BR').currencyObserved,false,currency)
 }
 for(const label of ['BRL CHF','BRL (Swiss Franc CHF)','BRL chf','BRL €','R$ BRL USD'])assert.equal(currencyMatches(label),false,label)
 for(const label of ['BRL','R$','R$ BRL','BRL (Brazilian Real)','Real brasileiro (BRL)'])assert.equal(currencyMatches(label),true,label)
 const valid=await observeMarket(syntheticSummary([['Brazil BRL all deliveries 87654-321',{}]]),'BR','87654321')
 assert.equal(valid.currencyObserved,true)
 assert.notEqual(valid.currencyConflict,true,'ordinary lowercase words must not masquerade as an ISO code')
})
test('controlled Chromium contradictory currency selection cannot save destination',{skip:!chromium},async()=>{
 const {applyDestination,observeMarket}=require('./market-locale.cjs')
 const html='<div id="switcher-info">Brazil CHF</div><dialog open><label for="country">Country</label><select id="country"><option value="BR">Brazil</option></select><label for="currency">Currency</label><select id="currency"><option value="CHF">CHF</option><option value="BRL">BRL (CHF)</option></select><button onclick="window.saved=true">Save</button></dialog>'
 await fixture(html,async page=>{
  await page.goto('https://pt.aliexpress.com/')
  assert.equal((await observeMarket(page,'BR')).currencyConflict,true)
  const outcome=await applyDestination(page,{country:'BR'})
  assert.equal(outcome.currencyObserved,false)
  assert.equal(await page.locator('#currency').inputValue(),'CHF')
  assert.equal(await page.evaluate(()=>window.saved===true),false)
 })
})
