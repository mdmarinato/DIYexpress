'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {createCrawler,read}=require('./crawler.cjs')
const chrome=process.env.CHROME_PATH
function tempFile(t){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'diy-recovery-'))
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}))
 return path.join(folder,'progress.json')
}
async function fixture(t){
 const browser=await require('playwright-core').chromium.launch({executablePath:chrome})
 t.after(()=>browser.close())
 return browser.newPage()
}
const html=body=>({contentType:'text/html; charset=utf-8',body})
const result='<h1>10k axial resistor</h1><div class="price--current">R$ 5,00</div>'
test('localized robot checks, delayed network warnings and soft 404s take precedence over listing content',{skip:!chrome},async t=>{
 for(const [markup,code] of [
  ['<h1>404 - Página não encontrada</h1>','not_found'],
  ['<p>Confirme que você não é um robô</p>','captcha'],
  ['<p>Verifica que eres humano</p>','captcha'],
  ['<p>Verify you are not a robot</p>','captcha'],
  ['<script>setTimeout(()=>document.body.insertAdjacentHTML("beforeend","<p>Hemos detectado tráfico inusual en tu red.</p>"),650)</script>','unusual_traffic']
 ]){
  const page=await fixture(t)
  await page.route('**/*',r=>r.fulfill(html(result+markup)))
  await assert.rejects(read(page,{id:'12345678'}),e=>e.code===code)
  await page.close()
 }
})
test('a store 429 on an asynchronous resource aborts the queue without opening the next product',{skip:!chrome},async t=>{
 const page=await fixture(t),visited=[]
 await page.route('**/*',r=>{
  if(!r.request().isNavigationRequest())return r.fulfill({status:429})
  visited.push(r.request().url())
  return r.fulfill(html(result+'<script>setTimeout(()=>fetch("/delayed"),500)</script>'))
 })
 const c=createCrawler({file:tempFile(t),render:false,delay:0,reader:t=>read(page,t)})
 const state=await c.start({ids:['12345678','12345679']})
 assert.equal(state.state,'blocked')
 assert.equal(state.errorCode,'rate_limited')
 assert.equal(state.metrics.retries,0)
 assert.equal(visited.length,1)
})
test('resume after a page-two denial uses the observed visible next link once, retaining prior cards and omitting CEP',{skip:!chrome},async t=>{
 const file=tempFile(t),pages=[],seen=[],term='10k resistor axial'
 let permitted=false
 async function instance(){
  const page=await fixture(t)
  await page.route('**/*',r=>{
   if(!r.request().isNavigationRequest())return r.abort()
   const n=Number(new URL(r.request().url()).searchParams.get('page')||1)
   pages.push(n)
   if(n===2&&!permitted)return r.fulfill({status:429,body:'Please wait.'})
   return r.fulfill(html('<a href="/item/8765432'+n+'.html">10k axial resistor</a>'+(n===1?'<a rel="next" href="?page=2">Next</a>':'')))
  })
  return createCrawler({file,render:false,delay:0,reader:(task,ctx)=>{
   if(task.id){seen.push(task.id);return {name:'10k axial resistor'}}
   return read(page,task,{...ctx,country:null,cep:null,postalCode:null})
  }})
 }
 const before=await instance()
 const blocked=await before.start({term,postalCode:'12345678'})
 assert.equal(blocked.state,'blocked')
 assert.deepEqual(pages,[1,2])
 assert.deepEqual(seen,[])
 assert.doesNotMatch(fs.readFileSync(file,'utf8'),/12345-?678|https?:\/\//)
 const after=await instance()
 await assert.rejects(after.start({resume:true}),/BLOQUEADO/)
 permitted=true
 const resumed=await after.start({resume:true,confirmAccessRestored:true,postalCode:'12345678'})
 assert.equal(resumed.state,'complete')
 assert.deepEqual(pages,[1,2,2])
 assert.deepEqual(seen,['87654321','87654322'])
})
test('identical search routes and identical SKU targets deduplicate, while a changed country refreshes the cache',async t=>{
 const file=tempFile(t),calls=[]
 const c=createCrawler({file,delay:0,render:false,reader:async(t,ctx)=>{
  calls.push(ctx.country)
  return t.id?{name:'10k resistor'}:[{id:'87654321',title:'10k resistor'}]
 }})
 const terms=['10k resistor 1/4W','10k resistor 0.25W']
 await c.start({terms,country:'BR'})
 assert.deepEqual(calls,['BR','BR'])
 await c.start({terms,country:'BR'})
 assert.equal(calls.length,2)
 await c.start({terms,country:'ES'})
 assert.deepEqual(calls.slice(2),['ES','ES'])
})
test('an unsuccessful refresh cannot enqueue stale products or destroy earlier evidence',async t=>{
 const file=tempFile(t),seen=[]
 let missing=false
 const crawler=createCrawler({file,render:false,delay:0,reader:async task=>{
  seen.push(task.id||task.q)
  if(task.id)return {name:'10k resistor'}
  if(missing)throw Object.assign(Error('404'),{code:'not_found'})
  return [{id:'87654321',title:'10k resistor'}]
 }})
 await crawler.start({term:'10k resistor'})
 seen.length=0;missing=true
 const status=await crawler.start({term:'10k resistor',refresh:true})
 assert.deepEqual(seen,['10k resistor'])
 assert.equal(status.failed,1)
 assert.equal(status.metrics.retries,0)
 assert.equal(crawler.db.details['87654321'].name,'10k resistor')
})
test('a cache hit requires the same destination even when another search has already switched countries',async t=>{
 const file=tempFile(t),seen=[]
 const crawler=createCrawler({file,render:false,delay:0,reader:async(task,ctx)=>{
  seen.push(ctx.country)
  return task.id?{name:'10k resistor'}:[{id:'87654321',title:'10k resistor'}]
 }})
 await crawler.start({country:'BR',term:'10k resistor'})
 await crawler.start({country:'ES',ids:['87654322']})
 seen.length=0
 await crawler.start({country:'ES',term:'10k resistor'})
 assert.deepEqual(seen,['ES','ES'])
})
