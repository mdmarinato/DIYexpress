'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {createCrawler}=require('./crawler.cjs'),{makeServer}=require('./server.cjs')
test('legacy collector progress is loaded only when English state is missing and legacy stays unchanged',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'diy-migration-'))
 try{
  const old=path.join(dir,'progresso.json'),file=path.join(dir,'progress.json')
  const legacy=JSON.stringify({search:{'migration-test':[]},details:{},failures:{},variants:{},history:{}});fs.writeFileSync(old,legacy)
  const c=createCrawler({file,render:false,delay:0})
  assert.deepEqual(c.db.search['migration-test'],[]);c.save()
  assert.equal(fs.readFileSync(old,'utf8'),legacy)
  assert.ok(fs.existsSync(file));fs.writeFileSync(file,JSON.stringify({search:{'new-state':[]}}))
  const newer=createCrawler({file,render:false});assert.deepEqual(newer.db.search['new-state'],[]);assert.equal(newer.db.search['migration-test'],undefined)
  fs.writeFileSync(file,'bad JSON');assert.throws(()=>createCrawler({file,render:false}),/Unreadable local state/)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('legacy app state is read but never overwritten; new state takes precedence and neither file is served',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'diy-app-state-'));fs.mkdirSync(path.join(root,'src'));fs.writeFileSync(path.join(root,'Dashboard.html'),'test')
 const old=path.join(root,'src','estado-local.json'),file=path.join(root,'src','app-state.json')
 fs.writeFileSync(old,JSON.stringify({stock:{R10:2}}))
 const crawler=createCrawler({file:path.join(root,'src','progress.json'),render:false,delay:0})
 const app=makeServer({root,crawler});const url=await app.listen()
 try{
  let state=await (await fetch(url+'api/state')).json();assert.equal(state.data.stock.R10,2)
  const {token}=await (await fetch(url+'api/session')).json()
  const res=await fetch(url+'api/state',{method:'POST',headers:{origin:url.slice(0,-1),'x-diyexpress-session':token,'content-type':'application/json'},body:JSON.stringify({lots:[],stock:{R10:3},selected:[],country:'BR'})})
  assert.equal(res.status,200);assert.equal(JSON.parse(fs.readFileSync(old,'utf8')).stock.R10,2)
  assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).stock.R10,3)
  state=await (await fetch(url+'api/state')).json();assert.equal(state.data.stock.R10,3)
  for(const damaged of ['{invalid JSON','null','[]']){
   fs.writeFileSync(file,damaged)
   const read=await fetch(url+'api/state')
   assert.equal(read.status,409)
   assert(!JSON.stringify(await read.json()).includes(root))
   const save=await fetch(url+'api/state',{method:'POST',headers:{origin:url.slice(0,-1),'x-diyexpress-session':token,'content-type':'application/json'},body:JSON.stringify({lots:[],stock:{},selected:[],country:'BR'})})
   assert.equal(save.status,409)
   assert.equal(fs.readFileSync(file,'utf8'),damaged)
  }
  for(const name of ['estado-local.json','app-state.json','progress.json','progresso.json'])assert.equal((await fetch(url+'src/'+name)).status,404)
 }finally{app.close();fs.rmSync(root,{recursive:true,force:true})}
})
test('MCP cache applies size/type checks and reads the legacy progress only if English file is missing',()=>{
 const {cacheRows}=require('./agent.cjs'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'diy-mcp-cache-migration-'))
 try{
  const old=path.join(dir,'progresso.json'),file=path.join(dir,'progress.json'),id='9999999999'
  const legacy=JSON.stringify({details:{[id]:{name:'Synthetic resistor listing',country:'BR'}},search:{},failures:{},variants:{},history:{}})
  fs.writeFileSync(old,legacy);assert(cacheRows(file).some(x=>x.id===id));assert.equal(fs.readFileSync(old,'utf8'),legacy)
  fs.writeFileSync(file,JSON.stringify({details:{},search:{}}));assert(!cacheRows(file).some(x=>x.id===id))
  fs.writeFileSync(file,'invalid JSON');assert.throws(()=>cacheRows(file),/could not be read/)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
