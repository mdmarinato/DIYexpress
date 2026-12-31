'use strict'
// Explicit opt-in installer. Never run by npm hooks or by the core program.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {Readable,Transform}=require('node:stream'),{pipeline}=require('node:stream/promises')
const manifest=require('./model-manifest.json')
const baseDir=process.argv.includes('--stage')?process.cwd():__dirname
const root=path.join(baseDir,'models',...manifest.id.split('/'))
const {verifyModelFiles}=require('../src/visual-triage.cjs')
function mkdirSafe(dir){
 const base=fs.realpathSync(baseDir)
 const relative=path.relative(baseDir,dir)
 if(!relative||relative.startsWith('..')||path.isAbsolute(relative))throw Error('Invalid model path.')
 let current=baseDir
 for(const part of relative.split(path.sep)){
  current=path.join(current,part)
  try{fs.mkdirSync(current,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
  if(!fs.lstatSync(current).isDirectory()||fs.realpathSync(current)!==path.join(base,path.relative(baseDir,current)))throw Error('Model directory must not contain symlinks.')
 }
}
function pinnedUrl(file){return new URL('https://huggingface.co/'+manifest.id+'/resolve/'+manifest.revision+'/'+file.path)}
function permittedUrl(url){
 return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&(
  url.hostname==='huggingface.co'||url.hostname==='hf.co'||url.hostname.endsWith('.hf.co')||url.hostname==='cdn-lfs.huggingface.co'||url.hostname.endsWith('.huggingface.co'))
}
async function fetchPinned(url){
 const signal=AbortSignal.timeout(600000)
 for(let i=0;i<=5;i++){
  if(!permittedUrl(url))throw Error('Unexpected model download host.')
  const r=await fetch(url,{redirect:'manual',signal,headers:{'accept-encoding':'identity'}})
  if([301,302,303,307,308].includes(r.status)){
   const next=r.headers.get('location');await r.body?.cancel();if(!next)throw Error('Invalid model redirect.');url=new URL(next,url);continue
  }
  if(!r.ok||!r.body)throw Error('Unable to download model asset (HTTP '+r.status+').')
  return r
 }
 throw Error('Model redirect limit exceeded.')
}
async function installFile(file){
 const dst=path.join(root,file.path)
 mkdirSafe(path.dirname(dst))
 // Reject symlinks before replacing any existing local asset.
 if(fs.existsSync(dst)&&!fs.lstatSync(dst).isFile())throw Error('Unsafe existing model asset.')
 const tmp=dst+'.'+crypto.randomBytes(6).toString('hex')+'.tmp'
 const hash=crypto.createHash('sha256');let n=0
 const limiter=new Transform({transform(chunk,_,done){n+=chunk.length;if(n>file.bytes){done(Error('Model asset exceeds pinned size.'));return}hash.update(chunk);done(null,chunk)}})
 try{
  const r=await fetchPinned(pinnedUrl(file))
  const length=r.headers.get('content-length')
  if(length!==null&&Number(length)!==file.bytes){await r.body.cancel();throw Error('Unexpected model asset size.')}
  await pipeline(Readable.fromWeb(r.body),limiter,fs.createWriteStream(tmp,{flags:'wx',mode:0o600}))
  if(n!==file.bytes||hash.digest('hex')!==file.sha256)throw Error('Model asset checksum mismatch.')
  fs.renameSync(tmp,dst)
 }finally{try{fs.rmSync(tmp,{force:true})}catch{}}
}
async function main(){
 const args=process.argv.slice(2).filter(arg=>arg!=='--stage')
 if(args.length>1||args.length===1&&!['--verify','--download-model'].includes(args[0]))throw Error('Usage: node setup-model.cjs --verify | --download-model')
 let checked=verifyModelFiles(root)
 if(args[0]==='--download-model'&&checked.status!=='ready'){
  console.log('Explicit download requested: up to '+manifest.totalBytes+' bytes.')
  const missing=new Set(checked.missingFiles)
  for(const file of manifest.files)if(missing.has(file.path)){console.log('Downloading pinned asset: '+file.path);await installFile(file)}
  checked=verifyModelFiles(root)
 }
 console.log(JSON.stringify({status:checked.status,model:checked.model,integrity:checked.integrity??null,missingFiles:checked.missingFiles??[]}))
 if(checked.status!=='ready')process.exitCode=1
}
if(require.main===module)main().catch(e=>{console.error('Model setup failed: '+(e.message||'unavailable'));process.exitCode=1})
module.exports={pinnedUrl,permittedUrl}
