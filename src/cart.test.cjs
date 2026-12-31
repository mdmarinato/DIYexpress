'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),{validate,add,matches}=require('./cart.cjs')
const item={id:'12345678',name:'DIP14',c:10000}
test('plano de carrinho: orçamento exato, excesso, pacotes e anúncio inválido',()=>{
 assert.equal(validate({items:[{...item,packs:2}],cap:20000}).sum,20000)
 assert.throws(()=>validate({items:[{...item,c:10001,packs:2}],cap:20000}),/above/)
 assert.throws(()=>validate({items:[{...item,id:'external'}],cap:20000}),/Invalid/)
})
function fixture(overrides={}){
 let clicks=0,reads=0
 const state={url:'https://pt.aliexpress.com/item/12345678.html',price:'R$ 100,00',quantity:'1',quantityCount:1,
  selected:['DIP14'],overflow:false,buttonCount:1,buttonLabel:'Add to cart',...overrides}
 const handle={evaluate:async f=>f({isConnected:true,tagName:state.buttonTag||'BUTTON',disabled:state.buttonDisabled===true,type:state.buttonType||'button',innerText:state.buttonLabel,closest:()=>null,checkVisibility:()=>!state.buttonInvisible,querySelectorAll:()=>[],hasAttribute:k=>state.buttonAttribute===k}),click:async()=>{clicks++}}
 const button={filter:()=>button,count:async()=>state.buttonCount,elementHandle:async()=>handle,isVisible:async()=>true,click:async()=>{clicks++}}
 const page={
  url:()=>state.url,
  getByText(pattern){const visible=()=>!!state.notice&&pattern.test(state.notice);const locator={first:()=>locator,filter:()=>locator,isVisible:async()=>visible(),count:async()=>Number(visible())};return locator},
  getByRole:()=>button,
  evaluate:async()=>{reads++;const selected=state.changeAfter===reads?['wrong variant']:state.selected;return {groups:selected.length?[selected.map(label=>({label,selected:true,disabled:false}))]:[],overflow:state.overflow}},
  locator(selector){
   if(selector.includes('price--current'))return {evaluateAll:async f=>f((state.prices||[state.price]).map(innerText=>({innerText,closest:()=>null,parentElement:state.priceContext?{tagName:'DIV',closest:()=>null,parentElement:null,previousSibling:state.priceContext.before?{nodeType:3,textContent:state.priceContext.before}:null,nextSibling:state.priceContext.after?{nodeType:3,textContent:state.priceContext.after}:null}:null,checkVisibility:()=>!state.priceInvisible,querySelectorAll:()=>state.priceHiddenDescendant?[{innerText:'R$ 100,00',closest:()=>null,checkVisibility:()=>false}]:[]}))),allInnerTexts:async()=>state.prices||[state.price]}
   if(selector.includes('quantity'))return {count:async()=>state.quantityCount,inputValue:async()=>state.quantity,evaluateAll:async f=>f(Array.from({length:state.quantityCount},()=>({tagName:'INPUT',value:state.quantity,closest:()=>null,checkVisibility:()=>!state.quantityInvisible})))}
   return {count:async()=>0}
  }
 }
 return {page,state,clicks:()=>clicks}
}
test('legacy cart refuses price-only evidence and repeats all selected-SKU and one-pack checks',async()=>{
 const priceOnly=fixture()
 assert.equal(validate({items:[item],cap:10000}).sum,10000,'older plan can still be reviewed')
 await assert.rejects(add(priceOnly.page,item),/exact structured variant/)
 assert.equal(priceOnly.clicks(),0)
 const typed={...item,variant:'DIP14'}
 for(const overrides of [
  {price:'R$ 100,01'},{prices:['R$ 100,00','R$ 100,00']},{price:'USD 100.00'},
  {selected:['SMD']},{selected:[]},{selected:['DIP14','SMD']},{overflow:true},
  {quantity:'2'},{quantityCount:0},{quantityCount:2},
  {buttonCount:2},{buttonLabel:'Place order'},{buttonDisabled:true},{buttonTag:'DIV'},{buttonAttribute:'form'},{buttonAttribute:'formaction'},{buttonType:'reset'},{changeAfter:2},
 ]){
  const f=fixture(overrides)
  await assert.rejects(add(f.page,typed),/could not be verified/,JSON.stringify(overrides))
  assert.equal(f.clicks(),0)
 }
 const multi=fixture()
 await assert.rejects(add(multi.page,{...typed,packs:2}),/manually/)
 assert.equal(multi.clicks(),0)
 const good=fixture()
 await add(good.page,typed)
 assert.equal(good.clicks(),1)
})
test('legacy add refuses visually hidden price, quantity or button evidence',async()=>{
 const typed={...item,variant:'DIP14'}
 for(const flags of [{priceInvisible:true},{priceHiddenDescendant:true},{quantityInvisible:true},{buttonInvisible:true}]){
  const f=fixture(flags)
  await assert.rejects(add(f.page,typed),/could not be verified/,JSON.stringify(flags))
  assert.equal(f.clicks(),0)
 }
})
test('legacy cart stops on challenge or traffic denial before any add click',async()=>{
 const typed={...item,variant:'DIP14'}
 for(const [notice,message] of [['We have detected unusual traffic from your network','BLOQUEADO'],['Verify you are human','VERIFICAR']]){
  const f=fixture({notice})
  await assert.rejects(add(f.page,typed),new RegExp(message))
  assert.equal(f.clicks(),0)
 }
 assert.throws(()=>validate({items:[{...typed,variant:'DIP14\nother'}],cap:10000}),/Invalid exact variant/)
 for(const url of ['https://user:secret@pt.aliexpress.com/item/12345678.html','https://pt.aliexpress.com:8443/item/12345678.html','not a URL','https://example.invalid/item/12345678.html'])
  assert.equal(matches(url,item.id),false)
})
test('valida orçamento configurável maior que R$ 200 e rejeita overflow',()=>{
 const max=require('./optimizer.js').MAX_CENTS
 assert.equal(validate({items:[{...item,c:1_000_000,packs:10}],cap:10_000_000}).sum,10_000_000)
 assert.throws(()=>validate({items:[{...item,c:max,packs:2}],cap:max}),/above/)
 assert.throws(()=>validate({items:[item],cap:Number.MAX_SAFE_INTEGER}),/Invalid budget/)
})

