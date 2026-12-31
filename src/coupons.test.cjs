'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {parseCodes,remainingCodes,testCodes,assessCoupon,couponOutcome}=require('./coupons.cjs')
const chrome=process.env.CHROME_PATH
const base={subtotal:5000,shipping:100,tax:200,discount:null,total:5300}
const options={check:async()=>{},read:async()=>({...base}),delayMs:0,onResult:async()=>{},codes:['A','B']}

test('plain coupon lines preserve order and skip blank and repeated codes',()=>{
 assert.deepEqual(parseCodes('  A10 \n B-21\r\na10\n\n B-21 \nC_2'),['A10','B-21','C_2'])
 assert.deepEqual(parseCodes(''),[])
 for(const invalid of ['a, b','a b','https://example.test','Code: A','A\nB<script>','é','-A','A\0B',null])assert.throws(()=>parseCodes(invalid))
})

test('coupon outcomes must reconcile both summaries and preserve the basket and delivery basis',()=>{
 const success={...base,discount:300,total:5000}
 for(const [before,after] of [
  [base,{...success,shipping:null}],
  [base,{...success,tax:null}],
  [{...base,shipping:null},success],
  [{...base,total:5301},success],
  [base,{...success,total:5001}],
  [base,{...success,subtotal:5100,total:5100}],
  [base,{...success,shipping:600,total:5500}],
  [base,{...success,tax:0,total:4800}],
  [base,{...success,discount:null,total:5300}],
  [base,{...success,discount:0,total:5300}],
  [base,{...success,discount:-1}],
  [base,{...success,discount:0.5,total:5299.5}]
 ])assert.equal(assessCoupon(before,after,false,true),'pending',JSON.stringify({before,after}))
 assert.equal(assessCoupon({...base,shipping:null},{...base,shipping:null},true,false),'pending')
 assert.equal(assessCoupon(base,base,true,false),'rejected')
})

test('valid inferred changes and a fresh same-price replacement remain supported',()=>{
 const a={...base,discount:300,total:5000},b={...base,discount:200,total:5100}
 assert.equal(assessCoupon(base,a,false,false),'applied')
 assert.equal(assessCoupon(base,a,false,true),'applied')
 assert.equal(assessCoupon(a,b,false,false),'applied','higher total can still be a valid weaker coupon')
 assert.equal(assessCoupon(a,a,false,false),'pending','unchanged summary alone is not a new result')
 assert.equal(assessCoupon(a,a,false,true),'applied','fresh banner proves a same-price replacement')
 assert.equal(assessCoupon(a,a,true,true),'pending','contradictory messages are ambiguous')
 assert.equal(assessCoupon(a,b,true,false),'pending','rejection plus a changed total requires review')
})

async function fixture(t){
 const browser=await require('playwright-core').chromium.launch({executablePath:chrome})
 t.after(()=>browser.close())
 const page=await browser.newPage()
 await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:'<main>Order review</main>'}))
 await page.goto('https://www.aliexpress.com/p/trade/confirm.html')
 return page
}
test('only the visible apply control is clicked in EN, PT and ES. A same-price replacement requires confirmation',{skip:!chrome},async t=>{
 const page=await fixture(t)
 for(const [label,button,invalid,success] of [
  ['Enter promo code','Apply','Invalid coupon','Coupon applied'],
  ['Digite o cupom','Aplicar cupom','Cupom inválido','Cupom aplicado'],
  ['Código promocional','Aplicar código','Cupón caducado','Cupón aplicado']
 ]){
  await page.setContent('<div><input hidden placeholder="Coupon"><input id="code" placeholder="'+label+'"><button type="button" id="apply">'+button+'</button><p></p></div><button>Apply</button><button>Remove coupon</button><button>Place order</button><button>Pay</button>')
  await page.evaluate(({invalid,success,base})=>{
   window.clicks=[];window.summary=base
   document.onclick=e=>{
    clicks.push(e.target.id)
    const code=document.querySelector('#code').value
    if(code==='A')document.querySelector('p').textContent=invalid
    if(code==='B')setTimeout(()=>{window.summary={...base,total:5000,discount:300}},90)
    if(code==='C')document.querySelector('p').textContent=success
   }
  },{invalid,success,base})
  const results=[]
  await testCodes(page,{...options,codes:['A','B','B','C'],read:()=>page.evaluate(()=>window.summary),onResult:r=>results.push(r)})
  assert.deepEqual(results.map(r=>[r.code,r.status]),[['A','rejected'],['B','applied'],['C','applied']])
  assert.equal(results[1].summary.total,5000)
  assert.deepEqual(await page.evaluate(()=>clicks),['apply','apply','apply'])
 }
})

