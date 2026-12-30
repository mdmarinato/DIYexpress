const test=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), cp=require('node:child_process')
function runnableChrome(){try{cp.execFileSync(process.env.CHROME_PATH||'/usr/bin/chromium',['--version'],{stdio:'ignore'});return true}catch{return false}}
const {createCrawler,categories,parsePrice,safeImage}=require('./ali.cjs')
const make=opts=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'Patch Hound-áudio-'))
 return [createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,...opts}),dir]
}
const result=t=>t.id?{name:'Produto',price:'R$ 3,25',date:'2026-12-30T00:00:00Z'}:[{id:'12345678',title:'Produto de áudio',group:t.group}]
test('48 categories and 93 historical product candidates',()=>{
 assert.equal(categories?.length,48)
 const [c]=make({})
 assert.equal(c.catalog().length,93)
})
test('price parser rejects uncertain prices and parses verified-format BRL amounts to cents',()=>{
 assert.equal(parsePrice('R$ 1.234,56'),123456)
 assert.equal(parsePrice('R$ 3,25'),325)
 assert.equal(parsePrice('R$ 3,25 - R$ 5,00'),null)
 assert.equal(parsePrice('US $ 2.00'),null)
 assert.equal(parsePrice('R$ 0,00'),null)
})
test('product images cannot embed arbitrary endpoints or tracking queries',()=>{
 assert.equal(safeImage('https://ae01.alicdn.com/kf/o123.jpg?foo=bar'),'https://ae01.alicdn.com/kf/o123.jpg')
 assert.equal(safeImage('https://alicdn.com.bad.com/a.jpg'),null)
 assert.equal(safeImage('https://evil.com/private.jpg'),null)
 assert.equal(safeImage('https://user:pass@ae01.alicdn.com/kf/o123.jpg'),null)
})
test('isolated query failure persists, other query succeeds, retry skips completed work',async()=>{
 let fail=true, attempts=[]
 const options={reader:async t=>{attempts.push(t.q||t.id); if(fail&&t.q===categories[0].pt)throw Error('network'); return result(t)}}
 const [c,dir]=make(options)
 await c.start({groups:['Oscilador']})
 assert.equal(c.status().state,'complete')
 assert.equal(c.status().failed,1)
 assert.equal(c.status().done,2)
 assert.equal(c.status().total,3)
 const next=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,...options})
 fail=false;attempts=[]
 await next.start({retry:true})
 assert.deepEqual(attempts,[categories[0].pt])
 assert.equal(next.status().failed,0)
})
test('manual verification pause does not spin or lose task',async()=>{
 let n=0
 const [c]=make({reader:async t=>{if(++n===1)throw Error('VERIFICAR');return result(t)}})
 const p=c.start({term:'chip'})
 await new Promise(r=>setTimeout(r,30))
 assert.equal(c.status().state,'verification')
 assert.equal(n,1)
 c.resume()
 await p
 assert.equal(c.status().state,'complete')
 assert.equal(n,3)
})
test('cancellation stops after active work and restart resumes unfinished tasks',async()=>{
 let release
 const [c,dir]=make({reader:t=>new Promise(r=>release=()=>r(result(t)))})
 const p=c.start({groups:['Oscilador']})
 await new Promise(r=>setTimeout(r,30))
 c.cancel();release()
 await p
 assert.equal(c.status().state,'cancelled')
 assert.equal(c.status().done,1)
 const [calls]=[[]]
 const next=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,reader:async t=>{calls.push(t.q||t.id);return result(t)}})
 await next.start({groups:['Oscilador']})
 assert.equal(calls.length,2)
})
test('managed browser reports a helpful missing-Chrome error',async()=>{
 await assert.rejects(require('./abrir.cjs')({managed:true,executable:'/not-real/chrome.exe'}),/Chrome não encontrado/)
})
test('variant confirmations persist by listing, option, quantity, and date',()=>{
 const [c,dir]=make({})
 const id=c.catalog()[0].id
 c.recordVariant(id,{name:'Kit 5 peças',quantity:5,cents:1200})
 c.recordVariant(id,{name:'Kit 10 peças',quantity:10,cents:2100})
 const next=createCrawler({file:path.join(dir,'progress.json'),render:false})
 const variants=next.catalog().find(x=>x.id===id).variants
 assert.deepEqual(variants.map(x=>[x.name,x.quantity,x.cents]),[['Kit 5 peças',5,1200],['Kit 10 peças',10,2100]])
 assert(variants.every(x=>x.date&&x.source==='conferência manual'))
})
test('managed Chrome owns random CDP endpoint and removes temporary profile on close',{skip:!runnableChrome()},async()=>{
 const s=await require('./abrir.cjs')({managed:true,executable:process.env.CHROME_PATH||'/usr/bin/chromium',headless:true})
 try{
  assert.match(s.endpoint,/^http:\/\/127\.0\.0\.1:\d+$/)
  assert.notEqual(s.endpoint,'http://127.0.0.1:9333')
  assert(fs.existsSync(s.profile))
  const data=await(await fetch(s.endpoint+'/json/version')).json()
  assert(data.webSocketDebuggerUrl)
 }finally{await s.close()}
 assert(!fs.existsSync(s.profile))
})
const fixture=({captcha=false,login=false,visibleOptional=false}={})=>{
 let url
 return {goto:async u=>{url=login?'https://login.aliexpress.com/login':u},url:()=>url,
  locator:s=>({count:async()=>s.includes('captcha')?Number(captcha):Number(visibleOptional)}),
  getByText:()=>({first:()=>({isVisible:async()=>false})}),
  evaluate:async()=>({name:'Componente de áudio',price:'R$ 3,25',image:'https://ae01.alicdn.com/kf/o123.jpg',options:['Kit 5']})}
}
test('CAPTCHA and actual login redirect halt without attempts to bypass',async()=>{
 const {read}=require('./ali.cjs')
 await assert.rejects(read(fixture({captcha:true}),{id:'12345678'}),/VERIFICAR/)
 await assert.rejects(read(fixture({login:true}),{id:'12345678'}),/VERIFICAR/)
})
test('optional login prompt does not prevent reading visible product data',async()=>{
 const {read}=require('./ali.cjs')
 const product=await read(fixture({visibleOptional:true}),{id:'12345678'})
 assert.equal(product.priceCents,325)
 assert.deepEqual(product.options,['Kit 5'])
 assert.equal(product.image,'https://ae01.alicdn.com/kf/o123.jpg')
})
test('resume option after cancellation restores previous scope without repeating completed queries',async()=>{
 let release
 const [c,dir]=make({reader:t=>new Promise(r=>release=()=>r(result(t)))})
 const promise=c.start({groups:['Oscilador']})
 await new Promise(r=>setTimeout(r,30));c.cancel();release();await promise
 const calls=[],next=createCrawler({file:path.join(dir,'progress.json'),render:false,delay:0,reader:async t=>{calls.push(t.q||t.id);return result(t)}})
 await next.start({resume:true})
 assert.deepEqual(calls,[categories[0].en,'12345678'])
})
test('an empty result remains a failed query and never invents zero-priced products',async()=>{
 const [c]=make({reader:async()=>[]})
 await c.start({term:'no results'})
 assert.equal(c.status().failed,1)
 assert.equal(c.catalog().length,93)
 assert(c.getFailures().some(x=>x.reason==='Sem dados legíveis'))
})
test('pause between active requests prevents a subsequent request until the user resumes',async()=>{
 let release,calls=0
 const [c]=make({reader:t=>{calls++;return calls===1?new Promise(r=>release=()=>r(result(t))):Promise.resolve(result(t))}})
 const p=c.start({groups:['Oscilador']})
 await new Promise(r=>setTimeout(r,30));c.pause();release();await new Promise(r=>setTimeout(r,30))
 assert.equal(c.status().state,'paused');assert.equal(calls,1)
 c.resume();await p;assert.equal(calls,3)
})
