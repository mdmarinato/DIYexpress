'use strict'
const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path'),os=require('node:os')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
// These are fixed diagnostic strings, never raw Chrome/Playwright stderr or command lines.
const chromeMessages=Object.freeze({
 chrome_not_found:'Google Chrome not found. Install Chrome and try again. The offline dashboard remains available.',
 chrome_profile:'Could not create a temporary Chrome profile. Check available disk space and temporary-folder permissions.',
 chrome_spawn:'Could not start Chrome. Check installation and executable permissions.',
 chrome_pipe_failed:'Playwright could not establish Chrome’s private control connection.',
 chrome_pipe_timeout:'Chrome did not establish the private Playwright connection before the startup timeout.',
 chrome_devtools_port:'Chrome did not publish its DevTools port. Check Chrome startup and local debugging settings.',
 chrome_devtools_endpoint:'Chrome published a DevTools port but its local endpoint did not respond.',
 chrome_connect:'Chrome DevTools responded, but Playwright could not connect to it.',
 chrome_context:'Chrome connected but no usable browser context was available.',
 chrome_page:'Chrome connected but its first page could not be opened.',
 chrome_disconnected:'Chrome search window disconnected. Start a new search to reconnect.',
 chrome_cleanup:'Could not finish closing the temporary Chrome session. Close its search window before retrying.',
 chrome_policy_denied:'Chrome reports that local browser control is disabled by a policy. Check your authorized Chrome settings.'
})
function chromeError(code){return Object.assign(Error(chromeMessages[code]||chromeMessages.chrome_pipe_failed),{code:chromeMessages[code]?code:'chrome_pipe_failed'})}
function isChromeCode(code){return Object.hasOwn(chromeMessages,code)}
function classifyPipeError(error){
 const message=String(error?.message||'')
 // Do not retry using another transport if Chrome explicitly reports a restriction.
 if(/(?:remote debugging|browser control|automation).{0,120}(?:disallowed|disabled|blocked|not allowed).{0,80}(?:policy|administrator)|(?:policy|administrator).{0,120}(?:disallowed|disabled|blocked).{0,80}(?:remote debugging|browser control|automation)/i.test(message))return 'chrome_policy_denied'
 if(error?.name==='TimeoutError'||/timeout .*exceeded/i.test(message))return 'chrome_pipe_timeout'
 if(['ENOENT','EACCES','EPERM'].includes(error?.code)||/\bspawn\b.*\b(?:ENOENT|EACCES|EPERM)\b/.test(message))return 'chrome_spawn'
 return 'chrome_pipe_failed'
}
async function online(endpoint){
 try{
  const response=await fetch(endpoint+'/json/version',{signal:AbortSignal.timeout(1000),redirect:'error'})
  if(!response.ok)return false
  const data=await response.json(),ws=new URL(data.webSocketDebuggerUrl),http=new URL(endpoint)
  return ws.protocol==='ws:'&&(ws.hostname==='127.0.0.1'||ws.hostname==='localhost')&&ws.port===http.port&&!ws.username&&!ws.password&&ws.pathname.startsWith('/devtools/browser/')
 }catch{return false}
}
function findChrome(executable){
 const windows=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).map(d=>path.join(d,'Google','Chrome','Application','chrome.exe'))
 const candidates=executable?[executable]:[process.env.CHROME_PATH,...windows,'/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
 const exe=candidates.find(f=>{try{return f&&fs.statSync(f).isFile()}catch{return false}})
 if(!exe)throw chromeError('chrome_not_found')
 return exe
}
function makeProfile(){try{return fs.mkdtempSync(path.join(os.tmpdir(),'diyexpress-chrome-'))}catch{throw chromeError('chrome_profile')}}
async function removeProfile(profile){
 for(let i=0;i<12;i++)try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:2});return}catch{if(i===11)throw chromeError('chrome_cleanup');await sleep(150)}
}
// Legacy fixed-port mode is retained only for the separately initiated, assisted cart workflow.
// The crawler uses openManaged() below; random-port CDP is an isolated startup fallback.
async function start({managed=false,executable,headless=false}={}){
 const legacy='http://127.0.0.1:9333'
 if(!managed&&await online(legacy))return {endpoint:legacy,close:async()=>{}}
 const exe=findChrome(executable)
 const profile=managed?makeProfile():path.join(process.env.LOCALAPPDATA||os.tmpdir(),'DIYexpress','Chrome')
 const args=['--user-data-dir='+profile,'--remote-debugging-address=127.0.0.1','--remote-debugging-port='+(managed?'0':'9333'),'--no-first-run','--no-default-browser-check','--lang=pt-BR',...(headless?['--headless=new',...(process.platform==='linux'?['--no-sandbox']:[])]:[]),'about:blank']
 let child
 try{child=cp.spawn(exe,args,{detached:!managed,stdio:'ignore',windowsHide:false})}
 catch{if(managed)await removeProfile(profile).catch(()=>{});throw chromeError('chrome_spawn')}
 let spawnError,exited=false
 child.once('error',e=>{spawnError=e;exited=true})
 child.once('exit',()=>{exited=true})
 if(!managed)child.unref()
 let cleaned=false
 const close=async()=>{
  if(cleaned)return
  cleaned=true
  if(!exited){
   child.kill()
   for(let i=0;i<20&&!exited;i++)await sleep(100)
   if(!exited)child.kill('SIGKILL')
  }
  if(managed)await removeProfile(profile)
 }
 try{
  let endpoint=legacy,portSeen=!managed
  const deadline=Date.now()+20000
  while(Date.now()<deadline){
   if(spawnError||exited)throw chromeError('chrome_spawn')
   if(managed){
    try{const port=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0]);if(Number.isInteger(port)&&port>0&&port<65536){endpoint='http://127.0.0.1:'+port;portSeen=true}else throw Error('invalid port')}
    catch{await sleep(250);continue}
   }
   if(await online(endpoint))return {endpoint,profile,close}
   await sleep(250)
  }
  throw chromeError(portSeen?'chrome_devtools_endpoint':'chrome_devtools_port')
 }catch(e){if(managed)await close().catch(()=>{});throw e}
}
function managedHandle(context,profile,transport,finish,browser){
 let closed=false,cleaned=false
 context.on('close',()=>{closed=true})
 const close=async()=>{
  if(cleaned)return
  cleaned=true
  closed=true
  await finish()
 }
 return {context,profile,transport,isConnected:()=>!closed&&(!browser||browser.isConnected()),close}
}
// Browser-local automation through the Playwright pipe avoids DevToolsActivePort, loopback
// HTTP probing and a separate CDP handshake. Keep both supported transports, but retry
// only before a store page or user login/CAPTCHA has been reached.
async function openManaged({executable,headless=false,onDiagnostic}={},deps={}){
 const attempts=[]
 const notify=(transport,stage,code=null)=>{try{onDiagnostic?.({transport,stage,code,attempts:attempts.map(a=>({...a}))})}catch{}}
 const error=(transport,code)=>{attempts.push({transport,code});notify(transport,'failed',code);return chromeError(code)}
 let exe
 try{exe=findChrome(executable)}catch(e){throw error('none',e.code||'chrome_not_found')}
 const chromium=deps.chromium||require('playwright-core').chromium
 let profile,context
 notify('pipe','starting')
 try{profile=makeProfile()}catch(e){throw error('pipe',e.code)}
 try{
  context=await chromium.launchPersistentContext(profile,{executablePath:exe,headless,chromiumSandbox:!(process.platform==='linux'&&headless),timeout:25000,args:['--lang=pt-BR','--no-first-run','--no-default-browser-check']})
  if(!context||typeof context.pages!=='function'||typeof context.close!=='function'||typeof context.on!=='function')throw chromeError('chrome_context')
 }catch(e){
  const code=isChromeCode(e?.code)?e.code:classifyPipeError(e)
  if(context?.close)await context.close().catch(()=>{})
  try{await removeProfile(profile)}catch(e){throw error('pipe',e.code)}
  if(code==='chrome_policy_denied')throw error('pipe',code)
  attempts.push({transport:'pipe',code});notify('pipe','failed',code);context=null
 }
 if(context){
  notify('pipe','ready')
  return managedHandle(context,profile,'pipe',async()=>{try{await context.close()}finally{await removeProfile(profile)}},typeof context.browser==='function'?context.browser():null)
 }
 // The fallback creates a new isolated profile and never reuses the personal Chrome profile.
 let local,browser
 notify('cdp','starting')
 try{local=await start({managed:true,executable:exe,headless})}
 catch(e){throw error('cdp',isChromeCode(e?.code)?e.code:'chrome_spawn')}
 try{
  try{browser=await chromium.connectOverCDP(local.endpoint,{timeout:12000})}
  catch{throw chromeError('chrome_connect')}
  context=browser.contexts()[0]
  if(!context||typeof context.pages!=='function')throw chromeError('chrome_context')
  notify('cdp','ready')
  return managedHandle(context,local.profile,'cdp',async()=>{try{await browser.close().catch(()=>{})}finally{await local.close()}},browser)
 }catch(e){await browser?.close().catch(()=>{});await local.close().catch(()=>{});throw error('cdp',isChromeCode(e?.code)?e.code:'chrome_connect')}
}
module.exports=start
Object.assign(module.exports,{openManaged,findChrome,chromeError,isChromeCode,chromeMessages})