test('unidentified controls, hidden buttons, order actions and implicit form submits receive no clicks',{skip:!chrome},async t=>{
 const page=await fixture(t)
 for(const body of [
  '<input placeholder="Gift card"><button>Apply</button>',
  '<input placeholder="Coupon"><button hidden>Apply</button><button>Place order</button>',
  '<input placeholder="Coupon"><button aria-label="Apply">Pay now</button>',
  '<input placeholder="Coupon"><button>Apply</button><button>Apply</button>',
  '<form><input placeholder="Coupon"><button>Apply</button></form>',
  '<input placeholder="Coupon" value="EXISTING"><button>Apply</button>'
 ]){
  await page.setContent('<div>'+body+'</div>')
  await page.evaluate(()=>{window.clicks=0;document.onclick=e=>{e.preventDefault();window.clicks++}})
  await assert.rejects(testCodes(page,options))
  assert.equal(await page.evaluate(()=>window.clicks),0)
 }
})
test('guard failures after a click propagate and the next code remains untouched',{skip:!chrome},async t=>{
 const page=await fixture(t)
 for(const reason of ['captcha','rate_limited']){
  await page.setContent('<div><input placeholder="Coupon"><button onclick="window.stopped=true">Apply</button></div>')
  await page.evaluate(()=>{window.stopped=false})
  const results=[],error=Object.assign(Error('Manual recovery required.'),{code:reason})
  let reported=false
  const check=async()=>{if(!reported&&await page.evaluate(()=>window.stopped)){reported=true;throw error}}
  await assert.rejects(testCodes(page,{...options,check,onResult:r=>results.push(r)}),e=>e===error)
  assert.deepEqual(results.map(r=>[r.code,r.status]),[['A','pending']])
  assert.equal(await page.locator('input').inputValue(),'A')
 }
})
test('an ambiguous discount or stale success cannot authorize further attempts',{skip:!chrome},async t=>{
 const page=await fixture(t),results=[]
 await page.setContent('<div><input placeholder="Coupon"><button>Apply</button><p>Coupon applied</p></div>')
 await testCodes(page,{...options,read:async()=>({...base,discount:100,total:5200}),onResult:r=>results.push(r)})
 assert.deepEqual(results.map(r=>[r.code,r.status]),[['A','pending']])
})
test('a replaced action after input and a redirect to the cart cannot receive an Apply click',{skip:!chrome},async t=>{
 const page=await fixture(t)
 await page.setContent(`<div><input placeholder="Coupon" oninput="document.querySelector('button').textContent='Place order'"><button onclick="window.sent=true">Apply</button></div>`)
 await assert.rejects(testCodes(page,options))
 assert.equal(await page.evaluate(()=>!!window.sent),false)
 await page.goto('https://www.aliexpress.com/p/shoppingcart/index.html')
 await page.setContent('<div><input placeholder="Coupon"><button>Apply</button></div>')
 await assert.rejects(testCodes(page,options),/order review/)
 assert.equal(await page.locator('input').inputValue(),'')
})

