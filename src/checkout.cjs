'use strict'
// Desktop-only, ephemeral shopping session. No account or checkout HTML leaves
// Chrome. Never click a purchase/payment action or remove a cart entry.
const {openManaged}=require('./browser.cjs')
const {guard,observeResponse}=require('./market-locale.cjs')
const {inspectSku,selectedSkuEvidence}=require('./sku-target.cjs')
const {parsePrice}=require('./offer-data.cjs')
const {readSummary}=require('./checkout-summary.cjs')
const {parseCodes,testCodes}=require('./coupons.cjs')
const {MAX_CENTS}=require('./optimizer.js')
const {matches}=require('./cart.cjs')
const CART='https://www.aliexpress.com/p/shoppingcart/index.html'
const reviewPath=/^\/(?:p\/trade\/(?:confirm|orderConfirm)(?:\.html)?|(?:p\/)?(?:order|trade)\/(?:confirm|review)(?:\.html)?|(?:p\/)?checkout(?:\/confirm|\/review|\.html)?)\/?$/i
const amount=x=>Number.isSafeInteger(x)&&x>=0&&x<=MAX_CENTS
function assess(summary,cap,extra=0){
 const {subtotal,shipping,tax,discount,total}=summary
 const pending={...summary,budget:'pending',cost:null,remaining:null}
 if(![subtotal,shipping,tax,total,extra].every(amount)||!subtotal||
    (discount!==null&&!amount(discount))||(cap!==null&&!amount(cap)))return pending
 // A missing discount row is acceptable only if the visible total reconciles
 // exactly without one. Do not infer an unobserved saving.
 const gross=subtotal+shipping+tax
 if(gross-(discount??0)!==total||!amount(total+extra))return pending
 const cost=total+extra
 return {...summary,cost,budget:cap===null?'uncapped':cost<=cap?'within':'over',remaining:cap===null?null:cap-cost}
}
const stop=code=>{throw Object.assign(Error(code),{checkout:code})}
function plan(items){
 if(!Array.isArray(items)||!items.length||items.length>120)stop('plan')
 return items.map(({id,variant,packs,price})=>{
  if(typeof id!=='string'||!/^\d{7,20}$/.test(id)||typeof variant!=='string'||!variant.trim()||variant.length>120||
     !Number.isInteger(packs)||packs<1||packs>1000||!amount(price)||price===0)stop('plan')
  return {id,variant,packs,price}
 })
}
async function verifiedAdd(page,item,check){
 const validate=async()=>{
  await check()
  if(!matches(page.url(),item.id)||item.packs!==1)stop('manual')
  const sku=selectedSkuEvidence(await inspectSku(page))
  if(sku?.label!==item.variant)stop('manual')
  const prices=await page.locator('[class*="price--current"]:visible,[class*="price-default--current"]:visible,[data-role="product-current-price"]:visible').evaluateAll(nodes=>nodes.map(e=>{
   const before=e.previousSibling?.textContent?.trim()||'',after=e.nextSibling?.textContent?.trim()||''
   if(e.closest('s,del,dialog,form,[class*="recommend" i],[class*="shipping" i]')||
      /(?:from|a partir de|desde|save|discount|desconto|descuento|frete|shipping|env[ií]o|cupom|coupon|total)\s*:?$/i.test(before)||
      /^(?:\/|per\b|por\b|each\b|cada\b|[-–—])/i.test(after))return ''
   return e.innerText
  }))
  const qty=page.locator('[class*="quantity" i] input:visible,[data-role="quantity"]:visible,input[type="number"]:visible')
  if(prices.length!==1||parsePrice(prices[0])!==item.price||/\//.test(prices[0])||
     await qty.count()!==1||await qty.inputValue().catch(()=>null)!=='1')stop('manual')
 }
 await validate()
 const button=page.getByRole('button',{name:/^(?:Add to cart|Adicionar ao carrinho|Añadir al carrito|Agregar al carrito)$/i}).filter({visible:true})
 if(await button.count()!==1)stop('manual')
 const handle=await button.elementHandle({timeout:1000})
 await validate()
 if(!await handle.evaluate(e=>e.isConnected&&!e.closest('form,a')&&/^(?:Add to cart|Adicionar ao carrinho|Añadir al carrito|Agregar al carrito)$/i.test(e.innerText.trim())))stop('manual')
 await handle.click({timeout:3000})
}
function createCheckout({launch=openManaged,delayMs}={}){
 let session,page,items=[],busy=false,blocked=false,aborted=false
 const attempts=new Map(),sent=new Set()
 const close=async()=>{
  aborted=true
  const old=session
  session=page=null
  items=[];sent.clear();attempts.clear()
  if(old)await old.close()
 }
 const check=async()=>{
  if(aborted||!page||page.isClosed())stop('closed')
  if(blocked)stop('blocked')
  return guard(page)
 }
 const visit=async url=>{
  const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000})
  await page.bringToFront()
  await guard(page,{status:response?.status()})
 }
 async function run(data){
  if(data.action==='close'){await close();return {state:'closed'}}
  if(busy)return {state:'busy'}
  busy=true
  const result=(state,current=null)=>({state,current,attempts:[...attempts.values()]})
  try{
   if(data.action==='open'){
    if(session)stop('already')
    items=plan(data.items)
    aborted=blocked=false
    const opened=await launch()
    if(aborted){await opened.close();stop('closed')}
    session=opened
    page=session.context.pages()[0]||await session.context.newPage()
    page.on('response',r=>observeResponse(page,r))
    await visit(CART)
    return result('login')
   }
   const location=await check()
   if(data.action==='cart'){await visit(CART);return result('cart')}
   if(data.action==='item'||data.action==='add'){
    if(!Number.isInteger(data.index)||!items[data.index])stop('plan')
    const item=items[data.index]
    if(JSON.stringify(item)!==JSON.stringify(data.expected))stop('already')
    if(data.action==='item'){
     await visit('https://pt.aliexpress.com/item/'+item.id+'.html')
     return result('select')
    }
    const key=JSON.stringify([item.id,item.variant])
    if(data.confirmed!==true||sent.has(key))stop('manual')
    // A click may reach the store even if Playwright later times out.
    sent.add(key)
    await verifiedAdd(page,item,check)
    return result('sent')
   }
   if(data.confirmed!==true)stop('confirm')
   if(data.action==='review'){
    if(location.pathname!=='/p/shoppingcart/index.html')stop('cart')
    const next=page.getByRole('button',{name:/^(Checkout|Go to checkout|Ir para o checkout|Ir al checkout)(?:\s*\(\d+\))?$/i}).filter({visible:true})
    if(await next.count()!==1)stop('navigate')
    if((await check()).pathname!=='/p/shoppingcart/index.html')stop('navigate')
    await next.click({timeout:3500})
    return result('review')
   }
   if(!['read','test'].includes(data.action))stop('plan')
   const {cap,extra}=data
   if(!(cap===null||amount(cap))||!amount(extra))stop('plan')
   const verify=async()=>{
    const u=await check()
    if(!reviewPath.test(u.pathname)||u.href!==location.href)stop('navigate')
   }
   const read=async()=>{await verify();const s=await readSummary(page);await verify();return s}
   await verify()
   if(data.action==='test'){
    let codes
    try{codes=parseCodes(data.text)}catch{stop('codes')}
    if(!codes.length)stop('codes')
    const remaining=codes.filter(c=>!attempts.has(c.toUpperCase()))
    if(remaining.length)await testCodes(page,{codes:remaining,check:verify,read,delayMs,
     onResult:({code,status,summary})=>{
      if(!aborted)attempts.set(code.toUpperCase(),{code,status,summary})
     }})
   }
   const first=await read()
   await page.waitForTimeout(500)
   const last=await read()
   if(JSON.stringify(first)!==JSON.stringify(last))stop('unstable')
   return result('summary',assess(last,cap,extra))
  }catch(e){
   if(e.message==='BLOQUEADO')blocked=true
   return result(blocked?'blocked':e.message==='VERIFICAR'?'verify':e.checkout||'pending')
  }finally{busy=false}
 }
 return {run,close,active:()=>!!session||busy}
}
module.exports={assess,createCheckout}
