'use strict'
const {normalizeCep,normalizeCountry,normalizePostal}=require('./offer-data.cjs')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const localeSelector='#switcher-info:visible,[data-role="switcher-info"]:visible,[class*="ship-to--menuItem"]:visible,[class*="ship-to--area"]:visible,[class*="ship-to--summary"]:visible,[class*="delivery-address--summary"]:visible'
async function summaryTexts(page){return page.locator(localeSelector).evaluateAll(es=>es.filter(e=>!e.closest('[role="dialog"],dialog,[role="listbox"],[role="option"]')&&!e.querySelector('select,[role="listbox"],[role="option"]')).map(e=>[e.innerText,e.getAttribute('aria-label'),...Array.from(e.querySelectorAll('img[alt]')).filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden').map(x=>x.alt)].filter(Boolean).join(' ')))}
const normal=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const countryNameCache=new Map()
const countryNames=code=>{if(!countryNameCache.has(code))countryNameCache.set(code,[...new Set(['en','pt-BR','es'].map(l=>new Intl.DisplayNames([l],{type:'region'}).of(code)).filter(Boolean).map(normal))]);return countryNameCache.get(code)}
function countryIn(text,code){const x=' '+normal(text)+' ';return countryNames(code).some(n=>x.includes(' '+n+' '))}
const countryCodes='AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ')
function countryCodeIn(text){const n=normal(text),hits=countryCodes.flatMap(code=>countryNames(code).filter(name=>name&&(' '+n+' ').includes(' '+name+' ')).map(name=>({code,length:name.length}))).sort((a,b)=>b.length-a.length);return hits.length&&new Set(hits.map(x=>x.code)).size===1?hits[0].code:null}
async function observeMarket(page,country='BR'){
 try{const texts=await summaryTexts(page),header=await englishHeader(page),text=[...texts,header?await header.evaluate(e=>[e.innerText,e.getAttribute('aria-label'),...Array.from(e.querySelectorAll('img[alt]')).filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden').map(x=>x.alt)].filter(Boolean).join(' ')):''].join(' '),countryObserved=countryCodeIn(text);return {countryObserved,countryVerified:countryObserved===normalizeCountry(country),currencyObserved:/\bBRL\b|R\$/i.test(text)}}catch{return {countryObserved:null,countryVerified:false,currencyObserved:false}}
}
// A rate-limit modal can be served with HTTP 200 above an otherwise readable
// product. Stop without closing the dialog, scanning its QR or retrying.
const trafficNotice=/(?:we have detected unusual traffic from your network|unusual traffic from your network|detectamos tr[aá]fego incomum (?:proveniente )?(?:da sua|da|de sua) rede|hemos detectado tr[aá]fico inusual (?:de|desde) tu red|检测到.{0,20}(?:网络异常|异常流量))/i
async function trafficBlocked(page){
 const shown=async scope=>{
  try{const loc=scope.getByText(trafficNotice),first=loc.first();if(await first.isVisible())return true
   if(typeof loc.count==='function'&&typeof loc.nth==='function'){const n=Math.min(await loc.count(),12);for(let i=1;i<n;i++)if(await loc.nth(i).isVisible())return true}
  }catch{}
  return false
 }
 if(await shown(page))return true
 // Only inspect visible frames belonging to the store; do not follow links or QR codes.
 for(const frame of (typeof page.frames==='function'?page.frames():[]).slice(0,20)){
  try{if(frame===page.mainFrame())continue;const url=new URL(frame.url());if(url.protocol!=='https:'||!/(^|\.)aliexpress\.com$/i.test(url.hostname))continue
   if(await (await frame.frameElement()).isVisible()&&await shown(frame))return true
  }catch{}
 }
 return false
}
function trafficError(code='unusual_traffic'){return Object.assign(Error('BLOQUEADO'),{code})}
async function guard(page){
 const url=new URL(page.url())
 if(/^\/s\/error\/404(?:\/|$)/i.test(url.pathname))throw Object.assign(Error('Página não encontrada'),{code:'not_found'})
 if(url.protocol!=='https:'||!/(^|\.)aliexpress\.com$/i.test(url.hostname))throw Error('Destino externo')
 if(await trafficBlocked(page))throw trafficError()
 if(/captcha|punish/i.test(url.hostname+url.pathname)||await page.locator('iframe[src*="captcha" i]:visible,#nocaptcha:visible,[class*="captcha"]:visible').count())throw Object.assign(Error('VERIFICAR'),{code:'captcha'})
 if(/login\.|signin|\/login/i.test(url.hostname+url.pathname))throw Object.assign(Error('VERIFICAR'),{code:'login'})
 if(await page.getByText(/^(Access Denied|Forbidden|Request blocked|Site Unavailable|Too Many Requests|Acesso negado|Acesso bloqueado)$/i,{exact:true}).first().isVisible())throw Error('BLOQUEADO')
}
// Only visible marketplace shipping controls; no cookies, hidden APIs, login or account addresses.
async function uniqueVisible(loc){
 try{
  const n=await loc.count()
  if(n>25)return null
  const list=[]
  for(let i=0;i<n;i++){const x=loc.nth(i);if(await x.isVisible())list.push(x)}
  return list.length===1?list[0]:null
 }catch{return null}
}
const submitOf=async page=>await uniqueVisible((await uniqueVisible(page.getByRole('dialog'))||page).getByRole('button',{name:/^(?:Confirmar|Salvar|Aplicar|Aceptar|Guardar|OK|Save|Apply|Confirm)$/i}))
const triggerOf=async page=>await uniqueVisible(page.getByRole('button',{name:/^(?:Enviar para|Entrega em|Ship to|Enviar a|Deliver to|Shipping to)(?:\b.*)?$/i}))||await uniqueVisible(page.locator('#switcher-info,[data-role="switcher-info"],[class*="ship-to--menuItem"]'))
async function locateWithTrigger(page,find){
 let result=await find()
 if(result)return result
 const trigger=await triggerOf(page)
 if(!trigger)return null
 await trigger.click({timeout:2500})
 for(let i=0;i<8&&!result;i++){await guard(page);result=await find();if(!result)await sleep(180)}
 return result
}
async function applyCountry(page,code){
 if((await observeMarket(page,code)).countryVerified)return true
 const find=()=>uniqueVisible(page.getByRole('combobox',{name:/^(?:Country|País|Ship to|Enviar para|Enviar a|Country\s*\/\s*region|País\s*\/\s*região|País\s*\/\s*región)$/i}))
 try{
  await guard(page)
  const control=await locateWithTrigger(page,find)
  if(!control)return false
  const tag=await control.evaluate(e=>e.tagName.toLowerCase())
  if(tag==='select'){
   const options=await control.locator('option').evaluateAll(es=>es.map(e=>({label:e.textContent,value:e.value})))
   const hits=options.filter(o=>o.value.toUpperCase()===code||countryNames(code).includes(normal(o.label)))
   if(hits.length!==1)return false
   await control.selectOption(hits[0].value,{timeout:2000})
  }else{
   await control.click({timeout:2000})
   const names=countryNames(code),options=page.getByRole('option')
   const hits=[]
   for(let i=0,n=await options.count();i<n&&n<=300;i++){const x=options.nth(i);if(await x.isVisible()&&names.includes(normal(await x.innerText())))hits.push(x)}
   if(hits.length!==1)return false
   await hits[0].click({timeout:2000})
  }
  await guard(page)
  const submit=await submitOf(page)
  if(submit)await submit.click({timeout:2500})
  for(let i=0;i<8;i++){await guard(page);if((await observeMarket(page,code)).countryVerified)return true;if(i<7)await sleep(180)}
  return false
 }catch(e){if(e.code==='not_found'||['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message))throw e;return false}
}
async function observePostal(page,country,value,{headerOnly=false}={}){const postal=normalizePostal(country,value);if(!postal)return 'not_provided';try{const observation=await observeMarket(page,country);if(observation.countryObserved&&observation.countryObserved!==normalizeCountry(country))return 'not_applied';if(observation.countryVerified&&(await summaryTexts(page)).some(s=>postalMatches(s,postal)))return 'applied';if(!headerOnly){const result=await observeSavedPanel(page,normalizeCountry(country),postal);if(result?.countryVerified&&result.postal==='applied')return 'applied'}return 'not_applied'}catch(e){if(e.code==='not_found'||['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message))throw e;return 'not_applied'}}
async function applyPostal(page,country,value){
 const postal=normalizePostal(country,value)
 if(!postal)return 'not_provided'
 const findInput=async()=>await uniqueVisible(page.getByRole('textbox',{name:/^(?:(?:Digite|Informe|Enter)\s+(?:seu|o|your)?\s*)?(?:CEP|Código postal|Postal code|Zip code|ZIP|Postcode)(?:\s*\*)?$/i}))||await uniqueVisible(page.locator('input[placeholder*="CEP" i], input[placeholder*="código postal" i], input[placeholder*="postal code" i], input[placeholder*="zip code" i], input[placeholder*="postcode" i]'))
 try{
  await guard(page)
  const input=await locateWithTrigger(page,findInput)
  if(!input)return 'not_applied'
  const submit=await submitOf(page)
  if(!submit)return 'not_applied'
  await guard(page)
  await input.fill(postal,{timeout:2000})
  await submit.click({timeout:2500})
  const target=postal.replace(/[^A-Za-z0-9]/g,'').toUpperCase()
  for(let i=0;i<8;i++){
   await guard(page)
   const text=await summaryTexts(page)
   // Match exact postal token, optionally formatted with spaces or dashes.
   const expression=new RegExp('(?:^|[^A-Z0-9])'+target.split('').join('[ -]?')+'(?:[^A-Z0-9]|$)','i')
   if(text.some(s=>expression.test(s)))return 'applied'
   if(i<7)await sleep(180)
  }
  return 'not_applied'
 }catch(e){if(e.code==='not_found'||['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message))throw e;return 'not_applied'}
}
const localeHeader=/^(?:EN|PT(?:-BR)?|ES|FR|DE|IT|RU|AR|TR|JA|KO|ZH)\s*\/\s*[A-Z]{3}$/i
async function panelOf(page){
 const known=await uniqueVisible(page.getByRole('dialog'))||await uniqueVisible(page.locator('[data-role="shipping-settings"],[class*="ship-to--menuContent"],[class*="ship-to--popover"]'))
 if(known)return known
 const save=await uniqueVisible(page.getByRole('button',{name:/^(?:Save|Salvar|Aplicar|Apply|Confirmar|Confirm|Guardar)$/i}))
 if(!save)return null
 let node=save
 for(let depth=0;depth<6;depth++){
  node=node.locator('..')
  if(await node.count()!==1||await node.evaluate(e=>['BODY','HTML','MAIN'].includes(e.tagName)).catch(()=>true))return null
  const specific=await node.evaluate(e=>{
   if(['BODY','HTML','MAIN'].includes(e.tagName)||e.querySelectorAll('*').length>300)return false
   const visible=x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden'
   const content=Array.from(e.querySelectorAll('label,span,div,[aria-label],legend')).filter(visible).flatMap(x=>[x.getAttribute('aria-label'),Array.from(x.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ')]).filter(Boolean).map(x=>x.trim())
   const controls=Array.from(e.querySelectorAll('button,select,input,[role="combobox"],[class*="select--trigger"],[class*="select--selected"]')).filter(visible)
   return controls.length>=3&&controls.length<=25&&content.some(x=>/^(?:CEP|Postal code|Código postal|Zip code)$/i.test(x))&&content.some(x=>/^(?:Ship to|Country|País|Enviar para)$/i.test(x))&&content.some(x=>/^(?:Currency|Moeda|Moneda)$/i.test(x))
  }).catch(()=>false)
  if(specific)return node
 }
 return null
}
const countryLabel=/^(?:Country|País|Ship to|Enviar para|Enviar a|Country\s*\/\s*region|País\s*\/\s*região|País\s*\/\s*región)$/i
const currencyLabel=/^(?:Currency|Moeda|Moneda)$/i
const postalLabel=/^(?:(?:Digite|Informe|Enter)\s+(?:seu|o|your)?\s*)?(?:CEP|Código postal|Postal code|Zip code|ZIP|Postcode)(?:\s*\*)?$/i
const CONTROL='button,[role="combobox"],select,[class*="select--trigger"],[class*="select--selected"],[class*="select--selector"],[class*="select--select"],[data-role="locale-control"]'
async function labeledControl(scope,label){
 const named=await uniqueVisible(scope.getByRole('combobox',{name:label}))||await uniqueVisible(scope.getByRole('button',{name:label}))
 if(named)return named
 const text=await uniqueVisible(scope.getByText(label,{exact:true}))
 if(!text)return null
 let group=text
 for(let depth=0;depth<3;depth++){
  group=group.locator('..')
  if(await group.count()!==1||await group.evaluate(e=>['BODY','HTML','MAIN'].includes(e.tagName)).catch(()=>true))return null
  const candidates=group.locator(CONTROL),one=await uniqueVisible(candidates)
  if(one)return one
  const outer=await candidates.evaluateAll(es=>{const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';const shown=es.filter(visible);return es.map((e,i)=>visible(e)&&!shown.some(x=>x!==e&&x.contains(e))?i:-1).filter(i=>i!==-1)}).catch(()=>[])
  if(outer.length===1)return candidates.nth(outer[0])
  if(outer.length>1)return null
 }
 return null
}
async function selectedLabel(control){if(!control)return '';return control.evaluate(e=>e.tagName.toLowerCase()==='select'?e.selectedOptions[0]?.textContent||'':(e.innerText?.trim()||Array.from(e.querySelectorAll('input')).find(x=>x.getClientRects().length)?.value||e.getAttribute('aria-label')||'')).catch(()=> '')}
async function chooseControl(page,control,matches){
 if(!control)return false
 if(matches(await selectedLabel(control)))return true
 if(await control.evaluate(e=>e.tagName.toLowerCase())==='select'){
  const opts=await control.locator('option').evaluateAll(es=>es.map(e=>({label:e.textContent,value:e.value,disabled:e.disabled}))),hits=opts.filter(x=>!x.disabled&&(matches(x.label)||matches(x.value)))
  if(hits.length!==1)return false
  await control.selectOption(hits[0].value,{timeout:2000});return matches(await selectedLabel(control))
 }
 await guard(page);await control.click({timeout:2000})
 for(let retry=0;retry<8;retry++){
  await guard(page)
  const opts=page.getByRole('option'),hits=[]
  for(let i=0,n=await opts.count();i<n&&n<=300;i++){const x=opts.nth(i);if(await x.isVisible()&&await x.isEnabled()&&matches(await x.innerText()))hits.push(x)}
  if(hits.length===1){await hits[0].click({timeout:2000});return matches(await selectedLabel(control))}
  if(hits.length>1)return false
  await sleep(150)
 }
 return false
}
function postalMatches(text,postal){const target=postal.replace(/[^A-Za-z0-9]/g,'').toUpperCase();return new RegExp('(?:^|[^A-Z0-9])'+target.split('').join('[ -]?')+'(?:[^A-Z0-9]|$)','i').test(text||'')}
function postalOptionMatches(text,postal){const target=postal.replace(/[^A-Za-z0-9]/g,'').toUpperCase();return !!target&&new RegExp('^\\s*'+target.split('').join('[ -]?')+'(?:[^A-Z0-9]|$)','i').test(text||'')}
async function fillPanelPostal(page,panel,postal,trace={}){
 const combo=await labeledControl(panel,postalLabel);trace.postalControlFound=!!combo
 const findInput=async()=>await uniqueVisible(panel.getByRole('textbox',{name:postalLabel}))||await uniqueVisible(panel.locator('input[placeholder*="CEP" i],input[placeholder*="postal code" i],input[placeholder*="código postal" i],input[placeholder*="zip code" i]'))||await uniqueVisible(page.getByRole('textbox',{name:postalLabel}))
 let input=await findInput()
 if(!input&&combo){await guard(page);await combo.click({timeout:2000});for(let i=0;i<10&&!input;i++){await guard(page);input=await findInput()||await uniqueVisible(panel.locator('input[type=search]:not([readonly]):not([disabled]),input[type=text]:not([readonly]):not([disabled]),input:not([type]):not([readonly]):not([disabled])'))||await uniqueVisible(page.locator('[role=listbox]:visible,[class*=select--dropdown]:visible,[class*=dropdown--menu]:visible,[data-role=cep-suggestions]:visible').locator('input[type=search]:not([readonly]):not([disabled]),input[type=text]:not([readonly]):not([disabled]),input:not([type]):not([readonly]):not([disabled])'));if(!input)await sleep(150)}}
 trace.postalInputFound=!!input
 if(!input)return false
 await guard(page);await input.fill(postal,{timeout:2000})
 if(combo){
  for(let i=0;i<12;i++){
   await guard(page)
   const optionSelector='[role="option"],[data-role="cep-suggestion"],[class*="cep--suggestion"],[class*="postal--suggestion"],[class*="dropdown--option"],[class*="select--option"],[class*="select--item"],[class*="dropdown--item"],[role="listbox"] li';const options=panel.locator(optionSelector).or(page.locator('[role="listbox"]:visible,[class*="select--dropdown"]:visible,[class*="dropdown--menu"]:visible,[data-role="cep-suggestions"]:visible').locator(optionSelector)),hits=[]
   for(let j=0,n=await options.count();j<n&&n<=100;j++){const x=options.nth(j);if(await x.isVisible()&&await x.isEnabled()&&postalOptionMatches(await x.innerText(),postal))hits.push(x)}
   if(hits.length===1){trace.postalSuggestion='unique';await hits[0].click({timeout:2000});return true}
   if(hits.length>1){trace.postalSuggestion='ambiguous';return false}
   await sleep(180)
  }
  trace.postalSuggestion='none';return false
 }
 trace.postalSuggestion='direct';return true
}
async function englishHeader(page){return await uniqueVisible(page.getByRole('button',{name:localeHeader}))||await uniqueVisible(page.getByText(localeHeader,{exact:true}))||await triggerOf(page)||await uniqueVisible(page.locator('header button:has([class*=flag]),[role=banner] button:has([class*=flag]),header [role=button]:has([class*=flag]),header [class*=country-flag]'))}
function currencyMatches(v){return /^(?:R\$\s*)?BRL(?:\s*\(|\s|$)|^R\$\s*$/i.test(String(v).trim())}
async function applyEnglishPanel(page,code,postal,trace){
 let panel=await panelOf(page)
 const header=await englishHeader(page);trace.headerFound=!!header
 if(!panel&&header){await guard(page);await header.click({timeout:2500});for(let i=0;i<8&&!panel;i++){await guard(page);panel=await panelOf(page);if(!panel)await sleep(180)}}
 trace.panelFound=!!panel
 if(!panel)return null
 const currency=await labeledControl(panel,currencyLabel),cep=await labeledControl(panel,postalLabel)
 if(!header&&!currency&&!cep)return null
 const country=await labeledControl(panel,countryLabel),matchesCountry=v=>String(v).trim().toUpperCase()===code||countryNames(code).includes(normal(v)),matchesBRL=v=>currencyMatches(v)
 trace.countryMatched=!!country&&await chooseControl(page,country,matchesCountry)
 if(!trace.countryMatched)return {countryVerified:false,postal:postal?'not_applied':'not_provided',currencyObserved:false}
 if(postal&&!await fillPanelPostal(page,panel,postal,trace))return {countryVerified:(await observeMarket(page,code)).countryVerified,postal:'not_applied',currencyObserved:(await observeMarket(page,code)).currencyObserved}
 trace.currencyControlFound=!!currency;trace.currencyMatched=!!currency&&await chooseControl(page,currency,matchesBRL)
 if(currency&&!trace.currencyMatched)return {countryVerified:false,postal:postal?'not_applied':'not_provided',currencyObserved:false}
 const save=await uniqueVisible(panel.getByRole('button',{name:/^(?:Save|Salvar|Aplicar|Apply|Confirmar|Confirm|Guardar)$/i}))
 if(!save)return {countryVerified:false,postal:postal?'not_applied':'not_provided',currencyObserved:false}
 await guard(page);await save.click({timeout:2500});trace.saveClicked=true
 for(let i=0;i<8;i++){
  await guard(page);const o=await observeMarket(page,code),p=postal?await observePostal(page,code,postal,{headerOnly:true}):'not_provided'
  if(o.countryVerified&&(!postal||p==='applied')&&o.currencyObserved)return {countryVerified:true,countryObserved:code,postal:p,currencyObserved:true}
  if(i<7)await sleep(180)
 }
 const observed=await observeMarket(page,code),result=postal?await observePostal(page,code,postal,{headerOnly:true}):'not_provided'
 if(header&&!await panelOf(page)){
  const saved=await observeSavedPanel(page,code,postal)
  if(saved){if((observed.countryObserved&&observed.countryObserved!==code)||(saved.countryObserved&&saved.countryObserved!==code))return {countryVerified:false,countryObserved:saved.countryObserved||observed.countryObserved,postal:postal?'not_applied':'not_provided',currencyObserved:saved.currencyObserved||observed.currencyObserved};return {countryVerified:observed.countryVerified||saved.countryVerified,countryObserved:saved.countryObserved||observed.countryObserved,postal:postal?(result==='applied'||saved.postal==='applied'?'applied':'not_applied'):'not_provided',currencyObserved:observed.currencyObserved||saved.currencyObserved}}
 }
 return {countryVerified:observed.countryVerified,countryObserved:observed.countryObserved,postal:result,currencyObserved:observed.currencyObserved}
}
async function observeSavedPanel(page,code,postal){
 // Only reopen a known closed destination panel, never trust its still-open unsaved inputs.
 if(await panelOf(page))return null
 const header=await englishHeader(page);if(!header)return null
 await guard(page);await header.click({timeout:2500})
 let panel=null
 for(let i=0;i<8&&!panel;i++){await guard(page);panel=await panelOf(page);if(!panel)await sleep(150)}
 if(!panel)return null
 const country=await selectedLabel(await labeledControl(panel,countryLabel)),p=await selectedLabel(await labeledControl(panel,postalLabel)),money=await selectedLabel(await labeledControl(panel,currencyLabel))
 const c=countryCodeIn(country),verified=c===code
 const result={countryVerified:verified,countryObserved:c,postal:postal?(verified&&postalMatches(p,postal)?'applied':'not_applied'):'not_provided',currencyObserved:currencyMatches(money)}
 // Read-only close via Escape when verified; never submit a second time.
 if(verified&&result.postal!=='not_applied'&&result.currencyObserved){await page.keyboard.press('Escape').catch(()=>{});if(await panelOf(page)&&await header.isVisible()){await guard(page);await header.click({timeout:1000}).catch(()=>{})}}
 return result
}
async function verifyDestination(page,country='BR',postalCode=null){
 const code=normalizeCountry(country),postal=normalizePostal(code,postalCode)
 await guard(page)
 const observed=await observeMarket(page,code),p=postal?await observePostal(page,code,postal,{headerOnly:true}):'not_provided'
 if(observed.countryObserved&&observed.countryObserved!==code)return {...observed,postal:postal?'not_applied':'not_provided'}
 if(observed.countryVerified&&p!=='not_applied'&&observed.currencyObserved)return {...observed,postal:p}
 const saved=await observeSavedPanel(page,code,postal)
 if(saved?.countryObserved&&saved.countryObserved!==code)return saved
 return saved?{countryVerified:observed.countryVerified||saved.countryVerified,countryObserved:saved.countryObserved||observed.countryObserved,postal:postal?(p==='applied'||saved.postal==='applied'?'applied':'not_applied'):'not_provided',currencyObserved:observed.currencyObserved||saved.currencyObserved}:{...observed,postal:p}
}
async function applyDestination(page,{country='BR',postalCode=null}={}){
 const code=normalizeCountry(country),postal=normalizePostal(code,postalCode)
 await guard(page)
 let outcome;const trace={strategy:'visible-panel',headerFound:false,panelFound:false,countryMatched:false,postalControlFound:false,postalInputFound:false,postalSuggestion:postal?'not_checked':'not_required',currencyControlFound:false,currencyMatched:false,saveClicked:false}
 try{outcome=await applyEnglishPanel(page,code,postal,trace)}catch(e){if(e.code==='not_found'||['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message))throw e;outcome={countryVerified:false,postal:postal?'not_applied':'not_provided',currencyObserved:false}}
 if(!outcome){trace.strategy='legacy';const countryVerified=await applyCountry(page,code),result=postal?(countryVerified?await applyPostal(page,code,postal):'not_applied'):'not_provided';const o=await observeMarket(page,code);outcome={countryVerified,countryObserved:o.countryObserved,postal:result,currencyObserved:o.currencyObserved}}
 return {...outcome,diagnostic:{...trace,verified:outcome.countryVerified===true&&(!postal||outcome.postal==='applied')&&outcome.currencyObserved===true},manualAction:!outcome.countryVerified?'No Chrome, abra EN/BRL ou Enviar para / Ship to, selecione o país correto, confirme CEP/código postal e salve.':postal&&outcome.postal!=='applied'?'No Chrome, abra EN/BRL, informe o CEP, clique na sugestão exata e depois Save. Confira o país e BRL.':null}
}
// Compatibility for existing Brazilian callers; new caller verifies country first.
const applyCep=(page,value)=>applyPostal(page,'BR',normalizeCep(value))
module.exports={trafficBlocked,trafficError,verifyDestination,observePostal,applyCep,applyPostal,applyCountry,applyDestination,observeMarket}
