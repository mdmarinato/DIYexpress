'use strict'
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),readline=require('node:readline/promises')
const {makeServer}=require('./server.cjs')
const root=path.resolve(__dirname,'..')
function parseOptions(args=[]){
 let port=8787,origin=null
 for(let i=0;i<args.length;i++){
  const key=args[i],value=args[++i]
  if(key==='--port'&&/^\d{1,5}$/.test(value))port=Number(value)
  else if(key==='--origin'&&typeof value==='string')origin=value
  else throw Error('Usage: node src/mobile-host.cjs [--port 8787] [--origin https://private-host.example]')
 }
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a port between 1024 and 65535.')
 if(!origin)origin='http://127.0.0.1:'+port
 let u;try{u=new URL(origin)}catch{throw Error('Enter a valid HTTPS origin.')}
 if(u.username||u.password||u.search||u.hash||u.pathname!=='/'||u.protocol!=='https:'&&u.origin!=='http://127.0.0.1:'+port)throw Error('Mobile origin must be HTTPS, or exact loopback for local preview.')
 return {port,origin:u.origin}
}
function gatewayPath(){
 const exe=process.platform==='win32'?'diyexpress-mobile.exe':'diyexpress-mobile'
 const choices=[process.env.DIYEXPRESS_GATEWAY_BIN,path.join(root,'mobile-gateway','bin',exe),path.join(root,'mobile-gateway','target','release',exe)]
 const found=choices.find(x=>x&&fs.existsSync(x)&&fs.statSync(x).isFile())
 if(!found)throw Error('Gateway binary missing. Build with cargo build --release --locked --manifest-path mobile-gateway/Cargo.toml.')
 return found
}
async function startMobile({port,origin,binary=gatewayPath(),server=makeServer({keepAlive:true})}){
 const endpoint=await server.listen()
 const upstreamPort=Number(new URL(endpoint).port)
 const key=()=>crypto.randomBytes(32).toString('hex'),pair=crypto.randomBytes(16).toString('hex')
 let token
 try{const r=await fetch(endpoint+'api/session');if(!r.ok)throw Error('Host session unavailable');token=(await r.json()).token}
 catch(e){server.close();throw e}
 const child=spawn(binary,[],{cwd:root,stdio:['ignore','inherit','inherit'],windowsHide:false,env:{...process.env,DIY_MOBILE_PORT:String(port),DIY_MOBILE_ORIGIN:origin,DIY_MOBILE_UPSTREAM_PORT:String(upstreamPort),DIY_MOBILE_UPSTREAM_TOKEN:token,DIY_MOBILE_PAIR:pair,DIY_MOBILE_COOKIE:key(),DIY_MOBILE_CSRF:key()}})
 const stop=()=>{if(!child.killed)child.kill();server.close()}
 child.once('error',()=>{server.close();console.error('The private mobile gateway could not start.')})
 child.once('exit',()=>server.close())
 return {child,stop,pair,origin,upstreamPort}
}
async function main(){
 let args=process.argv.slice(2)
 if(!args.length&&process.stdin.isTTY){
  const rl=readline.createInterface({input:process.stdin,output:process.stdout})
  console.log('\nDIYexpress | Private browser access\n')
  console.log('For iOS / Android, first configure a private HTTPS URL (see docs/mobile-access.md).')
  const input=(await rl.question('HTTPS origin, or Enter for this PC only: ')).trim();rl.close()
  if(input)args=['--origin',input]
 }
 const options=parseOptions(args),session=await startMobile(options)
 console.log('\n  Browser URL  : '+session.origin)
 console.log('  Pairing code : '+session.pair)
 console.log('  Stop         : Ctrl+C (revokes access)\n')
 if(!session.origin.startsWith('https://'))console.log('  Local preview only. Do not expose this HTTP port to your LAN or the Internet.')
 process.on('SIGINT',session.stop);process.on('SIGTERM',session.stop)
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={parseOptions,startMobile}
