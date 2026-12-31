'use strict'
// Recipes stay in the distribution. Modules and model data are versioned
// independently of the dashboard and shared across extracted copies.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const ROOT=path.resolve(__dirname,'..')
const folders={ocr:'visual-tools',vision:'vision-tools',mcp:'mcp-sdk'}
const json=file=>JSON.parse(fs.readFileSync(file,'utf8'))
function toolsDir(root=ROOT,env=process.env){
 if(env.DIYEXPRESS_PORTABLE==='1')return path.join(root,'optional-tools')
 const data=process.platform==='win32'?env.LOCALAPPDATA:env.XDG_DATA_HOME
 const fallback=process.platform==='win32'?path.join(os.homedir(),'AppData','Local'):path.join(os.homedir(),'.local','share')
 return path.join(data&&path.isAbsolute(data)?data:fallback,'DIYexpress','tools')
}
function layout(id,root=ROOT,env=process.env){
 const recipe=path.join(root,folders[id]),parent=path.join(toolsDir(root,env),folders[id])
 const files=['package.json','package-lock.json']
 if(id==='vision')files.push('model-manifest.json')
 if(id==='ocr')files.push('assets-manifest.json')
 const hash=crypto.createHash('sha256')
 for(const file of files)hash.update(JSON.stringify(json(path.join(recipe,file))))
 const sha256=hash.digest('hex')
 const dir=path.join(parent,process.platform+'-'+process.arch+'-'+sha256.slice(0,24))
 return {recipe,parent,sha256,dir}
}
function runtimeDir(id,root=ROOT,env=process.env){
 // Direct developer installs and 3.9 folders remain usable until migrated.
 try{
  const {dir,sha256}=layout(id,root,env)
  if(verified(dir,sha256))return dir
 }catch{}
 return path.join(root,folders[id])
}
function digestFile(file,hash=crypto.createHash('sha256')){
 const fd=fs.openSync(file,'r'),buffer=Buffer.allocUnsafe(1024*128)
 try{
  let count
  while((count=fs.readSync(fd,buffer))>0)hash.update(buffer.subarray(0,count))
 }finally{fs.closeSync(fd)}
 return hash
}
// A local baseline detects subsequent edits. Registry integrity comes from
// npm ci's lock, not this baseline. Runtime modules never need npm bin shims.
function moduleHash(dir){
 const hash=crypto.createHash('sha256')
 function walk(base){
  const entry=path.join(dir,base),stat=fs.lstatSync(entry)
  if(stat.isDirectory()){
   for(const name of fs.readdirSync(entry).sort())if(name!=='.bin')walk(path.join(base,name))
  }else{
   if(!stat.isFile())throw Error('Unexpected link or special file')
   hash.update(JSON.stringify([base,stat.size]))
   digestFile(entry,hash)
  }
 }
 walk('node_modules')
 return hash.digest('hex')
}
function verified(dir,sha256){
 try{
  if(!fs.lstatSync(dir).isDirectory())return false
  const receipt=json(path.join(dir,'receipt.json'))
  return receipt.sha256===sha256&&receipt.moduleSha256===moduleHash(dir)
 }catch{return false}
}
function candidates({recipe,parent,dir}){
 let older=[]
 try{older=fs.readdirSync(parent).filter(n=>n.startsWith(process.platform+'-'+process.arch+'-')&&/^[a-z0-9-]+$/.test(n)).map(n=>path.join(parent,n))}catch{}
 return [...new Set([dir,...older,recipe])].filter(d=>{try{return fs.lstatSync(d).isDirectory()}catch{return false}})
}
function reuseModules(source,recipe,stage){
 // Compare transitive versions and tarball integrity against npm's actual
 // installation record. Never traverse copied links or carry over .bin.
 try{
  if(source!==recipe&&!verified(source,json(path.join(source,'receipt.json')).sha256))return false
  const lock=json(path.join(recipe,'package-lock.json')).packages
  const installed=json(path.join(source,'node_modules/.package-lock.json')).packages
  for(const [key,pkg] of Object.entries(lock)){
   if(!key||pkg.dev)continue
   if(!installed[key]&&pkg.optional)continue
   if(!pkg.integrity||pkg.integrity!==installed[key]?.integrity||pkg.version!==installed[key].version)return false
   if(json(path.join(source,key,'package.json')).version!==pkg.version)return false
  }
  for(const key of Object.keys(installed))if(!Object.hasOwn(lock,key))return false
  const modules=path.join(source,'node_modules')
  const allowed=Object.keys(lock).filter(key=>key&&!lock[key].dev&&installed[key])
  fs.cpSync(modules,path.join(stage,'node_modules'),{recursive:true,filter:file=>{
   if(path.basename(file)==='.bin')return false
   const stat=fs.lstatSync(file)
   if(!stat.isDirectory()&&!stat.isFile())throw Error('Unsafe migration source')
   const key=path.relative(source,file).split(path.sep).join('/')
   if(key==='node_modules'||key==='node_modules/.package-lock.json')return true
   // Skip unmanaged top-level files and development-only packages.
   if(!key.includes('/node_modules/'))return allowed.some(k=>k===key||k.startsWith(key+'/')||key.startsWith(k+'/'))
   return !lock[key]?.dev
  }})
  return true
 }catch{
  // Never overlay a partial import on the next candidate.
  fs.rmSync(path.join(stage,'node_modules'),{recursive:true,force:true})
  return false
 }
}
function reuseModel(sources,stage,manifest){
 const relative=path.join('models',manifest.id)
 for(const file of manifest.files){
  for(const source of sources){
   const src=path.join(source,relative,file.path)
   try{
    const stat=fs.lstatSync(src)
    if(!stat.isFile()||stat.size!==file.bytes||fs.realpathSync(src)!==path.join(fs.realpathSync(source),relative,file.path))continue
    if(digestFile(src).digest('hex')!==file.sha256)continue
    const dest=path.join(stage,relative,file.path)
    fs.mkdirSync(path.dirname(dest),{recursive:true})
    fs.copyFileSync(src,dest,fs.constants.COPYFILE_EXCL)
    break
   }catch{}
  }
 }
}
module.exports={ROOT,folders,toolsDir,layout,runtimeDir,moduleHash,verified,candidates,reuseModules,reuseModel}
