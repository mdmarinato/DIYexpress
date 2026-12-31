'use strict'
// Desktop-only, ephemeral shopping session. No account or checkout HTML leaves
// Chrome. Never click a purchase/payment action or remove a cart entry.
const {openManaged}=require('./browser.cjs')
const {guard,observeResponse}=require('./market-locale.cjs')
const {readSummary,reconciles}=require('./checkout-summary.cjs')
const {parseCodes,remainingCodes,testCodes}=require('./coupons.cjs')
const {MAX_CENTS}=require('./optimizer.js')
const {verifiedAdd}=require('./cart.cjs')
const CART='https://www.aliexpress.com/p/shoppingcart/index.html'
const reviewPath=/^\/(?:p\/trade\/(?:confirm|orderConfirm)(?:\.html)?|(?:p\/)?(?:order|trade)\/(?:confirm|review)(?:\.html)?|(?:p\/)?checkout(?:\/confirm|\/review|\.html)?)\/?$/i
const amount=x=>Number.isSafeInteger(x)&&x>=0&&x<=MAX_CENTS
function assess(summary,cap,extra=0){
 const {total}=summary
 const pending={...summary,budget:'pending',cost:null,remaining:null}
 if(!reconciles(summary)||!amount(extra)||(cap!==null&&!amount(cap))||!amount(total+extra))return pending
 const cost=total+extra
 return {...summary,cost,budget:cap===null?'uncapped':cost<=cap?'within':'over',remaining:cap===null?null:cap-cost}
}
const stop=code=>{throw Object.assign(Error(code),{checkout:code})}
const reviewCaption=/^(?:Checkout|Go to checkout|Ir para o checkout|Ir al checkout)(?:\s*\(\d+\))?$/i
function reviewButtonCaption(e){
 const rendered=node=>!node.closest('[hidden],[aria-hidden="true"],[inert]')&&node.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true
 if(!e.isConnected||e.tagName!=='BUTTON'||e.disabled||e.form||!rendered(e)||
    e.closest('form,a,[aria-disabled="true"],fieldset[disabled],[class*="payment" i],[class*="order-submit" i]')||
    e.hasAttribute('form')||e.hasAttribute('formaction')||e.type==='reset'||e.querySelectorAll('a,button,input,select,textarea').length)return null
 if(Array.from(e.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!rendered(child)))return null
 return e.innerText.trim().replace(/\s+/g,' ')
}
async function advanceReview(page,check,location){
 const next=page.getByRole('button',{name:reviewCaption}).filter({visible:true})
 if(await next.count()!==1)stop('navigate')
 const button=await next.elementHandle({timeout:1200})
 if(!button)stop('navigate')
 try{
  const caption=await button.evaluate(reviewButtonCaption)
  if(!caption||!reviewCaption.test(caption))stop('navigate')
  const current=await check()
  if(current.href!==location.href||current.pathname!=='/p/shoppingcart/index.html'||
     !await next.evaluateAll((nodes,target)=>nodes.length===1&&nodes[0]===target,button)||
     await button.evaluate(reviewButtonCaption)!==caption)stop('navigate')
  // One bound, revalidated native review button only. Never retry a
  // dispatched click, even when navigation is delayed or inconclusive.
  await button.click({timeout:3500})
  for(let i=0;i<8;i++){
   const arrived=await check()
   if(reviewPath.test(arrived.pathname))return
   if(arrived.pathname!=='/p/shoppingcart/index.html')stop('navigate')
   if(i<7)await page.waitForTimeout(150)
  }
  stop('navigate')
 }finally{await button.dispose().catch(()=>{})}
}
function plan(items){
 if(!Array.isArray(items)||!items.length||items.length>120)stop('plan')
 return items.map(({id,variant,packs,price})=>{
  if(typeof id!=='string'||!/^\d{7,20}$/.test(id)||typeof variant!=='string'||!variant.trim()||variant.length>120||
     !Number.isInteger(packs)||packs<1||packs>1000||!amount(price)||price===0)stop('plan')
  if(price>Math.floor(MAX_CENTS/packs))stop('plan')
  return {id,variant,packs,price}
 })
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
   if(data.items!==undefined&&JSON.stringify(plan(data.items))!==JSON.stringify(items))stop('changed')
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
    await advanceReview(page,check,location)
    return result('review')
   }
   if(!['read','test'].includes(data.action))stop('plan')
   const {cap,extra}=data
   if(!(cap===null||amount(cap))||!amount(extra))stop('plan')
   const planned=items.reduce((sum,x)=>sum+x.price*x.packs,0)
   if(!amount(planned))stop('plan')
   const verify=async()=>{
    const u=await check()
    if(!reviewPath.test(u.pathname)||u.href!==location.href)stop('navigate')
   }
   const read=async()=>{
    await verify()
    const s=await readSummary(page)
    await verify()
    if(data.action==='test'&&s.subtotal!==planned)stop('mismatch')
    return s
   }
   await verify()
   if(data.action==='test'){
    let codes,remaining
    try{codes=parseCodes(data.text);remaining=remainingCodes(codes,attempts.keys())}catch{stop('codes')}
    if(!codes.length)stop('codes')
    if(remaining.length)await testCodes(page,{codes:remaining,check:verify,read,delayMs,
     onResult:({code,status,summary})=>{
      if(!aborted)attempts.set(code.toUpperCase(),{code,status,summary})
     }})
   }
   const first=await read()
   await page.waitForTimeout(500)
   const last=await read()
   if(JSON.stringify(first)!==JSON.stringify(last))stop('unstable')
   // A matching subtotal is necessary but does not prove basket identity.
   // The user separately confirms the exact contents and address in Chrome.
   if(last.subtotal!==null&&last.subtotal!==planned)
    return result('mismatch',{...last,cost:null,budget:'pending',remaining:null})
   return result('summary',assess(last,cap,extra))
  }catch(e){
   if(e.message==='BLOQUEADO')blocked=true
   return result(blocked?'blocked':e.message==='VERIFICAR'?'verify':e.checkout||'pending')
  }finally{busy=false}
 }
 return {run,close,active:()=>!!session||busy}
}
module.exports={assess,createCheckout}
