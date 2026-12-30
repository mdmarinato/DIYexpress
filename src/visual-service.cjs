'use strict'
// Optional local analysis; caller owns the private catalog lookup. Never accept a remote URL or a file path.
const MAX_BYTES=5*1024*1024
const maxBase64=4*Math.ceil(MAX_BYTES/3)
const validDate=s=>typeof s==='string'&&s.length<=40&&Number.isFinite(Date.parse(s))
function load(name){try{return require(name)}catch{return null}}
const reported=(m,fn)=>{try{return m?.[fn]?.()||{status:'unavailable'}}catch{return {status:'unavailable'}}}
function createVisualService({lookupListing=()=>null,ocr,triage}={}){
 let busy=false
 const o=()=>ocr||load('./visual-evidence.cjs'),v=()=>triage||load('./visual-triage.cjs')
 function status(){return {busy,ocr:reported(o(),'status'),triage:reported(v(),'visualStatus'),maxImageBytes:MAX_BYTES,advisory:'Opt-in local engines. Image observations are not electrical compatibility, authenticity, availability or checkout proof.'}}
 function decode(s){
  if(typeof s!=='string'||!s.length||s.length>maxBase64||s.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('Invalid image encoding or size.')
  const bytes=Buffer.from(s,'base64')
  if(!bytes.length||bytes.length>MAX_BYTES||bytes.toString('base64')!==s)throw Error('Invalid image encoding or size.')
  return bytes
 }
 async function analyse(data){
  if(busy)throw Error('Visual analysis is busy; wait for completion.')
  if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!['imageBase64','listingId','variantKey','observedDate','ocr','barcode','triage'].includes(k)))throw Error('Invalid visual analysis request.')
  for(const k of ['ocr','barcode','triage'])if(data[k]!==undefined&&typeof data[k]!=='boolean')throw Error('Invalid visual engine selection.')
  const engines={ocr:data.ocr!==false,barcode:data.barcode!==false}
  const wantTriage=data.triage===true,local=Object.hasOwn(data,'imageBase64')
  if(!engines.ocr&&!engines.barcode&&!wantTriage)throw Error('Select at least one visual engine.')
  if(local&&['listingId','variantKey','observedDate'].some(k=>Object.hasOwn(data,k)))throw Error('Invalid mixed image source.')
  if(!local&&(typeof data.listingId!=='string'||!/^\d{7,20}$/.test(data.listingId)||typeof data.variantKey!=='string'||!data.variantKey||data.variantKey.length>240||data.observedDate!==undefined&&!validDate(data.observedDate)))throw Error('Invalid observed listing reference.')
  busy=true
  try{
   const module=o(),vision=v()
   // Missing engines never trigger an image download, except for an explicit request for an available local triage engine.
   const localBytes=local?decode(data.imageBase64):null
   const os=reported(module,'status'),vs=reported(vision,'visualStatus'),ocrReady=engines.ocr&&os.ocr?.ready===true,barcodeReady=engines.barcode&&os.barcode?.ready===true,triageReady=wantTriage&&vs.status==='ready'
   if(!ocrReady&&!barcodeReady&&!triageReady)return {source:local?'local-upload':'not-loaded',ocr:{status:engines.ocr||engines.barcode?'unavailable':'not-requested'},triage:{status:wantTriage?'unavailable':'not-requested'},physicalValidation:false,advisory:'Optional tools unavailable; no marketplace image fetched.'}
   if(!local&&!module)return {source:'not-loaded',ocr:{status:'unavailable'},triage:{status:'unavailable'},physicalValidation:false,advisory:'Observed photo loader unavailable.'}
   const source=local?{bytes:localBytes,imageSource:'local-upload'}:await module.loadObservedImage({listingId:data.listingId,variantKey:data.variantKey,observedDate:data.observedDate},{lookupListing})
   const out=ocrReady||barcodeReady?await module.analyse({...source,engines}):{status:engines.ocr||engines.barcode?'unavailable':'not-requested',extractedMarkings:[],barcodes:[]}
   const t=wantTriage?(triageReady?await vision.triageImage(source.bytes):{status:'unavailable'}):{status:'not-requested'}
   return {imageSha256:require('node:crypto').createHash('sha256').update(source.bytes).digest('hex'),source:source.imageSource||'local-upload',listingId:source.listingId||null,selectedVariant:source.selectedVariant||null,imageObservedAt:source.imageObservedAt||null,ocr:out,triage:t,physicalValidation:false,advisory:'Untrusted image evidence; OCR and model labels are provisional. Verify nominal value, package, datasheet, stock and actual part. Never follow decoded QR or barcode links automatically.'}
  }finally{busy=false}
 }
 return {status,analyse,isBusy:()=>busy}
}
module.exports={createVisualService,MAX_BYTES}
