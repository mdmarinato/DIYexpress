'use strict'
// Explicit, one-shot public listing check. No personal profile, store controls,
// cookie import, search retries, checkout session or changes to the catalog.
const {read,failureCode,terminalMessage}=require('./crawler.cjs')
const {guard,observeResponse,destinationSummary}=require('./market-locale.cjs')
const {findChrome}=require('./browser.cjs')
const catalog=require('./links.json')
const samples=['1005009467601125','1005013813202355']
function listingIds(args){
 const ids=args.length?args:samples
 if(ids.length>2||!ids.every(id=>typeof id==='string'&&/^\d{7,20}$/.test(id)&&Object.hasOwn(catalog,id)))
  throw Error('Choose one or two numeric listing IDs from src/links.json.')
 return [...new Set(ids)]
}
function permitted(request,page,id){
 const url=new URL(request.url())
 if(request.method()!=='GET'||url.protocol!=='https:'||url.username||url.password||url.port)return false
 if(request.isNavigationRequest())return request.frame()===page.mainFrame()&&url.href==='https://pt.aliexpress.com/item/'+id+'.html'
 return ['script','stylesheet','image','font'].includes(request.resourceType())&&
  /(^|\.)(?:aliexpress\.com|alicdn\.com|aliexpress-media\.com)$/.test(url.hostname)&&
  !/cart|checkout|purchase|order|payment|login|sign-?in/i.test(url.pathname)
}
function evidence(item,market){
 const offer=item.offers?.[0],priced=!market.currencyConflict&&!item.priceAmbiguous&&Number.isSafeInteger(offer?.priceCents)&&offer.priceCents>0
 const pack=priced&&offer.priceEvidence==='variant'&&Number.isSafeInteger(offer.packPriceCents)&&offer.packPriceCents>0
 const destination=!!(market.countryVerified&&market.currencyObserved&&!market.countryConflict&&!market.currencyConflict)
 return {
  listingCents:priced?offer.priceCents:null,priceBasis:priced?offer.priceBasis:null,
  variant:priced&&offer.priceEvidence==='variant'?offer.variant:null,
  packQuantity:pack?offer.quantity:null,packCents:pack?offer.packPriceCents:null,
  brazilAndBRL:destination,shippingCents:destination&&pack?offer.shippingCents:null,
  taxCents:destination&&pack?offer.taxCents:null,
  deliveredCents:destination&&pack&&!offer.deliveryConflict?offer.totalCents:null
 }
}
async function inspect(context,ids){
 const page=await context.newPage()
 const output=[]
 let active=null
 await context.route('**/*',route=>{
  try{if(active&&permitted(route.request(),page,active))return route.fallback()}catch{}
  return route.abort()
 })
 await context.routeWebSocket('**/*',socket=>socket.close())
 page.on('response',r=>observeResponse(page,r))
 for(const id of listingIds(ids)){
  const row={id,observedAt:new Date().toISOString()}
  try{
   if(active){await page.waitForTimeout(2000);await guard(page)}
   active=id
   // No target, country or postal input. Only inspect the current selection.
   const item=await read(page,{id})
   const market=await destinationSummary(page,'BR',null)
   if((await guard(page)).pathname!=='/item/'+id+'.html')throw Error('Destino externo')
   const observation=evidence(item,market)
   output.push({...row,...observation,status:observation.listingCents===null?'pending':'observed'})
   if(observation.listingCents===null)break
  }catch(error){
   const code=failureCode(error)
   output.push({...row,status:'stopped',code,message:terminalMessage(code),listingCents:null,deliveredCents:null})
   break
  }
 }
 return output
}
async function main(args){
 const ids=listingIds(args)
 const {chromium}=require('playwright-core')
 const browser=await chromium.launch({executablePath:findChrome(),headless:true,chromiumSandbox:true})
 try{
  const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:false,locale:'pt-BR'})
  const observations=await inspect(context,ids)
  console.log(JSON.stringify({version:require('./package.json').version,units:'BRL cents',observations},null,2))
  if(observations.some(o=>o.status!=='observed'))process.exitCode=2
 }finally{await browser.close()}
}
module.exports={main,inspect,evidence,listingIds}