test('fresh success with unknown or changed charges stops before the next code',{skip:!chrome},async t=>{
 const page=await fixture(t)
 await page.setContent('<div><input placeholder="Coupon"><button type="button">Apply</button></div>')
 await page.evaluate(()=>{window.clicks=0;document.querySelector('button').onclick=()=>window.clicks++})
 const initial=[]
 await assert.rejects(testCodes(page,{...options,read:async()=>({...base,shipping:null}),onResult:r=>initial.push(r)}),/complete BRL order summary/)
 assert.deepEqual(initial,[])
 assert.equal(await page.evaluate(()=>window.clicks),0)
 assert.equal(await page.locator('input').inputValue(),'')
 for(const after of [{...base,shipping:null,discount:300,total:5000},{...base,shipping:600,discount:300,total:5500}]){
  await page.setContent('<div><input placeholder="Coupon"><button type="button">Apply</button><p></p></div>')
  await page.evaluate(({base,after})=>{
   window.summary=base;window.clicks=0
   document.querySelector('button').onclick=()=>{
    window.clicks++;window.summary=after
    document.querySelector('p').textContent='Coupon applied'
   }
  },{base,after})
  const results=[]
  await testCodes(page,{...options,read:()=>page.evaluate(()=>window.summary),onResult:r=>results.push(r)})
  assert.deepEqual(results.map(r=>[r.code,r.status]),[['A','pending']])
  assert.equal(await page.evaluate(()=>window.clicks),1)
  assert.equal(await page.locator('input').inputValue(),'A')
 }
})

test('coupon list and code size are bounded before any checkout interaction',async()=>{
 assert.equal(parseCodes('A'.repeat(64))[0].length,64)
 assert.throws(()=>parseCodes('A'.repeat(65)))
 const twenty=Array.from({length:20},(_,i)=>'CODE'+i)
 assert.deepEqual(parseCodes(twenty.join('\n')),twenty)
 assert.deepEqual(parseCodes([...twenty,...twenty.map(c=>c.toLowerCase())].join('\n')),twenty)
 assert.throws(()=>parseCodes([...twenty,'EXTRA'].join('\n')))
 assert.deepEqual(remainingCodes(['code0','FINAL'],twenty.slice(0,19)),['FINAL'])
 assert.throws(()=>remainingCodes(['FINAL','EXTRA'],twenty.slice(0,19)))
 assert.deepEqual(remainingCodes(['code0','code19'],twenty),[])
 assert.throws(()=>parseCodes(' '.repeat(4097)+'A'))
 let consulted=0
 await assert.rejects(testCodes({url(){consulted++;throw Error('must not contact page')}},{...options,codes:[...twenty,'EXTRA'],check:async()=>{consulted++}}))
 assert.equal(consulted,0)
})

test('dashboard and desktop use identical bounded coupon parsing code',()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
 const source=fs.readFileSync(path.join(__dirname,'coupon-rules.js'),'utf8'),ctx=vm.createContext({})
 vm.runInContext(source,ctx)
 const browser=ctx.DIYCouponRules
 assert.equal(browser.MAX_CODES,20)
 assert.equal(browser.MAX_CODE_LENGTH,64)
 assert.equal(browser.MAX_TEXT_LENGTH,4096)
 assert.deepEqual(Array.from(browser.parseCodes('SAVE\nsave\nA-1')),parseCodes('SAVE\nsave\nA-1'))
 for(const invalid of ['A'.repeat(65),'A B',' '.repeat(4097)])assert.throws(()=>browser.parseCodes(invalid))
 assert.ok(fs.readFileSync(path.join(__dirname,'../Dashboard.html'),'utf8').includes(source.replace(/<\/script/gi,'<\\/script')))
})

