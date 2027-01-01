'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {createCrawler,read}=require('./crawler.cjs')
const chrome=process.env.CHROME_PATH
const postalCode='87654321'
const product='<h1>Resistor 10k 10 pcs</h1><div class="price--current">R$ 12,00</div><div class="sku-item--selected">10 pcs</div><div class="shipping--info">Frete: R$ 2,00</div><div class="tax--info">Impostos: R$ 1,00</div><div class="total--price">Total com frete e impostos: R$ 15,00</div>'

async function fixture(t){
 const {chromium}=require('playwright-core')
 const browser=await chromium.launch({executablePath:chrome,args:process.platform==='linux'?['--no-sandbox']:[]})
 t.after(()=>browser.close())
 return browser.newPage()
}

test('manual destination after CAPTCHA releases the first of seven queries once, even when the saved CEP is hidden',{skip:!chrome,timeout:120000},async t=>{
 const page=await fixture(t)
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'diy-resume-')),'progress.json')
 t.after(()=>fs.rmSync(path.dirname(file),{recursive:true,force:true}))
 let queries=0
 await page.route('**/*',r=>{
  if(!r.request().isNavigationRequest())return r.abort()
  const detail=r.request().url().includes('/item/')
  const challenge=!detail&&++queries===1?'<div id="nocaptcha">Deslize para verificar</div>':''
  const body=challenge+'<button id="switcher-info" onclick="document.body.dataset.opened=1">Enviar para Brasil BRL</button>'+
    (detail?product:'<a href="/item/12345678.html">Resistor 10k 10 pcs</a>')
  return r.fulfill({contentType:'text/html; charset=utf-8',body})
 })
 const attention=new Map()
 let interaction=Promise.resolve(),panelOpened=false
 const crawler=createCrawler({file,delay:0,render:false,browserLauncher:async()=>({
  context:page.context(),isConnected:()=>true,close:async()=>{}
 }),onStatus:s=>{
  if(!s.attention||attention.has(s.attention.id))return
  attention.set(s.attention.id,[s.attention.kind,s.done,s.total])
  interaction=interaction.then(async()=>{
   if(attention.size>2){crawler.cancel();return}
   if(s.attention.kind==='captcha')await page.locator('#nocaptcha').evaluate(e=>e.remove())
   else await page.locator('#switcher-info').evaluate(e=>{
    // Save completed. The public header omits the CEP and re-renders late.
    e.outerHTML='<button id="destination" onclick="document.body.dataset.opened=1">PT/BRL</button>'
    setTimeout(()=>document.querySelector('#destination').textContent='Enviar para Brasil BRL',350)
   })
   crawler.resume()
  }).catch(e=>{crawler.cancel();throw e})
 }})
 await page.exposeFunction('opened',()=>{panelOpened=true})
 await page.addInitScript(()=>document.addEventListener('click',()=>window.opened()))
 const result=await crawler.start({country:'BR',postalCode,terms:Array.from({length:7},(_,i)=>'resistor '+(i+1))})
 await interaction
 assert.deepEqual([...attention.values()],[['captcha',0,7],['destination',0,7]])
 assert.equal(result.state,'complete')
 assert.equal(result.progress.queries.completed,7)
 assert.equal(result.failed,0)
 assert.equal(queries,7)
 assert.equal(panelOpened,false)
 assert.equal(result.locale.destinationVerified,false)
 assert.equal(result.locale.postal,'not_applied')
 assert.equal(result.locale.manualAction,null)
 const offer=crawler.db.details['12345678'].offers[0]
 assert.equal(offer.priceCents,1200)
 assert.equal(offer.countryVerified,false)
 for(const key of ['shippingCents','taxCents','totalCents'])assert.equal(offer[key],null)
 assert.doesNotMatch(JSON.stringify(result)+fs.readFileSync(file,'utf8'),/87654-?321/)
})

test('manual resume waits for a localized, re-rendered summary and ignores unsaved options',{skip:!chrome},async t=>{
 const page=await fixture(t)
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:product+
   '<dialog open><span class="ship-to--summary">Brasil BRL 87654-321</span></dialog><header><button id="old">Enviar a Estados Unidos USD</button></header>'}))
 await page.goto('https://pt.aliexpress.com/item/12345678.html')
 await page.evaluate(()=>{setTimeout(()=>document.querySelector('header').innerHTML='<button aria-label="Enviar a Brasil · Código postal 87654-321 · BRL">ES/BRL</button>',650)})
 let matched
 const data=await read(page,{id:'12345678'},{country:'BR',postalCode,resumeVerification:true,localeAttempted:true,onLocale:value=>{matched=value}})
 assert.equal(matched,'applied')
 assert.equal(data.countryVerified,true)
 assert.equal(data.offers[0].shippingCents,200)
 assert.equal(data.offers[0].totalCents,1500)
})

