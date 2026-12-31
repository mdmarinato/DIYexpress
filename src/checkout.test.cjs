'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {createCheckout,assess}=require('./checkout.cjs')
const chrome=process.env.CHROME_PATH
const totals={subtotal:24000,shipping:1500,tax:500,discount:1000,total:25000}
test('the cap includes shipping, tax, extras and only reconciled discounts',()=>{
 assert.equal(assess(totals,25000).budget,'within')
 assert.equal(assess(totals,25000,1).remaining,-1)
 assert.equal(assess(totals,0).budget,'over')
 assert.equal(assess(totals,null).budget,'uncapped')
 assert.equal(assess({...totals,discount:null,total:26000},25000).budget,'over')
 for(const field of Object.keys(totals))assert.equal(assess({...totals,[field]:null},25000).budget,'pending')
 assert.equal(assess({...totals,total:20000},25000).cost,null)
})
test('manual sign-in, one authorized add, coupon list and exact BRL 250 review without submitting an order',{skip:!chrome},async t=>{
 const browser=await require('playwright-core').chromium.launch({executablePath:chrome})
 t.after(()=>browser.close())
 const page=await browser.newPage()
 const item={id:'123456789',variant:'10K 10pcs',packs:1,price:24000}
 let added=0,paid=0
 await page.exposeFunction('added',()=>{added++})
 await page.exposeFunction('paid',()=>{paid++})
 const product='<div class="sku-item--list"><div class="sku-item--item sku-item--selected">10K 10pcs</div></div><div class="price--current">R$ 240,00</div><input type="number" value="1"><button onclick="added()">Add to cart</button>'
 const review='<div class="summary"><div>Subtotal R$ 240,00</div><div>Shipping R$ 15,00</div><div>Taxes R$ 5,00</div><div id="disc">Discount R$ 0,00</div><div id="due">Total R$ 260,00</div></div>'+
  '<div><input placeholder="Promo code" id="coupon"><button type="button" id="apply">Apply</button><span id="note"></span></div><script>let tries=[];apply.onclick=()=>{tries.push(coupon.value);if(coupon.value==="SAVE"){disc.innerText="Discount R$ 10,00";due.innerText="Total R$ 250,00";note.innerText="Coupon applied"}else note.innerText="Invalid coupon"}</script>'
 await page.route('**/*',r=>{
  if(!r.request().isNavigationRequest())return r.abort()
  const path=new URL(r.request().url()).pathname
  const body=path.includes('/item/')?product:path.includes('/trade/')?review:'<button onclick="location.href=\'/p/trade/confirm.html\'">Checkout</button>'
  return r.fulfill({contentType:'text/html',body:body+'<button onclick="paid()">Place order</button><address>Private test address</address>'})
 })
 const host=createCheckout({launch:async()=>({context:page.context(),close:async()=>page.close()}),delayMs:0})
 const command={confirmed:true,cap:25000,extra:0,index:0,expected:item}
 const run=async(action,patch={})=>host.run({...command,action,...patch})
 assert.equal((await run('open',{items:[item]})).state,'login')
 assert.equal((await run('item')).state,'select')
 assert.equal((await run('add',{confirmed:false})).state,'manual')
 assert.equal((await run('add')).state,'sent')
 assert.equal((await run('add')).state,'manual')
 assert.equal((await run('cart')).state,'cart')
 assert.equal((await run('review')).state,'review')
 assert.equal((await run('read')).current.budget,'over')
 const result=await run('test',{text:'OLD\nSAVE\nold'})
 assert.deepEqual(result.attempts.map(x=>x.status),['rejected','applied'])
 assert.equal(result.current.budget,'within')
 assert.equal(result.current.cost,25000)
 assert.equal(JSON.stringify(result).includes('Private'),false)
 await run('test',{text:'SAVE'})
 assert.deepEqual(await page.evaluate(()=>tries),['OLD','SAVE'])
 assert.equal(added,1);assert.equal(paid,0)
 await page.setContent('<div id="nocaptcha">Verify</div>')
 assert.equal((await run('test',{text:'NEXT'})).state,'verify')
 assert.equal((await run('close')).state,'closed')
 assert.equal(host.active(),false)
})
