'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),net=require('node:net'),path=require('node:path')
const {parseOptions,startMobile}=require('./mobile-host.cjs')
const {makeServer}=require('./server.cjs')
const {createCrawler}=require('./crawler.cjs')
const {chromium,firefox,webkit}=require('playwright-core')
const binary=process.env.DIYEXPRESS_MOBILE_TEST_BIN,chrome=process.env.CHROME_PATH
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function serve(fn){
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r))
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'diy-mobile-'));fs.mkdirSync(path.join(dir,'src'))
 fs.copyFileSync(path.join(__dirname,'../Dashboard.html'),path.join(dir,'Dashboard.html'))
 fs.cpSync(path.join(__dirname,'../mobile-assets'),path.join(dir,'mobile-assets'),{recursive:true})
 const crawler=createCrawler({file:path.join(dir,'src','progress.json'),render:false,delay:0,reader:async()=>[]})
 const origin='http://127.0.0.1:'+port,session=await startMobile({port,origin,binary,server:makeServer({root:dir,crawler,keepAlive:true}),log:()=>{}})
 try{let ready=false;for(let i=0;i<60;i++){try{ready=(await fetch(origin+'/pair')).ok;if(ready)break}catch{}await wait(100)}assert.ok(ready,'gateway starts');await fn(origin,session)}
 finally{session.stop();await new Promise(r=>setTimeout(r,100));fs.rmSync(dir,{recursive:true,force:true})}
}
test('mobile options accept HTTPS or exact local preview only',()=>{
 assert.deepEqual(parseOptions([]),{port:8787,origin:'http://127.0.0.1:8787'})
 assert.throws(()=>parseOptions(['--origin','http://192.168.0.2:8787']))
 assert.throws(()=>parseOptions(['--origin','https://example.test/private']))
})
test('gateway requires pairing and CSRF, serves only allowed routes',{skip:!binary},async()=>serve(async(origin,session)=>{
 assert.equal((await fetch(origin+'/api/status')).status,401)
 assert.equal((await fetch(origin+'/src/app-state.json')).status,404)
 assert.equal((await fetch(origin+'/manifest.webmanifest')).status,200)
 const pair=await fetch(origin+'/pair',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({code:session.pair})})
 assert.equal(pair.status,200);const cookie=pair.headers.get('set-cookie').split(';')[0]
 const headers={Cookie:cookie};const data=await (await fetch(origin+'/api/session',{headers})).json();assert.equal(data.remote,true)
 assert.equal((await fetch(origin+'/api/status',{headers})).status,200)
 const command=(action,token,source=origin)=>fetch(origin+'/api/command',{method:'POST',headers:{...headers,Origin:source,'Content-Type':'application/json','X-DIYexpress-Session':token},body:JSON.stringify({action})})
 assert.equal((await fetch(origin+'/api/checkout',{method:'POST',headers:{...headers,Origin:origin,'Content-Type':'application/json','X-DIYexpress-Session':data.token},body:JSON.stringify({action:'open'})})).status,404)
 assert.equal((await command('cancel','wrong')).status,403)
 assert.equal((await command('cancel',data.token,'https://other.example')).status,403)
 assert.equal((await command('exit',data.token)).status,403)
}))
async function browserCheck(engine,browserOptions){
 await serve(async(origin,session)=>{
  const browser=await engine.launch(browserOptions)
  try{
   const page=await browser.newPage({viewport:{width:390,height:844}})
   const errors=[];page.on('pageerror',e=>errors.push(e.message))
   await page.goto(origin);await page.locator('#code').fill(session.pair);await page.getByRole('button',{name:'Connect',exact:true}).click()
   await page.locator('#quickQuote').waitFor();await page.waitForFunction(()=>document.querySelector('#connection').dataset.remote==='true')
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));const box=await page.locator('#quickQuote').boundingBox();assert.ok(box.y+box.height<=844)
   assert.equal(await page.locator('#quickPostal').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=16),true)
   if(engine===chromium)await page.screenshot({path:path.resolve(__dirname,'../dist/screens/mobile-remote.png')})
   assert.deepEqual(errors,[])
  }finally{await browser.close()}
 })
}
test('real Chromium mobile viewport pairs and renders responsive dashboard',{skip:!binary||!chrome},async()=>browserCheck(chromium,{executablePath:chrome,headless:true,args:process.platform==='linux'?['--no-sandbox']:[]}))
for(const [name,engine] of [['firefox',firefox],['webkit',webkit]])test('private browser gateway in '+name,{skip:!binary||process.env.DIYEXPRESS_TEST_CROSS_BROWSER!=='1'},async()=>browserCheck(engine,{headless:true}))

