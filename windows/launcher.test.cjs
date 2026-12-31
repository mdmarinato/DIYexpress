'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {chromium}=require('../src/node_modules/playwright-core')
const {controller,createPanel}=require('./start.cjs')
const {privateOrigin,inspect,serves}=require('./network.cjs')
const origin='https://pc.example.ts.net'
const status={Self:{Online:true,DNSName:'pc.example.ts.net.'},BackendState:'Running'}
test('private network rejects invalid names, signed-out users, occupied roots and public routing',async()=>{
 assert.equal(privateOrigin(status),origin)
 assert.equal(await inspect('test',async(_,args)=>args[0]==='status'?status:null),origin)
 for(const name of ['pc.ts.net.example.com','user@host.example.ts.net','http://pc.example.ts.net','pc.example.ts.net/path']){
  assert.throws(()=>privateOrigin({...status,Self:{Online:true,DNSName:name}}))
 }
 assert.throws(()=>privateOrigin({...status,BackendState:'Stopped'}))
 await assert.rejects(inspect('test',async(_,args)=>args[0]==='status'?status:{TCP:{443:{HTTPS:true}}}),/occupied/)
 const target='http://127.0.0.1:8787'
 const route={Web:{'pc.example.ts.net:443':{Handlers:{'/':{Proxy:target}}}}}
 assert.equal(serves({Foreground:{fixture:route}},origin,target),true)
 assert.equal(serves({...route,AllowFunnel:{'pc.example.ts.net:443':true}},origin,target),false)
 assert.equal(serves(route,origin,target+'8'),false)
})
test('no simultaneous actions or automatic public retry after a denial',async()=>{
 let count=0
 const app=controller({tools:{browser:process.env.CHROME_PATH||process.execPath},readOffers:async()=>{
  count++
  return [{status:'stopped',code:'blocked',listingCents:null}]
 }})
 try{
  const one=app.action('offers')
  await assert.rejects(app.action('offers'),/busy/)
  await one
  await assert.rejects(app.action('offers'),/denied/)
  assert.equal(count,1)
 }finally{app.close()}
})
test('launcher desktop, touch pairing by fragment, isolation, stop, and a controlled refusal',{skip:!process.env.CHROME_PATH},async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'DIYexpress-UI-'))
 const app=controller({data:tmp,localTest:true,tools:{browser:process.env.CHROME_PATH,label:'Chromium'},
  readOffers:async()=>[{id:'1234567',status:'stopped',code:'blocked',listingCents:null}]})
 const panel=createPanel(app)
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 t.after(async()=>{panel.close();await browser.close();fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})})
 const url=await panel.listen(),page=await browser.newPage({locale:'pt-BR'})
 const errors=[]
 page.on('pageerror',()=>errors.push('client error'))
 await page.goto(url)
 await page.waitForFunction(()=>document.getElementById('system').textContent.includes('Chromium'))
 for(const lang of ['en','es','pt']){
  await page.selectOption('#lang',lang)
  for(const width of [360,768,1280]){
   await page.setViewportSize({width,height:900})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
 }
 await page.click('#phones')
 await page.click('[data-do=trial]')
 await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('Instale'))
 assert.equal(app.session(),undefined)
 await page.click('#phones')
 await page.click('[data-do=trial]')
 await page.waitForSelector('#desktop')
 const {origin:gateway,pair}=app.session()
 const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'pt-BR'})
 const requests=[]
 phone.on('request',request=>requests.push(request.url()))
 await phone.goto(gateway+'/pair#pair='+pair)
 assert.ok(await phone.inputValue('#code')===pair)
 assert.ok(!phone.url().includes(pair))
 assert.equal(await phone.evaluate(async()=> (await fetch('/api/status')).status),401)
 await phone.tap('#pair button')
 await phone.waitForSelector('#phoneTrial')
 assert.ok(!requests.some(url=>url.includes(pair)))
 await phone.tap('#exit')
 await phone.waitForSelector('#code')
 await page.click('[data-do=end]')
 await page.waitForSelector('#setup')
 await page.click('[data-do=offers]')
 await page.waitForSelector('#results article')
 assert.match(await page.innerText('#results'),/Pendente/)
 assert.doesNotMatch(await page.innerText('#results'),/0,00/)
 assert.deepEqual(errors,[])
})
