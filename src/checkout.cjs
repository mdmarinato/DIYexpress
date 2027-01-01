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
// Supplement the user's review with contradictions visible in order rows.
// Names, account data, links and cart contents stay in the browser. Sites
// without structured rows still require explicit manual verification.
async function conflictingLines(page,items){
 return page.evaluate(plan=>{
  const selector='[data-role="checkout-item"],[data-role="order-item"],[data-testid="checkout-item"],[data-testid="order-item"],.order-item,[class*="order-item--container"],[class*="order-product--container"]'
  const visible=node=>!node.closest('[hidden],[aria-hidden="true"],[inert],dialog,del,s,strike,[role="dialog"],[class*="recommend" i],[class*="payment" i],[class*="address" i]')&&
   node.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&node.getClientRects().length>0
  const found=[...document.querySelectorAll(selector)].filter(visible)
  if(found.length>240)return true
  const rows=found.filter(row=>!found.some(other=>other!==row&&other.contains(row)))
  if(rows.length>120)return true
  const clean=value=>value.normalize('NFC').trim().replace(/\s+/g,' ')
  const expected=plan.map(({id,variant,packs})=>({id,variant:clean(variant),packs}))
  const observed=[]
  for(const row of rows){
   const fields=selector=>[...row.querySelectorAll(selector)].filter(visible)
   const ids=new Set()
   const id=row.getAttribute('data-product-id')
   if(/^\d{7,20}$/.test(id))ids.add(id)
   for(const a of fields('a[href*="/item/"]')){
    const url=new URL(a.href,document.baseURI)
    const product=/^\/item\/(\d{7,20})\.html$/.exec(url.pathname)
    if(product&&url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&/(^|\.)aliexpress\.com$/.test(url.hostname))ids.add(product[1])
   }
   if(ids.size>1)return true
   if(ids.size===0)continue
   const [product]=ids
   const variants=fields('[data-role="variant"],[data-testid="variant"],[data-role="sku-label"]').map(e=>clean(e.innerText)).filter(Boolean)
   const counts=fields('[data-role="quantity"],[data-testid="quantity"],input[name="quantity"]')
    .map(e=>String(e.value??e.innerText).trim())
    .map(s=>Number(/^(?:(?:quantidade|cantidad|qty|quantity)\s*:?\s*|[x×]\s*)?(\d{1,4})$/i.exec(s)?.[1]))
   if(counts.some(n=>!n||n!==counts[0])||variants.some(v=>v!==variants[0]))return true
   const variant=variants[0]
   if(!expected.some(x=>x.id===product&&(!variant||x.variant===variant)))return true
   observed.push({id:product,variant,packs:counts[0]})
  }
  // An unsupported layout still calls for manual confirmation. Once any
  // product is identified, a partial list cannot verify the full subtotal.
  if(!observed.length)return false
  if(observed.length!==rows.length)return true
  const sum=lines=>lines.reduce((n,row)=>n+row.packs,0)
  const contradicts=(want,actual)=>!actual.length||actual.length>sum(want)||
   (actual.every(row=>row.packs)&&sum(actual)!==sum(want))
  for(const id of new Set(expected.map(x=>x.id))){
   const want=expected.filter(x=>x.id===id),actual=observed.filter(x=>x.id===id)
   if(contradicts(want,actual))return true
   for(const variant of new Set(want.map(x=>x.variant))){
    const exact=want.filter(x=>x.variant===variant),shown=actual.filter(x=>x.variant===variant)
    if(actual.every(x=>x.variant)&&contradicts(exact,shown))return true
    if(shown.reduce((n,x)=>n+(x.packs??1),0)>sum(exact))return true
   }
  }
  return false
 },items)
}
function plan(items){
 if(!Array.isArray(items)||!items.length||items.length>120)stop('plan')
 return items.map(({id,variant,packs,price})=>{
  if(typeof id!=='string'||!/^\d{7,20}$/.test(id)||typeof variant!=='string'||!variant.trim()||variant.length>120||/[\p{Cc}\p{Cf}]/u.test(variant)||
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
  let dispatched=false
  const result=(state,current=null)=>({state,current,attempts:[...attempts.values()],...(dispatched?{dispatched:true}:{})})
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
    const key=JSON.stringify([item.id,item.variant.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')])
    if(data.confirmed!==true||sent.has(key))stop('manual')
    // A click may reach the store even if Playwright later times out.
    await verifiedAdd(page,item,check,()=>{
     if(aborted||!session||sent.has(key))stop('manual')
     dispatched=true
     sent.add(key)
    })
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
    if(await conflictingLines(page,items))stop('basket')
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
