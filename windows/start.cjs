'use strict'
const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const {randomBytes}=require('node:crypto')
const {spawn}=require('node:child_process')
const qr=require('qrcode-generator')
const {startUnified,startGateway}=require('../src/mobile-host.cjs')
const {trialHost}=require('../src/phone-check.cjs')
const {makeServer}=require('../src/server.cjs')
const {createCrawler}=require('../src/crawler.cjs')
const network=require('./network.cjs')

function pairingImage(origin,code){
 const image=qr(0,'M')
 image.addData(origin+'/pair#pair='+code)
 image.make()
 return image.createDataURL(6,24)
}
function quotes(data){
 const folder=path.join(data,'src')
 fs.mkdirSync(folder,{recursive:true})
 const crawler=createCrawler({file:path.join(folder,'progress.json')})
 // Only the local desktop dashboard can request an assisted review.
 // trialHost and the Rust phone gateway deny all store checkout commands.
 return makeServer({stateRoot:data,crawler,keepAlive:true})
}
function publicCheck(signal){
 const proc=spawn(process.execPath,[path.join(__dirname,'../src/launcher.cjs'),'--check-offers'],
  {signal,windowsHide:true,stdio:['ignore','pipe','ignore']})
 let data=''
 return new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{proc.kill();reject(Error('timeout'))},90000)
  const failed=()=>{clearTimeout(timeout);reject(Error('unavailable'))}
  proc.once('error',failed)
  proc.stdout.on('data',chunk=>{if(data.length<32768)data+=chunk.toString()})
  proc.once('close',code=>{
   clearTimeout(timeout)
   if(![0,2].includes(code))return failed()
   try{
    const rows=JSON.parse(data).observations
    if(!Array.isArray(rows)||!rows.length||rows.length>2)return failed()
    // Do not pass seller text, account data or internal exceptions to the UI.
    resolve(rows.map(({id,status,code,listingCents,packCents,deliveredCents})=>
     ({id,status,code,listingCents,packCents,deliveredCents})))
   }catch{failed()}
  })
 })
}
function controller({tools=network.tools(),data,net=network,readOffers=publicCheck,localTest=false}={}){
 let active=null,busy=false,report=null,stopped=false,lastError=''
 const lifetime=new AbortController()
 const updates=require('./updates.cjs').createUpdates(localTest?undefined:data,lifetime.signal)
 if(tools.browser)process.env.CHROME_PATH=tools.browser
 const state=()=>({updates:updates.status(),browser:tools.label,installed:!!tools.tailscale,busy,report,lastError,closed:stopped,
  mode:active?.mode||'',desktop:active?.host?.desktopUrl,origin:active?.route?active.gateway.origin:null})
 function disconnect(item){
  if(!item)return
  const {route,gateway}=item
  item.route=item.gateway=null
  route?.()
  gateway?.stop()
 }
 function stop(){
  const item=active
  active=null
  disconnect(item)
  item?.host?.stop()
 }
 async function connect(item,origin){
  if(!item||item.gateway)throw Error('active')
  const gateway=await startGateway({desktopUrl:item.host.desktopUrl,origin})
  item.gateway=gateway
  const lost=()=>{
   if(active===item&&item.gateway===gateway){lastError='gateway';disconnect(item)}
  }
  try{
   if(!(await gateway.ready).ok||active!==item||stopped)throw Error('gateway')
   gateway.child.once('exit',lost)
   const close=await net.open(tools.tailscale,origin,8787,lost)
   if(active!==item||stopped||item.gateway!==gateway){close();throw Error('gateway')}
   item.route=close
  }catch(e){disconnect(item);throw e}
 }
 async function start(mode,phones){
  if(active)throw Error('active')
  if(mode==='quote'&&!tools.browser)throw Error('browser')
  const origin=phones?await net.inspect(tools.tailscale):undefined
  if(stopped)throw Error('busy')
  const server=mode==='trial'?trialHost():quotes(data)
  const item={mode}
  active=item
  try{
   item.host=await startUnified({server,log:()=>{},mobile:localTest&&!phones})
   const ready=await item.host.ready
   if(localTest&&!phones&&!ready.ok)throw Error('gateway')
   // Desktop Exit shuts down the launcher. End session detaches active first.
   server.onClosing(()=>{if(active===item)close()})
   if(phones)await connect(item,origin)
   if(stopped||active!==item)throw Error('gateway')
  }catch(e){
   stop()
   server.close()
   if(e.message.includes('already in use'))throw Error('occupiedPort')
   throw e
  }
 }
 async function action(name,phones){
  if(busy||stopped)throw Error('busy')
  busy=true
  try{
   lastError=''
   if(name==='trial'||name==='quote')await start(name,phones)
   else if(name==='checkUpdates')void updates.check()
   else if(name==='enableUpdates'||name==='disableUpdates')updates.configure(name==='enableUpdates')
   else if(name==='connect')await connect(active,await net.inspect(tools.tailscale))
   else if(name==='disconnect')disconnect(active)
   else if(name==='end')stop()
   else if(name==='offers'){
    if(!tools.browser)throw Error('browser')
    if(active)throw Error('active')
    if(report?.some(row=>row.status!=='observed'))throw Error('denied')
    report=await readOffers(lifetime.signal)
   }else if(name==='pair'){
    if(!active?.route||!active.gateway)throw Error('gateway')
    return {image:pairingImage(active.gateway.origin,active.gateway.pair),code:active.gateway.pair}
   }else throw Error('unknown')
  }finally{busy=false}
  return state()
 }
 function close(){
  if(stopped)return
  stopped=true
  lifetime.abort()
  stop()
 }
 return {action,state,close,signal:lifetime.signal,session:()=>active?.gateway||active?.host}
}
function createPanel(app){
 let base
 const key=randomBytes(32).toString('hex')
 const files={'/':'index.html','/ui.js':'ui.js','/ui.css':'ui.css','/node-license':'../NODE-LICENSE.txt','/qr-license':'QR-LICENSE.txt'}
 const errors=new Set(['signIn','install','occupied','occupiedPort','tailscaleStatus','https','browser','active','gateway','denied','busy','timeout'])
 const panel=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
  function send(code,value,type='application/json'){
   res.writeHead(code,{'Content-Type':type+'; charset=utf-8'})
   res.end(type==='application/json'?JSON.stringify(value):value)
  }
  const route=req.url
  if(!base||req.headers.host!==base.slice(7)||req.socket.remoteAddress!=='127.0.0.1'||
    (req.headers.origin&&req.headers.origin!==base)||req.headers['sec-fetch-site']==='cross-site')return send(403,{})
  try{
   if(req.method==='GET'&&Object.hasOwn(files,route)){
    const source=fs.readFileSync(path.join(__dirname,files[route]),'utf8')
    const type=route==='/'?'text/html':route==='/ui.js'?'text/javascript':route==='/ui.css'?'text/css':'text/plain'
    return send(200,source.replace('%%KEY%%',key),type)
   }
   if(req.method!=='POST'||req.headers.origin!==base||req.headers['x-diy-launcher']!==key||
     req.headers['content-type']!=='application/json'||route!=='/control')return send(403,{})
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>200)return send(413,{})}
   const {action,phones}=JSON.parse(body)
   if(action==='status')return send(200,app.state())
   if(action==='quit'){send(200,{closed:true});close();return}
   send(200,await app.action(action,phones===true))
  }catch(e){send(409,{error:errors.has(e.message)?e.message:'unavailable',authorization:e.message==='https'?network.serveApproval(e.authorization||''):undefined})}
 })
 const close=()=>app.close()
 app.signal.addEventListener('abort',()=>{
  panel.close()
  // Let the Quit response flush. Even a half-written local request must
  // not keep the native process waiting for the HTTP header timeout.
  setTimeout(()=>panel.closeAllConnections(),250).unref()
 },{once:true})
 const listen=()=>new Promise((resolve,reject)=>{
  panel.once('error',reject)
  panel.listen(0,'127.0.0.1',()=>{base='http://127.0.0.1:'+panel.address().port;resolve(base+'/')})
 })
 return {listen,close}
}
async function main(){
 const data=path.join(process.env.LOCALAPPDATA,'DIYexpress','Quote workspace')
 const app=controller({data})
 const panel=createPanel(app)
 const url=await panel.listen()
 // The parent waits for Node before removing its tray icon. Pausing stdin
 // inside a data event can leave that pipe live forever. Release both ends,
 // then let the collector finish its last write before Node exits naturally.
 app.signal.addEventListener('abort',()=>process.stdin.destroy(),{once:true})
 const input=require('node:readline').createInterface({input:process.stdin,terminal:false})
 input.on('line',line=>{if(line.trim()==='stop')panel.close()})
 input.once('close',panel.close)
 process.stdin.once('error',panel.close)
 console.log('OPEN '+url)
}
if(require.main===module)main().catch(()=>process.exit(1))
module.exports={controller,createPanel,pairingImage}