test('a late conflicting CEP invalidates delivery amounts from a previous header',{skip:!chrome},async t=>{
 const page=await fixture(t)
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:product+
  '<div id="switcher-info">Brasil BRL 87654-321</div><script>setTimeout(()=>document.querySelector("#switcher-info").textContent="Brasil BRL 87654-320",300)</script>'}))
 let verified
 const data=await read(page,{id:'12345678'},{country:'BR',postalCode,localeAttempted:true,
  priorLocale:{countryVerified:true,destinationVerified:true,currencyObserved:true,postal:'applied'},
  onMarket:v=>{verified=v.destinationVerified}})
 assert.equal(verified,false)
 assert.equal(data.countryVerified,false)
 assert.equal(data.offers[0].totalCents,null)
})

test('resuming during the manual CAPTCHA redirect waits for the saved destination without navigating twice',{skip:!chrome},async t=>{
 const page=await fixture(t)
 let visits=0
 await page.route('**/*',r=>{
  visits++
  return r.fulfill({contentType:'text/html; charset=utf-8',body:product+
   '<div id="nocaptcha">Slide to verify</div><div id="switcher-info">Brasil BRL</div>'})
 })
 const target={id:'12345678'}
 await assert.rejects(read(page,target,{country:'BR',postalCode}),{code:'captcha'})
 // The operator already finished. The store dismisses the modal asynchronously.
 await page.evaluate(()=>{setTimeout(()=>{
  document.querySelector('#nocaptcha').remove()
  document.querySelector('#switcher-info').textContent='Brasil BRL 87654-321'
 },800)})
 const result=await read(page,target,{country:'BR',postalCode,resumeVerification:true})
 assert.equal(result.countryVerified,true)
 assert.equal(result.offers[0].totalCents,1500)
 assert.equal(visits,1)
})

test('a refusal during a manual redirect stops the read on the same page',{skip:!chrome},async t=>{
 const page=await fixture(t)
 let visits=0
 await page.route('**/*',r=>{
  visits++
  return r.fulfill({contentType:'text/html',body:'<div id="nocaptcha">Slide to verify</div>'})
 })
 await page.goto('https://pt.aliexpress.com/item/12345678.html')
 await page.evaluate(()=>{setTimeout(()=>{document.body.innerHTML='<h1>Access Denied</h1>'},700)})
 await assert.rejects(read(page,{id:'12345678'},{resumeVerification:true}),{code:'blocked'})
 assert.equal(visits,1)
})

function flagSearch(duplicate=false){
 return `<header><input type="search" id="productSearch"><button id="countryFlag" aria-label="Selecionar país"><span class="country-flag"></span></button></header>
 <dialog id="ship"><label>Enviar para <select><option>Brasil</option></select></label>
 <button type="button" id="findZip" aria-controls="zipPopup"><svg data-icon="search"></svg><span>Buscar por CEP</span></button>
 <div id="zipPopup" hidden><input type="search"><ul role="listbox"></ul></div>
 <label>Moeda <select><option>BRL</option></select></label><button id="applyZip">Salvar</button></dialog>
 <script>
 countryFlag.onclick=()=>ship.showModal()
 findZip.onclick=()=>{zipPopup.hidden=false}
 const input=zipPopup.querySelector('input')
 input.onkeyup=()=>{
  if(input.value.length!==8)return
  setTimeout(()=>{
   zipPopup.querySelector('ul').innerHTML='<li>87654-320</li><li>87654-321 Exemplo</li>${duplicate?'<li>87654-321 Outro</li>':''}'
   for(const li of zipPopup.querySelectorAll('li'))li.onclick=()=>{document.body.dataset.selected=li.innerText;findZip.textContent=li.innerText;zipPopup.hidden=true}
  },360)
 }
 applyZip.onclick=()=>{
  document.body.dataset.saved=(Number(document.body.dataset.saved||0)+1).toString()
  ship.close()
  countryFlag.textContent="Enviar para Brasil BRL "+findZip.textContent
 }
 </script>`
}

test('first resume after a challenge opens only the destination flag and its scoped postal search',{skip:!chrome},async t=>{
 const page=await fixture(t)
 const target={id:'12345678'}
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:product+
   '<div id="nocaptcha">Slide to verify</div>'+flagSearch()}))
 await assert.rejects(read(page,target,{country:'BR',postalCode}),{code:'captcha'})
 assert.equal(await page.locator('#ship').isVisible(),false)
 await page.locator('#nocaptcha').evaluate(e=>e.remove())
 let trace
 const data=await read(page,target,{country:'BR',postalCode,resumeVerification:true,onLocale:(_p,_m,d)=>{trace=d}})
 assert.equal(trace.afterChallenge,true)
 assert.equal(trace.postalSuggestion,'unique')
 assert.equal(await page.inputValue('#productSearch'),'')
 assert.equal(await page.getAttribute('body','data-saved'),'1')
 assert.equal(await page.getAttribute('body','data-selected'),'87654-321 Exemplo')
 assert.equal(data.countryVerified,true)
 assert.equal(data.offers[0].shippingCents,200)
 assert.equal(data.offers[0].taxCents,100)
 assert.doesNotMatch(JSON.stringify(trace),/87654/)
})

