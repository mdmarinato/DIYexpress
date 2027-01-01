'use strict'
const fs=require('node:fs'), path=require('node:path')
const root='https://pt.aliexpress.com',item=id=>root+'/item/'+id+'.html'
const {searchUrl}=require('./search-url.js')
const categories=fs.readFileSync(path.join(__dirname,'search-queries.txt'),'utf8').trim().split(/\r?\n/).map(s=>{
 const [group,pt,en]=s.split('|');return {group,pt,en}
})
const idRE=/^\d{7,20}$/,COLLECTOR_REVISION=9
const {MAX_CENTS,clean,parsePrice,safeImage,imagesFrom,normalizeOffer,appendHistory,normalizeCep,normalizeCountry,normalizePostal,knownCountry,normalizeQuality,normalizeSpecifications,explicitPrice,quoteEvidence,priceBasis,packQuantityEvidence,reconcileDelivered}=require('./offer-data.cjs')
const {applyDestination,verifyDestination,hasDestinationPicker,observeMarket,destinationSummary,guard:storeGuard,observeResponse}=require('./market-locale.cjs')
const {parseTarget,relevantTitle,discoveryScore,chooseSku,inspectSku,selectedSkuEvidence,exactTitle}=require('./sku-target.cjs')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function atomic(file,data){
 fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(file+'.tmp',data,{mode:0o600})
 fs.renameSync(file+'.tmp',file)
}
function sanitizeBlocked(value){
 if(!['blocked','unusual_traffic','rate_limited','external','connection_blocked'].includes(value?.code))return null
 const out={code:value.code,date:typeof value.date==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value.date)?value.date:null}
 const p=value.progress,n=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000
 const counter=v=>v&&n(v.completed)&&n(v.total)&&v.completed<=v.total
 if(p&&n(p.done)&&n(p.failed)&&n(p.total)&&p.done+p.failed<=p.total&&counter(p.queries)&&counter(p.products)&&p.queries.total+p.products.total===p.total&&p.queries.completed+p.products.completed===p.done+p.failed&&typeof p.totalFinal==='boolean'){
  out.progress={done:p.done,failed:p.failed,total:p.total,totalFinal:p.totalFinal,queries:{completed:p.queries.completed,total:p.queries.total},products:{completed:p.products.completed,total:p.products.total}}
 }
 return out
}
function initial(file){
 const legacy=path.basename(file)==='progress.json'?path.join(path.dirname(file),'progresso.json'):null
 const table=v=>Object.assign(Object.create(null),v&&typeof v==='object'&&!Array.isArray(v)?v:{})
 try{let raw;try{raw=fs.readFileSync(file,'utf8')}catch(e){if(e.code!=='ENOENT'||!legacy)throw e;raw=fs.readFileSync(legacy,'utf8')}const x=JSON.parse(raw);return {search:table(x.search),searchStatus:table(x.searchStatus),details:table(x.details),failures:table(x.failures),variants:table(x.variants),history:table(x.history),metrics:x.metrics||null,reader:x.reader,last:x.last||null,blocked:sanitizeBlocked(x.blocked)}}
 catch(e){if(e.code!=='ENOENT')throw Error('Unreadable local state. Keep progress.json (or the legacy progress file) and restore a copy before resuming.');return {search:table(),searchStatus:table(),details:table(),failures:table(),variants:table(),history:table(),metrics:null,last:null,blocked:null}}
}
function tidyProduct(x,group){
 const images=imagesFrom(x),date=clean(x.date,32)||new Date().toISOString(),price=explicitPrice(x.priceCandidates||x.price)
 const quality=normalizeQuality(x.quality,{source:x.quality?.source||'AliExpress visible listing',observedAt:x.quality?.observedAt||date});return {quality,searchPage:Number.isInteger(x.searchPage)&&x.searchPage>=1&&x.searchPage<=3?x.searchPage:1,id:String(x.id),title:clean(x.title||x.name,460),group:clean(group||x.group,100),image:images[0]||null,images,price,priceBasis:priceBasis(price),priceCents:parsePrice(price),date,country:knownCountry(x.country),countryVerified:x.countryVerified===true&&!!knownCountry(x.country)}
}
function summarizeExtraction(x){if(!x||typeof x!=='object')return null;return Object.fromEntries(['skuGroups','skuOptions','visibleQualityFields','visibleSpecifications','visibleDescription','visiblePriceFields','ambiguousPriceFields','visibleShippingFields','visibleTaxFields','shippingUnresolved','taxUnresolved','deliveryUnverified'].filter(k=>Number.isInteger(x[k])&&x[k]>=0).map(k=>[k,Math.min(1000,x[k])]))}
function sanitizeOcrPriceEvidence(value){
 if(!value||!['observed','unavailable','ambiguous','not_found','failed'].includes(value.state))return null
 const out={state:value.state}
 if(value.state==='observed'&&Number.isSafeInteger(value.priceCents)&&value.priceCents>0&&value.priceCents<=MAX_CENTS){out.priceCents=value.priceCents;if(Number.isFinite(value.confidence)&&value.confidence>=0&&value.confidence<=100)out.confidence=value.confidence}
 else if(value.state==='observed')out.state='ambiguous'
 return out
}
function tidyDetails(x){
 const date=clean(x.date,32)||new Date().toISOString()
 const price=x.priceAmbiguous===true?'':explicitPrice(x.priceCandidates||x.price),images=imagesFrom(x)
 const current=normalizeOffer({targetEvidence:x.targetEvidence,variant:clean(x.selectedVariant,120)||null,variantEvidence:x.variantEvidence,priceEvidence:x.priceEvidence,quantityTexts:x.quantityTexts,stockTexts:x.stockTexts,selectedVariantImage:safeImage(x.selectedVariantImage),seller:clean(x.shop,100)||null,price,shippingText:x.shippingText,taxText:x.taxText,totalText:x.totalText,country:x.country,countryVerified:x.countryVerified},{date})
 const offers=Array.isArray(x.offers)?x.offers.slice(0,20).map(v=>normalizeOffer({...v,...(v.priceCents==null&&x.offers.length===1&&price&&!Object.hasOwn(v,'priceEvidence')?{price,priceEvidence:'display'}:{}),country:v.country||x.country,countryVerified:v.countryVerified===true||x.countryVerified===true},{date:v.date||date})): [current]
 const quality=normalizeQuality(x.quality,{source:x.quality?.source||'AliExpress visible product',observedAt:x.quality?.observedAt||date}),specifications=normalizeSpecifications(x.specifications);return {quality,collectorRevision:Number.isInteger(x.collectorRevision)?x.collectorRevision:null,priceAmbiguous:x.priceAmbiguous===true,ocrPriceEvidence:sanitizeOcrPriceEvidence(x.ocrPriceEvidence),description:clean(x.description,4000)||null,descriptionObservedAt:x.description?(clean(x.descriptionObservedAt,32)||date):null,selectedVariantImage:safeImage(x.selectedVariantImage),extractionEvidence:summarizeExtraction(x.extractionEvidence),targetEvidence:x.targetEvidence||null,targetResults:Array.isArray(x.targetResults)?x.targetResults.slice(-50):[],specifications,specificationsObservedAt:specifications.length?(clean(x.specificationsObservedAt,32)||date):null,name:clean(x.name,460),price,priceBasis:priceBasis(price),priceCents:parsePrice(price),shop:clean(x.shop,100),options:Array.isArray(x.options)?x.options.slice(0,35).map(v=>clean(v,120)).filter(Boolean):[],image:images[0]||null,images,date,offers,country:knownCountry(x.country),countryVerified:x.countryVerified===true&&!!knownCountry(x.country)}
}
function catalogFrom(db){
 const rows={}
 for(const [id,title] of Object.entries(require('./links.json')))if(idRE.test(id))rows[id]={title:clean(title,460),group:'Histórico',status:'historical'}
 for(const s of fs.readFileSync(path.join(__dirname,'listing-history.txt'),'utf8').split(/\r?\n/)){
  const [group,url,title]=s.split(' | '),id=url?.match(/item\/(\d+)/)?.[1]
  if(id&&idRE.test(id))rows[id]={group:'Histórico • '+clean(group,100),title:clean(title,460),status:'historical'}
 }
 for(const a of Object.values(db.search))if(Array.isArray(a))for(const x of a)if(idRE.test(x.id))rows[x.id]={...tidyProduct(x),status:'listed'}
 for(const [id,d] of Object.entries(db.details))if(idRE.test(id)&&!rows[id])rows[id]={title:clean(d.name,460),group:'Pesquisa por anúncio',status:'listed'}
 for(const [id,v] of Object.entries(db.variants))if(idRE.test(id)&&!rows[id]&&Array.isArray(v)&&v.length)rows[id]={title:clean(v.at(-1)?.name,460),group:'Conferência manual',status:'historical'}
 return Object.entries(rows).map(([id,x])=>{
  const d=db.details[id]?tidyDetails(db.details[id]):null
  const variants=Array.isArray(db.variants[id])?db.variants[id].map(v=>({...v,...reconcileDelivered({...v,priceCents:v.cents,priceBasis:'lot',priceEvidence:'manual'})})):[]
  const images=imagesFrom({images:[...(d?.images||[]),...(x.images||[])],image:d?.image||x.image})
  const current=(d?.offers||[]).slice();if(!current.some(o=>o.priceCents!=null)&&x.priceCents!=null)current.push(normalizeOffer({price:x.price,country:x.country,countryVerified:x.countryVerified},{date:x.date}))
  const offers=[...current,...variants.map(v=>normalizeOffer(v,{manual:true,date:v.date}))].filter(o=>o.priceCents!==null||o.shippingCents!==null||o.totalCents!==null)
  const history=Array.isArray(db.history[id])?db.history[id].map(v=>v&&typeof v==='object'?{...v,...reconcileDelivered(v)}:v):[]
  const offer=current.find(x=>x.priceCents!==null)||null
  return {...x,...d,price:d?.price||x.price||'',priceCents:d?.priceCents??x.priceCents??null,quoteEvidence:quoteEvidence({...x,...d,price:d?.price||x.price,offers}),quality:d?.quality||x.quality||null,image:images[0]||null,images,id,status:d?'read':x.status,variantStatus:variants.length?'verified':'unverified',priceSource:(d?.price||x.price)?'vitrine AliExpress':null,variants,offers,history,shippingCents:offer?.shippingCents??null,taxCents:offer?.taxCents??null,subtotalCents:offer?.subtotalCents??null,totalCents:offer?.totalCents??null}
 })
}
function safeDestination(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(^|\.)aliexpress\.com$/i.test(u.hostname)}catch{return false}
}
function terminalMessage(code){return require('./browser.cjs').chromeMessages[code]||({
 not_found:'Page not found (404); skipping task.',
 storage:'Could not save progress. Check disk space and folder permissions.',
 connection_blocked:'Network or proxy refused access. No automatic retry. Check connectivity before resuming.',
 blocked:'The store blocked access. Search stopped without retrying.',
 unusual_traffic:'AliExpress detected unusual traffic. Search stopped; partial results saved. Try later only when the store permits access.',
 rate_limited:'AliExpress rate-limited this session. Search stopped; partial results saved. Try later only when access is permitted.',
 external:'The store redirected outside AliExpress. Search stopped.',
 timeout:'Page read timed out.',unreadable:'No readable product data.',network:'Network or page read failed.',
 chrome:'Check that Google Chrome is available.',
 destination:'Open Ship to in Chrome. Save the country, optional postal code and BRL, then select Resume once. Unverified delivery costs will stay pending.',
 captcha:'Complete the CAPTCHA in Chrome and resume.',
 login:'Sign in manually in Chrome if desired, then resume or cancel.',
 verification:'Complete the verification in Chrome and resume.'
 })[code]||'Marketplace task needs attention. Check the dashboard for details.'}
