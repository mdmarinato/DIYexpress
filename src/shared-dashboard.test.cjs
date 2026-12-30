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