test('duplicate postal suggestions never authorize a guessed region or a save',{skip:!chrome},async t=>{
 const page=await fixture(t)
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:flagSearch(true)}))
 await page.goto('https://pt.aliexpress.com/')
 const result=await require('./market-locale.cjs').applyDestination(page,{country:'BR',postalCode})
 assert.equal(result.diagnostic.postalSuggestion,'ambiguous')
 assert.equal(result.postal,'not_applied')
 assert.equal(await page.getAttribute('body','data-saved'),null)
 assert.equal(await page.getAttribute('body','data-selected'),null)
 assert.equal(await page.inputValue('#productSearch'),'')
})

test('localized visible freight and taxes are itemized only for the requested saved destination',{skip:!chrome},async t=>{
 const page=await fixture(t)
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:
  '<div id="switcher-info">Brasil BRL 87654-321</div><h1>Resistor 10k</h1><div class="price--current">R$ 12,00</div><div class="sku-item--selected">10 pcs</div>'+
  '<div data-testid="shipping-fee">Custo de envio: BRL 3,49</div><div data-role="tax-amount">Impostos de importação: R$ 2,05</div>'}))
 const result=await read(page,{id:'12345678'},{country:'BR',postalCode})
 assert.equal(result.offers[0].shippingCents,349)
 assert.equal(result.offers[0].taxCents,205)
 assert.equal(result.offers[0].totalCents,null)
})

test('an unlabeled magnifier reveals its only search field below, without aria-controls',{skip:!chrome},async t=>{
 const page=await fixture(t)
 const body=flagSearch().replace(' aria-controls="zipPopup"','').replace('Buscar por CEP','')
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body}))
 await page.goto('https://pt.aliexpress.com/')
 const result=await require('./market-locale.cjs').applyDestination(page,{country:'BR',postalCode})
 assert.equal(result.diagnostic.postalInputFound,true)
 assert.equal(result.postal,'applied')
 assert.equal(await page.getAttribute('body','data-saved'),'1')
 assert.equal(await page.inputValue('#productSearch'),'')
})

test('a single suggested range containing two different CEPs is not an exact match',{skip:!chrome},async t=>{
 const page=await fixture(t)
 const body=flagSearch().replace('87654-321 Exemplo','87654-321 – 87654-329')
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body}))
 await page.goto('https://pt.aliexpress.com/')
 const result=await require('./market-locale.cjs').applyDestination(page,{country:'BR',postalCode})
 assert.equal(await page.getAttribute('body','data-selected'),null)
 assert.equal(await page.getAttribute('body','data-saved'),null)
 assert.equal(result.postal,'not_applied')
})

test('saved CEP visible only inside a closed flag panel survives both kinds of manual resume without editing',{skip:!chrome},async t=>{
 const page=await fixture(t)
 const body=product+'<header><button id="flag"><span class="country-flag"></span></button></header>'+
  '<dialog id="panel"><label>Enviar para <select><option>BR</option></select></label>'+
  '<label>CEP <input value="87654-321" readonly></label><label>Moeda <select><option>BRL</option></select></label>'+
  '<button onclick="document.body.dataset.saved=1">Salvar</button></dialog>'+
  '<script>flag.onclick=()=>panel.showModal()</script>'
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body}))
 for(const localeAttempted of [true,false]){
  await page.goto('https://pt.aliexpress.com/item/12345678.html')
  let trace
  const detail=await read(page,{id:'12345678'},{country:'BR',postalCode,resumeVerification:true,localeAttempted,onLocale:(_p,_m,d)=>{trace=d}})
  assert.equal(detail.countryVerified,true)
  assert.equal(detail.offers[0].shippingCents,200)
  assert.equal(trace.savedPanelVerified,true)
  assert.equal(await page.locator('#panel').isVisible(),false)
  assert.equal(await page.getAttribute('body','data-saved'),null)
  assert.doesNotMatch(JSON.stringify(trace),/87654/)
 }
})

