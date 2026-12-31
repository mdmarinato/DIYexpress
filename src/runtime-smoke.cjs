'use strict'
// Standalone smoke for a disposable extracted release. On Windows this runs
// the real .cmd launcher, not an imported server object or a checkout binary.
const assert=require('node:assert/strict'),fs=require('node:fs'),net=require('node:net'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process')
const windows=process.platform==='win32',desktopPort=8786
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function reservePort(port=0){
 const socket=net.createServer()
 await new Promise((resolve,reject)=>socket.once('error',reject).listen(port,'127.0.0.1',resolve))
 const assigned=socket.address().port
 await new Promise(resolve=>socket.close(resolve))
 return assigned
}
async function until(fn,message,ms=15000){
 const end=Date.now()+ms
 do{try{if(await fn())return}catch{}await wait(80)}while(Date.now()<end)
 throw Error(message)
}
const request=(url,options)=>fetch(url,{...options,signal:AbortSignal.timeout(2000)})
async function main(){
 assert.ok(process.argv[2],'Pass the disposable extracted release directory.')
 const root=path.resolve(process.argv[2]),binary=path.join(root,'mobile-gateway','bin',windows?'diyexpress-mobile.exe':'diyexpress-mobile')
 for(const p of [binary,path.join(root,'src','launcher.cjs'),path.join(root,'start DIYexpress.cmd')])assert.ok(fs.statSync(p).isFile(),'Missing release file')
 await reservePort(desktopPort) // fail safely if another host is already running
 const port=await reservePort(),desktop='http://127.0.0.1:'+desktopPort,mobile='http://127.0.0.1:'+port
 const env={...process.env}
 // Force the gateway bundled in the extracted directory, not the CI checkout.
 delete env.DIYEXPRESS_GATEWAY_BIN;delete env.DIYEXPRESS_MOBILE_TEST_BIN
 delete env.DIYEXPRESS_MOBILE_ORIGIN;delete env.DIYEXPRESS_MOBILE_PORT
 const trial=process.argv[3]==='--test-phone'
 const flags=trial?['--test-phone','--port',String(port)]:['--port',String(port)]
 const args=windows?['/d','/s','/c','call "start DIYexpress.cmd" '+flags.join(' ')]:[path.join(root,'src','launcher.cjs'),...flags]
 const child=spawn(windows?(process.env.ComSpec||'cmd.exe'):process.execPath,args,{cwd:root,env,stdio:['ignore','pipe','pipe'],windowsHide:true,windowsVerbatimArguments:windows})
 let output='',finished=false,code=null,spawnError=null
 child.stdout.on('data',data=>{output=(output+data.toString('utf8')).slice(-65536)})
 // Never print raw launcher output, paths, session values or pairing codes.
 let diagnostic='startup'
 child.stderr.on('data',chunk=>{
  const message=chunk.toString()
  const codes=['EACCES','EPERM','EADDRINUSE','EBUSY','ENOENT','EXDEV','MODULE_NOT_FOUND','SyntaxError','TypeError','RangeError']
  if(message.includes('is already in use'))diagnostic='desktop busy'
  else if(message.includes('mobile gateway is unavailable'))diagnostic='gateway unavailable'
  else if(message.includes('Build the dashboard'))diagnostic='dashboard template'
  else if(message.includes('Choose a mobile port'))diagnostic='mobile port'
  else if(message.includes('Usage: start DIYexpress'))diagnostic='arguments'
  else diagnostic=codes.find(code=>message.includes(code))||diagnostic
 })
 child.once('error',e=>{spawnError=e;finished=true})
 child.once('exit',value=>{finished=true;code=value})
 let desktopToken=null
 const stopHost=()=>request(desktop+'/api/command',{method:'POST',headers:{Origin:desktop,'Content-Type':'application/json','X-DIYexpress-Session':desktopToken},body:JSON.stringify({action:'exit'})})
 try{
  await until(()=>finished||/Pairing code\s*:\s*[a-f0-9]{32}/.test(output),'Packaged launcher did not announce gateway readiness.')
  if(finished||spawnError){
   const stage=output.includes('Desktop URL')?'desktop':output.includes('Workspace ready.')?'workspace ready':output.includes('Phone test |')?'trial':output.includes('Offline dashboard')?'offline':'bootstrap'
   const gateway=output.match(/unavailable \((gateway_missing|host_session|gateway_start_failed|gateway_start_timeout|gateway_stopped)\)/)?.[1]
   throw Error('Packaged launcher exited before pairing ('+stage+', '+(gateway||diagnostic)+', exit '+code+').')
  }
  const pair=output.match(/Pairing code\s*:\s*([a-f0-9]{32})/)[1]
  assert.ok(output.includes('Desktop URL  : '+desktop+'/'),'Desktop URL not announced by unified host.')
  assert.ok(output.includes('Mobile URL   : '+mobile),'Mobile URL not announced by unified host.')
  let response=await request(desktop+'/api/session')
  assert.equal(response.status,200)
  desktopToken=(await response.json()).token
  assert.match(desktopToken,/^[a-f0-9]{64}$/)
  response=await request(mobile+'/api/status')
  assert.equal(response.status,401,'Remote read must require pairing.')
  response=await request(mobile+'/pair',{method:'POST',headers:{Origin:mobile,'Content-Type':'application/json'},body:JSON.stringify({code:pair})})
  assert.equal(response.status,200,'Pairing failed.')
  const cookie=response.headers.get('set-cookie').split(';')[0],remoteHeaders={Cookie:cookie}
  response=await request(mobile+'/api/session',{headers:remoteHeaders})
  const remote=await response.json();assert.equal(response.status,200);assert.equal(remote.remote,true);assert.notEqual(remote.token,desktopToken)
  const [a,b]=await Promise.all([request(desktop+'/api/status').then(r=>r.json()),request(mobile+'/api/status',{headers:remoteHeaders}).then(r=>r.json())])
  assert.equal(b.state,a.state);assert.equal(b.catalogRevision,a.catalogRevision)
  if(trial){
   const html=await (await request(mobile+'/',{headers:remoteHeaders})).text()
   assert.ok(html.includes('<body data-phone-test>'),'Expected the temporary phone workspace.')
   assert.ok(html.includes('let rows=[],'),'Expected no previously embedded catalog.')
   for(const name of ['manifest.webmanifest','sw.js','offline.html','icon-192.png','icon-512.png']){
    const route=['manifest.webmanifest','sw.js'].includes(name)?'/'+name:'/mobile-assets/'+name
    const file=await request(mobile+route,{headers:remoteHeaders})
    assert.equal(file.status,200)
    assert.ok(Buffer.from(await file.arrayBuffer()).equals(fs.readFileSync(path.join(root,'mobile-assets',name))),'Incorrect gateway asset '+name)
   }
   const post=(url,origin,token,headers,body)=>request(url,{method:'POST',headers:{...headers,Origin:origin,'Content-Type':'application/json','X-DIYexpress-Session':token},body:JSON.stringify(body)})
   assert.equal((await post(desktop+'/api/checkout',desktop,desktopToken,{},{action:'open'})).status,400)
   assert.equal((await post(mobile+'/api/command',mobile,remote.token,remoteHeaders,{action:'start',term:'resistor'})).status,200)
   await until(async()=>{
    const current=await (await request(desktop+'/api/status')).json()
    return current.state==='complete'&&current.metrics.requests>0&&current.metrics.offers===0
   },'Expected a completed offline trial without offers.')
   const logout=await post(mobile+'/gateway/logout',mobile,remote.token,remoteHeaders,{})
   assert.equal(logout.status,200)
   assert.ok(/Max-Age=0/i.test(logout.headers.get('set-cookie')),'Disconnect must clear the cookie.')
  }
  response=await stopHost()
  assert.equal(response.status,200)
  await until(()=>finished,'Desktop Exit did not terminate the packaged launcher.')
  assert.equal(code,0)
  // A successful fresh bind proves both ports were released.
  await until(async()=>{await reservePort(desktopPort);await reservePort(port);return true},'Desktop or mobile port remained bound.')
  if(trial)console.log('PASS: extracted phone test, offline quote, checkout disabled, logout.')
  console.log('PASS: extracted release launcher, desktop + bundled Rust gateway, authorized pairing, shared status, clean exit.')
 }finally{
  if(!finished&&desktopToken){try{await stopHost();await until(()=>finished,'Cleanup timeout.',3000)}catch{}}
  if(!finished){
   if(windows&&child.pid)spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true,timeout:5000})
   else child.kill('SIGTERM')
  }
 }
}
main().catch(e=>{console.error('Packaged runtime smoke failed: '+String(e.message).split('\n')[0]);process.exitCode=1})
