'use strict'
const fs = require('node:fs')
const {createInterface} = require('node:readline/promises')
const {MAX_CENTS,parseBRL}=require('./optimizer.js')
const {guard,observeResponse}=require('./market-locale.cjs')
const {inspectSku,selectedSkuEvidence}=require('./sku-target.cjs')
const {parsePrice}=require('./offer-data.cjs')
const exactVariant=value=>typeof value==='string'&&!!value.trim()&&value.length<=120&&!/[\p{Cc}\p{Cf}]/u.test(value)
const money = c => 'R$ ' + (c/100).toFixed(2).replace('.',',')
const cart = 'https://www.aliexpress.com/p/shoppingcart/index.html'
function validate({items,cap}) {
  if (!Number.isSafeInteger(cap) || cap<0 || cap>MAX_CENTS) throw Error('Invalid budget. Enter a budget in cents within the technical limit.')
  if (!Array.isArray(items) || !items.length || items.length>120) throw Error('Select between 1 and 120 paid lots.')
  let sum=0
  for(const x of items){
    if(!x || typeof x.id!=='string' || !/^\d{7,20}$/.test(x.id) || typeof x.name!=='string' ||
        !x.name.trim() || /[\p{Cc}\p{Cf}]/u.test(x.name) || !Number.isSafeInteger(x.c) || x.c<1 || x.c>MAX_CENTS)
      throw Error('Invalid lot. Check ID, variant name and pack price in the dashboard.')
    // Old plans only have a display name. Retain them for assisted review,
    // but never infer a SKU from that name or permit its automatic add.
    if(x.variant!=null&&!exactVariant(x.variant))throw Error('Invalid exact variant in the plan.')
    const packs=x.packs??1
    if(!Number.isSafeInteger(packs)||packs<1||packs>1000)throw Error('Invalid pack quantity.')
    if(x.c>Math.floor((cap-sum)/packs))throw Error('Subtotal above budget. Revise the selection in the dashboard.')
    sum+=x.c*packs
  }
  if(sum>cap)throw Error('Subtotal above budget. Revise the selection in the dashboard.')
  return {items,cap,sum}
}
function cents(v){
  try{return parseBRL(v)}catch{return 0}
}
function matches(url,id){
  try{
    const u=new URL(url)
    return u.protocol==='https:' && !u.username&&!u.password&&!u.port
        && ['pt.aliexpress.com','www.aliexpress.com','aliexpress.com'].includes(u.hostname)
        && u.pathname==='/item/'+id+'.html'
  }catch{return false}
}
const manual=()=>{throw Object.assign(Error('manual'),{checkout:'manual'})}
async function verifiedAdd(page,item,check,beforeDispatch){
 const validate=async()=>{
  await check()
  if(!matches(page.url(),item.id)||item.packs!==1||!exactVariant(item.variant)||!Number.isSafeInteger(item.price)||item.price<1||item.price>MAX_CENTS)manual()
  const sku=selectedSkuEvidence(await inspectSku(page))
  if(sku?.label!==item.variant)manual()
  const prices=await page.locator('[class*="price--current"]:visible,[class*="price-default--current"]:visible,[data-role="product-current-price"]:visible').evaluateAll(nodes=>nodes.map(e=>{
   const rendered=el=>!el.closest('[hidden],[aria-hidden="true"],[inert]')&&el.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true
   if(!rendered(e)||Array.from(e.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!rendered(child)))return ''
   const adjacent=(el,dir)=>{for(let n=el[dir];n;n=n[dir]){const value=n.nodeType===1?rendered(n)?n.innerText:'':n.textContent;if(value?.trim())return value.trim()}return ''}
   if(e.closest('s,del,strike,dialog,form,[class*="recommend" i],[class*="shipping" i]'))return ''
   let scope=null
   for(let parent=e.parentElement,depth=0;parent&&depth<4&&!['BODY','HTML','MAIN'].includes(parent.tagName);parent=parent.parentElement,depth++)if(parent.matches?.('[class*="price" i],[data-role*="price" i],[data-testid*="price" i]'))scope=parent
   for(let node=e,depth=0;node&&depth<5&&!['BODY','HTML','MAIN'].includes(node.tagName);node=node.parentElement,depth++){
    const before=adjacent(node,'previousSibling'),after=adjacent(node,'nextSibling')
    if(/(?:from|starting (?:at|from)|a partir de|desde|save|discount|desconto|descuento|frete|shipping|env[ií]o|cupom|coupon|tax|impostos?|total)\s*:?$/i.test(before)||
       /^(?:\/|per\b|por\b|each\b|cada\b|[-–—]|(?:to|a|até)\s+(?:R\$|BRL|\d)|\d+\s*[x×]|(?:in|em|en)\s+\d+\s*(?:[x×]|installments?|parcelas?|cuotas?)|monthly\b|mensal\b|mensual\b|installments?\b|parcelas?\b|cuotas?\b)/i.test(after))return ''
    if(node===scope)break
   }
   return e.innerText
  }))
  const qty=page.locator('[class*="quantity" i] input:visible,[data-role="quantity"]:visible,input[type="number"]:visible')
  const quantities=await qty.evaluateAll(nodes=>nodes.map(e=>e.tagName==='INPUT'&&
   !e.closest('[hidden],[aria-hidden="true"],[inert]')&&e.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true?e.value:null))
  if(prices.length!==1||parsePrice(prices[0])!==item.price||/\//.test(prices[0])||
     quantities.length!==1||quantities[0]!=='1')manual()
 }
 await validate()
 const button=page.getByRole('button',{name:/^(?:Add to cart|Adicionar ao carrinho|Añadir al carrito|Agregar al carrito)$/i}).filter({visible:true})
 if(await button.count()!==1)manual()
 const handle=await button.elementHandle({timeout:1000})
 if(!handle)manual()
 try{
  await validate()
  if(await button.count()!==1)manual()
  if(!await handle.evaluate(e=>e.isConnected&&e.tagName==='BUTTON'&&!e.disabled&&
     e.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&
     !Array.from(e.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&
       (child.closest('[hidden],[aria-hidden="true"],[inert]')||child.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})!==true))&&
     !e.closest('form,a,[aria-disabled="true"],[hidden],[aria-hidden="true"],[inert]')&&!e.hasAttribute('form')&&!e.hasAttribute('formaction')&&e.type!=='reset'&&
     /^(?:Add to cart|Adicionar ao carrinho|Añadir al carrito|Agregar al carrito)$/i.test(e.innerText.trim())))manual()
  // Reserve only once every preflight has passed. Never assume a timed
  // out or interrupted click was ignored by the store.
  beforeDispatch?.()
  await handle.click({timeout:3000})
 }finally{await handle.dispose?.().catch(()=>{})}
}
async function add(page,x){
  if(!exactVariant(x.variant))throw Error('This plan lacks an exact structured variant. Review manually or re-export the checked offer.')
  if((x.packs??1)!==1)throw Error('Confirm repeated packs manually; they will not be added automatically.')
  try{await verifiedAdd(page,{id:x.id,variant:x.variant,packs:1,price:x.c},()=>guard(page))}
  catch(error){
    if(error.checkout==='manual')throw Error('Exact variant, one-pack quantity, BRL pack price or unique add control could not be verified. Review manually.')
    throw error
  }
}
async function main(){
  const file=process.argv[2]||(fs.existsSync('plan.json')?'plan.json':fs.existsSync('plano.json')?'plano.json':'plan.json')
  if(!fs.existsSync(file))throw Error('Export the plan JSON in the dashboard and drag it onto start DIYexpress.cmd.')
  const {items,cap,sum}=validate(JSON.parse(fs.readFileSync(file,'utf8')))
  console.log('Paid lots • '+items.length+' | Subtotal • '+money(sum)+' | Delivered budget • '+money(cap))
  console.log('Assisted addition only. No purchase, payment or removal. Press S to exit.')
  await require('./browser.cjs')()
  const browser=await require('playwright-core').chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:12000})
  const rl=createInterface({input:process.stdin,output:process.stdout})
  const ask=async msg=>{
    const a=(await rl.question(msg+' ')).trim().toUpperCase()
    if(a==='S')throw Error('Session ended. The cart was preserved.')
    return ({ADICIONAR:"ADD",EXISTE:"EXISTS",COMPLETO:"COMPLETE"})[a]||a
  }
  try {
    const ctx=browser.contexts()[0]
    const open=async url=>{
      const p=await ctx.newPage()
      p.setDefaultTimeout(4000)
      p.on('response',r=>observeResponse(p,r))
      const response=await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000}).catch(()=>console.log('Loading incomplete. Check the page in Chrome.'))
      if([401,403,429,451].includes(response?.status()))await guard(p,{status:response.status()})
      await p.bringToFront()
      return p
    }
    const basket=await open(cart)
    console.log('Check your account, postal code and existing items. When resuming, skip lots already added.')
    if(await ask('Type OK to review the list.')!=='OK')return
    await guard(basket)
    const result=[]
    for(const [i,x] of items.entries()){
      console.log('\n'+(i+1)+'/'+items.length+' • '+x.name+' • '+x.id+' • '+money(x.c))
      const p=await open('https://pt.aliexpress.com/item/'+x.id+'.html')
      console.log('Choose the exact planned variant in Chrome. Check seller, contents and planned quantity ('+(x.packs??1)+' pack(s)) and price. Wait for the update.')
      const canSend=exactVariant(x.variant)&&(x.packs??1)===1
      const a=await ask(canSend?'ADD authorizes one click. EXISTS if already in the cart. Enter skips.':'Manual review only for this lot. EXISTS if already in the cart. Enter skips.')
      let status=a==='EXISTS'?'já presente segundo usuário':'pendente'
      if(a==='ADD'){
        try{
          await add(p,x)
          console.log('Click sent. Confirm that the store accepted it.')
        }catch(e){
          if(['BLOQUEADO','VERIFICAR'].includes(e.message))throw e
          console.log(e.message.split('\n')[0])
          console.log('Check the cart before trying manually. Do not duplicate the item. Revise the quote if price changed.')
        }
        if(await ask('Type OK if you verified the addition in Chrome. Enter leaves it pending.')==='OK')status='inclusão informada'
      }
      // Do not move to another listing while a visible challenge or denial remains.
      await guard(p)
      result.push({...x,status})
    }
    const review=basket.isClosed()?await open(cart):basket
    if(review===basket)await review.goto(cart,{waitUntil:'domcontentloaded',timeout:30000}).catch(()=>console.log('Update the cart manually.'))
    await review.bringToFront()
    await guard(review)
    for(const x of result)console.log(({'já presente segundo usuário':'Already present (user reported)','pendente':'Pending','inclusão informada':'Addition reported'}[x.status]||'Pending')+' • '+x.name+' • '+money(x.c))
    console.log('Check every lot, variant and quantity. Select only the quoted items. Check shipping, taxes, discounts and postal code.')
    let total=null
    if(await ask('Type COMPLETE if selection matches the plan and delivered total is visible. Enter if unsure.')==='COMPLETE'){
      do {try{total=parseBRL(await ask('Final total in BRL (e.g. 123,45) or S to exit'))}catch(e){if(e.message.startsWith('Session ended'))throw e;total=null}}while(total===null)
    }
    const status=total===null?'Total pending.':total>cap?'Above budget by '+money(total-cap)+'. Review before buying.':'Within the reported budget. Headroom of '+money(cap-total)+'.'
    console.log(status+' Manual review. No order placed.')
    const log='Review-'+Date.now()+'.json'
    fs.writeFileSync(log, JSON.stringify({itens:result,unidade:'centavos BRL',subtotal:sum,teto:cap,totalInformado:total,status},null,2))
    console.log('Local report • '+log)
  }finally{rl.close();await browser.close()}
}
module.exports={validate,cents,matches,verifiedAdd,add}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
