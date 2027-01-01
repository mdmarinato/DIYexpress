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

// Exercise the actual desktop checkout host with synthetic controls only.
// The mock click never reaches a marketplace, payment or order form.
function reviewFixture(flags={}){
 let url='about:blank',clicks=0
 const element={
  isConnected:true,tagName:flags.tag||'BUTTON',disabled:!!flags.disabled,type:flags.type||'button',form:flags.form?{}:null,
  innerText:flags.caption||'Checkout',checkVisibility:()=>!flags.transparent,
  closest:s=>flags.hidden&&s.includes('[aria-hidden="true"]')||flags.form&&s.includes('form')?{}:null,
  hasAttribute:k=>flags.attribute===k,
  querySelectorAll:s=>flags.fragment&&s==='*'?[{innerText:'Checkout',closest:()=>null,checkVisibility:()=>false}]:[],
 }
 const click=async()=>{clicks++;if(!flags.noNavigation)url=flags.destination||'https://www.aliexpress.com/p/trade/confirm.html'}
 const handle={evaluate:async fn=>fn(element),click,dispose:async()=>{}}
 const loc={filter:()=>loc,count:async()=>flags.duplicate?2:1,elementHandle:async()=>handle,
  evaluateAll:async(fn,target)=>fn(flags.stale?[{}]:[handle],target),click}
 const absent={count:async()=>0,isVisible:async()=>false,first:()=>absent,filter:()=>absent}
 const page={url:()=>url,isClosed:()=>false,on(){},goto:async value=>{url=value;return {status:()=>200}},bringToFront:async()=>{},getByRole:()=>loc,getByText:()=>absent,locator:()=>absent,waitForTimeout:async()=>{}}
 const host=createCheckout({launch:async()=>({context:{pages:()=>[page]},close:async()=>{}})})
 return {host,clicks:()=>clicks}
}
test('checkout review refuses visually hidden, unsafe or stale controls and verifies the resulting route',async()=>{
 const item={id:'123456789',variant:'10K 10pcs',packs:1,price:24000}
 for(const flags of [
  {transparent:true},{hidden:true},{fragment:true},{tag:'DIV'},{disabled:true},{form:true},{attribute:'form'},{attribute:'formaction'},{type:'reset'},{caption:'Place order'},{stale:true},{duplicate:true}
 ]){
  const f=reviewFixture(flags)
  assert.equal((await f.host.run({action:'open',items:[item]})).state,'login')
  assert.equal((await f.host.run({action:'review',confirmed:true})).state,'navigate',JSON.stringify(flags))
  assert.equal(f.clicks(),0)
  await f.host.close()
 }
 const unchanged=reviewFixture({noNavigation:true})
 await unchanged.host.run({action:'open',items:[item]})
 assert.equal((await unchanged.host.run({action:'review',confirmed:true})).state,'navigate')
 assert.equal(unchanged.clicks(),1)
 const wrong=reviewFixture({destination:'https://www.aliexpress.com/p/payment/index.html'})
 await wrong.host.run({action:'open',items:[item]})
 assert.equal((await wrong.host.run({action:'review',confirmed:true})).state,'navigate')
 assert.equal(wrong.clicks(),1)
 const good=reviewFixture()
 await good.host.run({action:'open',items:[item]})
 assert.equal((await good.host.run({action:'review',confirmed:false})).state,'confirm')
 assert.equal(good.clicks(),0)
 assert.equal((await good.host.run({action:'review',confirmed:true})).state,'review')
 assert.equal(good.clicks(),1)
})

test('controlled Chromium review refuses unsafe native control and never submits payment',{skip:!chrome},async t=>{
 const browser=await require('playwright-core').chromium.launch({executablePath:chrome,args:process.platform==='linux'?['--no-sandbox']:[]})
 t.after(()=>browser.close())
 const page=await browser.newPage(),item={id:'123456789',variant:'10K 10pcs',packs:1,price:24000}
 await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:'<div>Controlled review fixture</div>'}):r.abort())
 const host=createCheckout({launch:async()=>({context:page.context(),close:async()=>page.close()})})
 assert.equal((await host.run({action:'open',items:[item]})).state,'login')
 for(const html of [
  '<button style="opacity:0" onclick="window.clicks++">Checkout</button>',
  '<button aria-hidden="true" onclick="window.clicks++">Checkout</button>',
  '<button onclick="window.clicks++"><span style="opacity:0">Checkout</span></button>',
  '<form><button onclick="window.clicks++">Checkout</button></form>',
  '<form id="other"></form><button form="other" onclick="window.clicks++">Checkout</button>',
  '<button formaction="/p/payment/index.html" onclick="window.clicks++">Checkout</button>',
  '<button aria-label="Checkout" onclick="window.clicks++">Place order</button>'
 ]){
  await page.setContent(html);await page.evaluate(()=>{window.clicks=0})
  assert.equal((await host.run({action:'review',confirmed:true})).state,'navigate',html)
  assert.equal(await page.evaluate(()=>window.clicks),0)
 }
 await page.setContent('<button onclick="location.href=\'/p/trade/confirm.html\'">Checkout (2)</button><button onclick="window.paid=true">Place order</button>')
 assert.equal((await host.run({action:'review',confirmed:true})).state,'review')
 assert.match(page.url(),/\/p\/trade\/confirm\.html$/)
 assert.equal(await page.evaluate(()=>window.paid===true),false)
 await host.close()
})

