'use strict'
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process')
const {createCheckout}=require('./checkout.cjs')
const {createCrawler,categories,terminalMessage}=require('./crawler.cjs')
const {normalizeCountry,normalizePostal}=require('./offer-data.cjs')
const {createVisualService,MAX_BYTES}=require('./visual-service.cjs')
function terminalLogger(){let prior='';return s=>{const raw=s.current?.query||s.current?.id||'',term=String(raw).replace(/\b\d{5}-?\d{3}\b/g,'[postal redacted]').replace(/[\p{Cc}\p{Cf}]/gu,' ').slice(0,100);const progress=s.completed??((s.done||0)+(s.failed||0)),total=s.total??0;const line='['+String(s.state).padEnd(12)+' / '+String(s.phase).padEnd(8)+'] '+String(progress).padStart(3)+'/'+String(total).padStart(3)+(s.totalFinal===false?' known':' tasks')+' | OK '+String(s.done||0).padStart(3)+' | FAIL '+String(s.failed||0).padStart(3)+(term?' | '+term:'')+(s.browserDiagnostic?.transport?' | Browser: '+s.browserDiagnostic.transport+' / '+s.browserDiagnostic.stage:'')+(s.attention?' | ACTION: '+terminalMessage(s.attention.kind):s.error?' | '+terminalMessage(s.errorCode):'');if(line!==prior){prior=line;console.log(line)}}}
function makeServer({crawler,checkout=createCheckout(),root=path.resolve(__dirname,'..'),launch=false,visualService,keepAlive=false,stateRoot=root,quotesOnly=false}={}){
 crawler ||= createCrawler({onStatus:launch?terminalLogger():undefined})
 visualService ||= createVisualService({lookupListing:id=>crawler.catalog().find(x=>String(x.id)===id)})
 const token=crypto.randomBytes(32).toString('hex')
 let active=null, closing=false, lastSeen=Date.now(),server
 let stateRevision=crypto.randomUUID(),runId=null
 const closingCallbacks=new Set()
 const localState=path.join(stateRoot,'src','app-state.json'),legacyLocalState=path.join(stateRoot,'src','estado-local.json')
 const stateWarning='Unable to read the saved workspace. Preserve the files and restore a valid backup before saving.'
 function readWorkspace(){
  for(const file of [localState,legacyLocalState]){
   try{
    const data=JSON.parse(fs.readFileSync(file,'utf8'))
    if(!data||Array.isArray(data)||typeof data!=='object')throw Error(stateWarning)
    return data
   }catch(e){if(e.code!=='ENOENT')throw e}
  }
  return null
 }
 function send(res,status,data,type='application/json; charset=utf-8'){
  const body=type.startsWith('application/json')?JSON.stringify(data):data
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: https://*.alicdn.com https://*.aliexpress-media.com https://*.aliexpress.com; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"})
  res.end(body)
 }
 function onClosing(fn){if(closing){fn();return ()=>{}}closingCallbacks.add(fn);return ()=>closingCallbacks.delete(fn)}
 function close(){
  if(closing)return;closing=true
  for(const fn of closingCallbacks){try{fn()}catch{}}
  closingCallbacks.clear()
  crawler.cancel();clearInterval(timer)
  // Keep the exclusive desktop bind until the collector has finished cancellation
  // and its last checkpoint write. Reject further requests during that drain.
  const finish=()=>{
   server.close()
   // Only after the final checkpoint. Incomplete requests can otherwise
   // keep a closed desktop alive long after the browser has disconnected.
   setTimeout(()=>server.closeAllConnections(),250).unref()
  }
  if(active||checkout.active())Promise.allSettled([active,checkout.close()]).then(finish)
  else finish()
 }
 function run(opt){if(active)throw Error('A search is already running.');runId=crypto.randomUUID();active=crawler.start(opt).catch(()=>{}).finally(()=>active=null)}
 server=http.createServer(async(req,res)=>{
  try{
   const port=server.address()?.port, host='127.0.0.1:'+port, origin='http://'+host
   if(req.headers.host!==host||req.socket.remoteAddress!=='127.0.0.1'||(req.headers.origin&&req.headers.origin!==origin)||req.headers['sec-fetch-site']==='cross-site')return send(res,403,{error:'Local access denied.'})
   if(closing)return send(res,503,{error:'Host is shutting down; wait for the collector to finish.'})
   lastSeen=Date.now()
   const url=new URL(req.url,origin)
   if(url.search)return send(res,400,{error:'Query parameters are not accepted.'})
   if(req.method==='GET'){
    if(url.pathname==='/api/session')return send(res,200,{token})
    if(url.pathname==='/api/status')return send(res,200,{...crawler.status(),stateRevision,runId})
    if(url.pathname==='/api/diagnostics')return send(res,200,crawler.diagnostics?.()||null)
    if(url.pathname==='/api/catalog')return send(res,200,crawler.catalog())
    if(url.pathname==='/api/visual-status')return send(res,200,visualService.status())
    if(url.pathname==='/api/state'){
     try{return send(res,200,{data:readWorkspace(),stateRevision})}
     catch{return send(res,409,{error:stateWarning})}
    }
    const files={'/manifest.webmanifest':'mobile-assets/manifest.webmanifest','/sw.js':'mobile-assets/sw.js','/mobile-assets/offline.html':'mobile-assets/offline.html','/mobile-assets/icon-192.png':'mobile-assets/icon-192.png','/mobile-assets/icon-512.png':'mobile-assets/icon-512.png','/':'Dashboard.html','/Dashboard.html':'Dashboard.html','/docs/projects.txt':'docs/projects.txt','/docs/circuits.txt':'docs/circuits.txt','/README.md':'README.md','/docs/supplier-research.md':'docs/supplier-research.md','/docs/circuit2dsp-integration.md':'docs/circuit2dsp-integration.md','/docs/references/catalog-3.3.md':'docs/references/catalog-3.3.md','/docs/references/SOURCES.md':'docs/references/SOURCES.md','/docs/mcp.md':'docs/mcp.md'}
    if(!files[url.pathname])return send(res,404,{error:'Not found.'})
    if(quotesOnly&&files[url.pathname]==='Dashboard.html'){
     const page=fs.readFileSync(path.join(root,'Dashboard.html'),'utf8').replace('<body>','<body data-quotes-only>')
     return send(res,200,page,'text/html; charset=utf-8')
    }
    return send(res,200,fs.readFileSync(path.join(root,files[url.pathname])),url.pathname.endsWith('.webmanifest')?'application/manifest+json':url.pathname.endsWith('.js')?'text/javascript; charset=utf-8':url.pathname.endsWith('.png')?'image/png':url.pathname.endsWith('.txt')||url.pathname.endsWith('.md')?'text/plain; charset=utf-8':'text/html; charset=utf-8')
   }
   if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-diyexpress-session']!==token||req.headers['content-type']!=='application/json')return send(res,403,{error:'Invalid session. Reconnect to the host.'})
   let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>(url.pathname==='/api/visual'?4*Math.ceil(MAX_BYTES/3)+1024:url.pathname==='/api/state'?500000:16000))return send(res,413,{error:'Request too large.'})}
   let data;try{data=JSON.parse(raw)}catch{return send(res,400,{error:'Invalid JSON.'})}
   if(!data||typeof data!=='object'||Array.isArray(data))return send(res,400,{error:'Invalid data.'})
   if(url.pathname==='/api/visual')return send(res,200,await visualService.analyse(data))
   if(url.pathname==='/api/state'){
    // Reject stale writes before replacing shared inventory. Legacy clients omit the token.
    if(data.stateRevision!==undefined&&data.stateRevision!==stateRevision)return send(res,409,{error:'The workspace changed on another device.'})
    const partEntries=x=>Object.entries(x||{}).filter(([k])=>/^[A-Z][A-Z0-9_-]{0,31}$/.test(k)).slice(0,300)
    const partBudgets=Object.fromEntries(partEntries(data.partBudgets).filter(([,v])=>Number.isSafeInteger(v)&&v>=0&&v<=1e12))
    const preferredOffers=Object.fromEntries(partEntries(data.preferredOffers)
     .filter(([,x])=>/^\d{7,20}$/.test(x?.id)&&typeof x.variant==='string'&&x.variant.length<=120)
     .map(([k,x])=>[k,{id:x.id,variant:x.variant}]))
    const quoteHistory=require('./quote-review.js').history(data.quoteHistory)
    const state={partBudgets,preferredOffers,quoteHistory,quickStarted:data.quickStarted===true,lots:data.lots,importedRows:Array.isArray(data.importedRows)?data.importedRows.slice(0,500):[],customProjects:data.customProjects||{},customLabels:data.customLabels||{},customInfo:data.customInfo||{},customPartRows:data.customPartRows||{},priceLedger:data.priceLedger||{},stock:data.stock,quickBudget:typeof data.quickBudget==='string'&&/^(?:\d+(?:\.\d{1,2})?)?$/.test(data.quickBudget)&&Number(data.quickBudget)<=1e10?data.quickBudget:'',cap:data.cap,reserve:data.reserve,extra:data.extra,externalOk:data.externalOk,chosen:data.chosen,country:normalizeCountry(data.country),buildAssembly:data.buildAssembly==='breadboard'?'breadboard':'pcb',singleMode:typeof data.singleMode==='boolean'?data.singleMode:undefined,mode:data.mode,selected:data.selected}
    if(Object.keys(state.customProjects).length>50||Object.keys(state.customLabels).length>300||Object.keys(state.customInfo).length>50||Object.keys(state.customPartRows).length>300||Object.keys(state.priceLedger).length>200)return send(res,400,{error:'Workspace exceeds the storage limit.'})
    if(!Array.isArray(state.lots)||state.lots.length>120||!state.stock||typeof state.stock!=='object'||!Array.isArray(state.selected))return send(res,400,{error:'Invalid workspace.'})
    // An unreadable file is not an empty workspace, even if the first
    // request comes from an already-open tab attempting an autosave.
    try{readWorkspace()}catch{return send(res,409,{error:stateWarning})}
    try{
     const temp=localState+'.'+crypto.randomUUID()+'.tmp'
     fs.writeFileSync(temp,JSON.stringify(state),{flag:'wx',mode:0o600})
     fs.renameSync(temp,localState)
    }catch{return send(res,500,{error:'Could not save the workspace. Check available space and write permissions.'})}
    stateRevision=crypto.randomUUID()
    return send(res,200,{ok:true,stateRevision})
   }
   if(url.pathname==='/api/variant'){
    if(data.confirmed!==true)return send(res,400,{error:'Confirm the offer first.'})
    crawler.recordVariant(String(data.id),{name:data.name,cents:data.cents,quantity:data.quantity,shippingCents:data.shippingCents,taxCents:data.taxCents,discountCents:data.discountCents,discountApplied:data.discountApplied,totalCents:data.deliveredCents??data.totalCents,seller:data.seller,country:data.country,countryVerified:data.countryVerified===true});return send(res,200,{ok:true})
   }
   // The paired gateway deliberately does not forward this route.
   if(url.pathname==='/api/checkout'){
    if(quotesOnly)return send(res,403,{error:'Checkout is disabled in the quote launcher.'})
    if(data.action!=='close'&&(active||crawler.status().state==='blocked'))return send(res,409,{error:'Finish search or resolve the store block before reviewing the cart.'})
    return send(res,200,await checkout.run(data))
   }
   if(checkout.active()&&['start','resume','retry','refresh'].includes(data.action))return send(res,409,{error:'Close cart review before starting another search.'})
   if(url.pathname!=='/api/command')return send(res,404,{error:'Command not found.'})
   const country=normalizeCountry(data.country),postalCode=normalizePostal(country,data.postalCode??data.cep);const sessionOpt={country,...(postalCode?{postalCode}:{}),...(data.confirmAccessRestored===true?{confirmAccessRestored:true}:{})}
   if(crawler.status().state==='blocked'&&['start','resume','retry','refresh'].includes(data.action)&&data.confirmAccessRestored!==true)return send(res,409,{error:'Wait until store access is restored before resuming.'})
   switch(data.action){
    case 'start':{
     const opt={...sessionOpt,refresh:data.refresh===true}
     if(typeof data.term==='string'&&data.term.trim()&&data.term.length<=100)opt.term=data.term
     if(Array.isArray(data.groups)&&data.groups.length<=48&&data.groups.every(x=>categories.some(c=>c.group===x)))opt.groups=data.groups
     if(Array.isArray(data.terms)&&data.terms.length<=40&&data.terms.every(x=>typeof x==='string'&&x.trim()&&x.length<=100))opt.terms=data.terms
     if(!opt.term&&!opt.groups?.length&&!opt.terms?.length)return send(res,400,{error:'Enter a search or select valid categories.'})
     run(opt);break}
    case 'pause':crawler.pause();break
    case 'resume':if(!crawler.resume())run({resume:true,...sessionOpt});break
    case 'retry':run({retry:true,...sessionOpt});break
    case 'refresh':if(!Array.isArray(data.ids)||!data.ids.length||data.ids.length>50||data.ids.some(x=>typeof x!=='string'||!/^\d{7,20}$/.test(x)))return send(res,400,{error:'Invalid listing IDs for refresh.'});run({ids:data.ids,refresh:true,...sessionOpt});break
    case 'cancel':crawler.cancel();break
    case 'exit':send(res,200,{ok:true});setImmediate(close);return
    default:return send(res,400,{error:'Command not allowed.'})
   }
   return send(res,200,{ok:true,runId})
  }catch(e){if(!res.headersSent)send(res,400,{error:String(e.message).split('\n')[0].slice(0,160)})}
 })
 const timer=setInterval(()=>{if(!keepAlive&&Date.now()-lastSeen>120000&&!visualService.isBusy?.()){close()}},15000);timer.unref()
 function listen(port=0){return new Promise((resolve,reject)=>{
  if(closing){reject(Error('Host is shutting down.'));return}
  server.once('error',reject)
  server.listen(port,'127.0.0.1',()=>{
   server.removeListener('error',reject)
   const url='http://127.0.0.1:'+server.address().port+'/'
   if(launch&&process.platform==='win32'){
    const opener=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{stdio:'ignore',windowsHide:true})
    opener.once('error',()=>console.warn('Could not open the desktop browser automatically. Open the printed URL.'))
    opener.unref()
   }
   resolve(url)
  })
 })}
 return {listen,close,onClosing,server}
}
module.exports={makeServer}
// The Node package start script and the Windows launcher use one supervisor.
if(require.main===module)require('./mobile-host.cjs').main().catch(e=>{console.error(e.message);process.exitCode=1})
