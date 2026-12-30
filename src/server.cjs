'use strict'
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process')
const {createCrawler,categories,terminalMessage}=require('./crawler.cjs')
const {normalizeCountry,normalizePostal}=require('./offer-data.cjs')
const {createVisualService,MAX_BYTES}=require('./visual-service.cjs')
function terminalLogger(){let prior='';return s=>{const raw=s.current?.query||s.current?.id||'',term=String(raw).replace(/\b\d{5}-?\d{3}\b/g,'[postal redacted]').replace(/[\p{Cc}\p{Cf}]/gu,' ').slice(0,100);const progress=s.completed??((s.done||0)+(s.failed||0)),total=s.total??0;const line='['+String(s.state).padEnd(12)+' / '+String(s.phase).padEnd(8)+'] '+String(progress).padStart(3)+'/'+String(total).padStart(3)+(s.totalFinal===false?' known':' tasks')+' | OK '+String(s.done||0).padStart(3)+' | FAIL '+String(s.failed||0).padStart(3)+(term?' | '+term:'')+(s.browserDiagnostic?.transport?' | Browser: '+s.browserDiagnostic.transport+' / '+s.browserDiagnostic.stage:'')+(s.attention?' | ACTION: '+terminalMessage(s.attention.kind):s.error?' | '+terminalMessage(s.errorCode):'');if(line!==prior){prior=line;console.log(line)}}}
function makeServer({crawler,root=path.resolve(__dirname,'..'),launch=false,visualService,keepAlive=false}={}){
 crawler ||= createCrawler({onStatus:launch?terminalLogger():undefined})
 visualService ||= createVisualService({lookupListing:id=>crawler.catalog().find(x=>String(x.id)===id)})
 const token=crypto.randomBytes(32).toString('hex')
 let active=null, closing=false, lastSeen=Date.now(),server
 const localState=path.join(root,'src','app-state.json'),legacyLocalState=path.join(root,'src','estado-local.json')
 function send(res,status,data,type='application/json; charset=utf-8'){
  const body=type.startsWith('application/json')?JSON.stringify(data):data
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: https://*.alicdn.com https://*.aliexpress-media.com https://*.aliexpress.com; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"})
  res.end(body)
 }
 function close(){if(closing)return;closing=true;crawler.cancel();clearInterval(timer);server.close();if(active)active.finally(()=>{}).catch(()=>{})}
 function run(opt){if(active)throw Error('Pesquisa já em andamento.');active=crawler.start(opt).catch(()=>{}).finally(()=>active=null)}
 server=http.createServer(async(req,res)=>{
  try{
   const port=server.address()?.port, host='127.0.0.1:'+port, origin='http://'+host
   if(req.headers.host!==host||req.socket.remoteAddress!=='127.0.0.1'||(req.headers.origin&&req.headers.origin!==origin)||req.headers['sec-fetch-site']==='cross-site')return send(res,403,{error:'Acesso local inválido.'})
   lastSeen=Date.now()
   const url=new URL(req.url,origin)
   if(url.search)return send(res,400,{error:'Parâmetros não aceitos.'})
   if(req.method==='GET'){
    if(url.pathname==='/api/session')return send(res,200,{token})
    if(url.pathname==='/api/status')return send(res,200,crawler.status())
    if(url.pathname==='/api/catalog')return send(res,200,crawler.catalog())
    if(url.pathname==='/api/visual-status')return send(res,200,visualService.status())
    if(url.pathname==='/api/state'){let data=null;try{let raw;try{raw=fs.readFileSync(localState,'utf8')}catch(e){if(e.code!=='ENOENT')throw e;raw=fs.readFileSync(legacyLocalState,'utf8')}data=JSON.parse(raw)}catch{}return send(res,200,{data})}
    const files={'/manifest.webmanifest':'mobile-assets/manifest.webmanifest','/sw.js':'mobile-assets/sw.js','/mobile-assets/offline.html':'mobile-assets/offline.html','/mobile-assets/icon-192.png':'mobile-assets/icon-192.png','/mobile-assets/icon-512.png':'mobile-assets/icon-512.png','/':'Dashboard.html','/Dashboard.html':'Dashboard.html','/docs/projects.txt':'docs/projects.txt','/docs/circuits.txt':'docs/circuits.txt','/README.md':'README.md','/docs/supplier-research.md':'docs/supplier-research.md','/docs/circuit2dsp-integration.md':'docs/circuit2dsp-integration.md','/docs/references/catalog-3.3.md':'docs/references/catalog-3.3.md','/docs/references/SOURCES.md':'docs/references/SOURCES.md','/docs/mcp.md':'docs/mcp.md'}
    if(!files[url.pathname])return send(res,404,{error:'Não encontrado.'})
    return send(res,200,fs.readFileSync(path.join(root,files[url.pathname])),url.pathname.endsWith('.webmanifest')?'application/manifest+json':url.pathname.endsWith('.js')?'text/javascript; charset=utf-8':url.pathname.endsWith('.png')?'image/png':url.pathname.endsWith('.txt')||url.pathname.endsWith('.md')?'text/plain; charset=utf-8':'text/html; charset=utf-8')
   }
   if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-diyexpress-session']!==token||req.headers['content-type']!=='application/json')return send(res,403,{error:'Sessão inválida.'})
   let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>(url.pathname==='/api/visual'?4*Math.ceil(MAX_BYTES/3)+1024:url.pathname==='/api/state'?500000:16000))return send(res,413,{error:'Solicitação grande demais.'})}
   let data;try{data=JSON.parse(raw)}catch{return send(res,400,{error:'JSON inválido.'})}
   if(!data||typeof data!=='object'||Array.isArray(data))return send(res,400,{error:'Dados inválidos.'})
   if(url.pathname==='/api/visual')return send(res,200,await visualService.analyse(data))
   if(url.pathname==='/api/state'){
    const state={lots:data.lots,importedRows:Array.isArray(data.importedRows)?data.importedRows.slice(0,500):[],customProjects:data.customProjects||{},customLabels:data.customLabels||{},customInfo:data.customInfo||{},customPartRows:data.customPartRows||{},priceLedger:data.priceLedger||{},stock:data.stock,quickBudget:typeof data.quickBudget==='string'&&/^(?:\d+(?:\.\d{1,2})?)?$/.test(data.quickBudget)&&Number(data.quickBudget)<=1e10?data.quickBudget:'',cap:data.cap,reserve:data.reserve,extra:data.extra,externalOk:data.externalOk,chosen:data.chosen,country:normalizeCountry(data.country),buildAssembly:data.buildAssembly==='breadboard'?'breadboard':'pcb',singleMode:typeof data.singleMode==='boolean'?data.singleMode:undefined,mode:data.mode,selected:data.selected}
    if(Object.keys(state.customProjects).length>50||Object.keys(state.customLabels).length>300||Object.keys(state.customInfo).length>50||Object.keys(state.customPartRows).length>300||Object.keys(state.priceLedger).length>200)return send(res,400,{error:'Estado local excede o limite técnico.'})
    if(!Array.isArray(state.lots)||state.lots.length>120||!state.stock||typeof state.stock!=='object'||!Array.isArray(state.selected))return send(res,400,{error:'Estado inválido.'})
    fs.writeFileSync(localState+'.tmp',JSON.stringify(state));fs.renameSync(localState+'.tmp',localState);return send(res,200,{ok:true})
   }
   if(url.pathname==='/api/variant'){
    if(data.confirmed!==true)return send(res,400,{error:'Confirme a oferta.'})
    crawler.recordVariant(String(data.id),{name:data.name,cents:data.cents,quantity:data.quantity,shippingCents:data.shippingCents,taxCents:data.taxCents,totalCents:data.deliveredCents??data.totalCents,seller:data.seller,country:data.country,countryVerified:data.countryVerified===true});return send(res,200,{ok:true})
   }
   if(url.pathname!=='/api/command')return send(res,404,{error:'Comando não encontrado.'})
   const country=normalizeCountry(data.country),postalCode=normalizePostal(country,data.postalCode??data.cep);const sessionOpt={country,...(postalCode?{postalCode}:{})}
   switch(data.action){
    case 'start':{
     const opt={...sessionOpt,refresh:data.refresh===true}
     if(typeof data.term==='string'&&data.term.trim()&&data.term.length<=100)opt.term=data.term
     if(Array.isArray(data.groups)&&data.groups.length<=48&&data.groups.every(x=>categories.some(c=>c.group===x)))opt.groups=data.groups
     if(Array.isArray(data.terms)&&data.terms.length<=40&&data.terms.every(x=>typeof x==='string'&&x.trim()&&x.length<=100))opt.terms=data.terms
     if(!opt.term&&!opt.groups?.length&&!opt.terms?.length)return send(res,400,{error:'Informe uma busca ou categorias válidas.'})
     run(opt);break}
    case 'pause':crawler.pause();break
    case 'resume':if(crawler.status().state==='blocked'&&data.confirmAccessRestored!==true)return send(res,409,{error:'Aguarde a loja liberar o acesso antes de retomar.'});if(!crawler.resume())run({resume:true,...sessionOpt});break
    case 'retry':run({retry:true,...sessionOpt});break
    case 'refresh':if(!Array.isArray(data.ids)||!data.ids.length||data.ids.length>50||data.ids.some(x=>typeof x!=='string'||!/^\d{7,20}$/.test(x)))return send(res,400,{error:'Anúncios inválidos para atualização.'});run({ids:data.ids,refresh:true,...sessionOpt});break
    case 'cancel':crawler.cancel();break
    case 'exit':send(res,200,{ok:true});setImmediate(close);return
    default:return send(res,400,{error:'Comando não permitido.'})
   }
   return send(res,200,{ok:true})
  }catch(e){if(!res.headersSent)send(res,400,{error:String(e.message).split('\n')[0].slice(0,160)})}
 })
 const timer=setInterval(()=>{if(!keepAlive&&Date.now()-lastSeen>120000&&!visualService.isBusy?.()){close()}},15000);timer.unref()
 function listen(){return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{let url='http://127.0.0.1:'+server.address().port+'/';if(launch&&process.platform==='win32'){spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{stdio:'ignore',windowsHide:true}).unref()}resolve(url)})})}
 return {listen,close,server}
}
if(require.main===module){const app=makeServer({launch:true});app.listen().then(url=>console.log('DIYexpress: '+url+' (Ctrl+C to exit)')).catch(e=>{console.error('Could not start the local DIYexpress server.');process.exitCode=1});process.on('SIGINT',()=>app.close());process.on('SIGTERM',()=>app.close())}
module.exports={makeServer}