test('a stale basket cannot be reused or treated as a reviewed quote even when store totals balance',{skip:!chrome},async t=>{
 const browser=await require('playwright-core').chromium.launch({executablePath:chrome})
 t.after(()=>browser.close())
 const page=await browser.newPage(),items=[{id:'123456789',variant:'10K 10pcs',packs:2,price:600}]
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:
  '<aside class="summary"><p>Subtotal R$ 15,00</p><p>Frete R$ 2,00</p><p>Impostos R$ 1,00</p><p>Total R$ 18,00</p></aside><button onclick="window.paid=true">Pagar</button>'}))
 const host=createCheckout({launch:async()=>({context:page.context(),close:async()=>page.close()})})
 assert.equal((await host.run({action:'open',items})).state,'login')
 await page.goto('https://pt.aliexpress.com/p/trade/confirm.html')
 const read={action:'read',confirmed:true,cap:2000,extra:0,items}
 assert.equal((await host.run({...read,items:[{...items[0],packs:1}]})).state,'changed')
 const result=await host.run(read)
 assert.equal(result.state,'mismatch')
 assert.equal(result.current.cost,null)
 assert.equal(result.current.budget,'pending')
 assert.equal(await page.evaluate(()=>window.paid),undefined)
 await host.close()
})

test('same-price substitutions in a visible checkout line stop budget and coupon checks without leaking the row',{skip:!chrome},async t=>{
 const browser=await require('playwright-core').chromium.launch({executablePath:chrome})
 t.after(()=>browser.close())
 const page=await browser.newPage()
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:'<main>Local fixture</main>'}))
 const host=createCheckout({launch:async()=>({context:page.context(),close:async()=>page.close()})})
 const items=[{id:'123456789',variant:'10K 10pcs',packs:1,price:1200},{id:'987654321',variant:'2K 5pcs',packs:2,price:300}]
 assert.equal((await host.run({action:'open',items})).state,'login')
 await page.goto('https://pt.aliexpress.com/p/trade/confirm.html')
 const plan={items,confirmed:true,cap:2000,extra:0}
 const order='<aside class="summary"><p>Subtotal R$ 18,00</p><p>Frete R$ 1,00</p><p>Impostos R$ 1,00</p><p>Total R$ 20,00</p></aside>'
 const line=(id,variant,packs)=>'<article data-role="checkout-item" data-product-id="'+id+'"><span data-role="variant">'+variant+'</span><span data-role="quantity">'+packs+'</span></article>'
 const first=line('123456789','10K 10pcs',1),second=line('987654321','2K 5pcs',2)
 for(const row of ['',line('987654321','2K 5pcs','1–2'),line('88888888','2K 5pcs',2),line('987654321','wrong-value',2),line('987654321','2K 5pcs',1),second+second]){
  await page.setContent(order+first+row+'<div><input placeholder="Promo code"><button type="button">Apply</button></div>')
  const result=await host.run({...plan,action:'read'})
  assert.equal(result.state,'basket')
  assert.equal(result.current,null)
  assert.doesNotMatch(JSON.stringify(result),/wrong-value|88888888/)
  assert.equal((await host.run({...plan,action:'test',text:'TEST'})).state,'basket')
  assert.equal(await page.inputValue('input'),'')
 }
 await page.setContent(order+second+first+'<div hidden>'+line('88888888','wrong-value',3)+'</div><aside class="recommendations">'+line('88888888','wrong-value',4)+'</aside>')
 assert.equal((await host.run({...plan,action:'read'})).current.cost,2000)
 await page.setContent(order+first+second.replace('data-product-id="987654321"','').replace('<span data-role="variant">','<a href="/item/987654321.html">5 pcs</a><span data-role="variant">'))
 assert.equal((await host.run({...plan,action:'read'})).current.cost,2000)
 await host.close()
})

test('an unsuccessful preflight allows a new explicit confirmation, dispatched add clicks are never repeated',{skip:!chrome},async t=>{
 const browser=await require('playwright-core').chromium.launch({executablePath:chrome})
 t.after(()=>browser.close())
 const page=await browser.newPage(),item={id:'123456789',variant:'10K 10pcs',packs:1,price:1200}
 const html='<div class="sku-item--list"><div class="sku-item--item sku-item--selected">10K 10pcs</div></div><div class="price--current">R$ 12,00</div><input type="number" value="2"><button onclick="window.adds=(window.adds||0)+1">Adicionar ao carrinho</button>'
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}))
 const host=createCheckout({launch:async()=>({context:page.context(),close:async()=>page.close()})})
 const command={confirmed:true,index:0,expected:item,items:[item]}
 await host.run({...command,action:'open'})
 await host.run({...command,action:'item'})
 assert.equal((await host.run({...command,action:'add'})).state,'manual')
 await page.locator('input').fill('1')
 assert.equal((await host.run({...command,action:'add',confirmed:false})).state,'manual')
 assert.equal((await host.run({...command,action:'add'})).state,'sent')
 assert.equal((await host.run({...command,action:'add'})).state,'manual')
 assert.equal(await page.evaluate(()=>window.adds),1)
 await host.close()
})
