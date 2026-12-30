'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),net=require('node:net'),{once}=require('node:events'),os=require('node:os')
const {startUnified,DESKTOP_PORT}=require('./mobile-host.cjs')
const {makeServer}=require('./server.cjs')
const binary=process.env.DIYEXPRESS_MOBILE_TEST_BIN
async function freePort(){
 const s=net.createServer();await new Promise((resolve,reject)=>s.once('error',reject).listen(0,'127.0.0.1',resolve))
 const port=s.address().port;await new Promise(resolve=>s.close(resolve));return port
}
function fixture(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'diy-unified-'));fs.mkdirSync(path.join(dir,'src'))
 let starts=0,cancels=0,state={state:'idle'}
 const crawler={catalog:()=>[],status:()=>({...state,starts,cancels}),start:async opt=>{starts++;state={state:'running',term:opt.term}},cancel:()=>{cancels++;state={...state,state:'cancelled'}},pause(){},resume(){return true}}
 return {crawler,app:makeServer({root:dir,crawler,keepAlive:true}),cleanup:()=>fs.rmSync(dir,{recursive:true,force:true})}
}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function until(fn,timeout=3000){const end=Date.now()+timeout;let last;do{try{if(await fn())return}catch(e){last=e}await wait(30)}while(Date.now()<end);throw Error('Condition not reached'+(last?': '+last.message:''))}
async function launch(f,opt={}){
 const port=await freePort()
 return startUnified({port,origin:'http://127.0.0.1:'+port,desktopPort:0,server:f.app,binary,log:()=>{},...opt})
}
const json=(url,opt)=>fetch(url,opt).then(async res=>({status:res.status,body:await res.json(),headers:res.headers}))
function post(url,origin,token,data,cookie){return json(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-DIYexpress-Session':token,...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(data)})}
test('single desktop host uses stable loopback port to prevent competing runtime',async()=>{
 assert.equal(DESKTOP_PORT,8786)
 const first=fixture(),second=fixture(),port=await freePort()
 let one,two
 try{
  one=await launch(first,{desktopPort:port,binary:path.join(os.tmpdir(),'missing-diyexpress-gateway')})
  assert.equal((await one.ready).ok,false)
  await assert.rejects(async()=>{two=await launch(second,{desktopPort:port,binary:path.join(os.tmpdir(),'missing-second-diyexpress-gateway')})},/already running|port.*in use/i)
  const s=await json(one.desktopUrl+'api/status');assert.equal(s.status,200);assert.equal(s.body.starts,0)
 }finally{two?.stop();one?.stop();first.cleanup();second.cleanup()}
})
test('missing gateway reports failure but desktop can start and stop search',async()=>{
 const f=fixture();let session
 try{
  session=await launch(f,{binary:path.join(os.tmpdir(),'missing-diyexpress-gateway')})
  assert.equal((await session.ready).ok,false)
  const {body:{token}}=await json(session.desktopUrl+'api/session'),origin=new URL(session.desktopUrl).origin
  assert.equal((await post(session.desktopUrl+'api/command',origin,token,{action:'start',term:'resistor'})).status,200)
  assert.equal((await json(session.desktopUrl+'api/status')).body.starts,1)
  session.stop();await until(()=>!f.app.server.listening)
 }finally{session?.stop();f.cleanup()}
})
test('paired mobile and desktop control the same server and gateway death does not cancel search',{skip:!binary},async()=>{
 const f=fixture();let session
 try{
  session=await launch(f);assert.equal((await session.ready).ok,true)
  const mobile=session.origin,desktop=session.desktopUrl
  const pair=await json(mobile+'/pair',{method:'POST',headers:{Origin:mobile,'Content-Type':'application/json'},body:JSON.stringify({code:session.pair})})
  assert.equal(pair.status,200);const cookie=pair.headers.get('set-cookie').split(';')[0]
  const mobileSession=await json(mobile+'/api/session',{headers:{Cookie:cookie}});assert.equal(mobileSession.body.remote,true)
  assert.equal((await post(mobile+'/api/command',mobile,mobileSession.body.token,{action:'start',term:'resistor'},cookie)).status,200)
  const status=await json(desktop+'api/status');assert.equal(status.body.starts,1);assert.equal(status.body.term,'resistor')
  assert.equal((await post(mobile+'/api/command',mobile,mobileSession.body.token,{action:'exit'},cookie)).status,403)
  const child=session.child,exit=once(child,'exit');child.kill();await exit
  assert.equal((await json(desktop+'api/status')).body.cancels,0)
  assert.equal((await json(desktop+'api/status')).body.term,'resistor')
  await until(async()=>session.child!==child&&(await json(mobile+'/api/status',{headers:{Cookie:cookie}})).body.term==='resistor')
  const restarted=session.child,stopped=once(restarted,'exit')
  const {body:{token}}=await json(desktop+'api/session')
  assert.equal((await post(desktop+'api/command',new URL(desktop).origin,token,{action:'exit'})).status,200)
  await stopped;await until(()=>!f.app.server.listening)
 }finally{session?.stop();f.cleanup()}
})
test('desktop Exit shuts down live paired gateway',{skip:!binary},async()=>{
 const f=fixture();let session
 try{
  session=await launch(f);assert.equal((await session.ready).ok,true)
  const child=session.child,exit=once(child,'exit')
  const {body:{token}}=await json(session.desktopUrl+'api/session')
  assert.equal((await post(session.desktopUrl+'api/command',new URL(session.desktopUrl).origin,token,{action:'exit'})).status,200)
  await exit;await until(()=>!f.app.server.listening)
 }finally{session?.stop();f.cleanup()}
})

test('gateway port occupied: desktop starts and keeps its session',{skip:!binary},async()=>{
 const f=fixture(),occupant=net.createServer();await new Promise(r=>occupant.listen(0,'127.0.0.1',r));const port=occupant.address().port
 let session
 try{
  session=await launch(f,{port,origin:'http://127.0.0.1:'+port})
  assert.equal((await session.ready).ok,false)
  assert.equal((await json(session.desktopUrl+'api/status')).status,200)
 }finally{session?.stop();await new Promise(r=>occupant.close(r));f.cleanup()}
})
test('host retains exclusive desktop port until cancelled search has drained',async()=>{
 const f=fixture(),other=fixture(),replacement=fixture(),desktopPort=await freePort()
 let finish,session,duplicate
 f.crawler.start=()=>new Promise(r=>{finish=r})
 try{
  session=await launch(f,{desktopPort,mobile:false})
  const {body:{token}}=await json(session.desktopUrl+'api/session')
  assert.equal((await post(session.desktopUrl+'api/command',new URL(session.desktopUrl).origin,token,{action:'start',term:'resistor'})).status,200)
  assert.equal(typeof finish,'function')
  session.stop()
  assert.equal((await json(session.desktopUrl+'api/status')).status,503)
  await assert.rejects(async()=>{duplicate=await launch(other,{desktopPort,mobile:false})},/already in use/)
  finish()
  await until(()=>!f.app.server.listening)
  // After the old search is drained, a replacement host can start safely.
  duplicate=await launch(replacement,{desktopPort,mobile:false})
  assert.equal((await json(duplicate.desktopUrl+'api/status')).status,200)
 }finally{finish?.();duplicate?.stop();session?.stop();f.cleanup();other.cleanup();replacement.cleanup()}
})