for(const [name,initial,change] of [
 ['negated success','','<p>No coupon applied</p>'],
 ['question about success','','<p>Coupon applied?</p>'],
 ['transparent notice','','<aside style="opacity:0"><p>Invalid coupon</p></aside>'],
 ['inert notice','','<aside inert><p>Coupon applied</p></aside>'],
 ['hidden caption','','<p>Coupon <span style="opacity:0">applied</span></p>'],
 ['cloned success','<p>Coupon applied</p>','<p>Coupon applied</p>'],
 ['duplicate stale denial','<p>Invalid coupon</p><p>Invalid coupon</p>','<p>Invalid coupon</p>'],
 ['contradictory notices','','<p>Invalid coupon</p><p>Invalid coupon</p><p>Coupon applied</p>']
])test('coupon review stops on '+name,{skip:!chrome},async t=>{
 const page=await fixture(t),results=[]
 await page.setContent('<div><input placeholder="Coupon"><button>Apply</button></div><section>'+initial+'</section>')
 await page.evaluate(html=>{
  window.clicks=0
  document.querySelector('button').onclick=()=>{window.clicks++;document.querySelector('section').innerHTML=html}
 },change)
 await testCodes(page,{...options,read:async()=>({...base,discount:100,total:5200}),onResult:r=>results.push(r)})
 assert.deepEqual(results.map(r=>[r.code,r.status]),[['A','pending']])
 assert.equal(await page.evaluate(()=>window.clicks),1)
 assert.equal(await page.locator('input').inputValue(),'A')
})

test('coupon controls stay bound through fill, including matching clones and hidden captions',{skip:!chrome},async t=>{
 const page=await fixture(t),failures=[]
 for(const change of ['field','button','container','caption','payment','duplicate','relabeled','basket']){
  await page.setContent('<div><input placeholder="Coupon"><button type="button"><span>Apply</span></button></div>')
  await page.evaluate(change=>{
   const field=document.querySelector('input'),button=document.querySelector('button'),parent=field.parentElement
   window.clicked=0
   document.onclick=()=>window.clicked++
   field.oninput=()=>{
    if(change==='field')field.replaceWith(field.cloneNode(true))
    if(change==='button')button.replaceWith(button.cloneNode(true))
    if(change==='container')parent.replaceWith(parent.cloneNode(true))
    if(change==='caption')button.firstChild.style.opacity='0'
    if(change==='payment')parent.className='payment'
    if(change==='duplicate')parent.append(button.cloneNode(true))
    if(change==='relabeled')button.textContent='Apply voucher'
    if(change==='basket')window.changed=true
   }
  },change)
  const results=[]
  const read=async()=>await page.evaluate(()=>!!window.changed)?{...base,subtotal:5100,total:5400}:base
  const interrupted=await testCodes(page,{...options,codes:['A'],read,onResult:r=>results.push(r)}).then(()=>false,()=>true)
  if(!interrupted||results.length||await page.evaluate(()=>window.clicked))failures.push(change)
 }
 assert.deepEqual(failures,[])
})

test('the same native Apply button can become enabled after typing',{skip:!chrome},async t=>{
 const page=await fixture(t),results=[]
 await page.setContent('<div><input placeholder="Coupon" oninput="this.nextElementSibling.disabled=false"><button disabled type="button" onclick="this.nextElementSibling.innerText=\'Invalid coupon\'">Apply</button><span></span></div>')
 await testCodes(page,{...options,codes:['A'],onResult:r=>results.push(r)})
 assert.deepEqual(results.map(r=>[r.code,r.status]),[['A','rejected']])
})

test('a different order between trials must not receive the next code',{skip:!chrome},async t=>{
 const page=await fixture(t),results=[]
 await page.setContent('<div><input placeholder="Coupon"><button onclick="this.nextElementSibling.innerText=\'Invalid coupon\'">Apply</button><span></span></div>')
 const read=async()=>results.length?{...base,subtotal:5100,total:5400}:{...base}
 await assert.rejects(testCodes(page,{...options,read,onResult:r=>results.push(r)}),/changed/)
 assert.deepEqual(results.map(r=>[r.code,r.status]),[['A','rejected']])
 assert.equal(await page.locator('input').inputValue(),'A')
})

test('only affirmative whole coupon messages prove a same-price replacement',()=>{
 const summary={...base,discount:100,total:5200}
 const status=text=>couponOutcome(summary,summary,[],{errors:[],successes:[text]})
 for(const text of ['coupon applied successfully','cupom aplicado com sucesso','cupón aplicado correctamente'])assert.equal(status(text),'applied')
 for(const text of ['no coupon applied','nenhum cupom aplicado','¿cupón aplicado?','coupon applied if eligible'])assert.equal(status(text),'pending')
})
