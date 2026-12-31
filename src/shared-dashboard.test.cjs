'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {chromium}=require('playwright-core'),{makeServer}=require('./server.cjs'),chrome=process.env.CHROME_PATH
test('a second dashboard follows the same active quote and blocked checkpoint without submitting another search',{skip:!chrome},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'diy-shared-ui-'));fs.mkdirSync(path.join(root,'src'));fs.copyFileSync(path.resolve(__dirname,'../Dashboard.html'),path.join(root,'Dashboard.html'))
 let calls=0,s={state:'idle',phase:'idle',total:0,done:0,failed:0,locale:{country:'BR'},metrics:{}}
 const crawler={status:()=>s,catalog:()=>[],cancel(){},pause(){},resume(){},recordVariant(){},start:async()=>{calls++;s={state:'running',phase:'search',total:7,done:2,failed:0,locale:{country:'BR'},metrics:{startedAt:new Date().toISOString()},progress:{completed:2,total:7,totalFinal:true,queries:{completed:2,total:7}}}}}
 const app=makeServer({root,crawler,keepAlive:true}),url=await app.listen(),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const desktop=await browser.newPage({viewport:{width:1366,height:768}})
  const phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  await desktop.goto(url);await desktop.waitForFunction(()=>document.querySelector('#connection').textContent.includes('CONNECTED'))
  await desktop.locator('#quickEquipment').selectOption('Drone');await desktop.locator('#quickBudget').fill('200');await desktop.locator('#quickPostal').fill('87654-321')
  await desktop.locator('#quickQuote').click();await desktop.locator('#quickProgressBox').waitFor()
  await desktop.waitForFunction(()=>document.querySelector('#quickMeter').value===2)
  await phone.goto(url);await phone.locator('#quickProgressBox').waitFor({timeout:5000})
  assert.equal(await phone.locator('#quickEquipment').inputValue(),'Drone');assert.equal(await phone.locator('#quickBudget').inputValue(),'200');assert.equal(await phone.locator('#quickPostal').inputValue(),'')
  assert.equal(await phone.locator('#quickMeter').evaluate(e=>e.value),2);assert.equal(calls,1)
  s={...s,state:'blocked',errorCode:'unusual_traffic',error:'Blocked'}
  await phone.waitForFunction(()=>document.querySelector('#quickProgressBox').dataset.state==='blocked')
  assert.equal(await phone.locator('#quickResume').isVisible(),true);assert.equal(calls,1)
  assert.ok(!fs.readFileSync(path.join(root,'src','app-state.json'),'utf8').includes('87654321'))
 }finally{await browser.close();app.close();fs.rmSync(root,{recursive:true,force:true})}
})

test('stale dashboard writes are rejected and cannot replace stock or add postal data',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'diy-conflict-'));fs.mkdirSync(path.join(root,'src'))
 const app=makeServer({root,crawler:{status:()=>({}),cancel(){}}}),url=await app.listen()
 t.after(()=>{app.close();fs.rmSync(root,{recursive:true,force:true})})
 const {token}=await (await fetch(url+'api/session')).json()
 const read=async()=>(await fetch(url+'api/state')).json(),{stateRevision}=await read()
 const write=qty=>fetch(url+'api/state',{method:'POST',headers:{Origin:url.slice(0,-1),'Content-Type':'application/json','X-DIYexpress-Session':token},body:JSON.stringify({
  stateRevision,lots:[],stock:{R10:qty},selected:[],country:'BR',postalCode:'87654321',
  preferredOffers:{R10:{id:'123456789',variant:'10K',postal:'87654321'}},partBudgets:{R10:500,C10:-1}
 })})
 assert.equal((await write(10)).status,200)
 assert.equal((await write(1)).status,409)
 const saved=await read()
 assert.equal(saved.data.stock.R10,10)
 assert.notEqual(saved.stateRevision,stateRevision)
 assert.deepEqual(saved.data.partBudgets,{R10:500})
 assert.deepEqual(saved.data.preferredOffers,{R10:{id:'123456789',variant:'10K'}})
 assert.doesNotMatch(JSON.stringify(saved),/87654321/)
})

test('quick kits preserve serial and simultaneous BOMs, show pending delivery and sync budgets after reconnect',{skip:!chrome},async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'diy-kits-'));fs.mkdirSync(path.join(root,'src'))
 fs.copyFileSync(path.resolve(__dirname,'../Dashboard.html'),path.join(root,'Dashboard.html'))
 const O=require('./optimizer'),calls=[]
 let state={state:'idle',phase:'idle',total:0,done:0,metrics:{},locale:{country:'BR'}}
 const crawler={status:()=>state,catalog:()=>[],cancel(){},start:async opt=>{
  calls.push(opt)
  state={...state,state:'complete',phase:'search',total:opt.terms.length,done:opt.terms.length,metrics:{startedAt:new Date().toISOString()},locale:{country:'BR',destinationVerified:false}}
 }}
 const app=makeServer({root,crawler,keepAlive:true}),url=await app.listen(),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 t.after(async()=>{await browser.close();app.close();fs.rmSync(root,{recursive:true,force:true})})
 const pc=await browser.newPage(),phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
 const errors=[]
 for(const device of [pc,phone])device.on('pageerror',e=>errors.push(e.message))
 await pc.goto(url);await pc.waitForFunction(()=>document.querySelector('#connection').textContent.includes('CONNECTED'))
 await pc.locator('#quickKit').click()
 const kits=Object.keys(O.presets)
 assert.equal(await pc.locator('#quickEquipment option').count(),kits.length)
 for(const [index,key] of [kits[0],kits[4]].entries()){
  if(index)await pc.locator('#quickEdit').click()
  await pc.locator('#quickEquipment').selectOption(key)
  await pc.locator('#quickBudget').fill('200')
  await pc.locator('#quickQuote').click()
  await pc.waitForFunction(()=>!document.querySelector('#quickEdit').disabled)
  const bom=O.needFor(O.presets[key],index?'simultaneous':'serial')
  assert.equal(await pc.locator('.quickPart').count(),Object.keys(bom).length)
  assert.equal(calls.at(-1).terms.length,Object.keys(bom).length)
  assert.match(await pc.locator('#quickDestination').innerText(),/taxes pending/)
 }
 await phone.goto(url);await phone.locator('#quickResults').waitFor({timeout:6000})
 assert.equal(await phone.locator('#quickEquipment').inputValue(),kits[4])
 await phone.route('**/api/status',r=>r.abort())
 await phone.evaluate(()=>window.dispatchEvent(new Event('online')))
 await phone.waitForFunction(()=>document.querySelector('#connection').textContent.includes('RECONNECT'))
 await pc.locator('#quickAdjustBudget summary').click();await pc.locator('#quickResultBudget').fill('0');await pc.locator('#quickApplyBudget').click()
 await phone.unroute('**/api/status');await phone.evaluate(()=>window.dispatchEvent(new Event('online')))
 await phone.waitForFunction(()=>document.querySelector('#quickResultBudget').value==='0')
 assert.equal(await phone.locator('#quickBudget').inputValue(),'0')
 assert.equal(calls.length,2)
 assert.deepEqual(errors,[])
})
