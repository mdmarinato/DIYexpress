'use strict'
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process')
const {createCrawler,categories}=require('./ali.cjs')
function makeServer({crawler=createCrawler(),root=path.resolve(__dirname,'..'),launch=false}={}){
 const token=crypto.randomBytes(32).toString('hex')
 let active=null, closing=false, lastSeen=Date.now(),server
 const localState=path.join(root,'src','estado-local.json')
 function send(res,status,data,type='application/json; charset=utf-8'){
  const body=type.startsWith('application/json')?JSON.stringify(data):data
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https://*.alicdn.com https://*.aliexpress-media.com https://*.aliexpress.com; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"})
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
    if(url.pathname==='/api/state'){let data=null;try{data=JSON.parse(fs.readFileSync(localState,'utf8'))}catch{}return send(res,200,{data})}
    const files={'/':'Painel.html','/Painel.html':'Painel.html','/docs/Projetos.txt':'docs/Projetos.txt','/docs/Circuitos.txt':'docs/Circuitos.txt','/README.md':'README.md','/docs/pesquisa-sourcing.md':'docs/pesquisa-sourcing.md'}
    if(!files[url.pathname])return send(res,404,{error:'Não encontrado.'})
    return send(res,200,fs.readFileSync(path.join(root,files[url.pathname])),url.pathname.endsWith('.txt')||url.pathname.endsWith('.md')?'text/plain; charset=utf-8':'text/html; charset=utf-8')
   }
   if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-diyexpress-session']!==token||req.headers['content-type']!=='application/json')return send(res,403,{error:'Sessão inválida.'})
   let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>(url.pathname==='/api/state'?150000:8192))return send(res,413,{error:'Solicitação grande demais.'})}
   let data;try{data=JSON.parse(raw)}catch{return send(res,400,{error:'JSON inválido.'})}
   if(!data||typeof data!=='object'||Array.isArray(data))return send(res,400,{error:'Dados inválidos.'})
   if(url.pathname==='/api/state'){
    const state={lots:data.lots,importedRows:Array.isArray(data.importedRows)?data.importedRows.slice(0,500):[],stock:data.stock,cap:data.cap,reserve:data.reserve,extra:data.extra,externalOk:data.externalOk,chosen:data.chosen,mode:data.mode,selected:data.selected}
    if(!Array.isArray(state.lots)||state.lots.length>120||!state.stock||typeof state.stock!=='object'||!Array.isArray(state.selected))return send(res,400,{error:'Estado inválido.'})
    fs.writeFileSync(localState+'.tmp',JSON.stringify(state));fs.renameSync(localState+'.tmp',localState);return send(res,200,{ok:true})
   }
   if(url.pathname==='/api/variant'){
    if(data.confirmed!==true)return send(res,400,{error:'Confirme a oferta.'})
    crawler.recordVariant(String(data.id),{name:data.name,cents:data.cents,quantity:data.quantity});return send(res,200,{ok:true})
   }
   if(url.pathname!=='/api/command')return send(res,404,{error:'Comando não encontrado.'})
   switch(data.action){
    case 'start':{
     const opt={}
     if(typeof data.term==='string'&&data.term.trim()&&data.term.length<=100)opt.term=data.term
     else if(Array.isArray(data.groups)&&data.groups.length&&data.groups.every(x=>categories.some(c=>c.group===x)))opt.groups=data.groups
     else return send(res,400,{error:'Informe uma busca ou categorias válidas.'})
     run(opt);break}
    case 'pause':crawler.pause();break
    case 'resume':if(!crawler.resume())run({resume:true});break
    case 'retry':run({retry:true});break
    case 'cancel':crawler.cancel();break
    case 'exit':send(res,200,{ok:true});setImmediate(close);return
    default:return send(res,400,{error:'Comando não permitido.'})
   }
   return send(res,200,{ok:true})
  }catch(e){if(!res.headersSent)send(res,400,{error:String(e.message).split('\n')[0].slice(0,160)})}
 })
 const timer=setInterval(()=>{if(Date.now()-lastSeen>120000){close()}},15000);timer.unref()
 function listen(){return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{let url='http://127.0.0.1:'+server.address().port+'/';if(launch&&process.platform==='win32'){spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{stdio:'ignore',windowsHide:true}).unref()}resolve(url)})})}
 return {listen,close,server}
}
if(require.main===module){const app=makeServer({launch:true});app.listen().then(url=>console.log('DIYexpress: '+url+' (Ctrl+C para sair)')).catch(e=>{console.error(e.message);process.exitCode=1});process.on('SIGINT',()=>app.close());process.on('SIGTERM',()=>app.close())}
module.exports={makeServer}
