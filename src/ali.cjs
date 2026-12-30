'use strict'
const fs=require('node:fs'), path=require('node:path')
const root='https://pt.aliexpress.com',item=id=>root+'/item/'+id+'.html'
const categories=fs.readFileSync(path.join(__dirname,'buscas.txt'),'utf8').trim().split(/\r?\n/).map(s=>{
 const [group,pt,en]=s.split('|');return {group,pt,en}
})
const idRE=/^\d{7,20}$/
const clean=(v,max=300)=>typeof v==='string'?v.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,max):''
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function parsePrice(value){
 if(typeof value!=='string')return null
 const m=/^\s*R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?\s*$/i.exec(value)
 if(!m)return null
 const cents=Number(m[1].replaceAll('.',''))*100+Number(m[2]||0)
 return Number.isSafeInteger(cents)&&cents>0?cents:null
}
function safeImage(value){
 try{
  const u=new URL(value)
  if(u.protocol!=='https:'||u.username||u.password||u.port||!/(^|\.)alicdn\.com$/i.test(u.hostname)||!/^\/(?:kf|imgextra|tfs)\/[\w/.%+-]+$/i.test(u.pathname)||!/\.(?:jpe?g|png|webp|avif)(?:_[\w.-]+)?$/i.test(u.pathname))return null
  return u.origin+u.pathname
 }catch{return null}
}
function atomic(file,data){
 fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(file+'.tmp',data,{mode:0o600})
 fs.renameSync(file+'.tmp',file)
}
function initial(file){
 try{const x=JSON.parse(fs.readFileSync(file,'utf8'));return {search:x.search||{},details:x.details||{},failures:x.failures||{},variants:x.variants||{},last:x.last||null}}
 catch(e){if(e.code!=='ENOENT')throw Error('Estado local ilegível. Preserve o arquivo progresso.json e restaure uma cópia antes de retomar.');return {search:{},details:{},failures:{},variants:{},last:null}}
}
function tidyProduct(x,group){
 return {id:String(x.id),title:clean(x.title||x.name,460),group:clean(group||x.group,100),image:safeImage(x.image),date:clean(x.date,32)||new Date().toISOString()}
}
function tidyDetails(x){
 const date=clean(x.date,32)||new Date().toISOString()
 const price=clean(x.price,100)
 return {name:clean(x.name,460),price,priceCents:parsePrice(price),shop:clean(x.shop,100),options:Array.isArray(x.options)?x.options.slice(0,35).map(v=>clean(v,120)).filter(Boolean):[],image:safeImage(x.image),date}
}
function catalogFrom(db){
 const rows={}
 for(const [id,title] of Object.entries(require('./links.json')))if(idRE.test(id))rows[id]={title:clean(title,460),group:'Histórico',status:'historical'}
 for(const s of fs.readFileSync(path.join(__dirname,'historico.txt'),'utf8').split(/\r?\n/)){
  const [group,url,title]=s.split(' | '),id=url?.match(/item\/(\d+)/)?.[1]
  if(id&&idRE.test(id))rows[id]={group:'Histórico • '+clean(group,100),title:clean(title,460),status:'historical'}
 }
 for(const a of Object.values(db.search))if(Array.isArray(a))for(const x of a)if(idRE.test(x.id))rows[x.id]={...tidyProduct(x),status:'listed'}
 return Object.entries(rows).map(([id,x])=>{
  const d=db.details[id]?tidyDetails(db.details[id]):null
  const variants=Array.isArray(db.variants[id])?db.variants[id]:[]
  return {...x,...d,image:d?.image||x.image||null,id,status:d?'read':x.status,variantStatus:variants.length?'verified':'unverified',priceSource:d?.price?'vitrine AliExpress':null,variants}
 })
}
function safeDestination(value){
 const u=new URL(value)
 return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(^|\.)aliexpress\.com$/i.test(u.hostname)
}
async function read(p,t){
 if(t.id&&!idRE.test(String(t.id)))throw Error('Anúncio inválido')
 const url=t.id?item(t.id):root+'/w/wholesale-'+encodeURIComponent(t.q.replaceAll(' ','-'))+'.html'
 await p.goto(url,{waitUntil:'domcontentloaded',timeout:25000})
 for(let i=0;i<26;i++){
  await sleep(450)
  const u=new URL(p.url())
  if(!safeDestination(u.href))throw Error('Destino externo')
  // An optional sign-in banner is not a block when product data remains visible.
  const captcha=/captcha|punish/i.test(u.hostname+u.pathname)||await p.locator('iframe[src*="captcha" i]:visible,#nocaptcha:visible,[class*="captcha"]:visible').count()||await p.getByText(/slide to verify|deslize para verificar|verify you are human/i).first().isVisible()
  const login=/login\.|signin|\/login/i.test(u.hostname+u.pathname)
  if(captcha||login)throw Error('VERIFICAR')
  if(t.id){
   if(u.pathname!='/item/'+t.id+'.html')continue
   const info=await p.evaluate(()=>{
    const pick=s=>Array.from(document.querySelectorAll(s),a=>a.getAttribute('title')||a.alt||a.innerText).filter(Boolean).slice(0,35).map(s=>s.trim().slice(0,120))
    return {name:pick('h1')[0],price:pick('[class*="price--current"],[class*="price-default--current"]')[0],options:pick('[class*="sku-item"] [title],[class*="sku-item"] img,[class*="sku-item--text"]'),shop:pick('[class*="store--name"]')[0],image:document.querySelector('meta[property="og:image"]')?.content||document.querySelector('[class*="gallery"] img,[class*="slider"] img')?.src}
   })
   if(info.name&&(info.price||i>=8))return tidyDetails(info)
  }else{
   const a=await p.evaluate(()=>Array.from(document.links,a=>{
    const u=new URL(a.href)
    if(u.protocol!=='https:'||!/(^|\.)aliexpress\.com$/.test(u.hostname))return null
    const img=a.querySelector('img')
    return {id:u.pathname.match(/^\/item\/(\d+)\.html$/)?.[1],title:(a.innerText||img?.alt||a.title||'').replace(/\s+/g,' ').slice(0,460),image:img?.currentSrc||img?.src}
   }).filter(x=>x&&x.id&&x.title.length>8))
   if(a.length&&(i>=2||a.length>=10))return [...new Map(a.filter(x=>idRE.test(x.id)).map(x=>[x.id,tidyProduct(x,t.group)])).values()]
  }
  // Wait for content first; only an inaccessible result counts as login intervention.
  if(i>=6&&await p.locator('input[type=password]:visible,iframe[src*="login" i]:visible').count())throw Error('VERIFICAR')
 }
 throw Error('Sem dados legíveis')
}
function productTasks(db,queries){
 const out=new Map()
 for(const t of queries){
  const words=t.q.toLowerCase().split(/\s+/)
  const score=x=>words.reduce((s,w)=>s+Number((x.title||'').toLowerCase().includes(w)),0)
  const list=[...(db.search[t.q]||[])].sort((a,b)=>score(b)-score(a)).slice(0,4)
  for(const x of list)if(idRE.test(x.id))out.set(x.id,{id:x.id,group:x.group||t.group})
 }
 return [...out.values()]
}
function createCrawler({file=path.join(__dirname,'progresso.json'),render=true,reader,delay=900,onStatus}={}){
 const db=initial(file)
 const state={state:'idle',phase:'idle',total:0,done:0,failed:0,current:null,error:null,skipped:0}
 let active=false,paused=false,cancelled=false,browser,session,page,waiter=null
 function notify(){onStatus?.(status())}
 function status(){return {...state}}
 function set(v){Object.assign(state,v);notify()}
 function save(){
  atomic(file,JSON.stringify(db))
  if(render){
   const template=fs.readFileSync(path.join(__dirname,'modelo.html'),'utf8')
   let html=template.replace('/*DADOS*/',()=>JSON.stringify(catalog()).replaceAll('<','\\u003c'))
   if(html.includes('/*OPTIMIZER*/')){const source=fs.readFileSync(path.join(__dirname,'optimizer.js'),'utf8');html=html.replace('/*OPTIMIZER*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   if(html.includes('/*BOM*/')){const source=fs.readFileSync(path.join(__dirname,'bom.js'),'utf8');html=html.replace('/*BOM*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   if(html.includes('/*SOURCING*/')){const source=fs.readFileSync(path.join(__dirname,'sourcing.js'),'utf8');html=html.replace('/*SOURCING*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   if(html.includes('/*PROVIDERS*/')){const source=fs.readFileSync(path.join(__dirname,'providers.js'),'utf8');html=html.replace('/*PROVIDERS*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   atomic(path.join(__dirname,'../Painel.html'),html)
  }
 }
 const catalog=()=>catalogFrom(db)
 function release(){waiter?.();waiter=null}
 function pause(){
  if(!active||cancelled)return false
  paused=true;set({state:'paused'});return true
 }
 function resume(){
  if(!active||cancelled)return false
  paused=false;set({state:'running',error:null});release();return true
 }
 function cancel(){
  if(!active)return false
  cancelled=true;paused=false;set({state:'cancelling'});release();return true
 }
 async function gate(){
  while(paused&&!cancelled)await new Promise(r=>{waiter=r})
  return !cancelled
 }
 function queryTasks({groups,term}={}){
  if(term!==undefined&&term!==null&&term!==''){
   const q=clean(term,100)
   if(!q)throw Error('Digite uma busca')
   return [{group:'Livre',q}]
  }
  if(groups!==undefined&&(!Array.isArray(groups)||groups.some(g=>!categories.some(c=>c.group===g))))throw Error('Categoria inválida')
  const selected=groups===undefined?categories:categories.filter(c=>groups.includes(c.group))
  return [...new Map(selected.flatMap(c=>[{group:c.group,q:c.pt},{group:c.group,q:c.en}]).map(t=>[t.q,t])).values()]
 }
 function taskKey(t){return t.id?'product:'+t.id:'query:'+t.q}
 function pending(t){return !Object.hasOwn(t.id?db.details:db.search,t.id||t.q)}
 function fail(t,e){
  const reason=e?.message==='Sem dados legíveis'?'Sem dados legíveis':e?.message==='Destino externo'?'Destino externo':'Falha de rede ou leitura'
  db.failures[taskKey(t)]={task:t,reason,date:new Date().toISOString()}
  save()
 }
 async function getReader(){
  if(reader)return reader
  session=await require('./abrir.cjs')({managed:true})
  browser=await require('playwright-core').chromium.connectOverCDP(session.endpoint,{timeout:12000})
  const ctx=browser.contexts()[0]
  page=await ctx.newPage()
  return async t=>{if(!browser.isConnected())throw Error('Chrome desconectado');if(page.isClosed())page=await ctx.newPage();return read(page,t)}
 }
 async function start(options={}){
  if(active)throw Error('Uma pesquisa já está em andamento.')
  if(options.resume){if(!db.last)throw Error('Nenhuma pesquisa anterior para retomar.');options={...(db.last.groups?{groups:db.last.groups}:{}),...(db.last.term?{term:db.last.term}:{})}}
  let queries,details=[]
  if(options.retry){
   const tasks=Object.values(db.failures).map(x=>x.task)
   queries=tasks.filter(x=>!x.id).filter(pending)
   details=tasks.filter(x=>x.id).filter(pending)
  }else queries=queryTasks(options)
  active=true;paused=false;cancelled=false
  db.last=options.retry?db.last:{groups:options.groups||null,term:clean(options.term,100)||null}
  const queriesToRead=queries.filter(pending)
  set({state:'running',phase:'search',total:queriesToRead.length+details.length,done:0,failed:0,skipped:queries.length-queriesToRead.length,current:null,error:null})
  try{
   const run=queriesToRead.length||details.length||(!options.retry&&productTasks(db,queries).some(pending))?await getReader():null
   async function batch(tasks,phase){
    set({phase})
    for(const t of tasks){
     if(!await gate())break
     set({current:{group:t.group,query:t.q||null,id:t.id||null}})
     let attempts=0
     while(await gate()){
      try{
       const value=await run(t)
       if(t.id){
        if(!value?.name)throw Error('Sem dados legíveis')
        db.details[t.id]=tidyDetails(value)
       }else{
        if(!Array.isArray(value)||!value.length)throw Error('Sem dados legíveis')
        db.search[t.q]=value.filter(x=>idRE.test(String(x.id))).map(x=>tidyProduct(x,t.group))
        if(!db.search[t.q].length){delete db.search[t.q];throw Error('Sem dados legíveis')}
       }
       delete db.failures[taskKey(t)];save();set({done:state.done+1});break
      }catch(e){
       if(e.message==='VERIFICAR'&&!cancelled){
        paused=true;set({state:'verification',error:'Resolva a verificação na janela do Chrome e pressione Retomar.'})
        await page?.bringToFront().catch(()=>{})
        continue
       }
       if(cancelled)break
       if(++attempts>=2){fail(t,e);set({failed:state.failed+1});break}
       if(delay)await sleep(delay)
      }
     }
     if(!cancelled&&delay)await sleep(delay)
    }
   }
   await batch(queriesToRead,'search')
   if(!cancelled){
    const candidates=productTasks(db,queries).filter(pending)
    const more=[...new Map([...details,...candidates].map(t=>[t.id,t])).values()]
    set({total:state.total-details.length+more.length})
    await batch(more,'products')
   }
   set({state:cancelled?'cancelled':'complete',phase:'idle',current:null})
  }catch(e){set({state:'error',phase:'idle',current:null,error:clean(e.message,180)||'Falha ao iniciar a pesquisa'});throw e}
  finally{
   active=false;await browser?.close().catch(()=>{});await session?.close?.().catch(()=>{});browser=session=page=null;save()
  }
  return status()
 }
 function recordVariant(id,record){
  if(!idRE.test(String(id))||!record||!clean(record.name,120)||!Number.isSafeInteger(record.cents)||record.cents<=0||!Number.isSafeInteger(record.quantity)||record.quantity<1||record.quantity>100000)throw Error('Confira anúncio, variante, quantidade e preço.')
  const variant={name:clean(record.name,120),cents:record.cents,quantity:record.quantity,date:new Date().toISOString(),source:'conferência manual'}
  const list=db.variants[id]||[]
  db.variants[id]=[...list.filter(x=>x.name!==variant.name||x.quantity!==variant.quantity),variant];save();return variant
 }
 return {db,start,status,pause,resume,cancel,catalog,save,recordVariant,getFailures:()=>Object.values(db.failures).map(x=>({...x}))}
}
const singleton=createCrawler()
const {db,catalog,save}=singleton
function products(){const q=categories.flatMap(c=>[{group:c.group,q:c.pt},{group:c.group,q:c.en}]);return productTasks(db,q)}
async function run(){
 if(process.argv.includes('--offline')){save();return}
 const i=process.argv.indexOf('--termo'), options=i>=0?{term:process.argv[i+1]}:process.argv.includes('--synth')?{groups:categories.slice(0,13).map(c=>c.group)}:process.argv.includes('--audio')?{groups:categories.slice(26,40).map(c=>c.group)}:process.argv.includes('--retry')?{retry:true}:{}
 const rl=require('node:readline').createInterface({input:process.stdin,output:process.stdout})
 let prior
 const timer=setInterval(()=>{const s=singleton.status();const key=JSON.stringify(s);if(prior!==key){prior=key;console.log(s.state,s.phase,s.done+'/'+s.total,'falhas:',s.failed,s.current?.query||s.current?.id||'',s.error||'');if(s.state==='verification')console.log('Resolva a verificação. ENTER retoma; S cancela.')}},600)
 rl.on('line',line=>{const a=line.trim().toLowerCase();if(a==='s')singleton.cancel();else if(a==='p')singleton.pause();else singleton.resume()})
 try{await singleton.start(options)}
 finally{clearInterval(timer);rl.close()}
}
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={createCrawler,categories,parsePrice,safeImage,db,read,products,save,catalog}
