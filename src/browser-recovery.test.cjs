'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {openManaged,chromeError}=require('./browser.cjs')
const {createCrawler,managedPage,terminalMessage}=require('./crawler.cjs')
const chrome=process.env.CHROME_PATH
// A routed HTTPS document exercises real navigation even on installations
// where administrative policy disables top-level data URLs.
async function startupDocument(page,title){
 const url='https://startup.invalid/fixture'
 await page.route('**/*',route=>route.request().url()===url?
  route.fulfill({contentType:'text/html',body:'<h1>'+title+'</h1>'}):route.abort())
 await page.goto(url)
 assert.equal(page.url(),url)
 assert.equal(await page.textContent('h1'),title)
}
test('managed browser uses a private persistent pipe and navigates the first existing blank page',{skip:!chrome},async()=>{
 const s=await openManaged({executable:chrome,headless:true})
 try{
  assert.equal(s.transport,'pipe');assert.equal(s.isConnected(),true);assert(fs.existsSync(s.profile));assert.equal(s.context.pages().length,1)
  const page=await managedPage(s.context);assert.equal(page.url(),'about:blank');assert.equal(s.context.pages().length,1)
  await startupDocument(page,'DIYexpress startup fixture')
 }finally{await s.close()}
 assert.equal(s.isConnected(),false);assert(!fs.existsSync(s.profile))
})
test('startup failover uses a fresh managed CDP profile and exposes only classified error codes',{skip:!chrome},async()=>{
 const events=[],privatePath='C:\\Users\\PRIVATE\\AppData\\Chrome'
 const real=require('playwright-core').chromium
 const engine={launchPersistentContext:async()=>{throw Error('Launch failed: '+privatePath+' token=secret')},connectOverCDP:(...a)=>real.connectOverCDP(...a)}
 const s=await openManaged({executable:chrome,headless:true,onDiagnostic:d=>events.push(d)},{chromium:engine})
 try{assert.equal(s.transport,'cdp');assert.equal(s.isConnected(),true);assert.equal((await managedPage(s.context)).url(),'about:blank');assert(events.some(e=>e.attempts?.some(a=>a.code==='chrome_pipe_failed')));assert(!JSON.stringify(events).includes('PRIVATE'));assert(!JSON.stringify(events).includes('secret'))}finally{await s.close()}
 assert(!fs.existsSync(s.profile))
})
test('managed crawler reports explicit startup stages before its first query, not generic network failure',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'diy-startup-test-')),file=path.join(dir,'progress.json')
 const c=createCrawler({file,render:false,delay:0,browserLauncher:async({onDiagnostic})=>{
  onDiagnostic({transport:'pipe',stage:'starting',attempts:[]})
  throw chromeError('chrome_devtools_port')
 }})
 try{
  await assert.rejects(c.start({term:'resistor'}),e=>e.code==='chrome_devtools_port')
  const s=c.status();assert.equal(s.state,'error');assert.equal(s.done,0);assert.equal(s.errorCode,'chrome_devtools_port');assert.match(s.error,/DevTools/);assert.match(terminalMessage(s.errorCode),/DevTools/);assert.equal(s.browserDiagnostic.code,'chrome_devtools_port');assert(!JSON.stringify(s).includes('PRIVATE'))
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('explicit Chrome policy denial does not try a second browser transport',{skip:!chrome},async()=>{
 const events=[]
 const engine={launchPersistentContext:async()=>{throw Error('Remote debugging disabled by administrator policy')},connectOverCDP:()=>{throw Error('must not run')}}
 await assert.rejects(openManaged({executable:chrome,headless:true,onDiagnostic:x=>events.push(x)},{chromium:engine}),e=>e.code==='chrome_policy_denied')
 assert(events.every(x=>x.transport==='pipe'))
})
test('managed production crawler executes its initial query and item read in real Chromium against a controlled page',{skip:!chrome},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'diy-production-start-')),calls=[],statuses=[]
 const header='<button class="ship-to--menuItem">Brasil BRL</button>'
 const c=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,onStatus:s=>statuses.push(s.browserDiagnostic),browserLauncher:async({onDiagnostic})=>{
  const s=await openManaged({executable:chrome,headless:true,onDiagnostic})
  await s.context.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(!r.request().isNavigationRequest()||!url.hostname.endsWith('aliexpress.com'))return r.abort()
   calls.push(url.pathname)
   const body=url.pathname.startsWith('/item/')?'<h1>10k metal film resistor 1% 1/4W axial</h1><div class="product-price-value">R$ 3,25</div>':'<a href="/item/12345678.html">10k metal film resistor 1% 1/4W axial</a>'
   return r.fulfill({contentType:'text/html; charset=utf-8',body:header+body})
  })
  return s
 }})
 try{
  const final=await c.start({term:'10k ohm metal film resistor axial 1/4W'})
  assert.equal(final.state,'complete');assert.equal(final.done,2);assert.equal(final.failed,0)
  assert.equal(final.browserDiagnostic.transport,'pipe');assert.equal(final.browserDiagnostic.stage,'ready')
  assert.equal(calls.length,2);assert(calls[0].includes('wholesale'));assert.equal(calls[1],'/item/12345678.html')
  assert(c.catalog().some(x=>x.id==='12345678'&&x.priceCents===325));assert(statuses.some(x=>x?.stage==='starting'))
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

test('the audio Drone preset executes all 13 discovery terms through the actual managed browser on controlled pages',{skip:!chrome,timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'diy-drone-start-')),calls=[],idByRoute=new Map(),titleById=new Map()
 const {TERMS}=require('./agent.cjs'),O=require('./optimizer'),{searchUrl}=require('./search-url.js'),need=O.needFor(['Drone'],'serial',{}, {},'pcb')
 const terms=Object.keys(need).map(code=>TERMS[code]);assert.equal(terms.length,13)
 for(const [i,q] of terms.entries()){const route=new URL(searchUrl(q)).pathname,id=String(91000000+i);idByRoute.set(route,id);titleById.set(id,q)}
 const c=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,browserLauncher:async({onDiagnostic})=>{
  const s=await openManaged({executable:chrome,headless:true,onDiagnostic})
  await s.context.route('**/*',r=>{
   const u=new URL(r.request().url());if(!r.request().isNavigationRequest()||!u.hostname.endsWith('aliexpress.com'))return r.abort()
   const id=idByRoute.get(u.pathname),item=u.pathname.match(/^\/item\/(\d+)\.html$/)?.[1]
   if(!id&&!item)return r.fulfill({status:404,body:'Not found'})
   const content=id?'<article class="search-card-item--fixture"><a href="/item/'+id+'.html"><img alt="Image" width="32" height="32"></a><h3>'+titleById.get(id)+'</h3><span class="multi--price-sale">R$ 3,25</span></article>':'<h1>'+titleById.get(item)+'</h1><div class="product-price-value">R$ 3,25</div>'
   if(id)calls.push(id)
   return r.fulfill({contentType:'text/html; charset=utf-8',body:'<button class="ship-to--menuItem">Brasil BRL</button>'+content})
  })
  return s
 }})
 try{
  const result=await c.start({terms,country:'BR'})
  assert.equal(result.state,'complete');assert.equal(result.browserDiagnostic.transport,'pipe');assert.equal(result.progress.queries.completed,13);assert.equal(result.failed,0);assert.equal(new Set(calls).size,13)
  assert.equal(c.catalog().filter(x=>x.id.startsWith('910000')).length,13)
  const diagnostic=c.diagnostics()
  assert.equal(diagnostic.storage.verified,true)
  assert.equal(diagnostic.storage.disk.searches,13)
  assert.equal(diagnostic.trace.queries.length,13)
  assert.ok(diagnostic.trace.queries.every(q=>q.http===200&&q.route==='results'&&q.outcome==='saved'&&q.grid.readableCards===1&&q.pricedListings===1))
  const reopened=createCrawler({file:path.join(dir,'progress.json'),render:false})
  assert.equal(reopened.diagnostics().storage.verified,true)
  assert.equal(reopened.catalog().filter(x=>x.id.startsWith('910000')&&x.priceCents===325).length,13)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

test('Windows installed Google Chrome can establish the same private managed transport',{skip:process.platform!=='win32'||!process.env.DIYEXPRESS_SYSTEM_CHROME,timeout:90000},async()=>{
 const s=await openManaged({executable:process.env.DIYEXPRESS_SYSTEM_CHROME,headless:true})
 try{assert(s.isConnected());const p=await managedPage(s.context);await startupDocument(p,'Windows Chrome recovery')}finally{await s.close()}
})

test('visible marketplace Chrome keeps the Chromium sandbox enabled',async()=>{
 let launch
 const fake={launchPersistentContext:async(_profile,options)=>{launch=options;return {pages:()=>[],on:()=>{},close:async()=>{}}}}
 const s=await openManaged({executable:process.execPath,headless:false},{chromium:fake})
 try{assert.equal(launch.chromiumSandbox,true);assert(!launch.args.includes('--no-sandbox'))}finally{await s.close()}
})
