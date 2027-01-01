'use strict'
const {normalizeCep,normalizeCountry,normalizePostal}=require('./offer-data.cjs')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const flagSelector='header button:has([class*=flag i]),[role=banner] button:has([class*=flag i]),header [role=button]:has([class*=flag i]),header [class*=country-flag i],[class*="ship-to--menuItem"],[class*="ship-to--menuTrigger"],header [data-role="switcher-info"],header button[aria-label*="country" i],header button[aria-label*="país" i]'
const localeSelector='#switcher-info:visible,[data-role="switcher-info"]:visible,[class*="ship-to--menuItem"]:visible,[class*="ship-to--area"]:visible,[class*="ship-to--summary"]:visible,[class*="delivery-address--summary"]:visible'
// A dropdown, form or currently edited selection is not a saved delivery summary.
function visibleSummaries(elements){
 const visible=e=>!!e.getClientRects().length&&e.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&!e.closest('[hidden],[aria-hidden="true"],[inert]')
 const readable=e=>visible(e)&&!Array.from(e.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!visible(child))
 const excluded='[role="dialog"],dialog,[role="listbox"],[role="option"],[role="combobox"],[data-role="shipping-settings"],[class*="ship-to--menuContent"],[class*="ship-to--popover"]'
 return elements.filter(e=>readable(e)&&!e.closest(excluded)&&!e.querySelector(excluded+',select,input'))
  .map(e=>[e.innerText,e.getAttribute('aria-label'),...Array.from(e.querySelectorAll('img[alt]')).filter(visible).map(x=>x.alt)].filter(Boolean).join(' '))
}
async function summaryTexts(page){return page.locator(localeSelector).evaluateAll(visibleSummaries)}
const normal=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const countryNameCache=new Map()
const countryNames=code=>{if(!countryNameCache.has(code))countryNameCache.set(code,[...new Set(['en','pt-BR','es'].map(l=>new Intl.DisplayNames([l],{type:'region'}).of(code)).filter(Boolean).map(normal))]);return countryNameCache.get(code)}
function countryIn(text,code){const x=' '+normal(text)+' ';return countryNames(code).some(n=>x.includes(' '+n+' '))}
const countryCodes='AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ')
function countryEvidence(text){
 const n=' '+normal(text)+' ',codes=countryCodes.filter(code=>countryNames(code).some(name=>name&&n.includes(' '+name+' ')))
 return {code:codes.length===1?codes[0]:null,conflict:codes.length>1}
}
const currencyCodes=new Set(Intl.supportedValuesOf('currency'))
function currencyEvidence(text,{specific=false}={}){
 const source=String(text||''),codes=new Set()
 // Standalone uppercase ISO currency codes are explicit evidence. In a
 // dedicated currency field or language/currency header, lowercase codes
 // are also meaningful; ordinary lowercase words such as "all" are not.
 for(const [word] of source.matchAll(/\b[A-Za-z]{3}\b/g)){
  if((specific||word===word.toUpperCase()||/^(?:USD|EUR|GBP|CAD|AUD|CNY|MXN|ARS|JPY|BRL)$/i.test(word))&&currencyCodes.has(word.toUpperCase()))codes.add(word.toUpperCase())
 }
 for(const [,word] of source.matchAll(/(?:\b(?:EN|PT(?:-BR)?|ES|FR|DE|IT|RU|AR|TR|JA|KO|ZH)\s*\/\s*|\b(?:Currency|Moeda|Moneda)\s*:?\s*)([A-Za-z]{3})\b/gi))if(currencyCodes.has(word.toUpperCase()))codes.add(word.toUpperCase())
 const conflict=[...codes].some(code=>code!=='BRL')||/[€£¥₽₩₹₺₴₫฿₪₱]|(?:US|CA|AU|NZ|MX|HK|SG)\$/i.test(source)
 return {brl:!conflict&&(codes.has('BRL')||/R\$/i.test(source)),conflict}
}
async function observeMarket(page,country='BR',postal=null){
 const unknown={countryObserved:null,countryVerified:false,currencyObserved:false}
 try{
  const texts=await summaryTexts(page),header=await englishHeader(page)
  if(header)texts.push(...await header.evaluateAll(visibleSummaries))
  // A separate language/currency header may still contradict the flag.
  const language=await uniqueVisible(page.getByRole('button',{name:localeHeader}))
  if(language)texts.push(...await language.evaluateAll(visibleSummaries))
  const text=texts.join(' '),evidence=countryEvidence(text),countryObserved=evidence.code,countryVerified=countryObserved===normalizeCountry(country)
  const currency=currencyEvidence(text)
  const result={countryObserved,countryVerified,...(evidence.conflict?{countryConflict:true}:{}),currencyObserved:currency.brl,...(currency.conflict?{currencyConflict:true}:{})}
  if(postal){
   if(country==='BR'&&texts.some(s=>[...s.matchAll(/\b\d{5}[ -]?\d{3}\b/g)].some(([code])=>!postalMatches(code,postal))))result.postalConflict=true
   result.postal=!result.postalConflict&&countryVerified&&texts.some(s=>postalMatches(s,postal))?'applied':'not_applied'
  }
  return result
 }catch{return postal?{...unknown,postal:'not_applied'}:unknown}
}
// Resume is deliberately read-only. Wait briefly for a replaced header, never
// reopen the menu or type again, and never combine partial snapshots over time.
async function destinationSummary(page,country,postal,check=guard){
 let last,matched=false
 for(let i=0;i<10;i++){
  if(i)await sleep(160)
  await check(page)
  last=await observeMarket(page,country,postal)
  const complete=last.countryVerified&&last.currencyObserved&&(!postal||last.postal==='applied')
  if(complete&&matched)return {...last,postal:last.postal||'not_provided'}
  matched=complete
 }
 // A single matching frame at the deadline is insufficient.
 return {...last,countryVerified:false,postal:postal?'not_applied':'not_provided'}
}
// A rate-limit modal can be served with HTTP 200 above an otherwise readable
// product. Stop without closing the dialog, scanning its QR or retrying.
const trafficNotice=/(?:we have detected unusual traffic from your network|unusual traffic from your network|detectamos tr[aá]fego incomum (?:proveniente )?(?:da sua|da|de sua|na sua|na) rede|hemos detectado tr[aá]fico inusual (?:de|desde|en) (?:tu|su) red|检测到.{0,20}(?:网络异常|异常流量))/i
async function trafficBlocked(page){
 const shown=async scope=>{
  try{const loc=scope.getByText(trafficNotice),first=loc.first();if(await first.isVisible())return true
   if(typeof loc.count==='function'&&typeof loc.nth==='function'){const n=Math.min(await loc.count(),12);for(let i=1;i<n;i++)if(await loc.nth(i).isVisible())return true}
  }catch{}
  return false
 }
 if(await shown(page))return true
 // Only inspect visible store-owned frames, including inline/blank frames created
 // by the store itself. A blank URL alone does not establish ownership.
 const storeURL=value=>{try{const u=new URL(value);return u.protocol==='https:'&&/(^|\.)aliexpress\.com$/i.test(u.hostname)}catch{return false}}
 const trusted=async(frame,depth=0)=>{
  if(depth>5)return false
  if(storeURL(frame.url()))return true
  if(!/^about:(?:blank|srcdoc)$/.test(frame.url()))return false
  const parent=frame.parentFrame();if(!parent||!await trusted(parent,depth+1))return false
  const element=await frame.frameElement(),inline=await element.evaluate(e=>e.hasAttribute('srcdoc')||!e.hasAttribute('src')||/^about:blank(?:#.*)?$/i.test(e.getAttribute('src')||'')||e.getAttribute('src')==='')
  return inline
 }
 const frameVisible=async(frame)=>{for(let f=frame;f&&f!==page.mainFrame();f=f.parentFrame()){if(!await (await f.frameElement()).isVisible())return false}return true}
 for(const frame of (typeof page.frames==='function'?page.frames():[]).slice(0,20)){
  try{if(frame===page.mainFrame())continue
   if(await trusted(frame)&&await frameVisible(frame)&&await shown(frame))return true
  }catch{}
 }
 return false
}
function trafficError(code='unusual_traffic'){return Object.assign(Error('BLOQUEADO'),{code})}
const denial=/^(Access Denied|Forbidden|Request blocked|Site Unavailable|Unable to access this site|Too Many Requests|Acesso negado|Acesso bloqueado|Site indisponível|Acceso denegado|Demasiadas solicitudes)$/i
const soft404=/^(?:(?:error|erro)?\s*404\s*[-:.–—]?\s*)?(?:page not found|p[áa]gina n[ãa]o encontrada|p[áa]gina no encontrada|this (?:product|item) is no longer available)[.!]?$/i
const challenge=/(?:slide to verify|deslize para verificar|desliza para verificar|verify (?:that )?you(?: are|'re) (?:a )?human|(?:verify|prove|confirm) (?:that )?you(?: are|'re) not a robot|(?:confirme|verifique|comprove) que voc[êe] (?:[ée] humano|n[ãa]o [ée] um rob[ôo])|(?:verifica|confirma|demuestra) que (?:eres humano|no eres un robot))/i
async function visibleText(page,re){
 const matches=page.getByText(re)
 return (matches.filter?matches.filter({visible:true}):matches).first().isVisible()
}
// Latch only a stop reason for the managed page. Never inspect response bodies,
// replay requests, or retain the URL, headers or any session identifiers.
const deniedPages=new WeakMap()
function observeResponse(page,response){
 try{
  const status=response.status()
  if(![401,403,429,451].includes(status))return
  const request=response.request()
  const document=request.isNavigationRequest()&&request.frame()===page.mainFrame()
  const rateLimit=status===429&&['xhr','fetch'].includes(request.resourceType())&&/^https:\/\/(?:[a-z0-9-]+\.)*aliexpress\.com\//i.test(response.url())
  if(document||rateLimit)deniedPages.set(page,status===429?'rate_limited':'blocked')
 }catch{}
}
async function guard(page,{previous=false,status}={}){
 if(status===429)throw trafficError('rate_limited')
 if([401,403,451].includes(status))throw trafficError('blocked')
 if(deniedPages.has(page))throw trafficError(deniedPages.get(page))
 const url=new URL(page.url())
 if(url.protocol!=='https:'||url.username||url.password||url.port||!/(^|\.)aliexpress\.com$/i.test(url.hostname))throw Error('Destino externo')
 if(await trafficBlocked(page))throw trafficError()
 if(await visibleText(page,denial))throw trafficError('blocked')
 if(status===404||/(?:^|\/)(?:error\/404|404(?:\.html)?)(?:\/|$)/i.test(url.pathname)||await visibleText(page,soft404)){
  if(previous)return url
  throw Object.assign(Error('Página não encontrada'),{code:'not_found'})
 }
 if(/captcha|punish/i.test(url.hostname+url.pathname)||await page.locator('iframe[src*="captcha" i]:visible,#nocaptcha:visible,[class*="captcha"]:visible').count()||await visibleText(page,challenge))throw Object.assign(Error('VERIFICAR'),{code:'captcha'})
 if(/login\.|signin|\/login/i.test(url.hostname+url.pathname))throw Object.assign(Error('VERIFICAR'),{code:'login'})
 return url
}
// Only visible marketplace shipping controls; no cookies, hidden APIs, login or account addresses.
function renderedControl(e){
 const shown=x=>!!x.getClientRects().length&&x.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&!x.closest('[hidden],[aria-hidden="true"],[inert]')
 if(!shown(e))return false
 // A dialog can legitimately contain inactive dropdown rows; a button's
 // hidden textual label, by contrast, must not authorize an action.
 return !(e.tagName==='BUTTON'||e.getAttribute('role')==='button')||!Array.from(e.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!shown(child))
}
function renderedOptionText(e){
 const shown=x=>!!x.getClientRects().length&&x.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&!x.closest('[hidden],[aria-hidden="true"],[inert]')
 if(!shown(e)||Array.from(e.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!shown(child)))return ''
 return e.innerText?.trim()||''
}
async function uniqueVisible(loc){
 try{
  const n=await loc.count()
  if(n>25)return null
  const list=[]
  for(let i=0;i<n;i++){const x=loc.nth(i);if(await x.isVisible()&&await x.evaluate(renderedControl))list.push(x)}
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
   const options=await control.locator('option').evaluateAll(es=>es.filter(e=>!e.disabled&&!e.hidden&&!e.closest('optgroup[disabled],[hidden],[aria-hidden="true"]')).map(e=>({label:e.textContent,value:e.value})))
   const hits=options.filter(o=>o.value.toUpperCase()===code||countryNames(code).includes(normal(o.label)))
   if(hits.length!==1)return false
   await control.selectOption(hits[0].value,{timeout:2000})
  }else{
   await control.click({timeout:2000})
   const names=countryNames(code),options=page.getByRole('option')
   const hits=[]
   for(let i=0,n=await options.count();i<n&&n<=300;i++){const x=options.nth(i);if(await x.isVisible()&&await x.isEnabled()&&names.includes(normal(await x.evaluate(renderedOptionText))))hits.push(x)}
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
async function observePostal(page,country,value,{headerOnly=false}={}){
 const code=normalizeCountry(country),postal=normalizePostal(code,value);if(!postal)return 'not_provided'
 try{
  const observation=await observeMarket(page,code,postal)
  if(observation.countryConflict||observation.postalConflict||observation.countryObserved&&observation.countryObserved!==code)return 'not_applied'
  if(observation.countryVerified&&observation.postal==='applied')return 'applied'
  if(!headerOnly){const result=await observeSavedPanel(page,code,postal);if(result?.countryVerified&&result.postal==='applied')return 'applied'}
  return 'not_applied'
 }catch(e){if(e.code==='not_found'||['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message))throw e;return 'not_applied'}
}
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
   const conflicting=normalizeCountry(country)==='BR'&&text.some(s=>[...s.matchAll(/\b\d{5}[ -]?\d{3}\b/g)].some(([code])=>!postalMatches(code,postal)))
   if(!conflicting&&text.some(s=>expression.test(s)))return 'applied'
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
   const visible=x=>!!x.getClientRects().length&&x.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&!x.closest('[hidden],[aria-hidden="true"],[inert]')
   const content=Array.from(e.querySelectorAll('label,span,div,button,[aria-label],legend')).filter(visible).flatMap(x=>[x.getAttribute('aria-label'),Array.from(x.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ')]).filter(Boolean).map(x=>x.trim())
   const controls=Array.from(e.querySelectorAll('button,select,input,[role="combobox"],[class*="select--trigger"],[class*="select--selected"],[class*="select--selector"],[class*="select--select"],[data-role="locale-control"]')).filter(visible)
   return controls.length>=3&&controls.length<=25&&content.some(x=>/^(?:(?:Pesquisar por|Buscar por|Search for|Cidade ou|City or|Ciudad o)\s+)?(?:CEP|Postal code|Código postal|Zip code)$/i.test(x))&&content.some(x=>/^(?:Ship to|Country|País|Enviar para)$/i.test(x))&&content.some(x=>/^(?:Currency|Moeda|Moneda)$/i.test(x))
  }).catch(()=>false)
  if(specific)return node
 }
 return null
}
const countryLabel=/^(?:Country|País|Ship to|Enviar para|Enviar a|Country\s*\/\s*region|País\s*\/\s*região|País\s*\/\s*región)$/i
const currencyLabel=/^(?:Currency|Moeda|Moneda)$/i
const postalLabel=/^(?:(?:Buscar por|Pesquisar por|Pesquisar|Buscar|Search for|Search|Digite|Informe|Insira|Enter)\s+(?:seu|o|your)?\s*)?(?:(?:Cidade ou|City or|Ciudad o)\s+)?(?:CEP|Código postal|Postal code|Zip code|ZIP|Postcode)(?:\s*\*)?$/i
const CONTROL='button,[role="combobox"],select,[class*="select--trigger"],[class*="select--selected"],[class*="select--selector"],[class*="select--select"],[data-role="locale-control"]'
const DROPDOWN='[role=listbox],[class*=select--dropdown],[class*=dropdown--menu],[data-role=cep-suggestions]'
const OPTION='[role=option],[data-role=cep-suggestion],[class*=cep--suggestion],[class*=postal--suggestion],[class*=dropdown--option],[class*=select--option],[class*=select--item],[class*=dropdown--item],[role=listbox] li'
const EDITABLE='input[type=search]:not([readonly]):not([disabled]),input[type=text]:not([readonly]):not([disabled]),input[type=tel]:not([readonly]):not([disabled]),input[type=number]:not([readonly]):not([disabled]),input:not([type]):not([readonly]):not([disabled])'
async function outerVisible(loc){
 try{
  const outer=await loc.evaluateAll(es=>{const visible=e=>!!e.getClientRects().length&&e.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&!e.closest('[hidden],[aria-hidden="true"],[inert]');const shown=es.filter(visible);return es.map((e,i)=>visible(e)&&!shown.some(x=>x!==e&&x.contains(e))?i:-1).filter(i=>i!==-1)})
  return outer.length===1?loc.nth(outer[0]):null
 }catch{return null}
}
async function hasVisible(loc){try{for(let i=0,n=await loc.count();i<Math.min(n,40);i++)if(await loc.nth(i).isVisible())return true;return false}catch{return true}}
async function optionScope(page,panel,control,allowPortal){
 const ids=(await control.getAttribute('aria-controls').catch(()=>null)||await control.getAttribute('aria-owns').catch(()=>null)||'').trim().split(/\s+/).filter(x=>/^[\w:.\-]{1,100}$/.test(x))
 if(ids.length===1){const owned=await uniqueVisible(page.locator('[id='+JSON.stringify(ids[0])+']'));if(owned)return owned}
 const nested=await outerVisible(panel.locator(DROPDOWN));if(nested)return nested
 return allowPortal?await outerVisible(page.locator(DROPDOWN)):null
}
async function exactOptions(panel,menu,matches,limit=300){
 // Playwright scopes each selector inside the menu. When the menu
 // itself is a listbox its direct <li> children need an explicit scope.
 const listbox=menu&&await menu.evaluate(e=>e.matches('[role=listbox]')).catch(()=>false)
 const options=(menu||panel).locator(listbox?OPTION+',:scope > li':OPTION),indices=[]
 const n=await options.count();if(n>limit)return {option:null,ambiguous:true}
 for(let i=0;i<n;i++){const x=options.nth(i);if(await x.isVisible()&&await x.isEnabled()&&matches(await x.evaluate(renderedOptionText)))indices.push(i)}
 // A roleless row may contain a nested styled option span; it is still one
 // visual option. Separate sibling rows with the same code remain ambiguous.
 const outer=await options.evaluateAll((es,hits)=>hits.filter(i=>!hits.some(j=>i!==j&&es[j]?.contains(es[i]))),indices).catch(()=>[])
 if(outer.length!==1)return {option:null,ambiguous:outer.length>1}
 const option=options.nth(outer[0])
 if(!await option.isVisible()||!await option.isEnabled()||!matches(await option.evaluate(renderedOptionText)))return {option:null,ambiguous:false}
 return {option,ambiguous:false}
}
async function waitValue(page,find,matches){
 for(let i=0;i<24;i++){await guard(page);if(matches(await selectedLabel(await find())))return true;if(i<23)await sleep(150)}
 return false
}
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
  const outer=await candidates.evaluateAll(es=>{const visible=e=>!!e.getClientRects().length&&e.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&!e.closest('[hidden],[aria-hidden="true"],[inert]');const shown=es.filter(visible);return es.map((e,i)=>visible(e)&&!shown.some(x=>x!==e&&x.contains(e))?i:-1).filter(i=>i!==-1)}).catch(()=>[])
  if(outer.length===1){const candidate=candidates.nth(outer[0]);return await candidate.evaluate(renderedControl)?candidate:null}
  if(outer.length>1)return null
 }
 return null
}
async function selectedLabel(control){if(!control)return '';return control.evaluate(e=>{
 const shown=x=>!!x.getClientRects().length&&x.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&!x.closest('[hidden],[aria-hidden="true"],[inert]')
 if(!shown(e))return ''
 if(e.tagName.toLowerCase()==='select'){
  const option=e.selectedOptions.length===1?e.selectedOptions[0]:null
  return option&&!option.disabled&&!option.hidden&&!option.closest('optgroup[disabled],[hidden],[aria-hidden="true"]')?option.textContent||'':''
 }
 if(Array.from(e.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!shown(child)))return ''
 const text=e.innerText?.trim()
 if(text)return text
 if(e.tagName.toLowerCase()==='input'&&e.value)return e.value
 const fields=Array.from(e.querySelectorAll('input')).filter(shown)
 if(fields.length>1)return ''
 const value=fields[0]?.value
 if(value)return value
 const alt=Array.from(e.querySelectorAll('img[alt]')).filter(shown).map(x=>x.alt).join(' ').trim()
 return alt||e.getAttribute('aria-label')||''
 }).catch(()=> '')}
async function chooseControl(page,panel,find,matches,conflicts=()=>false){
 const control=await find();if(!control)return false
 if(matches(await selectedLabel(control)))return true
 if(await control.evaluate(e=>e.tagName.toLowerCase())==='select'){
  const opts=await control.locator('option').evaluateAll(es=>es.map(e=>({label:e.textContent,value:e.value,disabled:e.disabled||e.hidden||!!e.closest('optgroup[disabled],[hidden],[aria-hidden="true"]')}))),hits=opts.filter(x=>!x.disabled&&!conflicts(x.label)&&!conflicts(x.value)&&(matches(x.label)||matches(x.value)))
  if(hits.length!==1)return false
  await control.selectOption(hits[0].value,{timeout:2000});return waitValue(page,find,matches)
 }
 // Do not select a portal already open for another control.
 const allowPortal=!await hasVisible(page.locator(DROPDOWN))
 await guard(page);await control.click({timeout:2000})
 for(let retry=0;retry<24;retry++){
  await guard(page)
  const fresh=await find()||control,menu=await optionScope(page,panel,fresh,allowPortal),hit=await exactOptions(panel,menu,matches)
  if(hit.ambiguous)return false
  if(hit.option){await guard(page);await hit.option.click({timeout:2000});return waitValue(page,find,matches)}
  if(retry<23)await sleep(150)
 }
 return false
}
function postalMatches(text,postal){
 const target=postal.replace(/[^A-Za-z0-9]/g,'').toUpperCase()
 // A CEP range or a second conflicting code cannot confirm one destination.
 if(/^\d{8}$/.test(target)&&[...String(text).matchAll(/\b\d{5}[ -]?\d{3}\b/g)].some(([v])=>v.replace(/\D/g,'')!==target))return false
 return new RegExp('(?:^|[^A-Z0-9])'+target.split('').join('[ -]?')+'(?:[^A-Z0-9]|$)','i').test(text||'')
}
function postalOptionMatches(text,postal){
 const target=postal.replace(/[^A-Za-z0-9]/g,'').toUpperCase()
 if(!target||!postalMatches(text,postal))return false
 const code=target.split('').join('[ -]?'),label='(?:CEP|Postal code|Código postal|Zip(?: code)?|Postcode)'
 // City-first suggestions need an explicit postal label. Do not match an
 // arbitrary number, a partial code or one end of a range in an address.
 return new RegExp('^\\s*(?:'+label+'\\s*:?\\s*)?'+code+'(?:[^A-Z0-9]|$)','i').test(text)||
  new RegExp('\\b'+label+'\\s*:?\\s*'+code+'\\s*$','i').test(text)
}
// Some flag popovers show a magnifier rather than a named CEP dropdown.
// Stay inside the verified shipping panel. Never type in a global search.
async function postalControl(panel,postal){
 const named=await labeledControl(panel,postalLabel)
 if(named)return named
 if(postal){
  const selected=await uniqueVisible(panel.locator('button,[role=button],[role=combobox],[data-role=postal-select],[class*="select--selector"]').filter({hasText:new RegExp(postal.replace(/[^A-Za-z0-9]/g,'').split('').join('[ -]?'),'i')}))
  if(selected&&postalMatches(await selectedLabel(selected),postal))return selected
 }
 const picker=await outerVisible(panel.locator('[data-role="postal-select"],[class*="postal--trigger"],[class*="zip-code--selector"],[class*="cep--selector"],button:has([data-icon="search"]),button:has([class*="icon-search" i]),[role=combobox]:has([class*="search" i]),[class*="select--selector"]:has([class*="search" i]),[role=button]:has([data-icon="search"]),[aria-controls]:has-text("CEP")'))
 if(!picker||!await picker.evaluate(renderedControl))return null
 if(!await labeledControl(panel,countryLabel)||!await labeledControl(panel,currencyLabel))return null
 return await picker.evaluate(e=>!e.closest('form,a')&&!e.hasAttribute('formaction')&&!/produto|product|language|idioma|moeda|currency|country|país/i.test([e.innerText,e.getAttribute('aria-label')].join(' ')))?picker:null
}
async function postalInput(scope){return await uniqueVisible(scope.getByRole('textbox',{name:postalLabel}))||await uniqueVisible(scope.locator('input[autocomplete~=postal-code],input[name=zipCode i],input[name=cep i]'))||await uniqueVisible(scope.locator('input[placeholder*="CEP" i],input[placeholder*="postal code" i],input[placeholder*="código postal" i],input[placeholder*="zip code" i],input[placeholder*="postcode" i]'))}
async function fillPanelPostal(page,panel,postal,trace={}){
 const findCombo=()=>postalControl(panel,postal)
 let combo=await findCombo()
 trace.postalControlFound=!!combo
 let input=await postalInput(panel)
 for(let i=0;i<8&&!input&&!combo;i++){
  await sleep(130);await guard(page)
  combo=await findCombo();input=await postalInput(panel)
 }
 if(combo){
  const id=await combo.getAttribute('id')
  if(id&&/^[\w.-]{1,80}$/.test(id))combo=panel.locator('[id='+JSON.stringify(id)+']')
 }
 trace.postalControlFound=!!combo
 const allowPortal=!await hasVisible(page.locator(DROPDOWN))
 if(!input&&combo){
  if(await combo.evaluate(e=>e.matches('input:not([readonly]):not([disabled])')).catch(()=>false))input=combo
  else{
   // Some panels reveal a sibling field below the magnifier without
   // linking it via aria-controls. Never use a pre-existing search box.
   const initiallyEmpty=!await hasVisible(panel.locator(EDITABLE))
   await guard(page);await combo.click({timeout:2000})
   for(let i=0;i<24&&!input;i++){
    await guard(page)
    const current=await findCombo()||combo,menu=await optionScope(page,panel,current,allowPortal)
    input=await postalInput(panel)||await uniqueVisible(current.locator(EDITABLE))||(menu&&(await postalInput(menu)||await uniqueVisible(menu.locator(EDITABLE))))
    if(!input&&initiallyEmpty){
     const revealed=await uniqueVisible(panel.locator(EDITABLE))
     if(revealed&&await revealed.evaluate(e=>!e.closest('form')&&!e.autocomplete.match(/password|username|email/)&&
      (e.type==='search'||e.type==='text'&&/^(?:Buscar|Pesquisar|Search)$/i.test(e.placeholder.trim()))))input=revealed
    }
    if(!input&&i<23)await sleep(150)
   }
  }
 }
 trace.postalInputFound=!!input
 if(!input)return false
 await guard(page)
 // A store dropdown can subscribe to key events rather than input alone.
 // Enter the requested code once through its verified visible input.
 if(!await input.evaluate(e=>e.tagName==='INPUT'&&!e.disabled&&!e.readOnly&&!e.closest('[role="search"],[hidden],[inert]')&&!/product|produto|artículo/i.test([e.placeholder,e.getAttribute('aria-label')].join(' '))))return false
 await input.fill('',{timeout:2000})
 await input.pressSequentially(postal,{timeout:3000})
 const expectsMenu=combo||await input.evaluate(e=>e.hasAttribute('aria-controls')||e.getAttribute('aria-autocomplete')==='list'||e.type==='search')
 if(expectsMenu){
  for(let i=0;i<30;i++){
   await guard(page)
   const fresh=await findCombo()||combo||input,menu=await optionScope(page,panel,fresh,allowPortal),hit=await exactOptions(panel,menu,t=>postalOptionMatches(t,postal),100)
   if(hit.ambiguous){trace.postalSuggestion='ambiguous';return false}
   if(hit.option&&await hit.option.evaluate(e=>!e.closest('[aria-busy="true"]'))){
    const original=await hit.option.evaluate(renderedOptionText)
    // Recheck after the list settles. A second matching row can arrive late.
    await sleep(180);await guard(page)
    const final=await exactOptions(panel,menu,t=>postalOptionMatches(t,postal),100)
    if(final.ambiguous){trace.postalSuggestion='ambiguous';return false}
    if(!final.option||!await final.option.evaluate(e=>!e.closest('[aria-busy="true"]'))||await final.option.evaluate(renderedOptionText)!==original)continue
    trace.postalSuggestion='unique'
    await final.option.click({timeout:2000})
    return waitValue(page,async()=>await findCombo()||combo||input,t=>postalMatches(t,postal))
   }
   if(i<29)await sleep(180)
  }
  trace.postalSuggestion='none';return false
 }
 trace.postalSuggestion='direct';return postalMatches(await input.inputValue(),postal)
}
async function englishHeader(page){
 // A storefront may expose its shipping flag and language switcher as
 // separate controls. Prefer the destination trigger for postal edits.
 return await outerVisible(page.locator(flagSelector))||await uniqueVisible(page.getByRole('button',{name:localeHeader}))||
  await uniqueVisible(page.getByText(localeHeader,{exact:true}))||await triggerOf(page)
}
function currencyMatches(v){return currencyEvidence(v,{specific:true}).brl&&/^(?:R\$\s*)?BRL(?:\s*\(|\s|$)|^R\$\s*$|^(?:Brazilian Real|Real brasileiro|Real brasileño)\s*\(BRL\)$/i.test(String(v).trim())}
// Following a manual CAPTCHA, first wait for any saved selection to settle.
// A plain text summary is not a postal editor. Only open a recognizable picker.
async function hasDestinationPicker(page){
 return !!(await outerVisible(page.locator(flagSelector))||
  await uniqueVisible(page.getByRole('button',{name:localeHeader}))||
  await uniqueVisible(page.locator('#switcher-info[aria-haspopup], [data-role="shipping-settings"]')))
}
async function applyEnglishPanel(page,code,postal,trace){
 let panel=await panelOf(page)
 let header=await englishHeader(page)
 for(let i=0;postal&&i<10&&!panel&&!header;i++){
  await sleep(150);await guard(page)
  panel=await panelOf(page);header=await englishHeader(page)
 }
 trace.headerFound=!!header
 const opening=!panel&&!!header
 if(!panel&&header){await guard(page);await header.click({timeout:2500});for(let i=0;i<8&&!panel;i++){await guard(page);panel=await panelOf(page);if(!panel)await sleep(180)}}
 trace.panelFound=!!panel
 if(!panel)return null
 const findCurrency=()=>labeledControl(panel,currencyLabel),findCountry=()=>labeledControl(panel,countryLabel)
 if(!header&&!await findCurrency()&&!await labeledControl(panel,postalLabel))return null
 const matchesCountry=v=>String(v).trim().toUpperCase()===code||countryNames(code).includes(normal(v))||countryNames(code).includes(normal(String(v).replace(new RegExp('\\s*\\('+code+'\\)\\s*$','i'),'')))
 // A flag-only header can conceal an already saved destination after
 // manual verification. Never treat a panel the user left open as saved.
 if(opening&&postal){
  const saved=await savedSelection(page,panel,code,postal)
  if(saved?.countryVerified&&saved.postal==='applied'&&saved.currencyObserved){
   trace.savedPanelVerified=trace.countryMatched=trace.currencyControlFound=trace.currencyMatched=true
   await dismissSavedPanel(page,header,panel)
   return saved
  }
 }
 trace.countryMatched=await chooseControl(page,panel,findCountry,matchesCountry)
 if(!trace.countryMatched)return {countryVerified:false,postal:postal?'not_applied':'not_provided',currencyObserved:false}
 if(postal&&!await fillPanelPostal(page,panel,postal,trace))return {countryVerified:(await observeMarket(page,code)).countryVerified,postal:'not_applied',currencyObserved:(await observeMarket(page,code)).currencyObserved}
 // Country and CEP selection may replace the currency control. Always resolve it
 // after those stages, not from an earlier locator.
 trace.currencyControlFound=!!await findCurrency();trace.currencyMatched=trace.currencyControlFound&&await chooseControl(page,panel,findCurrency,currencyMatches,v=>currencyEvidence(v,{specific:true}).conflict)
 if(trace.currencyControlFound&&!trace.currencyMatched)return {countryVerified:false,postal:postal?'not_applied':'not_provided',currencyObserved:false}
 // Recheck selected country and any dropdown CEP after currency selection.
 if(!matchesCountry(await selectedLabel(await findCountry()))||(postal&&!postalMatches(await selectedLabel(await postalControl(panel,postal)||await postalInput(panel)),postal)))return {countryVerified:false,postal:postal?'not_applied':'not_provided',currencyObserved:false}
 const save=await uniqueVisible(panel.getByRole('button',{name:/^(?:Save|Salvar|Aplicar|Apply|Confirmar|Confirm|Guardar)$/i}))
 if(!save||trace.currencyControlFound&&!currencyMatches(await selectedLabel(await findCurrency())))return {countryVerified:false,postal:postal?'not_applied':'not_provided',currencyObserved:false}
 await guard(page);await save.click({timeout:2500});trace.saveClicked=true
 for(let i=0;i<8;i++){
  await guard(page);const o=await observeMarket(page,code,postal),p=postal?o.postal:'not_provided'
  if(o.countryVerified&&(!postal||p==='applied')&&o.currencyObserved)return {countryVerified:true,countryObserved:code,postal:p,currencyObserved:true}
  if(i<7)await sleep(180)
 }
 const observed=await observeMarket(page,code,postal),result=postal?observed.postal:'not_provided'
 if(observed.countryConflict||observed.postalConflict||observed.currencyConflict)return {...observed,postal:postal?'not_applied':'not_provided'}
 if(header&&!await panelOf(page)){
  const saved=await observeSavedPanel(page,code,postal)
  if(saved?.countryVerified&&saved.postal==='applied'&&saved.currencyObserved)trace.savedPanelVerified=true
  if(saved){if(saved.countryConflict||saved.currencyConflict)return {...saved,postal:postal?'not_applied':'not_provided'};if((observed.countryObserved&&observed.countryObserved!==code)||(saved.countryObserved&&saved.countryObserved!==code))return {countryVerified:false,countryObserved:saved.countryObserved||observed.countryObserved,postal:postal?'not_applied':'not_provided',currencyObserved:saved.currencyObserved||observed.currencyObserved};return {countryVerified:observed.countryVerified||saved.countryVerified,countryObserved:saved.countryObserved||observed.countryObserved,postal:postal?(result==='applied'||saved.postal==='applied'?'applied':'not_applied'):'not_provided',currencyObserved:observed.currencyObserved||saved.currencyObserved}}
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
 const result=await savedSelection(page,panel,code,postal)
 if(result)await dismissSavedPanel(page,header,panel)
 return result
}
async function dismissSavedPanel(page,header,panel){
 // A read-only check never submits a second time or dismisses a challenge.
 await guard(page)
 if(!await panel.isVisible())return
 await page.keyboard.press('Escape')
 if(await panel.isVisible()&&await header.isVisible()){
  await guard(page);await header.click({timeout:1000}).catch(()=>{})
 }
}
async function savedSelection(page,panel,code,postal){
 // Accept only stable, fully rendered fields in a freshly opened panel.
 // A dropdown in editing mode may still contain a search query.
 async function sample(){
  if(!await panel.isVisible()||await hasVisible(panel.locator(DROPDOWN))||
     await panel.evaluate(e=>!!e.closest('[aria-busy="true"]')))return null
  const country=await selectedLabel(await labeledControl(panel,countryLabel))
  const money=await selectedLabel(await labeledControl(panel,currencyLabel))
  const field=postal&&(await postalControl(panel,postal)||await postalInput(panel))
  const p=field?await selectedLabel(field):''
  const short=country.trim().toUpperCase(),evidence=countryCodes.includes(short)?{code:short,conflict:false}:countryEvidence(country)
  const currency=currencyEvidence(money,{specific:true}),verified=evidence.code===code
  return {countryVerified:verified,countryObserved:evidence.code,...(evidence.conflict?{countryConflict:true}:{}),
   postal:postal?(verified&&postalMatches(p,postal)?'applied':'not_applied'):'not_provided',
   currencyObserved:currencyMatches(money),...(currency.conflict?{currencyConflict:true}:{})}
 }
 const first=await sample()
 if(!first?.countryVerified||first.postal==='not_applied'||!first.currencyObserved)return first
 await sleep(180);await guard(page)
 const last=await sample()
 return JSON.stringify(first)===JSON.stringify(last)?last:null
}
async function verifyDestination(page,country='BR',postalCode=null){
 const code=normalizeCountry(country),postal=normalizePostal(code,postalCode)
 await guard(page)
 const observed=await observeMarket(page,code,postal),p=postal?observed.postal:'not_provided'
 if(observed.countryConflict||observed.postalConflict||observed.currencyConflict)return {...observed,postal:postal?'not_applied':'not_provided'}
 if(observed.countryObserved&&observed.countryObserved!==code)return {...observed,postal:postal?'not_applied':'not_provided'}
 if(observed.countryVerified&&p!=='not_applied'&&observed.currencyObserved)return {...observed,postal:p}
 const saved=await observeSavedPanel(page,code,postal)
 if(saved?.countryConflict||saved?.currencyConflict||saved?.countryObserved&&saved.countryObserved!==code)return saved
 return saved?{countryVerified:observed.countryVerified||saved.countryVerified,countryObserved:saved.countryObserved||observed.countryObserved,postal:postal?(p==='applied'||saved.postal==='applied'?'applied':'not_applied'):'not_provided',currencyObserved:observed.currencyObserved||saved.currencyObserved}:{...observed,postal:p}
}
async function applyDestination(page,{country='BR',postalCode=null}={}){
 const code=normalizeCountry(country),postal=normalizePostal(code,postalCode)
 await guard(page)
 let outcome;const trace={strategy:'visible-panel',headerFound:false,panelFound:false,countryMatched:false,postalControlFound:false,postalInputFound:false,postalSuggestion:postal?'not_checked':'not_required',currencyControlFound:false,currencyMatched:false,saveClicked:false}
 try{outcome=await applyEnglishPanel(page,code,postal,trace)}catch(e){if(e.code==='not_found'||['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message))throw e;outcome={countryVerified:false,postal:postal?'not_applied':'not_provided',currencyObserved:false}}
 if(!outcome){trace.strategy='legacy';const countryVerified=await applyCountry(page,code),result=postal?(countryVerified?await applyPostal(page,code,postal):'not_applied'):'not_provided';const o=await observeMarket(page,code,postal);outcome={countryVerified:countryVerified&&!o.countryConflict&&(!o.countryObserved||o.countryObserved===code),countryObserved:o.countryObserved,postal:postal&&o.postalConflict?'not_applied':result,currencyObserved:o.currencyObserved}}
 return {...outcome,diagnostic:{...trace,verified:outcome.countryVerified===true&&(!postal||outcome.postal==='applied')&&outcome.currencyObserved===true},manualAction:!outcome.countryVerified?'In Chrome open Ship to, select the country, confirm the postal code and save.':postal&&outcome.postal!=='applied'?'In Chrome select your exact postal code suggestion, check the country and BRL, then save.':!outcome.currencyObserved?'In Chrome choose BRL and save the destination.':null}
}
// Compatibility for existing Brazilian callers; new caller verifies country first.
const applyCep=(page,value)=>applyPostal(page,'BR',normalizeCep(value))
module.exports={hasDestinationPicker,guard,observeResponse,destinationSummary,trafficBlocked,trafficError,verifyDestination,observePostal,applyCep,applyPostal,applyCountry,applyDestination,observeMarket,uniqueVisible,selectedLabel,exactOptions,currencyMatches}
