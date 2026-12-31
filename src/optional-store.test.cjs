'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto')
const {layout,runtimeDir,toolsDir,reuseModel}=require('./optional-store.cjs')
const {installEngine}=require('./install-optional.cjs')
const {collectDiagnostics}=require('./optional-diagnostics.cjs')

function temporary(t){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'DIY tools á '))
 t.after(()=>fs.rmSync(base,{recursive:true,force:true}))
 return base
}
function write(file,data){
 fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(file,typeof data==='string'?data:JSON.stringify(data))
}
// Tiny packages exercise the actual install probes without registry access.
function fixture(root,legacy=true){
 const recipe=path.join(root,'mcp-sdk'),dependencies={},packages={}
 for(const name of ['@modelcontextprotocol/server','zod']){
  dependencies[name]='1.0.0'
  const key='node_modules/'+name
  packages[key]={version:'1.0.0',integrity:'fixture-integrity'}
  if(legacy){
   write(path.join(recipe,key,'package.json'),{version:'1.0.0'})
   for(const f of ['index','stdio','v4'])write(path.join(recipe,key,f+'.js'),'module.exports={}')
  }
 }
 write(path.join(recipe,'package.json'),{dependencies})
 write(path.join(recipe,'package-lock.json'),{packages})
 if(legacy)write(path.join(recipe,'node_modules/.package-lock.json'),{packages})
 write(path.join(recipe,'server.mjs'),'export function serverFor(){}')
 return recipe
}
function temporaryStore(t,base){
 const keys=['LOCALAPPDATA','XDG_DATA_HOME','DIYEXPRESS_PORTABLE']
 const before=keys.map(k=>process.env[k])
 t.after(()=>keys.forEach((k,i)=>{if(before[i]===undefined)delete process.env[k];else process.env[k]=before[i]}))
 process.env.LOCALAPPDATA=process.env.XDG_DATA_HOME=base
 delete process.env.DIYEXPRESS_PORTABLE
}
test('offline legacy migration, reuse by a second ZIP, drift detection and failed repair preserve originals',t=>{
 const base=temporary(t),root=path.join(base,'first'),second=path.join(base,'next')
 temporaryStore(t,base)
 const old=fixture(root)
 fixture(second,false)
 write(path.join(old,'node_modules/private.txt'),'unmanaged')
 const status=app=>collectDiagnostics({root:app}).engines.find(e=>e.id==='mcp')
 assert.equal(status(root).status,'update')
 assert.equal(status(second).status,'missing')
 let calls=0
 const runNpm=()=>{calls++;return 1}
 const installed=installEngine('mcp',{root,runNpm})
 assert.equal(installed.ok,true)
 assert.equal(installed.reused,true)
 assert.equal(calls,0)
 const dir=runtimeDir('mcp',second)
 assert.equal(dir,layout('mcp',root).dir)
 assert.equal(fs.existsSync(path.join(dir,'node_modules/private.txt')),false)
 assert.equal(status(second).status,'ready')
 assert.equal(status(second).integrity,'verified')
 assert(!JSON.stringify(status(second)).includes(base))
 const changed=path.join(dir,'node_modules/zod/index.js')
 write(changed,'throw Error("changed")')
 assert.equal(status(second).integrity,'failed')
 assert.notEqual(runtimeDir('mcp',second),dir)
 assert.equal(status(second).runtime,'not-checked')
 assert.equal(installEngine('mcp',{root:second,runNpm}).ok,false)
 assert.equal(calls,1)
 assert.equal(fs.readFileSync(changed,'utf8'),'throw Error("changed")')
 assert.equal(fs.readFileSync(path.join(old,'node_modules/private.txt'),'utf8'),'unmanaged')
 assert.equal(fs.readFileSync(path.join(old,'node_modules/zod/index.js'),'utf8'),'module.exports={}')
})
test('portable installs stay local and a changed transitive lock gets a separate revision',t=>{
 const root=temporary(t)
 temporaryStore(t,root)
 process.env.DIYEXPRESS_PORTABLE='1'
 const old=fixture(root)
 assert.equal(toolsDir(root),path.join(root,'optional-tools'))
 const previous=layout('mcp',root)
 const result=installEngine('mcp',{root,runNpm:()=>1})
 assert.equal(result.ok,true)
 const lock=path.join(old,'package-lock.json')
 write(lock,fs.readFileSync(lock,'utf8').replaceAll('fixture-integrity','changed'))
 assert.notEqual(layout('mcp',root).dir,previous.dir)
 assert.equal(collectDiagnostics({root}).engines.at(-1).status,'update')
 assert.equal(installEngine('mcp',{root,runNpm:()=>1}).ok,false)
 assert(fs.existsSync(path.join(previous.dir,'receipt.json')))
})
test('model migration preserves originals and copies only matching bytes',t=>{
 const root=temporary(t),stage=path.join(root,'stage'),source=path.join(root,'previous')
 const files=['valid','invalid','missing'].map(name=>({path:name,bytes:3,sha256:crypto.createHash('sha256').update('yes').digest('hex')}))
 write(path.join(source,'models/a/b/valid'),'yes')
 write(path.join(source,'models/a/b/invalid'),'bad')
 reuseModel([source],stage,{id:'a/b',files})
 assert.deepEqual(fs.readdirSync(path.join(stage,'models/a/b')),['valid'])
 assert.equal(fs.readFileSync(path.join(source,'models/a/b/invalid'),'utf8'),'bad')
})

test('a broken legacy import falls back to locked installation once',t=>{
 const root=temporary(t)
 temporaryStore(t,root)
 const recipe=fixture(root)
 write(path.join(recipe,'node_modules/zod/v4.js'),'throw Error("corrupt")')
 let calls=0
 const result=installEngine('mcp',{root,runNpm:()=>{calls++;return 1}})
 assert.equal(result.ok,false)
 assert.equal(calls,1)
 assert(fs.existsSync(path.join(recipe,'node_modules/zod/v4.js')))
})
