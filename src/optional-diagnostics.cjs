'use strict'
const fs=require('node:fs'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const {ROOT,layout,verified,candidates}=require('./optional-store.cjs')
const ENGINES=[['ocr','visual-tools'],['vision','vision-tools'],['mcp','mcp-sdk']]
const version=v=>typeof v==='string'&&/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(v)&&v.length<80?v:null
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'))
function packageState(root,folder,dir=path.join(root,folder)){
 let manifest
 try{manifest=json(path.join(root,folder,'package.json'))}catch{return {status:'missing',packages:{}}}
 const packages={}
 for(const [name,wanted] of Object.entries(manifest.dependencies||{})){
  if(!/^(?:@[a-z0-9.-]+\/)?[a-z0-9.-]+$/.test(name)||!version(wanted))continue
  let installed=null
  try{installed=version(json(path.join(dir,'node_modules',name,'package.json')).version)}catch{}
  packages[name]={expected:wanted,installed}
 }
 const values=Object.values(packages)
 const status=!values.length||values.every(v=>!v.installed)?'missing':values.some(v=>v.installed&&v.installed!==v.expected)?'update':values.some(v=>!v.installed)?'incomplete':'exact'
 return {status,packages}
}
function assetCheck(root,id,dir){
 try{
  if(id==='ocr'){
   const {verify}=require('../visual-tools/prepare-assets.cjs')
   for(const a of require('../visual-tools/assets-manifest.json').assets)verify(path.join(dir,a.target||a.source),a)
   return 'verified'
  }
  if(id==='vision'){
   const manifest=require('../vision-tools/model-manifest.json')
   const model=path.join(dir,'models',manifest.id)
   return require('./visual-triage.cjs').verifyModelFiles(model).status==='ready'?'verified':'missing-or-invalid'
  }
  return fs.statSync(path.join(root,'mcp-sdk/server.mjs')).isFile()?'not-required':'missing-or-invalid'
 }catch{return 'missing-or-invalid'}
}
const PROBES={
 ocr:"for(const id of ['tesseract.js','@zxing/library','pngjs','jpeg-js'])require(id)",
 vision:"require('sharp');require('@huggingface/transformers')",
 mcp:"require('@modelcontextprotocol/server');require('@modelcontextprotocol/server/stdio');require('zod/v4')",
 adapter:"import('./mcp-sdk/server.mjs').then(m=>{if(typeof m.serverFor!=='function')process.exitCode=1}).catch(()=>{process.exitCode=1})"
}
function runtimeProbe(dir,id){
 const r=spawnSync(process.execPath,['-e',PROBES[id]],{cwd:dir,stdio:'ignore',timeout:30000,windowsHide:true})
 return r.status===0?'passed':'failed'
}
function collectDiagnostics({root=ROOT,probe=true,attempts=[]}={}){
 let appVersion=null
 try{appVersion=version(json(path.join(root,'src/package.json')).version)}catch{}
 const engines=ENGINES.map(([id,folder])=>{
  try{
   const store=layout(id,root)
   const available=candidates(store).filter(d=>fs.existsSync(path.join(d,'node_modules')))
   const dir=available[0]||store.dir
   const p=packageState(root,folder,dir)
   let status=p.status,assets='not-checked',runtime='not-checked'
   let integrity='not-checked'
   if(id==='vision'&&Number(process.versions.node.split('.')[0])<22)status='unsupported'
   if(status==='exact'){
    if(dir!==store.dir)status='update'
    else if(!verified(dir,store.sha256)){status='update';integrity='failed'}
    else{
     integrity='verified'
     assets=assetCheck(root,id,dir)
     if(assets==='missing-or-invalid')status='incomplete'
     else if(probe){
      runtime=runtimeProbe(dir,id)
      if(id==='mcp'&&runtime==='passed')runtime=runtimeProbe(root,'adapter')
      status=runtime==='passed'?'ready':'incomplete'
     }else status='ready'
    }
   }
   return {id,status,packages:p.packages,assets,runtime,integrity,recipeSha256:store.sha256}
  }catch{return {id,status:'missing',packages:{},assets:'not-checked',runtime:'not-checked'}}

 })
 return {schema:1,appVersion,checkedAt:new Date().toISOString(),node:process.version,platform:process.platform,arch:process.arch,networkUsed:false,engines,attempts:attempts.slice(-12).filter(x=>ENGINES.some(e=>e[0]===x.id)).map(x=>({id:x.id,ok:x.ok===true,steps:Array.isArray(x.steps)?x.steps.slice(0,4).map(s=>({step:Number.isInteger(s.step)?s.step:null,code:Number.isInteger(s.code)?s.code:null})):[]})),note:'Local installation verification only. Package security advisories require a separate current registry audit. Runtime imports are not an inference or marketplace test.'}
}
function writeDiagnostics(report,{root=ROOT}={}){
 const file=path.join(root,'DIYexpress-optional-diagnostics.json')
 fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n',{mode:0o600})
 return file
}
module.exports={collectDiagnostics,packageState,writeDiagnostics,assetCheck,runtimeProbe}