test('real DOM: legacy structured variant and visible quantity are required for one add',{skip:!process.env.CHROME_PATH},async t=>{
 const {chromium}=require('playwright-core')
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:process.platform==='linux'?['--no-sandbox']:[]})
 t.after(()=>browser.close())
 const page=await browser.newPage()
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main>Controlled fixture</main>'}))
 await page.goto('https://pt.aliexpress.com/item/12345678.html')
 const typed={...item,variant:'DIP14'}
 for(const [variant,quantity,expected] of [['SMD','1',false],['DIP14','2',false],['DIP14','1',true]]){
  await page.setContent(`<div class="sku-item--list"><div class="sku-item--item sku-item--selected">${variant}</div></div><div class="price--current">R$ 100,00</div><input type="number" value="${quantity}"><button onclick="window.clicks++">Add to cart</button>`)
  await page.evaluate(()=>{window.clicks=0})
  if(expected)await add(page,typed)
  else await assert.rejects(add(page,typed))
  assert.equal(await page.evaluate(()=>window.clicks),Number(expected))
 }
})

test('real DOM: transparent or accessibility-hidden evidence cannot authorize add',{skip:!process.env.CHROME_PATH},async t=>{
 const {chromium}=require('playwright-core')
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:process.platform==='linux'?['--no-sandbox']:[]})
 t.after(()=>browser.close())
 const page=await browser.newPage()
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main>Controlled fixture</main>'}))
 await page.goto('https://pt.aliexpress.com/item/12345678.html')
 const content='<div class="sku-item--list"><div class="sku-item--item sku-item--selected" id="sku"><span>DIP14</span></div></div><div class="price--current" id="price"><span>R$ 100,00</span></div><div id="qty"><input type="number" value="1"></div><button id="add" onclick="window.clicks++">Add to cart</button>'
 for(const selector of ['#sku','#sku span','#price','#price span','#qty','#add']){
  await page.setContent(content+'<style>'+selector+'{opacity:0}</style>')
  await page.evaluate(()=>{window.clicks=0})
  await assert.rejects(add(page,{...item,variant:'DIP14'}),/could not be verified/)
  assert.equal(await page.evaluate(()=>window.clicks),0,selector)
 }
 for(const selector of ['#sku','#price','#qty','#add']){
  await page.setContent(content)
  await page.locator(selector).evaluate(e=>e.setAttribute('aria-hidden','true'))
  await page.evaluate(()=>{window.clicks=0})
  await assert.rejects(add(page,{...item,variant:'DIP14'}),/could not be verified/)
  assert.equal(await page.evaluate(()=>window.clicks),0,selector)
 }
 await page.setContent(content)
 await page.evaluate(()=>{window.clicks=0})
 await add(page,{...item,variant:'DIP14'})
 assert.equal(await page.evaluate(()=>window.clicks),1)
})

test('legacy add refuses price qualifiers outside a nested amount box',async()=>{
 const typed={...item,variant:'DIP14'}
 for(const priceContext of [{before:'From'},{after:'/pieza'},{after:'12x'},{after:'per month'},{after:'to BRL 200,00'}]){
  const f=fixture({priceContext})
  await assert.rejects(add(f.page,typed),/could not be verified/,JSON.stringify(priceContext))
  assert.equal(f.clicks(),0)
 }
 const valid=fixture({priceContext:{after:'Shipping R$ 5,00'}})
 await add(valid.page,typed)
 assert.equal(valid.clicks(),1)
})

test('real DOM: nested unit or installment labels prevent guarded cart clicks',{skip:!process.env.CHROME_PATH},async t=>{
 const browser=await require('playwright-core').chromium.launch({executablePath:process.env.CHROME_PATH,args:process.platform==='linux'?['--no-sandbox']:[]})
 t.after(()=>browser.close())
 const page=await browser.newPage()
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main>Controlled fixture</main>'}))
 await page.goto('https://pt.aliexpress.com/item/12345678.html')
 const markup=tail=>'<div class="sku-item--list"><div class="sku-item--item sku-item--selected">DIP14</div></div><div class="price--container"><span class="price-wrapper"><span class="price-inner"><b class="price--current">R$ 100,00</b></span></span><small>'+tail+'</small></div><input type="number" value="1"><button onclick="window.clicks++">Add to cart</button>'
 for(const qualifier of ['/ pieza','12x','per month','to BRL 200,00']){
  await page.setContent(markup(qualifier));await page.evaluate(()=>{window.clicks=0})
  await assert.rejects(add(page,{...item,variant:'DIP14'}),/could not be verified/)
  assert.equal(await page.evaluate(()=>window.clicks),0)
 }
 await page.setContent(markup('Shipping R$ 5,00'));await page.evaluate(()=>{window.clicks=0})
 await add(page,{...item,variant:'DIP14'})
 assert.equal(await page.evaluate(()=>window.clicks),1)
})
