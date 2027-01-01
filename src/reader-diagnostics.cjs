'use strict'
// Persist counters and fixed classifications only. Never record HTML, URLs,
// search terms, raw browser errors, location inputs or account identifiers.
const fs=require('node:fs')
const gridFields=['otherItemPaths','excluded','ambiguous','clickable','lazyImages','viewportWidth','viewportHeight','pageHeight','links','itemLinks','visibleLinks','visibleCards','readableCards','withPhoto','withPrice','nonItemLinks','hiddenLinks','noTitle','duplicateLinks','attributeCards','visibleHeadings','visibleImages','visiblePrices','frames','scrolls']
const counts=(data,keys)=>Object.fromEntries(keys.filter(k=>Number.isSafeInteger(data?.[k])&&data[k]>=0&&data[k]<=1000000).map(k=>[k,data[k]]))
const grid=data=>counts(data,gridFields)
const allowed=(v,values)=>values.includes(v)?v:null
const routes=['results','product','verification','login','home','other']
const outcomes=['reading','saved','unreadable','not_found','network','connection_blocked','external','timeout','blocked','unusual_traffic','rate_limited','captcha','login','destination','verification','cancelled','chrome','storage']
const fields=['index','attempts','elapsedMs','navigations','http','page','samples','listings','pricedListings','relevant','selected','offers','packOffers','variantOffers','verifiedOffers','shippingOffers','taxOffers','deliveredOffers','unresolvedTargets','captcha','login','destination','verification']
function cleanRow(row){
 return {...counts(row,fields),route:allowed(row?.route,routes),outcome:allowed(row?.outcome,outcomes),grid:grid(row?.grid)}
}
function sanitized(trace){
 if(!trace||trace.schema!=='reader-v1')return null
 const rows=(name,max)=>Array.isArray(trace[name])?trace[name].slice(0,max).map(cleanRow):[]
 return {schema:'reader-v1',...counts(trace,['queriesQueued','productsQueued','writes','truncated','elapsedMs']),
  state:allowed(trace.state,['running','verification','cancelled','error','blocked','complete']),
  queries:rows('queries',100),products:rows('products',120)}
}
function storageCounts(db){
 return {searches:Object.keys(db.search||{}).length,listings:Object.values(db.search||{}).reduce((n,v)=>n+(Array.isArray(v)?v.length:0),0),
  products:Object.keys(db.details||{}).length,failures:Object.keys(db.failures||{}).length}
}
function createTrace(db,file){
 let trace=sanitized(db.reader),started,writeError=null
 function start(queries,products){
  started=Date.now();writeError=null
  trace={schema:'reader-v1',state:'running',queriesQueued:queries,productsQueued:products,writes:0,truncated:0,queries:[],products:[]}
 }
 function begin(product,index){
  const list=product?trace.products:trace.queries
  const row={index,attempts:0,navigations:0,samples:0,outcome:'reading',grid:{}},since=Date.now()
  if(list.length<(product?120:100))list.push(row)
  else trace.truncated++
  return {
   attempt(){row.attempts++;row.outcome='reading'},
   navigation(url,status){
    const path=new URL(url).pathname
    row.route=/captcha|punish/i.test(path)?'verification':/login|signin/i.test(path)?'login':
     /^\/(item|i)\//.test(path)?'product':/^\/w\/|\/wholesale|\/search/i.test(path)?'results':path==='/'?'home':'other'
    if(Number.isInteger(status)){row.http=status;row.navigations++}
   },
   sample(data,page){
    row.samples++;row.page=page
    const sample=grid(data)
    for(const [k,v] of Object.entries(sample))row.grid[k]=Math.max(row.grid[k]||0,v)
    return sample
   },
   finish(outcome,data={}){
    row.outcome=allowed(outcome,outcomes)
    if(['captcha','destination','login','verification'].includes(outcome))row[outcome]=(row[outcome]||0)+1
    Object.assign(row,counts(data,fields))
    row.elapsedMs=Math.min(1000000,Date.now()-since)
   }
  }
 }
 function checkpoint(state,products){
  if(!started)return
  trace.state=state;trace.productsQueued=products
  trace.elapsedMs=Math.min(1000000,Date.now()-started)
  trace.writes++
  db.reader=sanitized(trace)
 }
 function writeFailed(code){
  writeError=allowed(code,['EACCES','EPERM','ENOSPC','EISDIR','EROFS','EBUSY','ENOENT','EDQUOT'])||'other'
  if(started){trace.writes=Math.max(0,trace.writes-1);trace.state='error'}
 }
 function report(){
  const storage={memory:storageCounts(db),verified:false,writeError}
  try{
   const saved=JSON.parse(fs.readFileSync(file,'utf8'))
   storage.disk=storageCounts(saved)
   storage.verified=!writeError&&['search','details','failures','searchStatus','reader'].every(k=>JSON.stringify(db[k])===JSON.stringify(saved[k]))
  }catch{storage.unavailable=true}
  return {source:started?'session':trace?'previous':'none',trace:sanitized(trace),storage}
 }
 return {start,begin,checkpoint,report,writeFailed}
}
module.exports={createTrace}