test('disconnect on one paired phone clears its gateway cookie and keeps the other browser connected',{skip:!binary||!chrome},async()=>serve(async(origin,session)=>{
 const browser=await chromium.launch({executablePath:chrome})
 try{
  const pair=async width=>{
   const page=await browser.newPage({viewport:{width,height:844},hasTouch:true,isMobile:true})
   await page.goto(origin)
   await page.fill('#code',session.pair)
   await page.click('#pair button')
   await page.waitForFunction(()=>document.querySelector('#connection')?.dataset.remote==='true')
   return page
  }
  const first=await pair(390),second=await pair(360)
  const status=p=>p.evaluate(async()=> (await fetch('/api/status')).status)
  assert.equal(await status(first),200)
  assert.equal(await status(second),200)
  const response=first.waitForResponse(r=>r.url().endsWith('/gateway/logout'))
  await first.click('#exit')
  assert.equal((await response).status(),200)
  await first.waitForSelector('#code',{timeout:6000})
  assert.equal(await status(first),401)
  assert.equal(await status(second),200)
  assert.equal((await fetch(session.desktopUrl+'api/status')).status,200)
 }finally{await browser.close()}
}))

async function trialCheck(engine,options,width){
 const {trialHost}=require('./phone-check.cjs')
 const server=trialHost()
 const reservation=net.createServer()
 await new Promise(r=>reservation.listen(0,'127.0.0.1',r))
 const port=reservation.address().port
 await new Promise(r=>reservation.close(r))
 const origin='http://127.0.0.1:'+port
 const session=await startMobile({origin,port,server,binary,log:()=>{}})
 let browser
 try{
  assert.equal((await session.ready).ok,true)
  const desktop=new URL(session.desktopUrl).origin
  const {token}=await (await fetch(desktop+'/api/session')).json()
  const denied=await fetch(desktop+'/api/checkout',{method:'POST',headers:{Origin:desktop,'Content-Type':'application/json','X-DIYexpress-Session':token},body:JSON.stringify({action:'open'})})
  assert.equal(denied.status,400)
  assert.match((await denied.json()).error,/disabled during phone tests/)
  browser=await engine.launch(options)
  const phone=await browser.newPage({viewport:{width,height:844},hasTouch:true,isMobile:true})
  const unexpected=[],errors=[]
  phone.on('pageerror',e=>errors.push(e.message))
  await phone.route('**/*',route=>{
   if(new URL(route.request().url()).origin===origin)return route.continue()
   unexpected.push('external request');return route.abort()
  })
  await phone.goto(origin)
  assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  // A fresh ZIP still shares the normal gateway's browser origin.
  const saved={quickBudget:'741',country:'CA',stock:{R1:11}}
  await phone.evaluate(s=>{
   localStorage.setItem('diyexpress.v3',JSON.stringify(s))
   localStorage.setItem('diyexpress.language','es')
  },saved)
  await phone.fill('#code',session.pair)
  await phone.tap('#pair button')
  await phone.waitForFunction(()=>document.querySelector('#connection')?.dataset.remote==='true')
  await phone.locator('#phoneTrial').waitFor()
  assert.notEqual(await phone.inputValue('#quickBudget'),'741','test imported the normal budget')
  assert.equal(await phone.inputValue('#quickCountry'),'BR')
  await phone.selectOption('#language','pt-BR')
  await phone.waitForFunction(()=>document.querySelector('#phoneTrial').innerText.includes('Teste de celular'))
  await phone.selectOption('#quickEquipment','Filtro')
  await phone.fill('#quickBudget','0')
  await phone.tap('#quickQuote')
  await phone.waitForFunction(()=>document.querySelector('#quickProgressBox').dataset.state==='complete',{},{timeout:15000})
  assert.match(await phone.innerText('#quickTotal'),/Pendente/)
  assert.equal(await phone.isVisible('#cartReview'),false)
  assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const current=await (await fetch(desktop+'/api/status')).json()
  assert.equal(current.state,'complete')
  assert.equal(current.metrics.offers,0)
  assert.ok(current.metrics.requests>0)
  await phone.reload()
  await phone.waitForFunction(()=>document.querySelector('#connection')?.dataset.remote==='true')
  assert.equal(await phone.inputValue('#language'),'pt-BR')
  await phone.tap('#exit')
  await phone.locator('#code').waitFor({timeout:6000})
  assert.equal(await phone.evaluate(async()=> (await fetch('/api/session')).status),401)
  assert.deepEqual(errors,[])
  assert.deepEqual(await phone.evaluate(()=>JSON.parse(localStorage.getItem('diyexpress.v3'))),saved)
  assert.equal(await phone.evaluate(()=>localStorage.getItem('diyexpress.language')),'es')
  assert.deepEqual(unexpected,[])
 }finally{await browser?.close();session.stop()}
}
test('phone test mode on Android-sized touch Chromium rejects checkout, quotes, reloads and disconnects',{skip:!binary||!chrome},()=>trialCheck(chromium,{executablePath:chrome},360))
test('phone test mode on iPhone-sized touch WebKit rejects checkout, quotes, reloads and disconnects',{skip:!binary||process.env.DIYEXPRESS_TEST_CROSS_BROWSER!=='1'},()=>trialCheck(webkit,{headless:true},390))
