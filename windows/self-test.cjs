'use strict'
// A local smoke test inside the packaged executable. Never enable Serve or
// request any marketplace URL, even if the machine is already signed in.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
let stage=10
async function test(){
 const {controller,createPanel,pairingImage}=require('./start.cjs')
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'DIYexpress-check-'))
 const app=controller({data,localTest:true,tools:{browser:process.execPath,label:'fixture'}})
 const panel=createPanel(app)
 try{
  stage=11
  const url=await panel.listen()
  const source=await (await fetch(url)).text()
  const token=source.match(/name="session" content="([a-f0-9]{64})"/)[1]
  const call=(action,key=token)=>fetch(url+'control',{method:'POST',body:JSON.stringify({action}),headers:{
   'X-DIY-Launcher':key,'Content-Type':'application/json',Origin:new URL(url).origin}})
  assert.equal((await call('trial','invalid')).status,403)
  stage=12
  assert.equal((await call('trial')).status,200)
  const {origin,pair,desktopUrl}=app.session()
  assert.match(pairingImage(origin,pair),/^data:image\/gif;base64,/)
  const post=(base,route,data,extra={})=>fetch(base+route,{method:'POST',body:JSON.stringify(data),
   headers:{Origin:new URL(base).origin,'Content-Type':'application/json',...extra}})
  stage=13
  const first=await post(origin,'/pair',{code:pair})
  assert.equal(first.status,200)
  const cookie=first.headers.get('set-cookie').split(';')[0]
  const remote=await (await fetch(origin+'/api/session',{headers:{cookie}})).json()
  const headers={cookie,'X-DIYexpress-Session':remote.token}
  stage=14
  assert.equal((await post(origin,'/api/checkout',{action:'open'},headers)).status,404)
  assert.equal((await post(origin,'/api/command',{action:'start',term:'resistor'},headers)).status,200)
  let result
  for(let i=0;i<120;i++){
   result=await (await fetch(desktopUrl+'api/status')).json()
   if(result.state==='complete')break
   await new Promise(r=>setTimeout(r,100))
  }
  assert.equal(result.state,'complete')
  assert.equal(result.metrics.offers,0)
  assert.equal((await post(origin,'/gateway/logout',{},headers)).status,200)
  const waitExit=()=>new Promise(resolve=>app.session().child.once('exit',resolve))
  stage=15
  const done=waitExit()
  assert.equal((await call('end')).status,200)
  await done
  stage=16
  assert.equal((await call('quote')).status,200)
  const desktop=app.session().desktopUrl
  const ui=await (await fetch(desktop)).text()
  assert.ok(ui.includes('id="cartReview"')&&!ui.includes('<body data-quotes-only>'))
  const desktopToken=(await (await fetch(desktop+'api/session')).json()).token
  // No plan can launch Chrome without eligible items and a local session.
  const denied=await post(desktop,'api/checkout',{action:'open'})
  assert.equal(denied.status,403)
  const invalid=await post(desktop,'api/checkout',{action:'open',items:[]},{'X-DIYexpress-Session':desktopToken})
  assert.equal((await invalid.json()).state,'plan')
  const closed=waitExit()
  await call('end')
  await closed
 }finally{
  panel.close()
  fs.rmSync(data,{recursive:true,force:true,maxRetries:3})
 }
}
test().catch(()=>{process.exitCode=stage})
