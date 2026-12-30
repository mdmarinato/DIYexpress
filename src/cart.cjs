'use strict'
const fs = require('node:fs')
const {createInterface} = require('node:readline/promises')
const {MAX_CENTS,parseBRL}=require('./optimizer.js')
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
  const u=new URL(url)
  return u.protocol==='https:' && ['pt.aliexpress.com','www.aliexpress.com','aliexpress.com'].includes(u.host)
      && u.pathname==='/item/'+id+'.html'
}
async function add(page,x){
  if(!matches(page.url(),x.id))throw Error('Check the listing and complete login or verification.')
  if((x.packs??1)!==1)throw Error('Confirm repeated packs manually; they will not be added automatically.')
  const button=page.getByRole('button',{name:/^\s*(?:adicionar (?:ao|no) carrinho|add to cart)\s*$/i})
  if(await button.count()!==1 || !await button.isVisible())throw Error('No unique add-to-cart button found.')
  const prices=await page.locator('[class*="price--current"]:visible,[class*="price-default--current"]:visible,[data-pl="product-price"] [class*="current"]:visible').allInnerTexts()
  const values=[...new Set(prices.map(s=>/^\s*R\$/i.test(s)?cents(s):0))]
  if(values.length!==1 || values[0]!==x.c)throw Error('Price differs from the plan or is unreadable.')
  if(!matches(page.url(),x.id))throw Error('Listing changed.')
  await button.click({timeout:3500})
}
async function main(){
  const file=process.argv[2]||(fs.existsSync('plan.json')?'plan.json':fs.existsSync('plano.json')?'plano.json':'plan.json')
  if(!fs.existsSync(file))throw Error('Export the plan JSON in the dashboard and drag it onto Start DIYexpress.cmd.')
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
      await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000}).catch(()=>console.log('Loading incomplete. Check the page in Chrome.'))
      await p.bringToFront()
      return p
    }
    const basket=await open(cart)
    console.log('Check your account, postal code and existing items. When resuming, skip lots already added.')
    if(await ask('Type OK to review the list.')!=='OK')return
    const result=[]
    for(const [i,x] of items.entries()){
      console.log('\n'+(i+1)+'/'+items.length+' • '+x.name+' • '+x.id+' • '+money(x.c))
      const p=await open('https://pt.aliexpress.com/item/'+x.id+'.html')
      console.log('Choose the exact planned variant in Chrome. Check seller, contents and planned quantity ('+(x.packs??1)+' pack(s)) and price. Wait for the update.')
      const a=await ask('ADD authorizes one click. EXISTS if already in the cart. Enter skips.')
      let status=a==='EXISTS'?'já presente segundo usuário':'pendente'
      if(a==='ADD'){
        try{
          await add(p,x)
          console.log('Click sent. Confirm that the store accepted it.')
        }catch(e){
          console.log(e.message.split('\n')[0])
          console.log('Check the cart before trying manually. Do not duplicate the item. Revise the quote if price changed.')
        }
        if(await ask('Type OK if you verified the addition in Chrome. Enter leaves it pending.')==='OK')status='inclusão informada'
      }
      result.push({...x,status})
    }
    const review=basket.isClosed()?await open(cart):basket
    if(review===basket)await review.goto(cart,{waitUntil:'domcontentloaded',timeout:30000}).catch(()=>console.log('Update the cart manually.'))
    await review.bringToFront()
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
module.exports={validate,cents,matches,add}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
