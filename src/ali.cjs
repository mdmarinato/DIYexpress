'use strict'
const fs=require('node:fs'), path=require('node:path')
const root='https://pt.aliexpress.com',item=id=>root+'/item/'+id+'.html'
const {searchUrl}=require('./search-url.js')
const categories=fs.readFileSync(path.join(__dirname,'buscas.txt'),'utf8').trim().split(/\r?\n/).map(s=>{
 const [group,pt,en]=s.split('|');return {group,pt,en}
})
const idRE=/^\d{7,20}$/
const {MAX_CENTS,clean,parsePrice,safeImage,imagesFrom,normalizeOffer,appendHistory,normalizeCep,normalizeCountry,normalizePostal,knownCountry,normalizeQuality,normalizeSpecifications,explicitPrice,quoteEvidence,priceBasis}=require('./offer-data.cjs')
const {applyDestination,observeMarket,verifyDestination}=require('./market-locale.cjs')
const {parseTarget,relevantTitle,discoveryScore,chooseSku}=require('./sku-target.cjs')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function atomic(file,data){
 fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(file+'.tmp',data,{mode:0o600})
 fs.renameSync(file+'.tmp',file)
}
function initial(file){
 const table=v=>Object.assign(Object.create(null),v&&typeof v==='object'&&!Array.isArray(v)?v:{})
 try{const x=JSON.parse(fs.readFileSync(file,'utf8'));return {search:table(x.search),details:table(x.details),failures:table(x.failures),variants:table(x.variants),history:table(x.history),metrics:x.metrics||null,last:x.last||null}}
 catch(e){if(e.code!=='ENOENT')throw Error('Estado local ilegível. Preserve o arquivo progresso.json e restaure uma cópia antes de retomar.');return {search:table(),details:table(),failures:table(),variants:table(),history:table(),metrics:null,last:null}}
}
function tidyProduct(x,group){
 const images=imagesFrom(x),date=clean(x.date,32)||new Date().toISOString(),price=explicitPrice(x.priceCandidates||x.price)
 const quality=normalizeQuality(x.quality,{source:x.quality?.source||'AliExpress visible listing',observedAt:x.quality?.observedAt||date});return {quality,id:String(x.id),title:clean(x.title||x.name,460),group:clean(group||x.group,100),image:images[0]||null,images,price,priceBasis:priceBasis(price),priceCents:parsePrice(price),date,country:knownCountry(x.country),countryVerified:x.countryVerified===true&&!!knownCountry(x.country)}
}
function tidyDetails(x){
 const date=clean(x.date,32)||new Date().toISOString()
 const price=explicitPrice(x.priceCandidates||x.price),images=imagesFrom(x)
 const current=normalizeOffer({targetEvidence:x.targetEvidence,variant:clean(x.selectedVariant,120)||null,seller:clean(x.shop,100)||null,price,shippingText:x.shippingText,taxText:x.taxText,totalText:x.totalText,country:x.country,countryVerified:x.countryVerified},{date})
 const offers=Array.isArray(x.offers)?x.offers.slice(0,20).map(v=>normalizeOffer({...v,...(v.priceCents==null&&x.offers.length===1&&price?{price}:{}),country:v.country||x.country,countryVerified:v.countryVerified===true||x.countryVerified===true},{date:v.date||date})): [current]
 const quality=normalizeQuality(x.quality,{source:x.quality?.source||'AliExpress visible product',observedAt:x.quality?.observedAt||date}),specifications=normalizeSpecifications(x.specifications);return {quality,targetEvidence:x.targetEvidence||null,targetResults:Array.isArray(x.targetResults)?x.targetResults.slice(-50):[],specifications,specificationsObservedAt:specifications.length?(clean(x.specificationsObservedAt,32)||date):null,name:clean(x.name,460),price,priceBasis:priceBasis(price),priceCents:parsePrice(price),shop:clean(x.shop,100),options:Array.isArray(x.options)?x.options.slice(0,35).map(v=>clean(v,120)).filter(Boolean):[],image:images[0]||null,images,date,offers,country:knownCountry(x.country),countryVerified:x.countryVerified===true&&!!knownCountry(x.country)}
}
function catalogFrom(db){
 const rows={}
 for(const [id,title] of Object.entries(require('./links.json')))if(idRE.test(id))rows[id]={title:clean(title,460),group:'Histórico',status:'historical'}
 for(const s of fs.readFileSync(path.join(__dirname,'historico.txt'),'utf8').split(/\r?\n/)){
  const [group,url,title]=s.split(' | '),id=url?.match(/item\/(\d+)/)?.[1]
  if(id&&idRE.test(id))rows[id]={group:'Histórico • '+clean(group,100),title:clean(title,460),status:'historical'}
 }
 for(const a of Object.values(db.search))if(Array.isArray(a))for(const x of a)if(idRE.test(x.id))rows[x.id]={...tidyProduct(x),status:'listed'}
 for(const [id,d] of Object.entries(db.details))if(idRE.test(id)&&!rows[id])rows[id]={title:clean(d.name,460),group:'Pesquisa por anúncio',status:'listed'}
 for(const [id,v] of Object.entries(db.variants))if(idRE.test(id)&&!rows[id]&&Array.isArray(v)&&v.length)rows[id]={title:clean(v.at(-1)?.name,460),group:'Conferência manual',status:'historical'}
 return Object.entries(rows).map(([id,x])=>{
  const d=db.details[id]?tidyDetails(db.details[id]):null
  const variants=Array.isArray(db.variants[id])?db.variants[id]:[]
  const images=imagesFrom({images:[...(d?.images||[]),...(x.images||[])],image:d?.image||x.image})
  const current=(d?.offers||[]).slice();if(!current.some(o=>o.priceCents!=null)&&x.priceCents!=null)current.push(normalizeOffer({price:x.price,country:x.country,countryVerified:x.countryVerified},{date:x.date}))
  const offers=[...current,...variants.map(v=>normalizeOffer(v,{manual:true,date:v.date}))].filter(o=>o.priceCents!==null||o.shippingCents!==null||o.totalCents!==null)
  const history=Array.isArray(db.history[id])?db.history[id]:[]
  const offer=current.find(x=>x.priceCents!==null)||null
  return {...x,...d,price:d?.price||x.price||'',priceCents:d?.priceCents??x.priceCents??null,quoteEvidence:quoteEvidence({...x,...d,price:d?.price||x.price,offers}),quality:d?.quality||x.quality||null,image:images[0]||null,images,id,status:d?'read':x.status,variantStatus:variants.length?'verified':'unverified',priceSource:(d?.price||x.price)?'vitrine AliExpress':null,variants,offers,history,shippingCents:offer?.shippingCents??null,taxCents:offer?.taxCents??null,subtotalCents:offer?.subtotalCents??null,totalCents:offer?.totalCents??null}
 })
}
function safeDestination(value){
 const u=new URL(value)
 return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(^|\.)aliexpress\.com$/i.test(u.hostname)
}
function verificationError(kind='verification'){return Object.assign(Error('VERIFICAR'),{code:kind})}
function failureCode(e){if(e?.code==='not_found')return 'not_found';if(e?.message==='BLOQUEADO')return 'blocked';if(e?.message==='Destino externo')return 'external';if(e?.message==='VERIFICAR')return ['captcha','login','destination'].includes(e.code)?e.code:'verification';if(e?.name==='TimeoutError'||/timeout|timed out|tempo esgotado/i.test(e?.message||''))return 'timeout';if(e?.message==='Sem dados legíveis')return 'unreadable';if(/chrome/i.test(e?.message||''))return 'chrome';return 'network'}
const errorMessages={not_found:'Página não encontrada (404); tarefa ignorada.',blocked:'Acesso bloqueado pela loja. Pesquisa encerrada sem novas tentativas.',external:'Redirecionamento para domínio externo. Pesquisa encerrada.',timeout:'Tempo limite excedido ao ler a página.',unreadable:'Sem dados legíveis',network:'Falha de rede ou leitura.',chrome:'Confira se o Chrome está disponível.',destination:'No Chrome, abra Enviar para / Ship to, selecione o país e informe o código postal. Confirme; pressione Retomar para verificar, ou Cancele.',captcha:'Resolva o CAPTCHA na janela do Chrome e pressione Retomar.',login:'Faça login manualmente no Chrome, se desejar, e pressione Retomar; ou cancele.',verification:'Resolva a verificação na janela do Chrome e pressione Retomar.'}
async function blocked(p, response){
 const status=response?.status?.()
 if([401,403,429,451].includes(status))throw Error('BLOQUEADO')
 const u=new URL(p.url())
 if(!safeDestination(u.href))throw Error('Destino externo')
 // A store error page can carry a login modal, but it is not a usable search or destination screen.
 if(status===404||/(?:^|\/)(?:error\/404|404(?:\.html)?)(?:\/|$)/i.test(u.pathname))throw Object.assign(Error('Página não encontrada'),{code:'not_found'})
 const heading=/^(Access Denied|Forbidden|Request blocked|Site Unavailable|Unable to access this site|Too Many Requests|Acesso negado|Acesso bloqueado|Site indisponível)$/i
 if(await p.getByText(heading,{exact:true}).first().isVisible())throw Error('BLOQUEADO')
 const captcha=/captcha|punish/i.test(u.hostname+u.pathname)||await p.locator('iframe[src*="captcha" i]:visible,#nocaptcha:visible,[class*="captcha"]:visible').count()||await p.getByText(/slide to verify|deslize para verificar|verify you are human/i).first().isVisible()
 const login=/login\.|signin|\/login/i.test(u.hostname+u.pathname)
 if(captcha)throw verificationError('captcha');if(login)throw verificationError('login')
 return u
}
function mergeMarketEvidence(observed={},prior={},country){
 const conflict=observed.countryObserved&&observed.countryObserved!==country
 return {...observed,countryVerified:!conflict&&(observed.countryVerified===true||prior.countryVerified===true&&(!prior.countryObserved||prior.countryObserved===country)),currencyObserved:observed.currencyObserved===true||prior.currencyObserved===true}
}
async function read(p,t,{cep=null,country=null,postalCode=null,onLocale,onMarket,localeAttempted=false,resumeVerification=false,priorLocale={}}={}){
 if(t.id&&!idRE.test(String(t.id)))throw Error('Anúncio inválido')
 const url=t.id?item(t.id):searchUrl(t.q)
 let response;const here=resumeVerification?p.url():'';if(!resumeVerification||!safeDestination(here)||(!/captcha|punish|login\.|signin|\/login/i.test(here)&&new URL(here).pathname!==new URL(url).pathname))response=await p.goto(url,{waitUntil:'domcontentloaded',timeout:25000})
 await blocked(p,response)
 const destination=normalizeCountry(country),postal=normalizePostal(destination,postalCode??cep)
 let observation=mergeMarketEvidence(await observeMarket(p,destination),priorLocale,destination)
 onMarket?.(observation)
 if((country||postal)&&!localeAttempted){
  const outcome=await applyDestination(p,{country:destination,postalCode:postal})
  await blocked(p)
  observation=mergeMarketEvidence(await observeMarket(p,destination),outcome,destination)
  onMarket?.(observation)
  const result=postal?(observation.countryVerified?outcome.postal:'not_applied'):'not_provided'
  onLocale?.(result,outcome.manualAction)
  if(!observation.countryVerified||(postal&&result!=='applied')||!observation.currencyObserved)throw verificationError('destination')
 }else if(resumeVerification&&localeAttempted){
  const saved=await verifyDestination(p,destination,postal)
  observation=mergeMarketEvidence(saved,{},destination);onMarket?.(observation)
  onLocale?.(saved.postal,(!observation.countryVerified||(postal&&saved.postal!=='applied')||!observation.currencyObserved)?errorMessages.destination:null)
 }
 const locationEvidence=()=>({country:destination,countryVerified:observation.countryVerified===true});let targetEvidence=null,skuAttempted=false
 for(let i=0;i<26;i++){
  await sleep(450)
  const u=await blocked(p)
  if(t.id){
   if(u.pathname!='/item/'+t.id+'.html')continue
   const info=await p.evaluate(()=>{
    const visible=a=>!!a.getClientRects().length
    const pick=s=>Array.from(document.querySelectorAll(s)).filter(visible).map(a=>a.getAttribute('title')||a.alt||a.innerText||a.querySelector('img')?.alt).filter(Boolean).slice(0,35).map(s=>s.trim().slice(0,120))
    const picture=a=>a.currentSrc||a.src||a.getAttribute('data-src')||a.getAttribute('data-lazy-src')
    const gallery=Array.from(document.querySelectorAll('[class*="gallery"] img,[class*="slider"] img,[class*="sku-item"] img')).filter(visible).map(picture).filter(Boolean)
    const image=document.querySelector('meta[property="og:image"]')?.content||gallery[0]
    const selectedVariant=[...new Set(pick('[data-role="sku-option"][aria-selected="true"],[data-role="sku-option"][aria-checked="true"],[class*="sku-item"][aria-selected="true"],[class*="sku-item"][aria-checked="true"],[class*="sku-item--selected"],[class*="sku-item--active"],[class*="sku-property"] [aria-selected="true"],[class*="sku-property"] [aria-checked="true"]'))].join(' / ')
    const one=(list,re)=>{const values=[...new Set(list.filter(x=>re.test(x)))];return values.length===1?values[0]:null}
    const shippingText=one(pick('[class*="shipping"] [class*="price"],[class*="delivery"] [class*="price"],[class*="shipping--info"],[class*="delivery--price"]'),/^(?:frete|envio|entrega)\s*:?/i)
    const taxText=one(pick('[class*="tax"] [class*="price"],[class*="tax--info"],[class*="tax--price"],[class*="import-tax"]'),/^(?:impostos?|tributos?|taxas?)\s*:?/i)
    const totalText=one(pick('[class*="total"] [class*="price"],[class*="total--price"],[class*="order-total"]'),/^total\s+/i)
    const metric=s=>Array.from(document.querySelectorAll(s)).filter(a=>visible(a)&&getComputedStyle(a).visibility!=='hidden'&&!a.closest('[class*="recommend"],[class*="related"],[class*="review-list"]')).flatMap(a=>[a.getAttribute('aria-label'),a.innerText]).filter(Boolean).slice(0,20)
    const quality={rating:metric('[class*="product-reviewer--rating"],[class*="product-rating"],[data-role="product-rating"]'),reviews:metric('[class*="product-reviewer--reviews"],[class*="product-reviewer--review"],[data-role="product-review-count"]'),sold:metric('[class*="product-reviewer--sold"],[class*="product-sold"],[data-role="product-sold"]'),orders:metric('[class*="product-reviewer--order"],[class*="product-order-count"],[data-role="product-order-count"]'),sellerRating:metric('[class*="store--rating"],[class*="store-rating"],[data-role="seller-rating"]'),sellerPositivePercent:metric('[class*="store--positive"],[class*="store-positive"],[data-role="seller-positive-feedback"]')}
    const specifications=Array.from(document.querySelectorAll('[class*="specification"] tr,[id*="specification"] tr,[data-role="product-specifications"] tr,[class*="specification"] [class*="row"]')).filter(visible).slice(0,50).map(row=>{const cells=Array.from(row.children).filter(visible);return cells.length===2?{name:cells[0].innerText,value:cells[1].innerText}:null}).filter(Boolean)
    const prices=Array.from(document.querySelectorAll('[class*="price--current"],[class*="price-default--current"],[class*="product-price-value"],[class*="product-price--current"],[data-role="product-current-price"]')).filter(a=>visible(a)&&getComputedStyle(a).visibility!=='hidden'&&!a.closest('[class*="recommend"],[class*="related"]')).map(a=>a.innerText).filter(Boolean);return {name:pick('h1')[0],priceCandidates:prices,options:pick('[class*="sku-item"] [title],[class*="sku-item"] img,[class*="sku-item--text"]'),shop:pick('[class*="store--name"]')[0],image,images:gallery,selectedVariant,shippingText,taxText,totalText,quality,specifications}
   })
   if(info.name&&(info.price||explicitPrice(info.priceCandidates)||i>=8)){
    if(t.target&&!skuAttempted){skuAttempted=true;try{targetEvidence=await chooseSku(p,t.target,blocked)}catch(e){if(['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message))throw e;targetEvidence={term:t.target.term,signature:t.target.signature,status:'unresolved',selectedVariant:null}}if(targetEvidence?.status==='matched')continue}
    if(targetEvidence&&['matched','already_selected'].includes(targetEvidence.status)){const selected=info.selectedVariant||'';if(!selected||!selected.toLowerCase().includes(String(targetEvidence.selectedVariant||'').toLowerCase()))targetEvidence={...targetEvidence,status:'unresolved'}}
    return tidyDetails({...info,targetEvidence,...locationEvidence()})
   }
  }else{
   const a=await p.evaluate(()=>Array.from(document.links,a=>{
    const u=new URL(a.href)
    if(u.protocol!=='https:'||!/(^|\.)aliexpress\.com$/.test(u.hostname))return null
    const metric=s=>Array.from(a.querySelectorAll(s)).filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden'&&!x.closest('[class*="store"],[class*="seller"]')).flatMap(x=>[x.getAttribute('aria-label'),x.innerText]).filter(Boolean).slice(0,20)
    const quality={rating:metric('[class*="rating"],[data-role="product-rating"]'),reviews:metric('[class*="review-count"],[data-role="product-review-count"]'),sold:metric('[class*="sold"],[class*="trade"],[data-role="product-sold"]'),orders:metric('[class*="order-count"],[data-role="product-order-count"]')}
    const img=a.querySelector('img'),priceCandidates=Array.from(a.querySelectorAll('[class*="price--current"],[class*="price-default--current"],[class*="price-sale"],[data-role="product-current-price"]')).filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden').map(x=>x.innerText).filter(Boolean)
    return {id:u.pathname.match(/^\/item\/(\d+)\.html$/)?.[1],title:(img?.alt||a.title||a.innerText||'').replace(/\s+/g,' ').slice(0,460),image:img?.currentSrc||img?.src||img?.getAttribute('data-src')||img?.getAttribute('data-lazy-src'),priceCandidates,quality}
   }).filter(x=>x&&x.id&&x.title.length>8))
   if(a.length&&(i>=2||a.length>=10))return [...new Map(a.filter(x=>idRE.test(x.id)).map(x=>[x.id,tidyProduct({...x,...locationEvidence()},t.group)])).values()]
  }
  // Uma oferta legível tem prioridade sobre convite opcional para login.
  if(i>=6&&await p.locator('input[type=password]:visible,iframe[src*="login" i]:visible').count())throw verificationError('login')
 }
 throw Error('Sem dados legíveis')
}
function productTasks(db,queries){
 const out=new Map()
 for(const t of queries){
  const target=parseTarget(t.q)
  const score=x=>discoveryScore(target,x)
  const list=[...(db.search[t.q]||[])].filter(x=>relevantTitle(target,x.title)).sort((a,b)=>score(b)-score(a)).slice(0,4)
  for(const x of list)if(idRE.test(x.id)){const key=x.id+'|'+(target.signature||'');out.set(key,{id:x.id,group:x.group||t.group,...(target.signature?{target}:{})})}
 }
 return [...out.values()]
}
async function managedPage(ctx){const pages=ctx.pages();return pages.length===1&&pages[0].url()==='about:blank'&&!pages[0].isClosed()?pages[0]:ctx.newPage()}
function createCrawler({file=path.join(__dirname,'progresso.json'),render=true,reader,delay=900,onStatus}={}){
 const db=initial(file)
 const emptyMetrics=()=>({requests:0,successes:0,failures:0,retries:0,verification:0,blocked:0,photos:0,offers:0,startedAt:null,endedAt:null})
 const state={state:'idle',phase:'idle',total:0,done:0,failed:0,current:null,error:null,errorCode:null,attention:null,totalFinal:true,skipped:0,locale:{country:'BR',currency:'BRL',countryVerified:false,currencyObserved:false,cep:'not_provided',postal:'not_provided'},metrics:db.metrics||emptyMetrics()}
 let active=false,paused=false,cancelled=false,browser,session,page,waiter=null,attentionSeq=0,counts={queries:{completed:0,total:0},products:{completed:0,total:0}}
 function notify(){onStatus?.(status())}
 function status(){const completed=state.done+state.failed;return {...state,completed,progress:{completed,total:state.total,totalFinal:state.totalFinal,remaining:Math.max(0,state.total-completed),queries:{...counts.queries},products:{...counts.products}},recentFailures:Object.values(db.failures).slice(-20).map(({code,reason,date,task})=>({code:code||'network',reason,date,task:{group:task?.group,query:task?.q||null,id:task?.id||null}})),attention:state.attention?{...state.attention}:null,locale:{...state.locale},metrics:{...state.metrics}}}
 function metric(k,n=1){state.metrics[k]+=n;db.metrics={...state.metrics}}
 function localeResult(outcome,manualAction=null){if(['pending','applied','not_applied','not_provided'].includes(outcome)){state.locale.cep=outcome;state.locale.postal=outcome;state.locale.manualAction=manualAction;notify()}}

 function set(v){Object.assign(state,v);notify()}
 function save(){
  atomic(file,JSON.stringify(db))
  if(render){
   const template=fs.readFileSync(path.join(__dirname,'modelo.html'),'utf8')
   let html=template.replace('/*DADOS*/',()=>JSON.stringify(catalog()).replaceAll('<','\\u003c'))
   if(html.includes('/*SEARCHURL*/')){const source=fs.readFileSync(path.join(__dirname,'search-url.js'),'utf8');html=html.replace('/*SEARCHURL*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   if(html.includes('/*OPTIMIZER*/')){const source=fs.readFileSync(path.join(__dirname,'optimizer.js'),'utf8');html=html.replace('/*OPTIMIZER*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   if(html.includes('/*BOM*/')){const source=fs.readFileSync(path.join(__dirname,'bom.js'),'utf8');html=html.replace('/*BOM*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   if(html.includes('/*SOURCING*/')){const source=fs.readFileSync(path.join(__dirname,'sourcing.js'),'utf8');html=html.replace('/*SOURCING*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   if(html.includes('/*PROVIDERS*/')){const source=fs.readFileSync(path.join(__dirname,'providers.js'),'utf8');html=html.replace('/*PROVIDERS*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   if(html.includes('/*CIRCUIT*/')){const source=fs.readFileSync(path.join(__dirname,'circuit.js'),'utf8');html=html.replace('/*CIRCUIT*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   if(html.includes('/*KIT*/')){const source=fs.readFileSync(path.join(__dirname,'kit.js'),'utf8');html=html.replace('/*KIT*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
   atomic(path.join(__dirname,'../Painel.html'),html)
  }
 }
 const catalog=()=>catalogFrom(db)
 function release(){waiter?.();waiter=null}
 function pause(){
  if(!active||cancelled||state.state==='verification')return false
  paused=true;set({state:'paused'});return true
 }
 function resume(){
  if(!active||cancelled)return false
  paused=false;set({state:'running',error:null,errorCode:null,attention:null});release();return true
 }
 function cancel(){
  if(!active)return false
  cancelled=true;paused=false;set({state:'cancelling',attention:null});release();return true
 }
 async function gate(){
  while(paused&&!cancelled)await new Promise(r=>{waiter=r})
  return !cancelled
 }
 function queryTasks({groups,term,terms}={}){
  if(term!==undefined&&term!==null&&term!==''){
   const q=clean(term,100)
   if(!q)throw Error('Digite uma busca')
   return [{group:'Livre',q}]
  }
  if(groups!==undefined&&(!Array.isArray(groups)||groups.some(g=>!categories.some(c=>c.group===g))))throw Error('Categoria inválida')
  if(terms!==undefined&&(!Array.isArray(terms)||terms.length>40||terms.some(x=>typeof x!=='string'||x.length>100||!clean(x,100))))throw Error('Informe até 40 buscas válidas de componentes.')
  const selected=groups===undefined?(terms===undefined?categories:[]):categories.filter(c=>groups.includes(c.group))
  const custom=(terms||[]).map(q=>({group:'Circuito',q:clean(q,100)}))
  return [...new Map([...selected.flatMap(c=>[{group:c.group,q:c.pt},{group:c.group,q:c.en}]),...custom].map(t=>[t.q,t])).values()]
 }
 function taskKey(t){return t.id?'product:'+t.id+(t.target?.signature?'|'+t.target.signature:''):'query:'+t.q}
 function pending(t){return t.id&&t.target?.signature?!db.details[t.id]?.targetResults?.some(x=>x.signature===t.target.signature):!Object.hasOwn(t.id?db.details:db.search,t.id||t.q)}
 function fail(t,e){
  const code=failureCode(e),reason=errorMessages[code]
  const previous=db.failures[taskKey(t)]
  db.failures[taskKey(t)]={task:t,reason,code,date:new Date().toISOString(),attempts:(previous?.attempts||0)+1}
  save()
 }
 async function getReader(){
  if(reader)return reader
  session=await require('./abrir.cjs')({managed:true})
  browser=await require('playwright-core').chromium.connectOverCDP(session.endpoint,{timeout:12000})
  const ctx=browser.contexts()[0]
  page=await managedPage(ctx)
  let verificationTask=null;return async (t,context)=>{if(!browser.isConnected())throw Error('Chrome desconectado');if(page.isClosed())page=await ctx.newPage();try{const value=await read(page,t,{...context,resumeVerification:verificationTask===taskKey(t)});verificationTask=null;return value}catch(e){verificationTask=e.message==='VERIFICAR'?taskKey(t):null;throw e}}
 }
 async function start(options={}){
  if(active)throw Error('Uma pesquisa já está em andamento.')
  const requestedCountry=normalizeCountry(options.country??(options.resume?db.last?.country:null))
  const postalCode=normalizePostal(requestedCountry,options.postalCode??options.cep),cep=requestedCountry==='BR'?postalCode:null
  let localeAttempted=false
  const resuming=options.resume===true
  if(resuming){
   if(!db.last)throw Error('Nenhuma pesquisa anterior para retomar.')
   options={...(db.last.groups?{groups:db.last.groups}:{}),...(db.last.term?{term:db.last.term}:{}),...(db.last.ids?{ids:db.last.ids}:{}),...(db.last.terms?{terms:db.last.terms}:{}),refresh:db.last.refresh===true,country:requestedCountry}
  }
  let queries=[],details=[]
  const changedCountry=!!options.country&&normalizeCountry(db.last?.country)!==requestedCountry
  const refresh=options.refresh===true||changedCountry||!!postalCode
  if(options.retry){
   const tasks=Object.values(db.failures).map(x=>x.task)
   queries=tasks.filter(x=>!x.id)
   details=tasks.filter(x=>x.id)
  }else if(options.ids!==undefined){
   if(!Array.isArray(options.ids)||!options.ids.length||options.ids.length>100||options.ids.some(x=>!idRE.test(String(x))))throw Error('Informe de 1 a 100 anúncios válidos.')
   details=[...new Set(options.ids.map(String))].map(id=>({id,group:'Pesquisa por anúncio'}))
  }else queries=queryTasks(options)
  const finished=new Set(resuming&&refresh?(db.last?.done||[]):[])
  const needs=t=>options.retry===true||(refresh?!finished.has(taskKey(t)):pending(t))
  active=true;paused=false;cancelled=false
  let stopped=false
  if(!options.retry&&!resuming)db.last={groups:options.groups||null,term:clean(options.term,100)||null,ids:options.ids?.map(String)||null,terms:options.terms?.map(x=>clean(x,100))||null,refresh,country:requestedCountry,done:[]}
  const queriesToRead=queries.filter(needs)
  details=details.filter(needs)
  const startedAt=new Date().toISOString()
  counts={queries:{completed:0,total:queriesToRead.length},products:{completed:0,total:details.length}}
  set({state:'running',phase:'search',totalFinal:queries.length===0,attention:null,errorCode:null,total:queriesToRead.length+details.length,done:0,failed:0,skipped:queries.length-queriesToRead.length,current:null,error:null,locale:{country:requestedCountry,currency:'BRL',countryVerified:false,currencyObserved:false,cep:postalCode?'pending':'not_provided',postal:postalCode?'pending':'not_provided'},metrics:{...emptyMetrics(),startedAt}})
  db.metrics={...state.metrics}
  const observedImages=new Set()
  const evidenceRun=()=>{
   const onLocale=(value,manualAction)=>{localeAttempted=true;localeResult(value,manualAction)}
   const onMarket=value=>{if(typeof value?.countryVerified==='boolean')state.locale.countryVerified=value.countryVerified;if(value?.countryObserved&&value.countryObserved!==requestedCountry){state.locale.countryVerified=false;if(postalCode)localeResult('not_applied',errorMessages.destination)}if(value?.currencyObserved)state.locale.currencyObserved=true}
   return {cep,country:requestedCountry,postalCode,localeAttempted,onLocale,onMarket,priorLocale:{...state.locale,countryObserved:state.locale.countryVerified?requestedCountry:null}}
  }
  const countObservation=(images,offers)=>{
   const fresh=(images||[]).filter(x=>!observedImages.has(x));for(const x of fresh)observedImages.add(x);metric('photos',fresh.length)
   const counted=(offers||[]).filter(v=>v.priceCents!==null)
   metric('offers',counted.length)
   if(counted.length){state.locale.currencyObserved=true}
  }
  const remember=(id,offer)=>appendHistory(db.history,id,offer)
  try{
   const run=queriesToRead.length||details.length||(!options.retry&&productTasks(db,queries).some(needs))?await getReader():null
   async function batch(tasks,phase){
    set({phase})
    const counter=counts[phase==='search'?'queries':'products'];
    for(const t of tasks){
     if(stopped||!await gate())break
     set({current:{group:t.group,query:t.q||null,id:t.id||null}})
     let attempts=0
     while(!stopped&&await gate()){
      try{
       metric('requests')
       const value=await run(t,evidenceRun())
       if(t.id){
        if(!value?.name)throw Error('Sem dados legíveis')
        const detail=tidyDetails({...value,country:requestedCountry,countryVerified:state.locale.countryVerified})
        const previous=db.details[t.id]
        if(t.target?.signature){
         const evidence=detail.targetEvidence||{signature:t.target.signature,term:t.target.term,status:'unresolved',selectedVariant:null}
         detail.targetResults=[...(previous?.targetResults||[]).filter(x=>x.signature!==t.target.signature),evidence].slice(-50)
         detail.offers=detail.offers.map(o=>({...o,targetEvidence:evidence}))
        }
        if(previous?.offers)detail.offers=[...previous.offers.filter(o=>!detail.offers.some(n=>n.variantKey===o.variantKey&&n.country===o.country&&n.targetEvidence?.signature===o.targetEvidence?.signature)),...detail.offers].slice(-20)
        db.details[t.id]=detail
        countObservation(detail.images,detail.offers)
        for(const offer of detail.offers)remember(t.id,offer)
       }else{
        if(!Array.isArray(value)||!value.length)throw Error('Sem dados legíveis')
        const listing=value.filter(x=>idRE.test(String(x.id))).map(x=>tidyProduct({...x,country:requestedCountry,countryVerified:state.locale.countryVerified},t.group))
        if(!listing.length)throw Error('Sem dados legíveis')
        db.search[t.q]=listing
        for(const x of listing){
         const offers=x.priceCents===null?[]:[normalizeOffer({price:x.price,country:x.country,countryVerified:x.countryVerified},{date:x.date})]
         countObservation(x.images,offers)
         for(const offer of offers)remember(x.id,offer)
        }
       }
       if(!options.retry&&db.last){finished.add(taskKey(t));db.last.done=[...finished].slice(-500)}
       delete db.failures[taskKey(t)];metric('successes');counter.completed++;save();set({done:state.done+1});break
      }catch(e){
       if(e.message==='BLOQUEADO'||e.message==='Destino externo'){
        metric('blocked');metric('failures');fail(t,e);stopped=true
        counter.completed++;const code=failureCode(e);set({state:'blocked',failed:state.failed+1,error:errorMessages[code],errorCode:code});break
       }
       if(e.message==='VERIFICAR'&&!cancelled){
        metric('verification');paused=true;const kind=failureCode(e),message=errorMessages[kind];set({state:'verification',error:message,errorCode:kind,attention:{id:startedAt+'-'+(++attentionSeq),kind,message,action:'resume',since:new Date().toISOString()}})
        await page?.bringToFront().catch(()=>{})
        continue
       }
       if(cancelled)break
       if(e.code==='not_found'||++attempts>=2){metric('failures');fail(t,e);counter.completed++;set({failed:state.failed+1,errorCode:failureCode(e)});break}
       metric('retries')
       if(delay)await sleep(delay)
      }
     }
     if(!cancelled&&!stopped&&delay)await sleep(delay)
    }
   }
   await batch(queriesToRead,'search')
   if(!cancelled&&!stopped){
    const candidates=productTasks(db,queries).filter(options.retry?pending:needs)
    const more=[...new Map([...details,...candidates].map(t=>[taskKey(t),t])).values()]
    counts.products.total=more.length;set({total:state.total-details.length+more.length,totalFinal:true})
    await batch(more,'products')
   }
   if(postalCode&&state.locale.cep==='pending')localeResult('not_applied')
   set({state:stopped?'blocked':cancelled?'cancelled':'complete',phase:'idle',current:null,attention:null})
  }catch(e){if(postalCode&&state.locale.cep==='pending')localeResult('not_applied');set({state:'error',phase:'idle',current:null,error:errorMessages[failureCode(e)],errorCode:failureCode(e),attention:null});throw e}
  finally{
   active=false;await browser?.close().catch(()=>{});await session?.close?.().catch(()=>{});browser=session=page=null
   state.metrics.endedAt=new Date().toISOString();db.metrics={...state.metrics};save();notify()
  }
  return status()
 }
 function recordVariant(id,record){
  if(!idRE.test(String(id))||!record||!clean(record.name,120)||!Number.isSafeInteger(record.cents)||record.cents<=0||record.cents>MAX_CENTS||!Number.isSafeInteger(record.quantity)||record.quantity<1||record.quantity>100000)throw Error('Confira anúncio, variante, quantidade e preço.')
  for(const key of ['shippingCents','taxCents','totalCents'])if(record[key]!==null&&record[key]!==undefined&&(!Number.isSafeInteger(record[key])||record[key]<(key==='totalCents'?1:0)||record[key]>MAX_CENTS))throw Error('Confira o frete e o total entregue.')
  const variant={name:clean(record.name,120),cents:record.cents,quantity:record.quantity,seller:clean(record.seller,100)||null,shippingCents:record.shippingCents??null,taxCents:record.taxCents??null,totalCents:record.totalCents??null,date:new Date().toISOString(),source:'conferência manual',country:knownCountry(record.country),countryVerified:record.countryVerified===true&&!!knownCountry(record.country)}
  const list=db.variants[id]||[]
  db.variants[id]=[...list.filter(x=>x.name!==variant.name||x.quantity!==variant.quantity||(x.country??null)!==variant.country),variant].slice(-50)
  appendHistory(db.history,id,normalizeOffer(variant,{manual:true,date:variant.date}));save();return variant
 }
 return {db,start,status,pause,resume,cancel,catalog,save,recordVariant,getFailures:()=>Object.values(db.failures).map(x=>({...x})),getMetrics:()=>({...state.metrics})}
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
module.exports={mergeMarketEvidence,managedPage,createCrawler,categories,parsePrice,safeImage,db,read,products,save,catalog}
