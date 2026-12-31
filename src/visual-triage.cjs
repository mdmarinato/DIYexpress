'use strict'
// Optional offline visual triage. Local model only; the core does not load
// Sharp, ONNX Runtime or Transformers.js until a valid image is submitted.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{createRequire}=require('node:module')
const ROOT=require('./optional-store.cjs').runtimeDir('vision')
const manifest=require('../vision-tools/model-manifest.json')
const MODEL_DIR=path.join(ROOT,'models',...manifest.id.split('/'))
const model=Object.freeze({id:manifest.id,revision:manifest.revision,license:manifest.license,device:'cpu',dtype:'q8',bytes:manifest.totalBytes})
const MAX_IMAGE_BYTES=8*1024*1024,MAX_IMAGE_EDGE=4096,MAX_PIXELS=12*1024*1024
const advisory='Zero-shot image similarity is provisional, not a calibrated probability. Never infer component value, polarity, pinout, stock, authenticity, package quantity or physical compatibility from this observation.'
const labels=Object.freeze({
 'printed-circuit-board':'an isolated-pad universal perforated electronics printed circuit board or perfboard',
 'breadboard':'a white solderless electronics prototyping breadboard',
 'audio-jack':'a metal or plastic panel mount electrical audio jack connector',
 'resistor':'an axial lead through-hole electronic resistor with colored bands',
 'capacitor':'a discrete electronic capacitor with two wire leads',
 'inductor':'an electronic coil inductor with terminals',
 'diode':'an axial lead electronic diode with a stripe',
 'integrated-circuit':'a black dual inline integrated circuit chip with metal pins',
 'potentiometer':'an electronic rotary potentiometer with a shaft and terminals',
 'wire':'insulated electrical hookup or jumper wires',
 'solder':'a spool of electronic solder wire',
 'battery-or-holder':'a household battery cell or plastic battery holder',
 'other':'another object, an unrelated product, a parcel or a mixed group of electronic components'
})
const CATEGORIES=Object.freeze(Object.keys(labels))
const result=(status,extra={})=>({status,model,advisory,physicalValidation:false,authenticityVerified:false,nominalValueVerified:false,...extra})
function fileMatches(root,f,{verify=false}={}){
 try{
  const realRoot=fs.realpathSync(root),file=path.join(root,f.path)
  if(!fs.lstatSync(file).isFile())return false
  const resolved=fs.realpathSync(file)
  if(resolved!==path.join(realRoot,f.path)||fs.statSync(resolved).size!==f.bytes)return false
  if(!verify)return true
  const fd=fs.openSync(resolved,'r'),hash=crypto.createHash('sha256'),buffer=Buffer.allocUnsafe(1024*1024)
  try{let count;while((count=fs.readSync(fd,buffer,0,buffer.length,null))>0)hash.update(buffer.subarray(0,count))}
  finally{fs.closeSync(fd)}
  return hash.digest('hex')===f.sha256
 }catch{return false}
}
function verifyModelFiles(root=MODEL_DIR){
 const bad=manifest.files.filter(f=>!fileMatches(root,f,{verify:true})).map(f=>f.path)
 return bad.length?result('unavailable',{reason:'model-missing-or-integrity-failed',missingFiles:bad}):result('ready',{integrity:'sha256-verified'})
}
const optionalRequire=createRequire(path.join(ROOT,'package.json'))
let cachedPipeline=null,busy=false,integrityVerified=false
function visualStatus(){
 if(Number(process.versions.node.split('.')[0])<22)return result('unavailable',{reason:'node-22-required'})
 try{
  if(optionalRequire('@huggingface/transformers/package.json').version!=='4.4.0')throw Error('version')
 }catch{
  // Package exports may hide package.json. Resolve the supported public entry, then metadata inside node_modules.
  try{
   optionalRequire.resolve('@huggingface/transformers')
   if(require(path.join(ROOT,'node_modules/@huggingface/transformers/package.json')).version!=='4.4.0')throw Error('version')
  }catch{return result('unavailable',{reason:'optional-runtime-not-installed-or-version-mismatch'})}
 }
 try{
  optionalRequire.resolve('sharp');if(require(path.join(ROOT,'node_modules/sharp/package.json')).version!=='0.35.6')throw Error('sharp version')
 }catch{return result('unavailable',{reason:'optional-image-decoder-not-installed-or-version-mismatch'})}
 const bad=manifest.files.filter(f=>!fileMatches(MODEL_DIR,f)).map(f=>f.path)
 return bad.length?result('unavailable',{reason:'model-missing-or-size-mismatch',missingFiles:bad}):result('ready',{integrity:integrityVerified?'sha256-verified':'sha256-verified-at-first-inference'})
}
function validateImage(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<16||bytes.length>MAX_IMAGE_BYTES)return false
 if(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))){
  if(bytes.length<33||bytes.toString('ascii',12,16)!=='IHDR')return false
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20)
  return w>0&&h>0&&w<=MAX_IMAGE_EDGE&&h<=MAX_IMAGE_EDGE&&w*h<=MAX_PIXELS
 }
 if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return true
 if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return true
 return false
}
async function ensurePipeline(){
 if(cachedPipeline)return cachedPipeline
 const checked=verifyModelFiles();if(checked.status!=='ready')return null
 integrityVerified=true
 const T=optionalRequire('@huggingface/transformers')
 T.env.allowRemoteModels=false;T.env.allowLocalModels=true;T.env.useFSCache=false;T.env.useBrowserCache=false
 T.env.localModelPath=path.join(ROOT,'models')+path.sep
 cachedPipeline=await T.pipeline('zero-shot-image-classification',manifest.id,{dtype:'q8',device:'cpu',local_files_only:true,session_options:{intraOpNumThreads:2,interOpNumThreads:1}})
 return cachedPipeline
}
async function triageImage(bytes){
 if(!validateImage(bytes))return result('invalid-image',{reason:'expected-bounded-static-png-jpeg-or-webp'})
 const status=visualStatus();if(status.status!=='ready')return status
 if(busy)return result('unavailable',{reason:'visual-triage-already-running'})
 busy=true
 try{
  const sharp=optionalRequire('sharp')
  let pixels
  try{
   const decoder=sharp(bytes,{limitInputPixels:MAX_PIXELS,failOn:'error',animated:false})
   const meta=await decoder.metadata()
   if(!['png','jpeg','webp'].includes(meta.format)||!meta.width||!meta.height||meta.width>MAX_IMAGE_EDGE||meta.height>MAX_IMAGE_EDGE||meta.width*meta.height>MAX_PIXELS||(meta.pages||1)>1)return result('invalid-image',{reason:'oversize-animated-or-unsupported-image'})
   pixels=await decoder.rotate().resize(768,768,{fit:'inside',withoutEnlargement:true}).flatten({background:'white'}).toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true})
   if(pixels.info.channels!==3)return result('invalid-image',{reason:'expected-rgb-image'})
  }catch{return result('invalid-image',{reason:'decode-failed'})}
  const classifier=await ensurePipeline();if(!classifier)return result('unavailable',{reason:'model-integrity-failed'})
  const {RawImage}=optionalRequire('@huggingface/transformers')
  const image=new RawImage(new Uint8Array(pixels.data),pixels.info.width,pixels.info.height,3)
  const candidateLabels=Object.values(labels)
  const raw=await classifier(image,candidateLabels)
  if(!Array.isArray(raw))return result('error',{reason:'unexpected-model-output'})
  const categories=new Map(Object.entries(labels).map(([k,v])=>[v,k]))
  const candidates=raw.map(x=>({category:categories.get(x.label),score:typeof x.score==='number'?x.score:NaN})).filter(x=>x.category&&Number.isFinite(x.score)&&x.score>=0&&x.score<=1)
  if(candidates.length!==candidateLabels.length||new Set(candidates.map(x=>x.category)).size!==candidateLabels.length)return result('error',{reason:'unexpected-model-output'})
  candidates.sort((a,b)=>b.score-a.score)
  return result('provisional',{category:candidates[0].category,score:candidates[0].score,candidates:candidates.slice(0,5),needsReview:true})
 }catch{return result('error',{reason:'local-inference-failed'})}
 finally{busy=false}
}
module.exports={visualStatus,triageImage,validateImage,verifyModelFiles,CATEGORIES,MAX_IMAGE_BYTES}
if(require.main===module){
 const [arg,...rest]=process.argv.slice(2)
 if(!arg||arg==='--status'){const s=visualStatus();console.log(JSON.stringify(s));process.exitCode=s.status==='ready'?0:1}
 else if(arg==='--image'&&rest.length===1){
  // Explicit operator CLI (not exposed to an LLM). No URL input.
  Promise.resolve().then(async()=>{const image=path.resolve(rest[0]);const s=fs.lstatSync(image)
   if(!s.isFile()||s.size>MAX_IMAGE_BYTES)throw Error('invalid')
   const out=await triageImage(fs.readFileSync(image));console.log(JSON.stringify(out));process.exitCode=out.status==='provisional'?0:1
  }).catch(()=>{console.log(JSON.stringify(result('invalid-image',{reason:'invalid-local-image-file'})));process.exitCode=1})
 }else{console.error('Usage: node src/visual-triage.cjs --status | --image <local-image>');process.exitCode=1}
}