test('localized city or CEP picker handles an inline search below the magnifier and a city-first result',{skip:!chrome},async t=>{
 const page=await fixture(t)
 const body=flagSearch().replace(' aria-controls="zipPopup"','').replace('Buscar por CEP','Cidade ou CEP')
  .replace('data-icon="search"','class="icon-search"').replace('<input type="search"><ul','<input type="text" placeholder="Pesquisar"><ul')
  .replace('87654-321 Exemplo','Exemplo — CEP: 87654-321')
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body}))
 await page.goto('https://pt.aliexpress.com/')
 const result=await require('./market-locale.cjs').applyDestination(page,{country:'BR',postalCode})
 assert.equal(result.diagnostic.postalInputFound,true)
 assert.equal(result.postal,'applied')
 assert.equal(await page.getAttribute('body','data-saved'),'1')
 assert.equal(await page.inputValue('#productSearch'),'')
})

test('an exact postal suggestion is not selected while the store still marks the list as loading',{skip:!chrome},async t=>{
 const page=await fixture(t)
 const body=flagSearch().replace('<ul role="listbox">','<ul role="listbox" aria-busy="true">')
  .replace("for(const li of zipPopup", "setTimeout(()=>{const list=zipPopup.querySelector('ul');list.innerHTML+='<li>87654-321 Outra</li>';list.setAttribute('aria-busy','false')},850);for(const li of zipPopup")
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body}))
 await page.goto('https://pt.aliexpress.com/')
 const result=await require('./market-locale.cjs').applyDestination(page,{country:'BR',postalCode})
 assert.equal(result.diagnostic.postalSuggestion,'ambiguous')
 assert.equal(await page.getAttribute('body','data-selected'),null)
 assert.equal(await page.getAttribute('body','data-saved'),null)
})

test('deferred Brazilian product charges are captured only after rendering and remain distinguishable from promotions',{skip:!chrome},async t=>{
 const page=await fixture(t)
 const body='<div id="switcher-info">Brasil BRL 87654-321</div><h1>Resistor 10k</h1><div class="price--current">R$ 12,00</div><div class="sku-item--selected">10 pcs</div>'+
  '<div data-testid="shipping-price" aria-busy="true">Frete grátis</div><div data-testid="tax-price" aria-busy="true"></div>'+
  '<script>setTimeout(()=>{for(const e of document.querySelectorAll("[aria-busy]")){e.innerText=e.dataset.testid==="shipping-price"?"Custo de envio: R$ 3,49":"Total de impostos: R$ 2,10";e.removeAttribute("aria-busy")}},1800)</script>'
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body}))
 const detail=await read(page,{id:'12345678'},{country:'BR',postalCode})
 assert.equal(detail.offers[0].shippingCents,349)
 assert.equal(detail.offers[0].taxCents,210)
 assert.equal(detail.extractionEvidence.visibleShippingFields,1)
 assert.equal(detail.extractionEvidence.visibleTaxFields,1)
 assert.equal(detail.extractionEvidence.shippingUnresolved,0)
 assert.equal(detail.extractionEvidence.taxUnresolved,0)
 assert.equal(detail.extractionEvidence.deliveryUnverified,0)
})

test('late saved CEP on a later listing can recover delivery after a manual resume without opening settings again',{skip:!chrome},async t=>{
 const page=await fixture(t)
 const priorLocale={countryVerified:false,postal:'not_applied',manualConfirmed:true,currencyObserved:true,destinationVerified:false}
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:product+
   '<button id="switcher-info" onclick="document.body.dataset.edited=1">Brasil BRL 87654-321</button>'}))
 let trace
 const result=await read(page,{id:'12345678'},{country:'BR',postalCode,localeAttempted:true,priorLocale,onLocale:(_p,_m,d)=>{trace=d}})
 assert.equal(result.countryVerified,true)
 assert.equal(result.offers[0].taxCents,100)
 assert.equal(trace.lateSummaryVerified,true)
 assert.equal(await page.getAttribute('body','data-edited'),null)
})

test('prefer the shipping flag over an independent locale button and locate its bounded city search',{skip:!chrome},async t=>{
 const page=await fixture(t)
 const body=flagSearch().replace('<header>','<header><button id="language" onclick="document.body.dataset.wrong=1">PT/BRL</button>')
  .replace('<dialog id="ship">','<div hidden id="ship">').replace('</dialog>','</div>')
  .replace('ship.showModal()','ship.hidden=false').replace('ship.close()','ship.hidden=true')
  .replace('Buscar por CEP','Pesquisar por CEP')
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body}))
 await page.goto('https://pt.aliexpress.com/')
 const result=await require('./market-locale.cjs').applyDestination(page,{country:'BR',postalCode})
 assert.equal(await page.getAttribute('body','data-wrong'),null)
 assert.equal(result.postal,'applied')
 assert.equal(await page.getAttribute('body','data-saved'),'1')
})
