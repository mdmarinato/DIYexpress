'use strict'
// Only fetch public GitHub release files, never run the result, replace the
// running launcher or send local data. Older versions stay usable.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const api='https://api.github.com/repos/mdmarinato/DIYexpress/releases/latest'
const download='https://github.com/mdmarinato/DIYexpress/releases/download/'
const current=[4,0,2,6]
const digest=data=>crypto.createHash('sha256').update(data).digest('hex')
function candidate(release){
 const v=/^v(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(release?.tag_name)
 if(!v||release.draft!==false||release.prerelease!==false||!Array.isArray(release.assets))throw Error('invalid')
 const base=download+v[0]+'/',version=v[0].slice(1)
 const get=name=>{
  const list=release.assets.filter(x=>x?.name===name)
  if(list.length!==1)throw Error('asset')
  const a=list[0]
  if(a.state!=='uploaded'||a.browser_download_url!==base+name||!Number.isSafeInteger(a.size)||a.size<1||!/^sha256:[a-f0-9]{64}$/.test(a.digest))throw Error('asset')
  return {name,url:base+name,hash:a.digest.slice(7),size:a.size}
 }
 const revisions=release.assets.map(x=>/^DIYexpress-[\d.]+-R([1-9]\d{0,4})-Portable-x64\.exe$/.exec(x?.name)?.[1])
  .filter(n=>n&&release.assets.some(x=>x.name==='DIYexpress-'+version+'-R'+n+'-Portable-x64.exe')).map(Number)
 if(!revisions.length)throw Error('asset')
 const rev=Math.max(...revisions),parts=[...v.slice(1).map(Number),rev],change=parts.findIndex((n,i)=>current[i]!==n)
 if(change===-1||parts[change]<current[change])return null
 const exe=get('DIYexpress-'+version+'-R'+rev+'-Portable-x64.exe'),manifest=get('Portable-R'+rev+'-SHA256.txt')
 if(exe.size>128*1024*1024||manifest.size>512)throw Error('size')
 return {exe,manifest}
}
async function read(url,max,signal,request){
 const opt={signal,redirect:'manual',credentials:'omit',headers:{'User-Agent':'DIYexpress portable update'}}
 let response=await request(url,opt)
 if([301,302,303,307,308].includes(response.status)&&url.startsWith(download)){
  const next=new URL(response.headers.get('location'))
  if(next.origin!=='https://release-assets.githubusercontent.com'||next.username||next.password)throw Error('origin')
  response=await request(next.href,opt)
 }
 if(response.status!==200)throw Error('response')
 const chunks=[]
 let count=0
 for await(const chunk of response.body){
  count+=chunk.byteLength
  if(count>max)throw Error('size')
  chunks.push(chunk)
 }
 return Buffer.concat(chunks)
}
function createUpdates(data,lifetime,request=fetch){
 const folder=data&&path.join(data,'Updates'),flag=folder&&path.join(folder,'automatic')
 let automatic=!!flag&&fs.existsSync(flag),state='idle',ready=null,controller
 async function check(){
  if(!folder||controller||lifetime.aborted)return
  const own=controller=new AbortController()
  const signal=AbortSignal.any([lifetime,own.signal,AbortSignal.timeout(90000)])
  state='checking';ready=null
  try{
   const pair=candidate(JSON.parse((await read(api,1024*1024,signal,request)).toString()))
   if(!pair){state='current';return}
   const {manifest,exe}=pair
   const file=async asset=>{
    const bytes=await read(asset.url,asset.size,signal,request)
    if(bytes.length!==asset.size||digest(bytes)!==asset.hash)throw Error('integrity')
    return bytes
   }
   const sum=(await file(manifest)).toString('utf8').trim()
   if(sum!==exe.hash+'  '+exe.name)throw Error('manifest')
   const dest=path.join(folder,exe.name)
   if(fs.existsSync(dest)){
    if(fs.statSync(dest).size!==exe.size||digest(fs.readFileSync(dest))!==exe.hash)throw Error('conflict')
   }else{
    const bytes=await file(exe)
    signal.throwIfAborted()
    if(bytes[0]!==77||bytes[1]!==90)throw Error('binary')
    fs.mkdirSync(folder,{recursive:true})
    // Exclusive create preserves all prior user files.
    fs.writeFileSync(dest,bytes,{flag:'wx',mode:0o600})
   }
   ready=dest;state='ready'
  }catch{state=own.signal.aborted?'idle':'failed'}
  finally{controller=null}
 }
 function configure(enabled){
  if(!flag||lifetime.aborted)throw Error('unavailable')
  fs.mkdirSync(folder,{recursive:true})
  if(enabled){
   if(!automatic)fs.writeFileSync(flag,'enabled\n',{flag:'wx',mode:0o600})
  }else{fs.rmSync(flag,{force:true});controller?.abort()}
  automatic=enabled
  if(automatic)void check()
 }
 if(automatic)void check()
 return {check,configure,status:()=>({automatic,state,ready})}
}
module.exports={createUpdates,candidate}
