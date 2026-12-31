'use strict'
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process')
const {makeServer}=require('./server.cjs')
const root=path.resolve(__dirname,'..')
// A stable, exclusively bound loopback desktop port is also the host lock.
// All supported launchers use it, so no second collector can write the state.
const DESKTOP_PORT=8786
function parseOptions(args=[],env={}){
 let port=env.DIYEXPRESS_MOBILE_PORT===undefined?8787:Number(env.DIYEXPRESS_MOBILE_PORT),origin=env.DIYEXPRESS_MOBILE_ORIGIN||null
 for(let i=0;i<args.length;i++){
  const key=args[i],value=args[++i]
  if(key==='--port'&&/^\d{1,5}$/.test(value))port=Number(value)
  else if(key==='--origin'&&typeof value==='string')origin=value
  else throw Error('Usage: start DIYexpress.cmd [--port 8787] [--origin https://private-host.example]')
 }
 if(!Number.isInteger(port)||port<1024||port>65535||port===DESKTOP_PORT)throw Error('Choose a mobile port between 1024 and 65535, other than desktop port '+DESKTOP_PORT+'.')
 if(!origin)origin='http://127.0.0.1:'+port
 let u;try{u=new URL(origin)}catch{throw Error('Enter a valid HTTPS origin.')}
 if(u.username||u.password||u.search||u.hash||u.pathname!=='/'||u.protocol!=='https:'&&u.origin!=='http://127.0.0.1:'+port)throw Error('Mobile origin must be HTTPS, or exact loopback for local preview.')
 return {port,origin:u.origin}
}
function gatewayPath(){
 const exe=process.platform==='win32'?'diyexpress-mobile.exe':'diyexpress-mobile'
 const choices=[process.env.DIYEXPRESS_GATEWAY_BIN,path.join(root,'mobile-gateway','bin',exe),path.join(root,'mobile-gateway','target','release',exe)]
 return choices.find(x=>x&&fs.existsSync(x)&&fs.statSync(x).isFile())||null
}
async function startUnified({port=8787,origin='http://127.0.0.1:'+port,binary=gatewayPath(),desktopPort=DESKTOP_PORT,server=makeServer({launch:true,keepAlive:true}),mobile=true,log=console.log}={}){
 let desktopUrl
 try{desktopUrl=await server.listen(desktopPort)}
 catch(e){
  server.close()
  if(e.code==='EADDRINUSE')throw Error('DIYexpress desktop port '+desktopPort+' is already in use. Use the existing host window, or close it before starting another.')
  throw Error('Could not start the local DIYexpress server.')
 }
 log('  Desktop URL  : '+desktopUrl)
 log('  Stop         : Ctrl+C / Exit (stops desktop and mobile)')
 const gateway=await startGateway({desktopUrl,port,origin,binary,mobile,log,server})
 return {...gateway,get child(){return gateway.child},stop(){gateway.stop();server.close()}}
}
// The Windows panel can add a private route to a running quote. Its gateway
// has separate credentials and can stop without interrupting the desktop.
async function startGateway({desktopUrl,port=8787,origin,binary=gatewayPath(),mobile=true,log=()=>{},server}){
 const upstreamPort=Number(new URL(desktopUrl).port),key=()=>crypto.randomBytes(32).toString('hex')
 const pair=crypto.randomBytes(16).toString('hex'),cookie=key(),csrf=key()
 let child=null,stopped=false,restartTimer=null,restartUsed=false,resolveInitial
 const ready=new Promise(resolve=>{resolveInitial=resolve})
 const finishInitial=result=>{if(resolveInitial){resolveInitial(result);resolveInitial=null}}
 function stopGateway(){
  if(stopped)return
  stopped=true;clearTimeout(restartTimer);finishInitial({ok:false,code:'stopped'})
  if(child&&child.exitCode===null&&child.signalCode===null&&!child.killed)child.kill()
 }
 server?.onClosing(stopGateway)
 function unavailable(code){
  finishInitial({ok:false,code})
  if(!stopped)log('  Mobile       : unavailable ('+code+'); desktop remains connected.')
 }
 if(!mobile)unavailable('disabled')
 else if(!binary)unavailable('gateway_missing')
 else{
  // Fetch only the origin-bound local session; it is never logged or exposed to clients by the gateway.
  let token
  try{
   const r=await fetch(desktopUrl+'api/session',{signal:AbortSignal.timeout(3000)})
   if(!r.ok)throw Error('session')
   token=(await r.json()).token
   if(!/^[a-f0-9]{64}$/.test(token))throw Error('session')
  }catch{unavailable('host_session')}
  if(token&&!stopped){
   const env={...process.env,DIY_MOBILE_PORT:String(port),DIY_MOBILE_ORIGIN:origin,DIY_MOBILE_UPSTREAM_PORT:String(upstreamPort),DIY_MOBILE_UPSTREAM_TOKEN:token,DIY_MOBILE_PAIR:pair,DIY_MOBILE_COOKIE:cookie,DIY_MOBILE_CSRF:csrf}
   function spawnGateway(){
    if(stopped)return
    let proc
    try{proc=spawn(binary,[],{cwd:root,stdio:['ignore','pipe','ignore'],windowsHide:true,env})}
    catch{unavailable('gateway_start_failed');return}
    child=proc
    let announced=false,settled=false,buf=''
    const failed=code=>{
     if(settled)return
     settled=true;clearTimeout(startupTimer)
     if(stopped)return
     if(announced&&!restartUsed){
      restartUsed=true
      log('  Mobile       : gateway disconnected; reconnecting once (desktop remains connected).')
      restartTimer=setTimeout(spawnGateway,500)
     }else unavailable(code)
    }
    const startupTimer=setTimeout(()=>{
     failed('gateway_start_timeout')
     if(!proc.killed)proc.kill()
    },8000)
    proc.stdout.on('data',chunk=>{
     if(settled||announced)return
     buf+=chunk.toString('utf8')
     if(buf.length>4096)buf=buf.slice(-4096)
     if(buf.includes('DIYexpress mobile gateway ready on loopback port '+port+'\n')||buf.includes('DIYexpress mobile gateway ready on loopback port '+port+'\r\n')){
      announced=true;clearTimeout(startupTimer)
      finishInitial({ok:true})
      log('  Mobile URL   : '+origin)
      if(!restartUsed)log('  Pairing code : '+pair)
      else log('  Mobile       : reconnected; existing paired browsers can resume.')
      if(!origin.startsWith('https://'))log('  Local preview only. For iOS / Android, use a trusted private HTTPS origin (docs/mobile-access.md).')
     }
    })
    proc.once('error',()=>failed('gateway_start_failed'))
    proc.once('exit',()=>failed('gateway_stopped'))
   }
   spawnGateway()
  }
 }
 return {desktopUrl,origin,pair,upstreamPort,get child(){return child},ready,stop:stopGateway}
}
// Compatibility for programmatic callers; CLI always uses the single host port.
function startMobile(options={}){return startUnified({...options,desktopPort:options.desktopPort??(options.server?0:DESKTOP_PORT)})}
async function main(){
 let options,mobile=true
 try{options=parseOptions(process.argv.slice(2),process.env)}
 catch(e){console.warn('  Mobile configuration rejected: '+e.message+' Desktop will start without mobile.');options=parseOptions();mobile=false}
 console.log('\nDIYexpress | Desktop + private browser access\n')
 const session=await startUnified({...options,mobile})
 process.once('SIGINT',session.stop);process.once('SIGTERM',session.stop)
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={DESKTOP_PORT,parseOptions,startUnified,startGateway,startMobile,main}