function verificationError(kind='verification'){return Object.assign(Error('VERIFICAR'),{code:kind})}
// A refused tunnel can fail before any HTTP response reaches the page.
// Preserve the checkpoint without blaming the store or repeating the request.
function connectionBlocked(e){
 return /\bnet::ERR_(?:TUNNEL_CONNECTION_FAILED|PROXY_CONNECTION_FAILED|BLOCKED_BY_ADMINISTRATOR|NETWORK_ACCESS_DENIED|MANDATORY_PROXY_CONFIGURATION_FAILED)\b/.test(e?.message||'')
}
function failureCode(e){if(e?.code==='storage')return 'storage';if(connectionBlocked(e))return 'connection_blocked';if(require('./browser.cjs').isChromeCode(e?.code))return e.code;if(e?.code==='not_found')return 'not_found';if(e?.message==='BLOQUEADO')return ['unusual_traffic','rate_limited'].includes(e.code)?e.code:'blocked';if(e?.message==='Destino externo')return 'external';if(e?.message==='VERIFICAR')return ['captcha','login','destination'].includes(e.code)?e.code:'verification';if(e?.name==='TimeoutError'||/timeout|timed out|tempo esgotado/i.test(e?.message||''))return 'timeout';if(e?.message==='Sem dados legíveis')return 'unreadable';if(/chrome/i.test(e?.message||''))return 'chrome';return 'network'}
const errorMessages={...require('./browser.cjs').chromeMessages,storage:'Não foi possível salvar o progresso. Confira o espaço e a permissão de escrita.',connection_blocked:'A rede ou o proxy recusou o acesso. Sem novas tentativas automáticas. Confira a conexão antes de retomar.',not_found:'Página não encontrada (404); tarefa ignorada.',blocked:'Acesso bloqueado pela loja. Pesquisa encerrada sem novas tentativas.',unusual_traffic:'O AliExpress detectou tráfego incomum. Pesquisa interrompida; resultados parciais salvos. Aguarde a loja liberar o acesso.',rate_limited:'O AliExpress limitou as requisições. Pesquisa interrompida; resultados parciais salvos. Aguarde a liberação da loja.',external:'Redirecionamento para domínio externo. Pesquisa encerrada.',timeout:'Tempo limite excedido ao ler a página.',unreadable:'Sem dados legíveis',network:'Falha de rede ou leitura.',chrome:'Confira se o Chrome está disponível.',destination:terminalMessage('destination'),captcha:'Resolva o CAPTCHA na janela do Chrome e pressione Retomar.',login:'Faça login manualmente no Chrome, se desejar, e pressione Retomar; ou cancele.',verification:'Resolva a verificação na janela do Chrome e pressione Retomar.'}
async function blocked(p,response){
 return storeGuard(p,{status:response?.status?.()})
}
function mergeMarketEvidence(observed={},prior={},country){
 const conflict=observed.countryConflict===true||observed.countryObserved&&observed.countryObserved!==country
 return {...observed,countryVerified:!conflict&&(observed.countryVerified===true||prior.countryVerified===true&&(!prior.countryObserved||prior.countryObserved===country)),currencyObserved:!observed.currencyConflict&&(observed.currencyObserved===true||prior.currencyObserved===true)}
}

