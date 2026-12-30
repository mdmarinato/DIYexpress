'use strict'
const {normalizeCep}=require('./offer-data.cjs')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const localeSelector='#switcher-info:visible,[data-role="switcher-info"]:visible,[class*="ship-to"]:visible,[class*="delivery-address"]:visible'
async function observeMarket(page){
 try{const texts=await page.locator(localeSelector).allInnerTexts(),text=texts.join(' ');return {countryVerified:/\b(?:Brasil|Brazil)\b/i.test(text),currencyObserved:/\bBRL\b|R\$/i.test(text)}}catch{return {countryVerified:false,currencyObserved:false}}
}
async function guard(page){
 const url=new URL(page.url())
 if(url.protocol!=='https:'||!/(^|\.)aliexpress\.com$/i.test(url.hostname))throw Error('Destino externo')
 if(/captcha|punish|login\.|signin|\/login/i.test(url.hostname+url.pathname)||await page.locator('iframe[src*="captcha" i]:visible,#nocaptcha:visible,[class*="captcha"]:visible').count())throw Error('VERIFICAR')
 if(await page.getByText(/^(Access Denied|Forbidden|Request blocked|Site Unavailable|Too Many Requests|Acesso negado|Acesso bloqueado)$/i,{exact:true}).first().isVisible())throw Error('BLOQUEADO')
}
// Somente controles visíveis da loja. Não alteramos cookies, parâmetros de URL ou APIs internas.
async function uniqueVisible(loc){
 try{
  const n=await loc.count()
  if(n>25)return null
  const list=[]
  for(let i=0;i<n;i++){const x=loc.nth(i);if(await x.isVisible())list.push(x)}
  return list.length===1?list[0]:null
 }catch{return null}
}
async function applyCep(page,value){
 const cep=normalizeCep(value)
 if(!cep)return 'not_provided'
 const findInput=async()=>await uniqueVisible(page.getByRole('textbox',{name:/^(?:CEP|Código postal|Postal code|Zip code)(?:\s*\*)?$/i}))||await uniqueVisible(page.locator('input[placeholder="CEP" i], input[placeholder*="código postal" i], input[placeholder*="postal code" i], input[placeholder*="zip code" i]'))
 try{
  await guard(page)
  let input=await findInput()
  if(!input){
   const trigger=await uniqueVisible(page.getByRole('button',{name:/^(?:Enviar para|Entrega em|Ship to)(?:\b.*)?$/i}))||await uniqueVisible(page.locator('#switcher-info,[data-role="switcher-info"]'))
   if(!trigger)return 'not_applied'
   await trigger.click({timeout:2500})
   for(let i=0;i<8&&!input;i++){await guard(page);input=await findInput();if(!input)await sleep(180)}
  }
  if(!input)return 'not_applied'
  // Apenas controles rotulados como CEP. Sem tentativa de selecionar endereços de conta.
  const dialog=await uniqueVisible(page.getByRole('dialog'))
  const scope=dialog||page
  const submit=await uniqueVisible(scope.getByRole('button',{name:/^(?:Confirmar|Salvar|Aplicar|OK|Save|Apply|Confirm)$/i}))
  if(!submit)return 'not_applied'
  await guard(page)
  await input.fill(cep,{timeout:2000})
  await submit.click({timeout:2500})
  // Confirmação exige CEP legível fora do formulário; campo preenchido sozinho não prova aplicação.
  const formatted=cep.slice(0,5)+'-'+cep.slice(5)
  for(let i=0;i<8;i++){
   await guard(page)
   const text=await page.locator(localeSelector).allInnerTexts()
   if(text.some(s=>s.includes(formatted)||new RegExp('(?:^|\\D)'+cep+'(?:\\D|$)').test(s)))return 'applied'
   if(i<7)await sleep(180)
  }
  return 'not_applied'
 }catch(e){if(['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message))throw e;return 'not_applied'}
}
module.exports={applyCep,observeMarket}
