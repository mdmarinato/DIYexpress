'use strict'
const {normalizeCep,normalizeCountry,normalizePostal}=require('./offer-data.cjs')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const localeSelector='#switcher-info:visible,[data-role="switcher-info"]:visible,[class*="ship-to--menuItem"]:visible,[class*="ship-to--area"]:visible,[class*="ship-to--summary"]:visible,[class*="delivery-address--summary"]:visible'
async function summaryTexts(page){return page.locator(localeSelector).evaluateAll(es=>es.filter(e=>!e.closest('[role="dialog"],dialog,[role="listbox"],[role="option"]')&&!e.querySelector('select,[role="listbox"],[role="option"]')).map(e=>[e.innerText,e.getAttribute('aria-label'),...Array.from(e.querySelectorAll('img[alt]')).filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden').map(x=>x.alt)].filter(Boolean).join(' ')))}
const normal=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const countryNames=code=>[...new Set(['en','pt-BR','es'].map(l=>new Intl.DisplayNames([l],{type:'region'}).of(code)).filter(Boolean).map(normal))]
function countryIn(text,code){const x=' '+normal(text)+' ';return countryNames(code).some(n=>x.includes(' '+n+' '))}
async function observeMarket(page,country='BR'){
 try{const texts=await summaryTexts(page),text=texts.join(' ');return {countryVerified:countryIn(text,normalizeCountry(country)),currencyObserved:/\bBRL\b|R\$/i.test(text)}}catch{return {countryVerified:false,currencyObserved:false}}
}
async function guard(page){
 const url=new URL(page.url())
 if(url.protocol!=='https:'||!/(^|\.)aliexpress\.com$/i.test(url.hostname))throw Error('Destino externo')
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
 }catch(e){if(['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message))throw e;return false}
}
async function observePostal(page,country,value){const postal=normalizePostal(country,value);if(!postal)return 'not_provided';if(!(await observeMarket(page,country)).countryVerified)return 'not_applied';try{const target=postal.replace(/[^A-Za-z0-9]/g,'').toUpperCase(),expression=new RegExp('(?:^|[^A-Z0-9])'+target.split('').join('[ -]?')+'(?:[^A-Z0-9]|$)','i');return (await summaryTexts(page)).some(s=>expression.test(s))?'applied':'not_applied'}catch{return 'not_applied'}}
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
 }catch(e){if(['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message))throw e;return 'not_applied'}
}
async function applyDestination(page,{country='BR',postalCode=null}={}){
 const code=normalizeCountry(country),postal=normalizePostal(code,postalCode)
 const countryVerified=await applyCountry(page,code)
 const result=postal?(countryVerified?await applyPostal(page,code,postal):'not_applied'):'not_provided'
 return {countryVerified,postal:result,manualAction:!countryVerified?'No Chrome, abra Enviar para / Ship to, selecione o país correto e confirme. Depois, localize o CEP/código postal e confirme; atualize a pesquisa.':postal&&result!=='applied'?'No Chrome, abra Enviar para / Ship to, informe o CEP/código postal e confirme. Depois, atualize a pesquisa.':null}
}
// Compatibility for existing Brazilian callers; new caller verifies country first.
const applyCep=(page,value)=>applyPostal(page,'BR',normalizeCep(value))
module.exports={observePostal,applyCep,applyPostal,applyCountry,applyDestination,observeMarket}