const PAGE_LIMIT=3,CHAMPIONS_PER_PAGE=3
const PAGINATION='[class*="pagination" i],[aria-label="pagination" i],[data-role="pagination"]'
const NEXT='a[rel="next"],'+PAGINATION.split(',').map(s=>s+' a,'+s+' button').join(',')
function sameSearchRoute(a,b){try{const x=new URL(a),y=new URL(b);return safeDestination(x.href)&&safeDestination(y.href)&&x.origin===y.origin&&x.pathname===y.pathname}catch{return false}}
function pageNumber(url){try{const n=new URL(url).searchParams.getAll('page');return n.length===1&&/^\d+$/.test(n[0])?Number(n[0]):n.length===0?1:null}catch{return null}}
function nextHref(current,href,expected){
 try{const a=new URL(current),b=new URL(href,current)
  if(!sameSearchRoute(a.href,b.href)||b.hash||pageNumber(b.href)!==expected)return null
  const stable=x=>[...x.searchParams.entries()].filter(([k])=>!['page','spm','gatewayAdapt'].includes(k)).sort().map(v=>JSON.stringify(v)).join('|')
  return stable(a)===stable(b)?b.href:null
 }catch{return null}
}
function nextControl({selector,pagination,expected,asElement=false,expectedControl=null}){
 const visible=e=>!!e.getClientRects().length&&e.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&
  !e.closest('[hidden],[aria-hidden="true"],[inert]')
 const safeButton=e=>e.tagName==='BUTTON'&&!e.disabled&&!e.form&&!e.hasAttribute('form')&&!e.hasAttribute('formaction')&&e.type!=='reset'&&!e.closest('form,a,fieldset[disabled]')
 const label=e=>(e.getAttribute('aria-label')||e.getAttribute('title')||e.innerText||e.closest('[class*="pagination-next" i],[class*="pagination--next" i],[data-role="pagination-next"]')?.getAttribute('title')||'').trim()
 const nextLabel=text=>/^(?:next(?: page)?|pr[oó]xim[ao](?: p[aá]gina)?|siguiente(?: p[aá]gina)?|p[aá]gina (?:siguiente|seguinte)|[›»>])$/i.test(text)||text===String(expected)
 const all=Array.from(document.querySelectorAll(selector))
 let candidates=all.map((e,index)=>({e,index})).filter(({e})=>{
  if(!e.isConnected||!visible(e)||Array.from(e.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!visible(child))||
     e.matches('[disabled],[aria-disabled="true"]')||/disabled/i.test(e.className)||e.closest('[class*="recommend" i],[class*="related" i],[class*="pagination-disabled" i],[aria-disabled="true"],dialog,[role="dialog"],[class*="checkout" i],[class*="cart" i],[class*="account" i]'))return false
  if(!e.matches('a[href]')&&!safeButton(e))return false
  if(e.matches('a[rel="next"]'))return true
  if(!e.closest(pagination))return false
  const text=label(e),shownText=e.innerText?.trim()||''
  if(!e.matches('a[href]')&&shownText&&!nextLabel(shownText))return false
  return (!text&&!!e.closest('[class*="pagination-next" i],[class*="pagination--next" i],[data-role="pagination-next"]'))||nextLabel(text)
 })
 const preferred=candidates.filter(({e})=>e.matches('a[rel="next"]')||label(e)!==String(expected))
 if(preferred.length)candidates=preferred
 if(candidates.length!==1)return null
 const {e,index}=candidates[0]
 const result={index,label:label(e),href:e.matches('a[href]')?e.href:null,button:safeButton(e)}
 if(expectedControl&&Object.keys(result).some(k=>result[k]!==expectedControl[k]))return null
 return asElement?e:result
}
function searchCardSnapshot(diagnostics=false){
 const exclude='[class*="recommend" i],[class*="related" i],[hidden],[aria-hidden="true"],[inert]'
 const visible=x=>!!x.getClientRects().length&&x.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&!x.closest(exclude)
 const readable=x=>visible(x)&&!Array.from(x.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!visible(child))
 const cardSelector='[data-role="product-card"],[class*="search-card-item"],[class*="product-card"],[class*="multi--container"],[class*="single--container"],[data-product-id],[data-item-id]'
 const titleSelector='h2,h3,h4,[data-role="product-title"],[class*="--title"],[class*="product-title"],[class*="item-title"]'
 const priceSelector='[class*="price--current"],[class*="price-default--current"],[class*="price-sale"],[class*="salePrice"],[class*="price--sale"],[data-role="product-current-price"]'
 const clean=value=>(value||'').replace(/\s+/g,' ').trim().slice(0,460)
 const usable=value=>value.length>8&&!/^(?:R\$|BRL|US \$)\s*\d/i.test(value)
 function itemId(link){
  let url
  try{url=new URL(link.href)}catch{return null}
  if(url.protocol!=='https:'||url.username||url.password||url.port||!/(^|\.)aliexpress\.com$/i.test(url.hostname))return null
  return url.pathname.match(/^\/(?:item|i)\/(\d{7,20})\.html\/?$/)?.[1]||null
 }
 function attributeId(card){
  const id=card.getAttribute('data-product-id')||card.getAttribute('data-item-id')
  return /^\d{7,20}$/.test(id)?id:null
 }
 const report={noTitle:0,attributeCards:0,otherItemPaths:0,excluded:0,ambiguous:0,links:0,itemLinks:0,visibleLinks:0,visibleCards:0,readableCards:0,withPrice:0,withPhoto:0}
 const rows=[]
 function inspect(scope,anchor,id){
  const metric=s=>Array.from(scope.querySelectorAll(s)).filter(x=>readable(x)&&!x.closest('[class*="store"],[class*="seller"]')).flatMap(x=>[x.getAttribute('aria-label'),x.innerText]).filter(Boolean).slice(0,20)
  const quality={rating:metric('[class*="rating"],[class*="multi--star"],[class*="reviewer--star"],[data-role="product-rating"]'),reviews:metric('[class*="review-count"],[class*="reviewCount"],[class*="reviews"],[data-role="product-review-count"]'),sold:metric('[class*="sold"],[class*="trade"],[data-role="product-sold"]'),orders:metric('[class*="order-count"],[data-role="product-order-count"]')}
  const img=Array.from(scope.querySelectorAll('img')).find(visible)
  const priceCandidates=Array.from(scope.querySelectorAll(priceSelector)).filter(readable).map(x=>x.innerText).filter(Boolean)
  // A short image placeholder or hidden badge must not mask a visible heading.
  // Do not relax the separate, stricter tests for monetary and quality fields.
  const heading=Array.from(scope.querySelectorAll(titleSelector)).find(x=>readable(x)&&usable(clean(x.innerText)))
  let title=[heading?.innerText,img?.alt,anchor.title,anchor.getAttribute('aria-label'),readable(anchor)?anchor.innerText:''].map(clean).find(usable)
  if(!title){
   const label=Array.from(anchor.querySelectorAll('span,div,strong,b')).find(x=>readable(x)&&!x.closest(priceSelector)&&usable(clean(x.innerText)))
   title=clean(label?.innerText)
  }
  if(!usable(title)){report.noTitle++;return}
  rows.push({id,title,image:img?.currentSrc||img?.src||img?.getAttribute('data-src')||img?.getAttribute('data-lazy-src')||null,priceCandidates,quality})
 }
 for(const a of document.links){
  report.links++
  const id=itemId(a)
  if(!id){
   if(/\/(?:item|i)\//.test(a.pathname||''))report.otherItemPaths++
   continue
  }
  report.itemLinks++
  if(a.closest(exclude)){report.excluded++;continue}
  // display:contents anchors have no box, but can contain a visible linked title.
  if(!visible(a)&&(getComputedStyle(a).display!=='contents'||!Array.from(a.querySelectorAll('img,'+titleSelector)).some(visible)))continue
  report.visibleLinks++
  let scope=a
  const card=a.closest(cardSelector)
  if(card&&card!==a&&visible(card)){
   const ids=new Set(Array.from(card.querySelectorAll('a[href]'),itemId).filter(Boolean))
   const declared=attributeId(card)
   if(ids.size===1&&ids.has(id)&&(!declared||declared===id))scope=card
   else report.ambiguous++
  }
  inspect(scope,a,id)
 }
 // Some grids render a single clickable card instead of a separate anchor.
 // Only use a unique product identifier on the visible card itself. Never
 // follow redirects, infer an ID from tracking parameters or parse scripts.
 for(const card of document.querySelectorAll?.(cardSelector)||[]){
  if(!visible(card))continue
  report.visibleCards++
  const id=attributeId(card)
  if(!id||card.closest('a[href]')||card.querySelector('a[href],[data-product-id],[data-item-id]'))continue
  if(['data-product-id','data-item-id'].some(k=>card.hasAttribute(k)&&card.getAttribute(k)!==id))continue
  if(!card.querySelector(titleSelector)||!Array.from(card.querySelectorAll('img,'+priceSelector)).some(visible))continue
  report.attributeCards++
  inspect(card,card,id)
 }
 if(!diagnostics)return rows
 report.readableCards=new Set(rows.map(x=>x.id)).size
 report.withPrice=new Set(rows.filter(x=>x.priceCandidates.length).map(x=>x.id)).size
 report.withPhoto=new Set(rows.filter(x=>x.image).map(x=>x.id)).size
 report.nonItemLinks=report.links-report.itemLinks
 report.hiddenLinks=report.itemLinks-report.visibleLinks
 report.duplicateLinks=rows.length-report.readableCards
 if(!rows.length){
  const count=s=>Array.from(document.querySelectorAll(s)).filter(visible).length
  report.visibleHeadings=count(titleSelector)
  report.visibleImages=count('img')
  report.visiblePrices=count(priceSelector)
  report.frames=count('iframe')
  report.clickable=count('[role=link],[role=button]')
  report.lazyImages=count('img[loading=lazy],img[data-src]')
  report.viewportWidth=innerWidth
  report.viewportHeight=innerHeight
  report.pageHeight=document.documentElement.scrollHeight
 }
 return {rows,report}
}
async function readSearchPages(p,t,{locationEvidence,onGrid,onNavigation,onSearchPage,onSearchNavigate,continueSearch=async()=>true,originalUrl,resumeVerification=false,checkpoint}){
 // Resuming verification on a later result page restarts only this logical query;
 // do not relabel that later page as page one.
 const firstPage=checkpoint?.nextPage||1
 if(resumeVerification&&pageNumber(p.url())!==firstPage){const r=await p.goto(originalUrl,{waitUntil:'domcontentloaded',timeout:25000});await blocked(p,r)}
 const route=p.url(),rows=checkpoint?.cards.slice()||[],seen=new Set(rows.map(x=>x.id)),visited=new Set()
 if(checkpoint&&(!sameSearchRoute(route,originalUrl)||pageNumber(route)!==firstPage))throw Error('Sem dados legíveis')
 let navigationFailure=null
 // A JS-only Next button does not return a Playwright Response from click().
 // Watch main-frame navigation status throughout page discovery, including deferred clicks.
 const navigationResponse=response=>{try{const request=response.request();if(request.isNavigationRequest()&&request.frame()===p.mainFrame()&&[401,403,429,451,404].includes(response.status()))navigationFailure=response}catch{}}
 p.on('response',navigationResponse)
 try{
 for(let pageNo=firstPage;pageNo<=PAGE_LIMIT;pageNo++){
  if(!await continueSearch())throw Error('CANCELLED')
  const within=new Map()
  let cardRows=[],lastSignature='',stable=0,scrolled=false,lazyScroll=false
  for(let i=0;i<22;i++){
   await sleep(450)
   if(navigationFailure?.status()===404&&rows.length)return rows
   const u=await blocked(p,navigationFailure)
   if(!sameSearchRoute(route,u.href))throw Error('Destino externo')
   if(pageNo>1&&pageNumber(u.href)!==pageNo){
    const marker=await p.evaluate(({s,n})=>Array.from(document.querySelectorAll(s)).some(root=>Array.from(root.querySelectorAll('[aria-current="page"],[aria-selected="true"],[class*="active" i],[class*="current" i]')).some(x=>x.getClientRects().length&&x.innerText.trim()===String(n))),{s:PAGINATION,n:pageNo})
    if(!marker)continue
   }
   const {rows:snapshot,report}=await p.evaluate(searchCardSnapshot,true)
   onGrid?.({...report,scrolls:Number(scrolled)+Number(lazyScroll)},pageNo)
   // Virtualized grids remove the top rows when the pagination comes into
   // view. Retain each observed ID on this page; never carry over other pages.
   for(const x of snapshot){
    const prior=within.get(x.id)
    if(!prior||x.priceCandidates.length&&!prior.priceCandidates.length||x.image&&!prior.image&&!prior.priceCandidates.length)within.set(x.id,x)
   }
   cardRows=[...within.values()]
   const signature=cardRows.map(x=>x.id).sort().join('|')
   if(signature&&signature===lastSignature)stable++;else stable=0
   lastSignature=signature
   if(!scrolled&&!cardRows.length&&i===5){
    // Give a lazy grid one ordinary viewport scroll before giving up.
    lazyScroll=await p.evaluate(()=>{
     if(document.querySelector('dialog[open],[aria-modal="true"]'))return false
     window.scrollBy(0,Math.round(innerHeight*0.7))
     return true
    })
   }
   if(cardRows.length&&!scrolled){scrolled=true;await p.evaluate(s=>{const controls=Array.from(document.querySelectorAll(s)).find(x=>x.getClientRects().length);if(controls)controls.scrollIntoView({block:'end'});else window.scrollTo(0,document.documentElement.scrollHeight)},PAGINATION);continue}
   if(signature&&stable>=2&&!visited.has(signature))break
   if(visited.has(signature)&&stable>=3){cardRows=[];break}
   if(!cardRows.length&&i>=6&&await p.locator('input[type=password]:visible,iframe[src*="login" i]:visible').count())throw verificationError('login')
  }
  if(!cardRows.length){
   if(rows.length)return rows
   await blocked(p,navigationFailure)
   throw Object.assign(Error('Sem dados legíveis'),{emptyGrid:true})
  }
  const fingerprint=cardRows.map(x=>x.id).sort().join('|')
  if(visited.has(fingerprint))return rows
  visited.add(fingerprint)
  for(const x of cardRows)if(!seen.has(x.id)){seen.add(x.id);rows.push(tidyProduct({...x,...locationEvidence(),searchPage:pageNo},t.group))}
  if(navigationFailure?.status()===404&&rows.length)return rows
  await blocked(p,navigationFailure)
  onSearchPage?.(rows.slice(),pageNo)
  if(pageNo===PAGE_LIMIT)return rows
  if(!await continueSearch())throw Error('CANCELLED')
  const next=await p.evaluate(nextControl,{selector:NEXT,pagination:PAGINATION,expected:pageNo+1})
  if(!next)return rows
  const href=next.href?nextHref(p.url(),next.href,pageNo+1):null
  if(next.href&&!href||!next.href&&!next.button)return rows
  await blocked(p,navigationFailure)
  try{
   if(href){
    const check=await p.evaluate(nextControl,{selector:NEXT,pagination:PAGINATION,expected:pageNo+1,expectedControl:next})
    if(!check||nextHref(p.url(),check.href,pageNo+1)!==href)return rows
    onSearchNavigate?.(pageNo+1,href===searchUrl(t.q)+'?page='+(pageNo+1))
    const response=await p.goto(href,{waitUntil:'domcontentloaded',timeout:25000})
    onNavigation?.(p.url(),response?.status?.())
    await blocked(p,response);if(!sameSearchRoute(route,p.url())||pageNumber(p.url())!==pageNo+1)return rows
   }else{
    // Bind the uniquely revalidated native button itself, not a locator
    // index which may resolve to a different control after a DOM update.
    const handle=await p.evaluateHandle(nextControl,{selector:NEXT,pagination:PAGINATION,expected:pageNo+1,expectedControl:next,asElement:true})
    try{
     const button=handle.asElement()
     if(!button)return rows
     onSearchNavigate?.(pageNo+1,false)
     await button.click({timeout:2500})
     await blocked(p,navigationFailure)
    }finally{await handle.dispose()}
   }
  }catch(e){if(['BLOQUEADO','VERIFICAR','Destino externo'].includes(e.message))throw e;return rows}
 }
 return rows
 }finally{p.off('response',navigationResponse)}
}
// Browser-only extractor: serializable and shared with the offline evidence tests.
function productSnapshot(){
    const visible=a=>!!a.getClientRects().length&&a.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&!a.closest('[class*="recommend" i],[class*="related" i],[class*="review-list" i],[aria-hidden="true"],[hidden],[inert],dialog,[role="dialog"],[class*="address" i],[class*="account" i],[class*="login" i]')
    // A transparent child can still be included in innerText. Do not
    // treat a hidden fragment as a confirmed price, specification or fee.
    const readable=a=>visible(a)&&!Array.from(a.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!visible(child))
    const pick=(s,max=120)=>Array.from(document.querySelectorAll(s)).filter(readable).map(a=>a.getAttribute('title')||a.alt||a.innerText||Array.from(a.querySelectorAll('img')).find(visible)?.alt).filter(Boolean).slice(0,35).map(s=>s.trim().slice(0,max))
    const picture=a=>a.currentSrc||a.src||a.getAttribute('data-src')||a.getAttribute('data-lazy-src')
    const gallery=Array.from(document.querySelectorAll('[class*="gallery"] img,[class*="slider"] img,[class*="sku-item"] img')).filter(visible).map(picture).filter(Boolean)
    const image=document.querySelector('meta[property="og:image"]')?.content||gallery[0]
    const selectedMarkers=[...new Set(pick('[data-role="sku-option"][aria-selected="true"],[data-role="sku-option"][aria-checked="true"],[class*="sku-item"][aria-selected="true"],[class*="sku-item"][aria-checked="true"],[class*="sku-item--selected"],[class*="sku-item--active"],[class*="sku-property"] [aria-selected="true"],[class*="sku-property"] [aria-checked="true"]'))],selectedVariant=selectedMarkers.join(' / ')
    // Pricing fields are evidence only in their rendered context. Do not
    // prefer a title attribute or truncate away a visible qualification.
    const currentPriceSelector='[class*="price--current"],[class*="price-default--current"],[class*="product-price-value"],[class*="product-price--current"],[data-role="product-current-price"],[data-testid="product-price"],[class*="price-current"],[class*="product-price"] [class*="current"],[itemprop="price"]'
    const feeFields={}
    let pendingFees=false
    const feeText=(kind,selector,context,label)=>{
     const values=new Set(),qualifier=/^(?:over\b|above\b|from\b|a partir de\b|desde\b|acima\b|mais de\b|minimum\b|m[ií]nimo\b|para (?:compras|pedidos)\b|(?:en|por) (?:compras|pedidos)\b|(?:for|on) (?:orders?|purchases?)\b|superior(?:es)?\b|per\b|por\b|\/|each\b|cada\b|estimated\b|estimad[oa]s?\b|calculad[oa]s?\b|calculated\b|depending\b|dependendo\b|if\b|when\b|se\b|si\b|only\b|somente\b|apenas\b|solo\b|eligible\b|condicionad[oa]\b|(?:R\$|BRL)\s*\d)/i
     const adjacent=(el,dir)=>{
      for(let n=el[dir];n;n=n[dir]){
       const text=n.nodeType===3?n.textContent:n.nodeType===1&&readable(n)?n.innerText:''
       if(!text?.trim())continue
       // An independent current product price preceding a labelled fee is
       // not a second fee amount. Unlabelled adjacent amounts remain unsafe.
       if(dir==='previousSibling'&&n.nodeType===1&&n.matches(currentPriceSelector)&&/^(?:R\$|BRL)\s*\d+(?:[.,]\d{2})?$/i.test(text.trim()))return ''
       return text.trim()
      }
      return ''
     }
     const fields=Array.from(document.querySelectorAll(selector)).filter(readable)
     feeFields[kind]=fields.length
     for(const field of fields){
      if(field.closest('[aria-busy="true"]')||field.querySelector('[aria-busy="true"]')){pendingFees=true;return null}
      if(field.closest('del,strike,s,[class*="coupon" i],[class*="discount" i]')||field.querySelector('del,strike,s')||
         [field,...field.querySelectorAll('*')].some(e=>getComputedStyle(e).textDecorationLine.includes('line-through')))continue
      let scope=field
      // A broader, type-specific wrapper can contain the minimum-spend,
      // destination, installment or other qualifier outside the amount.
      for(let parent=field.parentElement,depth=0;parent&&depth<5&&!['BODY','HTML','MAIN'].includes(parent.tagName);parent=parent.parentElement,depth++)if(parent.matches(context))scope=parent
      if(!readable(scope))return null
      const text=(scope.innerText||'').replace(/\s+/g,' ').trim(),original=(field.innerText||'').trim()
      if(!label.test(text)){if(label.test(original))return null;continue}
      if(text.length>160||qualifier.test(adjacent(scope,'previousSibling'))||qualifier.test(adjacent(scope,'nextSibling')))return null
      values.add(text)
     }
     return values.size===1?[...values][0]:null
    }
    const shippingText=feeText('visibleShippingFields','[class*="shipping"] [class*="price"],[class*="delivery"] [class*="price"],[class*="shipping--info"],[class*="delivery--price"],[class*="shipping--content"],[class*="delivery--shipping"],[class*="shipping-cost" i],[class*="shipping-fee" i],[class*="shipping--price" i],[class*="shipping--title" i],[data-role="shipping-cost"],[data-role="shipping-fee"],[data-testid="shipping-cost"],[data-testid="shipping-fee"],[data-role="shipping-price"],[data-testid="shipping-price"],[data-role="delivery-fee"],[data-testid="delivery-fee"],[class*="shipping--dynamicShipping"],[class*="dynamic-shipping--title"],[class*="delivery--fee" i]','[class*="shipping" i],[class*="delivery" i],[data-role^="shipping-"],[data-testid^="shipping-"]',/^(?:frete|env[ií]o|entrega|shipping|delivery|free\s+(?:shipping|delivery)|(?:custo|costo|gastos|valor|taxa) (?:do|de) (?:frete|env[ií]o|entrega))\b/i)
    const taxText=feeText('visibleTaxFields','[class*="tax"] [class*="price"],[class*="tax--info"],[class*="tax--price"],[class*="import-tax"],[class*="tax--text"],[class*="tax-amount"],[class*="tax--amount"],[data-role="tax-amount"],[data-testid="import-tax"],[data-role="import-tax"],[data-testid="tax-amount"],[data-role="tax-price"],[data-testid="tax-price"],[data-role="tax-fee"],[data-testid="tax-fee"],[class*="tax--fee" i],[class*="tax-price" i],[class*="tax--title" i]','[class*="tax" i],[data-role*="tax"],[data-testid*="tax"]',/^(?:(?:total de )?(?:impostos?|impuestos?)|tributos?|taxas?|(?:import )?tax(?:es)?)\b/i)
    const totalText=feeText('visibleTotalFields','[class*="total"] [class*="price"],[class*="total--price"],[class*="order-total"]','[class*="total" i]',/^total\s+/i)
    const metric=s=>Array.from(document.querySelectorAll(s)).filter(readable).flatMap(a=>[a.getAttribute('aria-label'),a.innerText]).filter(Boolean).slice(0,20)
    const quantityTexts=metric('[data-role="pack-quantity"],[data-role="product-pack-quantity"],[class*="pack--quantity"],[class*="product-pack-quantity"],[class*="sku--lot-size"],[class*="packageQuantity"],[class*="package-quantity"]')
    for(const field of document.querySelectorAll('[data-role="pack-quantity"],[data-role="product-pack-quantity"],[class*="sku--lot-size"],[class*="product-pack-quantity"]'))if(readable(field)){
     const text=field.innerText.trim()
     if(/^\d{1,5}\s*(?:pcs?|pieces?|peças?|pçs?|unidades?|units?)$/i.test(text))quantityTexts.push('Package quantity: '+text)
    }
    const stockTexts=metric('[class*="quantity--stock"],[class*="inventory--available"],[data-role="variant-stock"],[class*="quantity--availability"]')
    const quality={rating:metric('[class*="product-reviewer--rating"],[class*="reviewer--rating"],[class*="reviewer--star"],[class*="product-rating"],[data-role="product-rating"]'),reviews:metric('[class*="product-reviewer--reviews"],[class*="reviewer--reviews"],[class*="reviewer--reviewCount"],[class*="product-reviewer--review"],[data-role="product-review-count"]'),sold:metric('[class*="product-reviewer--sold"],[class*="reviewer--sold"],[class*="reviewer--trade"],[class*="product-sold"],[data-role="product-sold"]'),orders:metric('[class*="product-reviewer--order"],[class*="reviewer--order"],[class*="product-order-count"],[data-role="product-order-count"]'),sellerRating:metric('[class*="store--rating"],[class*="store-info--rating"],[class*="store-rating"],[data-role="seller-rating"]'),sellerPositivePercent:metric('[class*="store--positive"],[class*="store-info--positive"],[class*="store-positive"],[data-role="seller-positive-feedback"]')}
    const specifications=Array.from(document.querySelectorAll('[class*="specification"] tr,[id*="specification"] tr,[data-role="product-specifications"] tr,[class*="specification"] [class*="row"],[class*="specification--prop"],[class*="product-specs"] tr,[class*="specification--list"] > li')).filter(readable).slice(0,50).map(row=>{const cells=Array.from(row.children).filter(readable);return cells.length===2?{name:cells[0].innerText,value:cells[1].innerText}:null}).filter(Boolean)
    for(const spec of specifications)if(/^(?:pack(?:age)? (?:quantity|size|contents)|quantity per (?:pack|lot)|conteúdo (?:do pacote|da embalagem)|quantidade (?:por pacote|por lote|da embalagem|do pacote)|cantidad por paquete)$/i.test(spec.name.trim()))quantityTexts.push(spec.name+': '+spec.value)
    const descriptionNodes=Array.from(document.querySelectorAll('[data-role="product-description"],[class*="product-description--content"],[class*="description--content"],#product-description')).filter(readable)
    const description=descriptionNodes.filter(a=>!descriptionNodes.some(other=>other!==a&&a.contains(other))).map(a=>a.innerText).filter(Boolean).join(' ').slice(0,4000)
    // Sites often render "from" and "/piece" outside the element
    // containing the number. Read those adjacent qualifiers before pricing.
    const neighbor=(e,dir)=>{
     for(let node=e[dir];node;node=node[dir]){
      const text=node.nodeType===3?node.textContent:node.nodeType===1&&visible(node)?node.innerText:null
      // A separate SKU list containing only metric dimensions (3x5cm,
      // 7x9cm) must not be misread as an installment count (3x BRL ...).
      if(node.nodeType===1&&node.matches('[class*="sku-item--list"],[data-role="sku-group"]')&&readable(node)&&
         /^(?:\s*\d{1,4}\s*[x×]\s*\d{1,4}\s*(?:cm|mm)\s*)+$/i.test(text))return ''
      if(text?.trim())return text.trim()
     }
     return ''
    }
    const scopedPrice=a=>{
     if(!readable(a)||a.closest('s,del,strike,[class*="coupon" i],[class*="shipping" i],[class*="delivery" i],[class*="discount" i],[class*="tax-" i],[data-role^="shipping-"],[data-testid^="shipping-"],[data-role^="delivery-"],[data-testid^="delivery-"],[data-role*="tax"],[data-testid*="tax"],[class*="total--" i],[class*="installment" i],[class*="original-price" i],[class*="cart--" i]')||getComputedStyle(a).textDecorationLine.includes('line-through'))return ''
     let suffix=''
     let scope=null
     for(let parent=a.parentElement,depth=0;parent&&depth<4&&!['BODY','HTML','MAIN'].includes(parent.tagName);parent=parent.parentElement,depth++)if(parent.matches?.('[class*="price" i],[data-role*="price" i],[data-testid*="price" i]'))scope=parent
     // Unit/range/installment qualifiers often live beside an inner amount
     // wrapper, rather than immediately beside the numeric span.
     for(let node=a,depth=0;node&&depth<5&&!['BODY','HTML','MAIN'].includes(node.tagName);node=node.parentElement,depth++){
      const before=neighbor(node,'previousSibling'),after=neighbor(node,'nextSibling')
      if(/(?:^|\s)(?:save|discount|desconto|descuento|economize|frete|shipping|env[ií]o|coupon|cup[oó]n|cupom|tax|impostos?|total)\s*:?\s*$/i.test(before))return ''
      if(/(?:^|\s)(?:from|starting (?:at|from)|a partir de|desde)\s*:?\s*$/i.test(before))return false
      if(/^(?:[-–—]|to\b|a\b|até\b)\s*(?:R\$|BRL|\d)/i.test(after)||/^(?:\d+\s*[x×]|(?:in|em|en)\s+\d+\s*(?:[x×]|installments?|parcelas?|cuotas?)|monthly\b|mensal\b|mensual\b|installments?\b|parcelas?\b|cuotas?\b)/i.test(after))return false
      const unit=/^(?:\/|per\b|por\b)/i.test(after)?after.replace(/^(?:per|por)\b/i,'/'):/^(?:each|cada)\b/i.test(after)?'/piece':''
      if(unit){if(suffix&&suffix!==unit)return false;suffix=unit}
      if(node===scope)break
     }
     return a.innerText+(suffix?' '+suffix:'')
    }
    const priceFields=Array.from(document.querySelectorAll(currentPriceSelector)).map(scopedPrice)
    const ambiguousPriceFields=priceFields.filter(value=>value===false).length,priceAmbiguous=ambiguousPriceFields>0,prices=priceAmbiguous?[]:priceFields.filter(Boolean)
    return {name:pick('h1',460)[0],description,stockTexts,quantityTexts,selectedMarkers,pendingFees,extractionEvidence:{...feeFields,visibleQualityFields:Object.values(quality).filter(a=>a.length).length,visibleSpecifications:specifications.length,visibleDescription:Number(!!description),visiblePriceFields:prices.length,ambiguousPriceFields},priceAmbiguous,priceCandidates:prices,options:pick('[class*="sku-item"] [title],[class*="sku-item"] img,[class*="sku-item--text"]'),shop:pick('[class*="store--name"],[class*="store-info--name"],[data-role="seller-name"]')[0],image,images:gallery,selectedVariant,shippingText,taxText,totalText,quality,specifications}
}
async function read(p,t,options={}){
 let navigationFailure=null
 const watch=response=>{observeResponse(p,response);try{const req=response.request();if(req.isNavigationRequest()&&req.frame()===p.mainFrame()&&[401,403,429,451,404].includes(response.status()))navigationFailure=response}catch{}}
 p.on?.('response',watch)
 const guard=(page,response)=>blocked(page,navigationFailure||response)
 try{return await readObservedPage(p,t,options,guard)}
 catch(error){
  // A modal may appear while a locator is waiting rather than between our
  // ordinary polls. Classify its visible message before any retry is allowed.
  if(!['BLOQUEADO','VERIFICAR','Destino externo','CANCELLED'].includes(error?.message)&&error?.code!=='not_found'&&safeDestination(p.url())){
   try{await guard(p)}catch(checked){if(['BLOQUEADO','VERIFICAR','Destino externo'].includes(checked?.message)||checked?.code==='not_found')throw checked}
  }
  throw error
 }finally{p.off?.('response',watch)}
}
async function readObservedPage(p,t,{cep=null,country=null,postalCode=null,onLocale,onMarket,localeAttempted=false,resumeVerification=false,priorLocale={},checkpoint,onGrid,onNavigation,onSearchPage,onSearchNavigate,continueSearch}={},guard=blocked){
 if(t.id&&!idRE.test(String(t.id)))throw Error('Anúncio inválido')
 const url=t.id?item(t.id):searchUrl(t.q)+(checkpoint?'?page='+checkpoint.nextPage:'')
 // A warning that appeared after the previous read must not be overwritten by a new navigation.
 if(safeDestination(p.url())){
  // A manual resume can race the final redirect or a fading verification overlay.
  // Only observe the current page. A refusal always takes precedence over waiting.
  const deadline=Date.now()+3000
  for(;;){
   try{await storeGuard(p,{previous:true});break}
   catch(e){
    if(!resumeVerification||e.message!=='VERIFICAR'||Date.now()>=deadline)throw e
    await sleep(200)
   }
  }
 }
 let response
 const here=p.url()
 const verifying=/captcha|punish|login\.|signin|\/login/i.test(here)
 if(!resumeVerification||!safeDestination(here)||(!verifying&&new URL(here).pathname!==new URL(url).pathname))
  response=await p.goto(url,{waitUntil:'domcontentloaded',timeout:25000})
 onNavigation?.(p.url(),response?.status?.())
 await guard(p,response)
 const destination=normalizeCountry(country),postal=normalizePostal(destination,postalCode??cep)
 const requested=!!(country||postal)
 let observation=mergeMarketEvidence(await observeMarket(p,destination,postal),priorLocale,destination)
 let verified=priorLocale.destinationVerified===true&&observation.countryVerified&&!observation.postalConflict&&!observation.currencyConflict
 const manualResume=resumeVerification&&localeAttempted&&!priorLocale.manualConfirmed&&!priorLocale.destinationVerified
 if(requested&&(!localeAttempted||manualResume)){
  // After a CAPTCHA the operator may already have saved the destination.
  // Do not change their controls. An unresolved summary warrants at most
  // one manual prompt per search, independent of later store challenges.
  let readOnly=resumeVerification||(observation.countryVerified&&observation.currencyObserved&&(!postal||observation.postal==='applied'))
  let outcome=readOnly?await destinationSummary(p,destination,postal,guard):
   await applyDestination(p,{country:destination,postalCode:postal})
  // A CAPTCHA may have interrupted navigation before any attempt to
  // set the requested postal code. A later manual destination prompt is
  // read-only and never starts another edit or overwrites a saved match.
  if(resumeVerification&&postal&&outcome.postal!=='applied'&&await hasDestinationPicker(p)){
   if(manualResume){
    // Read a previously closed panel, without entering or submitting any input.
    const saved=await verifyDestination(p,destination,postal)
    if(saved.countryVerified&&saved.postal==='applied'&&saved.currencyObserved)
     outcome={...saved,diagnostic:{strategy:'visible-summary',savedPanelVerified:true}}
   }else if(!localeAttempted){
    readOnly=false
    outcome=await applyDestination(p,{country:destination,postalCode:postal})
    outcome.diagnostic.afterChallenge=true
   }
  }
  await guard(p)
  observation=readOnly?outcome:mergeMarketEvidence(await observeMarket(p,destination,postal),outcome,destination)
  const result=postal?(observation.countryVerified&&!observation.postalConflict?outcome.postal:'not_applied'):'not_provided'
  verified=observation.countryVerified&&result!=='not_applied'&&observation.currencyObserved
  onMarket?.({...observation,destinationVerified:verified,manualConfirmed:manualResume})
  const prompt=!verified&&!localeAttempted
  onLocale?.(result,prompt?errorMessages.destination:null,{...outcome.diagnostic,strategy:outcome.diagnostic?.strategy||'visible-summary',verified})
  if(prompt)throw verificationError('destination')
 }else{
  // The first post-confirmation header can show only a flag. If a later
  // page explicitly reveals the exact destination, accept two fresh,
  // consistent observations. Never upgrade previously saved prices.
  if(postal&&!verified&&priorLocale.manualConfirmed&&observation.postal==='applied'){
   const fresh=await destinationSummary(p,destination,postal,guard)
   if(fresh.countryVerified&&fresh.currencyObserved&&fresh.postal==='applied'){
    verified=true
    observation=fresh
   }
  }
  onMarket?.({...observation,destinationVerified:verified})
  if(verified&&!priorLocale.destinationVerified)onLocale?.('applied',null,{strategy:'visible-summary',lateSummaryVerified:true,verified:true})
 }
 const locationEvidence=()=>({country:destination,countryVerified:requested?verified:observation.countryVerified===true})
 if(!t.id)return readSearchPages(p,t,{locationEvidence,onGrid,onNavigation,onSearchPage,onSearchNavigate,continueSearch,originalUrl:url,resumeVerification,checkpoint});let targetEvidence=null,skuAttempted=false,lastSnapshot=null,stableSnapshots=0
 for(let i=0;i<26;i++){
  if(continueSearch&&!await continueSearch())throw Error('CANCELLED')
  await sleep(450)
  const u=await guard(p)
  if(t.id){
   if(u.pathname!='/item/'+t.id+'.html')continue
   const info=await p.evaluate(productSnapshot)
   if(info.name&&(info.price||explicitPrice(info.priceCandidates)||i>=8)){
    const sku=await inspectSku(p),allOptions=sku.groups.flat(),selection=selectedSkuEvidence(sku)
    info.extractionEvidence=info.extractionEvidence||{};info.extractionEvidence.skuGroups=sku.groups.length;info.extractionEvidence.skuOptions=allOptions.length
    if(allOptions.length)info.options=[...new Set([...(selection?.labels||[]),...allOptions.map(x=>x.label),...(info.options||[])])].slice(0,35)
    // Every visible SKU axis must have a unique, enabled selection. A lone
    // explicit selected marker without a recognized group is legacy evidence
    // for the displayed variant, not permission to guess an option.
    const markerSelection=!sku.overflow&&!allOptions.length&&info.selectedMarkers?.length===1
    if(selection){info.selectedVariant=selection.label;info.selectedVariantImage=selection.image}
    else if(!markerSelection){info.selectedVariant=null;info.selectedVariantImage=null}
    const selectedComplete=!!selection||markerSelection
    let fixed=false
    if(t.target&&!skuAttempted){skuAttempted=true;try{targetEvidence=await chooseSku(p,t.target,guard,{title:info.name})}catch(e){if(['VERIFICAR','BLOQUEADO','Destino externo'].includes(e.message)||e.code==='not_found')throw e;targetEvidence={term:t.target.term,signature:t.target.signature,status:'unresolved',selectedVariant:null}}
     if(targetEvidence?.status==='matched'){lastSnapshot=null;stableSnapshots=0;continue}
    }
    if(targetEvidence&&['matched','already_selected'].includes(targetEvidence.status)){
     if(!selection||selection.label!==targetEvidence.selectedVariant){targetEvidence={...targetEvidence,status:'unresolved',selectedVariant:null,selectedVariantImage:null};info.selectedVariantImage=null}
    }
    if(t.target?.signature&&targetEvidence?.status==='not_found'&&!sku.overflow&&!allOptions.length&&!info.selectedVariant&&!info.options?.length&&exactTitle(t.target,info.name)){
     const pack=packQuantityEvidence({quantityTexts:info.quantityTexts,variantEvidence:'fixed'},null,false)
     if(pack.quantitySource==='explicit-product-pack'&&pack.quantity!=null){
      fixed=true;info.selectedVariant=clean(info.name,120);info.variantEvidence='fixed';targetEvidence={...targetEvidence,status:'fixed_listing',selectedVariant:info.selectedVariant,selectionBasis:'fixed-product-title-and-pack',selectedVariantImage:null}
     }
    }else if(targetEvidence?.status==='fixed_listing'&&!sku.overflow&&!allOptions.length&&!info.selectedVariant&&!info.options?.length&&exactTitle(t.target,info.name)){
     const pack=packQuantityEvidence({quantityTexts:info.quantityTexts,variantEvidence:'fixed'},null,false);fixed=pack.quantitySource==='explicit-product-pack'&&pack.quantity!=null
     if(fixed){info.selectedVariant=clean(info.name,120);info.variantEvidence='fixed'}else targetEvidence={...targetEvidence,status:'unresolved',selectedVariant:null}
    }
    if(!selectedComplete)info.stockTexts=[]
    const visiblePrice=info.priceAmbiguous===true?'':explicitPrice(info.priceCandidates||info.price)
    const numericFields=(Array.isArray(info.priceCandidates)?info.priceCandidates:[info.price]).filter(value=>typeof value==='string'&&/\d/.test(value)).length
    if(!visiblePrice&&numericFields){
     info.priceAmbiguous=true
     info.extractionEvidence.ambiguousPriceFields=Math.max(info.extractionEvidence.ambiguousPriceFields||0,numericFields)
    }
    const correctTarget=!t.target?.signature||['matched','already_selected','fixed_listing'].includes(targetEvidence?.status)
    info.priceEvidence=visiblePrice&&(selectedComplete||fixed)&&correctTarget?'variant':'display'
    // Observe a stable full selection/price snapshot across polls and allow
    // deferred store warnings to render before accepting it. No extra
    // navigation, link click or network fetch is made during these checks.
    const snapshot=JSON.stringify([info.selectedVariant,info.priceEvidence,visiblePrice,info.shippingText,info.taxText,info.totalText,info.priceAmbiguous===true,info.extractionEvidence.ambiguousPriceFields||0,info.quantityTexts,info.stockTexts,info.selectedVariantImage])
    stableSnapshots=snapshot===lastSnapshot?stableSnapshots+1:1;lastSnapshot=snapshot
    // Do not turn a loading placeholder into free delivery. Give
    // deferred fee rows time to appear for a requested postal destination.
    if(i<2||stableSnapshots<2||postal&&verified&&(info.pendingFees?i<8:i<4&&(!info.shippingText||!info.taxText)))continue
    await guard(p)
    if(!visiblePrice&&!info.priceAmbiguous){
     const {readVisiblePriceCrop}=require('./offer-crop.cjs')
     info.ocrPriceEvidence=await readVisiblePriceCrop(p,{guard:()=>guard(p)})
     await guard(p)
    }
    // Recheck immediately before committing delivery evidence. A product
    // page can replace its header while the SKU and price are settling.
    if(requested&&verified){
     const current=await observeMarket(p,destination,postal)
     if(current.countryConflict||current.currencyConflict||current.postalConflict||(current.countryObserved&&current.countryObserved!==destination)){
      verified=false
      onMarket?.({...current,destinationVerified:false})
     }
    }
    if(requested&&!verified)info.shippingText=info.taxText=info.totalText=null
    // Recheck item identity after asynchronous OCR and SKU changes.
    if((await guard(p)).pathname!=='/item/'+t.id+'.html')throw Error('Sem dados legíveis')
    const detail=tidyDetails({...info,collectorRevision:COLLECTOR_REVISION,targetEvidence,...locationEvidence()})
    const offer=detail.offers[0]
    Object.assign(detail.extractionEvidence,{
     shippingUnresolved:Number(offer?.shippingCents==null||offer.deliveryConflict===true),
     taxUnresolved:Number(offer?.taxCents==null||offer.deliveryConflict===true),
     deliveryUnverified:Number(!detail.countryVerified)
    })
    return detail
   }
  }
  // Uma oferta legível tem prioridade sobre convite opcional para login.
  if(i>=6&&await p.locator('input[type=password]:visible,iframe[src*="login" i]:visible').count())throw verificationError('login')
 }
 throw Error('Sem dados legíveis')
}
// Separate discovery from quotation. Reserve inspection slots for a low
// display price and credible quality among similarly relevant titles. Neither
// a card price nor a title count becomes a quote without a product inspection.
function pageCandidates(rows,target){
 const {qualityEvidence}=require('./sourcing.js')
 const ranked=rows.map(row=>({row,score:discoveryScore(target,row),
  relevance:discoveryScore(target,{title:row.title}),quality:qualityEvidence(row).score
 })).sort((a,b)=>b.score-a.score)
 if(ranked.length<=CHAMPIONS_PER_PAGE)return ranked.map(x=>x.row)
 const closest=Math.max(...ranked.map(x=>x.relevance))
 const comparable=ranked.filter(x=>x.relevance>=closest-10)
 const cost=comparable.filter(({row})=>row.priceBasis!=='unit'&&Number.isSafeInteger(row.priceCents)&&row.priceCents>0)
  .sort((a,b)=>a.row.priceCents-b.row.priceCents)[0]
 const quality=comparable.filter(x=>x.quality>0).sort((a,b)=>b.quality-a.quality)[0]
 const selected=new Map()
 for(const x of [ranked[0],cost,quality,...ranked]){
  if(x)selected.set(x.row.id,x.row)
  if(selected.size===CHAMPIONS_PER_PAGE)break
 }
 return [...selected.values()]
}
function productTasks(db,queries){
 const out=new Map()
 for(const t of queries){
  const target=parseTarget(t.q)
  const rows=[...(db.search[t.q]||[])].filter(x=>relevantTitle(target,x.title)),selected=new Set()
  for(let pageNo=1;pageNo<=PAGE_LIMIT;pageNo++){
   const list=pageCandidates(rows.filter(x=>(x.searchPage||1)===pageNo&&idRE.test(x.id)&&!selected.has(x.id)),target)
   for(const x of list){selected.add(x.id);const key=x.id+'|'+(target.signature||'');out.set(key,{id:x.id,group:x.group||t.group,searchPage:pageNo,...(target.signature?{target}:{})})}
  }
 }
 return [...out.values()]
}
async function managedPage(ctx){const pages=ctx.pages();return pages.length===1&&pages[0].url()==='about:blank'&&!pages[0].isClosed()?pages[0]:ctx.newPage()}
function renderDashboard(rows){
 const template=fs.readFileSync(path.join(__dirname,'dashboard-template.html'),'utf8')
 let html=template.replace('/*DADOS*/',()=>JSON.stringify(rows).replaceAll('<','\\u003c'))
 if(html.includes('/*COUPONRULES*/')){const source=fs.readFileSync(path.join(__dirname,'coupon-rules.js'),'utf8');html=html.replace('/*COUPONRULES*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
 if(html.includes('/*POSTALFORMAT*/')){const source=fs.readFileSync(path.join(__dirname,'postal-format.js'),'utf8');html=html.replace('/*POSTALFORMAT*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
 if(html.includes('/*SEARCHURL*/')){const source=fs.readFileSync(path.join(__dirname,'search-url.js'),'utf8');html=html.replace('/*SEARCHURL*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
 if(html.includes('/*OPTIMIZER*/')){const source=fs.readFileSync(path.join(__dirname,'optimizer.js'),'utf8');html=html.replace('/*OPTIMIZER*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
 if(html.includes('/*BOM*/')){const source=fs.readFileSync(path.join(__dirname,'bom.js'),'utf8');html=html.replace('/*BOM*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
 if(html.includes('/*SOURCING*/')){const source=fs.readFileSync(path.join(__dirname,'sourcing.js'),'utf8');html=html.replace('/*SOURCING*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
 if(html.includes('/*PROVIDERS*/')){const source=fs.readFileSync(path.join(__dirname,'providers.js'),'utf8');html=html.replace('/*PROVIDERS*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
 if(html.includes('/*CIRCUIT*/')){const source=fs.readFileSync(path.join(__dirname,'circuit.js'),'utf8');html=html.replace('/*CIRCUIT*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
 if(html.includes('/*CHECKOUT*/'))html=html.replace('/*CHECKOUT*/',()=>fs.readFileSync(path.join(__dirname,'checkout-ui.js'),'utf8'))
 if(html.includes('/*QUOTE_REVIEW*/'))html=html.replace('/*QUOTE_REVIEW*/',()=>fs.readFileSync(path.join(__dirname,'quote-review.js'),'utf8'))
 if(html.includes('/*KIT*/')){const source=fs.readFileSync(path.join(__dirname,'kit.js'),'utf8');html=html.replace('/*KIT*/',()=>source.replace(/<\/script/gi,'<\\/script'))}
 return html
}
function createCrawler({file=path.join(__dirname,'progress.json'),render=true,reader,delay=1400,onStatus,browserLauncher=require('./browser.cjs').openManaged}={}){
 const db=initial(file)
 const trace=require('./reader-diagnostics.cjs').createTrace(db,file)
 const emptyMetrics=()=>({searchPages:0,requests:0,successes:0,failures:0,retries:0,verification:0,blocked:0,photos:0,offers:0,variantOffers:0,packOffers:0,startedAt:null,endedAt:null})
 const restored=db.blocked?.progress
 const state={state:db.blocked?'blocked':'idle',phase:'idle',total:restored?.total||0,done:restored?.done||0,failed:restored?.failed||0,current:null,error:db.blocked?errorMessages[db.blocked.code]:null,errorCode:db.blocked?.code||null,browserDiagnostic:null,attention:null,totalFinal:restored?.totalFinal??true,skipped:0,locale:{country:knownCountry(db.last?.country)||'BR',currency:'BRL',countryVerified:false,destinationVerified:false,manualConfirmed:false,currencyObserved:false,cep:'not_provided',postal:'not_provided'},metrics:{...emptyMetrics(),...db.metrics}}
 let catalogRevision=0,active=false,paused=false,cancelled=false,session,page,waiter=null,attentionSeq=0,counts={queries:{...(restored?.queries||{completed:0,total:0})},products:{...(restored?.products||{completed:0,total:0})}}
 function notify(){onStatus?.(status())}
 function status(){const completed=state.done+state.failed;return {...state,catalogRevision,completed,progress:{completed,total:state.total,totalFinal:state.totalFinal,remaining:Math.max(0,state.total-completed),queries:{...counts.queries},products:{...counts.products}},recentFailures:Object.values(db.failures).slice(-20).map(({code,reason,date,task})=>({code:code||'network',reason,date,task:{group:task?.group,query:task?.q||null,id:task?.id||null}})),attention:state.attention?{...state.attention}:null,locale:{...state.locale},metrics:{...state.metrics}}}
 function metric(k,n=1){state.metrics[k]+=n;db.metrics={...state.metrics}}
 function localeResult(outcome,manualAction=null,diagnostic=null){if(['pending','applied','not_applied','not_provided'].includes(outcome)){state.locale.cep=outcome;state.locale.postal=outcome;state.locale.manualAction=manualAction;if(diagnostic)state.locale.diagnostic=diagnostic;notify()}}

 function set(v){Object.assign(state,v);notify()}
 function save({checkpointOnly=false}={}){
  trace.checkpoint(state.state,counts.products.total)
  try{
   atomic(file,JSON.stringify(db))
   catalogRevision++
   if(render&&!checkpointOnly)atomic(path.join(__dirname,'../Dashboard.html'),renderDashboard(catalog()))
  }catch(e){
   if(!e?.code)throw e
   trace.writeFailed(e.code)
   throw Object.assign(Error(errorMessages.storage),{code:'storage'})
  }
 }
 const catalog=()=>catalogFrom(db)
 function release(){waiter?.();waiter=null}
 function pause(){
  if(!active||cancelled||['verification','blocked'].includes(state.state))return false
  paused=true;set({state:'paused'});return true
 }
 function resume(){
  if(!active||cancelled||state.state==='blocked')return false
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
  const unique=new Map()
  for(const task of [...selected.flatMap(c=>[{group:c.group,q:c.pt},{group:c.group,q:c.en}]),...custom]){
   const key=searchUrl(task.q)+'|'+(parseTarget(task.q).signature||'')
   if(!unique.has(key))unique.set(key,task)
  }
  return [...unique.values()]
 }
 function taskKey(t){return t.id?'product:'+t.id+(t.target?.signature?'|'+t.target.signature:''):'query:'+t.q}
 function fail(t,e){
  const code=failureCode(e),reason=errorMessages[code]
  const previous=db.failures[taskKey(t)]
  db.failures[taskKey(t)]={task:t,reason,code,date:new Date().toISOString(),attempts:(previous?.attempts||0)+1}
  save()
 }
 async function getReader(){
  if(reader)return reader
  const {chromeError}=require('./browser.cjs')
  try{
   session=await browserLauncher({onDiagnostic:diagnostic=>set({browserDiagnostic:diagnostic})})
   const ctx=session.context
   if(!ctx)throw chromeError('chrome_context')
   try{page=await managedPage(ctx)}catch{throw chromeError('chrome_page')}
   // Keep observing the gap between tasks as well as active page reads.
   const monitor=target=>target.on?.('response',response=>observeResponse(target,response))
   monitor(page)
   let verificationTask=null
   return async (t,context)=>{
    if(!session.isConnected())throw chromeError('chrome_disconnected')
    if(page.isClosed())try{page=await ctx.newPage();monitor(page)}catch{throw chromeError('chrome_page')}
    try{const value=await read(page,t,{...context,resumeVerification:verificationTask===taskKey(t)});verificationTask=null;return value}
    catch(e){verificationTask=e.message==='VERIFICAR'?taskKey(t):null;if(!session.isConnected())throw chromeError('chrome_disconnected');throw e}
   }
  }catch(e){
   const code=failureCode(e)
   if(require('./browser.cjs').isChromeCode(code)){const prior=state.browserDiagnostic||{transport:'none',attempts:[]};set({browserDiagnostic:{...prior,stage:'failed',code}})}
   throw e
  }
 }
 async function start(options={}){
  if(active)throw Error('Uma pesquisa já está em andamento.')
  if(db.blocked&&options.confirmAccessRestored!==true)throw Object.assign(Error('BLOQUEADO'),{code:db.blocked.code})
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
  // The last request might cover entirely different products. Inspect the
  // country of each observation rather than assuming a global cache scope.
  function pending(t){
   if(t.id){
    const detail=db.details[t.id]
    if(detail?.collectorRevision!==COLLECTOR_REVISION||detail.country!==requestedCountry)return true
    return !!t.target?.signature&&!detail.targetResults?.some(x=>x.signature===t.target.signature)
   }
   const cards=db.search[t.q]
   return db.searchStatus[t.q]?.complete!==true||!Array.isArray(cards)||!cards.length||cards.some(x=>x.country!==requestedCountry)
  }
  const finished=new Set(resuming&&refresh&&!changedCountry?(db.last?.done||[]):[])
  const needs=t=>options.retry===true||(refresh?!finished.has(taskKey(t)):pending(t))
  active=true;paused=false;cancelled=false
  let stopped=false,emptyGrids=0,unreadableRun=false
  if(db.blocked)db.blocked=null
  if(!options.retry&&(!resuming||changedCountry))db.last={groups:options.groups||null,term:clean(options.term,100)||null,ids:options.ids?.map(String)||null,terms:options.terms?.map(x=>clean(x,100))||null,refresh,country:requestedCountry,done:[]}
  const queriesToRead=queries.filter(needs)
  details=details.filter(needs)
  const startedAt=new Date().toISOString()
  counts={queries:{completed:0,total:queriesToRead.length},products:{completed:0,total:details.length}}
  trace.start(queriesToRead.length,details.length)
  set({state:'running',grid:null,phase:'search',totalFinal:queries.length===0,attention:null,errorCode:null,browserDiagnostic:null,total:queriesToRead.length+details.length,done:0,failed:0,skipped:queries.length-queriesToRead.length,current:null,error:null,locale:{country:requestedCountry,currency:'BRL',countryVerified:false,destinationVerified:false,manualConfirmed:false,currencyObserved:false,cep:postalCode?'pending':'not_provided',postal:postalCode?'pending':'not_provided'},metrics:{...emptyMetrics(),startedAt}})
  db.metrics={...state.metrics}
  const observedImages=new Set(),navigationCheckpoints=new Set(),failedQueries=new Set()
  const evidenceRun=(t,entry)=>{
   const onLocale=(value,manualAction,diagnostic)=>{
    localeAttempted=true
    state.locale.destinationVerified=state.locale.countryVerified&&state.locale.currencyObserved&&(!postalCode||value==='applied')
    // A read-only summary on resume must not erase the attempted panel steps.
    const previous=state.locale.diagnostic
    if(previous&&diagnostic?.strategy==='visible-summary'){
     diagnostic={...previous,verified:diagnostic.verified,
      ...(diagnostic.savedPanelVerified?{savedPanelVerified:true}:{}),
      ...(diagnostic.lateSummaryVerified?{lateSummaryVerified:true}:{})}
    }
    localeResult(value,manualAction,diagnostic)
   }
   const onMarket=value=>{
    if(typeof value?.countryVerified==='boolean')state.locale.countryVerified=value.countryVerified
    if(typeof value?.destinationVerified==='boolean')state.locale.destinationVerified=value.destinationVerified
    if(!state.locale.destinationVerified&&state.locale.diagnostic?.verified)state.locale.diagnostic={...state.locale.diagnostic,verified:false}
    if(value?.manualConfirmed)state.locale.manualConfirmed=true
    if(value?.postalConflict)localeResult('not_applied')
    if(value?.countryObserved&&value.countryObserved!==requestedCountry){
     state.locale.countryVerified=state.locale.destinationVerified=false
     if(postalCode)localeResult('not_applied')
    }
    if(typeof value?.currencyObserved==='boolean')state.locale.currencyObserved=value.currencyObserved
   }
   const onSearchPage=(list,pageNo)=>{if(!t.q)return;db.search[t.q]=list;db.searchStatus[t.q]={complete:false,pages:pageNo,country:requestedCountry};metric('searchPages');save({checkpointOnly:true});set({current:{...state.current,searchPage:pageNo,searchPagesMax:PAGE_LIMIT,searchListings:list.length}})}
   const onSearchNavigate=(pageNo,canonical)=>{
    const snapshot=db.searchStatus[t.q]
    if(canonical&&snapshot?.pages===pageNo-1){navigationCheckpoints.add(t.q);snapshot.nextPage=pageNo;save({checkpointOnly:true})}
    metric('requests');set({current:{...state.current,searchPage:pageNo,searchPagesMax:PAGE_LIMIT}})
   }
   let checkpoint
   if(t.q&&(navigationCheckpoints.has(t.q)||!changedCountry&&(resuming||options.retry||!refresh))){
    const snapshot=db.searchStatus[t.q],cards=db.search[t.q]
    if(snapshot?.complete===false&&[2,3].includes(snapshot.nextPage)&&snapshot.pages===snapshot.nextPage-1&&
       snapshot.country===requestedCountry&&Array.isArray(cards)&&cards.length&&cards.every(x=>idRE.test(x?.id)&&[1,2].includes(x.searchPage)&&x.searchPage<=snapshot.pages)){
     checkpoint={nextPage:snapshot.nextPage,cards}
    }
   }
   const onGrid=(sample,pageNo)=>{state.grid=entry.sample(sample,pageNo)}
   return {cep,country:requestedCountry,postalCode,checkpoint,localeAttempted,onLocale,onMarket,onGrid,onNavigation:entry.navigation,onSearchPage,onSearchNavigate,continueSearch:gate,priorLocale:{...state.locale,countryObserved:state.locale.countryVerified?requestedCountry:null}}
  }
  const countObservation=(images,offers)=>{
   const fresh=(images||[]).filter(x=>!observedImages.has(x));for(const x of fresh)observedImages.add(x);metric('photos',fresh.length)
   const counted=(offers||[]).filter(v=>v.priceCents!==null)
   metric('offers',counted.length);metric('variantOffers',counted.filter(v=>v.priceEvidence==='variant').length);metric('packOffers',counted.filter(v=>v.packPriceCents!=null).length)
   if(counted.length){state.locale.currencyObserved=true}
  }
  const remember=(id,offer)=>appendHistory(db.history,id,offer)
  try{
   const run=queriesToRead.length||details.length||(!options.retry&&productTasks(db,queries).some(needs))?await getReader():null
   async function batch(tasks,phase){
    set({phase})
    const counter=counts[phase==='search'?'queries':'products'];
    function stopAtBlock(t,e,inFlight){
     const code=failureCode(e)
     if(inFlight)counter.completed++
     const failed=state.failed+Number(inFlight)
     db.blocked=sanitizeBlocked({code,date:new Date().toISOString(),progress:{done:state.done,failed,total:state.total,totalFinal:state.totalFinal,queries:{...counts.queries},products:{...counts.products}}})
     metric('blocked');stopped=true
     if(inFlight){metric('failures');fail(t,e)}
     else save()
     set({state:'blocked',failed,error:errorMessages[code],errorCode:code})
    }
    async function waitBetweenReads(t,inFlight){
     const until=Date.now()+delay
     // The managed page remains visible. Monitor its warning during the
     // existing inter-task delay, not through additional navigation.
     while(!cancelled&&!stopped&&Date.now()<until){
      await sleep(Math.min(300,Math.max(1,until-Date.now())))
      if(page&&!page.isClosed()&&safeDestination(page.url())){
       try{await storeGuard(page,{previous:true})}
       catch(e){
        if(e.message==='BLOQUEADO'||e.message==='Destino externo'){stopAtBlock(t,e,inFlight);return}
        // The pre-navigation guard will request manual verification.
        if(e.message==='VERIFICAR')return
       }
      }
     }
    }
    for(const t of tasks){
     if(stopped||!await gate())break
     set({current:{group:t.group,query:t.q||null,id:t.id||null}})
     const entry=trace.begin(!!t.id,counter.completed+1)
     let attempts=0
     while(!stopped&&await gate()){
      try{
       metric('requests')
       entry.attempt()
       const value=await run(t,evidenceRun(t,entry))
       if(t.id){
        if(!value?.name)throw Error('Sem dados legíveis')
        const detail=tidyDetails({...value,collectorRevision:COLLECTOR_REVISION,country:requestedCountry,countryVerified:state.locale.destinationVerified})
        const previous=db.details[t.id],freshOffers=detail.offers
        if(t.target?.signature){
         const evidence=detail.targetEvidence||{signature:t.target.signature,term:t.target.term,status:'unresolved',selectedVariant:null}
         detail.targetResults=[...(previous?.collectorRevision===COLLECTOR_REVISION?previous.targetResults||[]:[]).filter(x=>x.signature!==t.target.signature),evidence].slice(-50)
         detail.offers=detail.offers.map(o=>({...o,targetEvidence:evidence}))
        }
        if(previous?.offers)detail.offers=[...previous.offers.map(o=>previous.collectorRevision===COLLECTOR_REVISION?o:{...o,priceEvidence:'display',packPriceCents:null,unitPriceCents:null}).filter(o=>!detail.offers.some(n=>n.variantKey===o.variantKey&&n.country===o.country&&n.targetEvidence?.signature===o.targetEvidence?.signature)),...detail.offers].slice(-20)
        db.details[t.id]=detail
        // Only count evidence observed during this read, never merged cache entries.
        const verified=freshOffers.filter(o=>o.countryVerified&&!o.deliveryConflict)
        entry.finish('saved',{offers:freshOffers.filter(o=>o.priceCents!=null).length,
         packOffers:freshOffers.filter(o=>o.packPriceCents!=null).length,
         variantOffers:freshOffers.filter(o=>o.priceEvidence==='variant').length,
         verifiedOffers:verified.length,shippingOffers:verified.filter(o=>o.shippingCents!=null).length,
         taxOffers:verified.filter(o=>o.taxCents!=null).length,deliveredOffers:verified.filter(o=>o.totalCents!=null).length,
         unresolvedTargets:Number(!!t.target?.signature&&!['matched','already_selected','fixed_listing'].includes(detail.targetEvidence?.status))})
        countObservation(detail.images,freshOffers)
        for(const offer of freshOffers)remember(t.id,offer)
       }else{
        if(!Array.isArray(value)||!value.length)throw Error('Sem dados legíveis')
        const listing=value.filter(x=>idRE.test(String(x.id))).map(x=>tidyProduct({...x,country:requestedCountry,countryVerified:state.locale.destinationVerified},t.group))
        if(!listing.length)throw Error('Sem dados legíveis')
        db.search[t.q]=listing
        db.searchStatus[t.q]={complete:true,country:requestedCountry,pages:Math.max(...listing.map(x=>x.searchPage))}
        const target=parseTarget(t.q)
        entry.finish('saved',{listings:listing.length,pricedListings:listing.filter(x=>x.priceCents!=null).length,
         relevant:listing.filter(x=>relevantTitle(target,x.title)).length,selected:productTasks(db,[t]).length})
        for(const x of listing){
         const offers=x.priceCents===null?[]:[normalizeOffer({price:x.price,country:x.country,countryVerified:x.countryVerified},{date:x.date})]
         countObservation(x.images,offers)
         for(const offer of offers)remember(x.id,offer)
        }
       }
       if(!options.retry&&db.last){finished.add(taskKey(t));db.last.done=[...finished].slice(-1500)}
       delete db.failures[taskKey(t)];metric('successes');counter.completed++;save();set({done:state.done+1});break
      }catch(e){
       entry.finish(cancelled?'cancelled':failureCode(e))
       if(e.code==='storage')throw e
       if(e.message==='BLOQUEADO'||e.message==='Destino externo'||connectionBlocked(e)){
        stopAtBlock(t,e,true);break
       }
       if(e.message==='VERIFICAR'&&!cancelled){
        metric('verification');paused=true;const kind=failureCode(e),message=errorMessages[kind];set({state:'verification',error:message,errorCode:kind,attention:{id:startedAt+'-'+(++attentionSeq),kind,message,action:'resume',since:new Date().toISOString()}})
        await page?.bringToFront().catch(()=>{})
        continue
       }
       if(cancelled)break
       if(require('./browser.cjs').isChromeCode(e?.code)){const prior=state.browserDiagnostic||{transport:'none',attempts:[]};set({browserDiagnostic:{...prior,stage:'failed',code:e.code}});throw e}
       if(t.q&&e.emptyGrid===true){
        // Repeating an unreadable DOM is not a reliable way to recover.
        failedQueries.add(t.q);metric('failures');fail(t,e);counter.completed++
        set({failed:state.failed+1,errorCode:'unreadable'})
        if(++emptyGrids>=2&&!state.metrics.searchPages&&!state.metrics.successes){unreadableRun=true;return}
        break
       }
       if(e.code==='not_found'||++attempts>=2){if(t.q)failedQueries.add(t.q);metric('failures');fail(t,e);counter.completed++;set({failed:state.failed+1,errorCode:failureCode(e)});break}
       if(delay)await waitBetweenReads(t,true)
       if(!cancelled&&!stopped)metric('retries')
      }
     }
     if(!cancelled&&!stopped&&delay)await waitBetweenReads(t,false)
    }
   }
   await batch(queriesToRead,'search')
   if(!cancelled&&!stopped&&!unreadableRun){
    const candidates=productTasks(db,queries.filter(t=>!failedQueries.has(t.q))).filter(options.retry?pending:needs)
    const more=[...new Map([...details,...candidates].map(t=>[taskKey(t),t])).values()]
    counts.products.total=more.length;set({total:state.total-details.length+more.length,totalFinal:true})
    await batch(more,'products')
   }
   if(postalCode&&state.locale.cep==='pending')localeResult('not_applied')
   if(emptyGrids&&!state.metrics.successes&&state.errorCode==='unreadable')unreadableRun=true
   set({state:stopped?'blocked':cancelled?'cancelled':unreadableRun?'error':'complete',phase:'idle',current:null,attention:null})
  }catch(e){if(postalCode&&state.locale.cep==='pending')localeResult('not_applied');set({state:'error',phase:'idle',current:null,error:errorMessages[failureCode(e)],errorCode:failureCode(e),attention:null});throw e}
  finally{
   active=false;await session?.close?.().catch(()=>{});session=page=null
   state.metrics.endedAt=new Date().toISOString();db.metrics={...state.metrics}
   try{if(state.errorCode!=='storage')save()}
   catch(e){
    if(e.code==='storage'&&state.state!=='blocked')set({state:'error',errorCode:'storage',error:errorMessages.storage})
    throw e
   }finally{notify()}
  }
  return status()
 }
 function recordVariant(id,record){
  if(!idRE.test(String(id))||!record||!clean(record.name,120)||!Number.isSafeInteger(record.cents)||record.cents<=0||record.cents>MAX_CENTS||!Number.isSafeInteger(record.quantity)||record.quantity<1||record.quantity>100000)throw Error('Confira anúncio, variante, quantidade e preço.')
  for(const key of ['shippingCents','taxCents','totalCents'])if(record[key]!==null&&record[key]!==undefined&&(!Number.isSafeInteger(record[key])||record[key]<(key==='totalCents'?1:0)||record[key]>MAX_CENTS))throw Error('Confira o frete e o total entregue.')
  if(record.discountCents!=null&&(!Number.isSafeInteger(record.discountCents)||record.discountCents<0||record.discountCents>record.cents)||record.discountApplied!=null&&typeof record.discountApplied!=='boolean'||record.discountApplied===true&&record.discountCents==null)throw Error('Confira o desconto aplicado.')
  const delivery=reconcileDelivered({...record,priceCents:record.cents,priceBasis:'lot',priceEvidence:'manual'})
  if(delivery.deliveryConflict)throw Error('Total entregue menor que o subtotal e os encargos conhecidos; confira os valores.')
  const variant={name:clean(record.name,120),cents:record.cents,quantity:record.quantity,seller:clean(record.seller,100)||null,shippingCents:record.shippingCents??null,taxCents:record.taxCents??null,discountCents:record.discountCents??null,discountApplied:record.discountApplied===true,totalCents:delivery.totalCents,date:new Date().toISOString(),source:'conferência manual',country:knownCountry(record.country),countryVerified:record.countryVerified===true&&!!knownCountry(record.country)}
  const list=db.variants[id]||[]
  db.variants[id]=[...list.filter(x=>x.name!==variant.name||x.quantity!==variant.quantity||(x.country??null)!==variant.country),variant].slice(-50)
  appendHistory(db.history,id,normalizeOffer(variant,{manual:true,date:variant.date}));save();return variant
 }
 return {db,start,status,diagnostics:trace.report,pause,resume,cancel,catalog,save,recordVariant,getFailures:()=>Object.values(db.failures).map(x=>({...x})),getMetrics:()=>({...state.metrics})}
}
const singleton=createCrawler()
const {db,catalog,save}=singleton
function products(){const q=categories.flatMap(c=>[{group:c.group,q:c.pt},{group:c.group,q:c.en}]);return productTasks(db,q)}
async function run(){
 if(process.argv.includes('--offline')){save();return}
 const i=Math.max(process.argv.indexOf('--term'),process.argv.indexOf('--termo')), options=i>=0?{term:process.argv[i+1]}:process.argv.includes('--synth')?{groups:categories.slice(0,13).map(c=>c.group)}:process.argv.includes('--audio')?{groups:categories.slice(26,40).map(c=>c.group)}:process.argv.includes('--retry')?{retry:true}:{}
 const rl=require('node:readline').createInterface({input:process.stdin,output:process.stdout})
 let prior
 const timer=setInterval(()=>{const s=singleton.status();const key=JSON.stringify(s);if(prior!==key){prior=key;console.log(s.state,s.phase,s.done+'/'+s.total,'failed:',s.failed,s.current?.query||s.current?.id||'',s.error?terminalMessage(s.errorCode):'');if(s.state==='verification')console.log('Complete verification in Chrome. Enter resumes; S cancels.')}},600)
 rl.on('line',line=>{const a=line.trim().toLowerCase();if(a==='s')singleton.cancel();else if(a==='p')singleton.pause();else singleton.resume()})
 try{await singleton.start(options)}
 finally{clearInterval(timer);rl.close()}
}
if(require.main===module)run().catch(e=>{console.error(terminalMessage(failureCode(e)));process.exitCode=1})
module.exports={renderDashboard,terminalMessage,failureCode,mergeMarketEvidence,managedPage,createCrawler,categories,parsePrice,safeImage,db,read,products,save,catalog,productSnapshot,searchCardSnapshot,nextControl}
