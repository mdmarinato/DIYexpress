'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {visualStatus,triageImage,CATEGORIES,validateImage,verifyModelFiles}=require('./visual-triage.cjs')
test('visual model pins exact revision and returns an explicit status',()=>{
 const status=visualStatus()
 assert(['ready','unavailable'].includes(status.status));assert.equal(status.model.revision,'4c1807b705b1d015fb032789cc4d221b23025a6f');assert.equal(status.model.license,'MIT')
 const empty=fs.mkdtempSync(path.join(os.tmpdir(),'vision-empty-'))
 try{assert.equal(verifyModelFiles(empty).status,'unavailable')}finally{fs.rmSync(empty,{recursive:true,force:true})}
})
test('image input is bytes only, rejects network URLs, invalid content and excessive size',async()=>{
 for(const x of ['https://example.com/photo.png','file:///secret.png',new Uint8Array(10),Buffer.from('not an image'),Buffer.alloc(8*1024*1024+1)]){
  const out=await triageImage(x);assert.equal(out.status,'invalid-image');assert(!JSON.stringify(out).includes('example.com'));assert(!JSON.stringify(out).includes('secret.png'))
 }
 const png=Buffer.from('89504e470d0a1a0a0000000d494844520000ffff0000ffff0802000000','hex')
 assert.equal(validateImage(png),false)
 assert(CATEGORIES.some(x=>x==='resistor'));assert(CATEGORIES.includes('other'))
})
test('actual local CPU inference on a synthetic PCB-like illustration never invokes network',{skip:process.env.DIYEXPRESS_TEST_VISUAL!=='1'},async()=>{
 const status=visualStatus();assert.equal(status.status,'ready')
 const requireOptional=require('node:module').createRequire(path.join(require('./optional-store.cjs').runtimeDir('vision'),'package.json')),sharp=requireOptional('sharp')
 // Synthetic low-risk image, not a photograph or validation dataset.
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="white"/><rect x="35" y="30" width="170" height="185" rx="4" fill="#075a33"/>'+Array.from({length:8},(_,r)=>Array.from({length:7},(_,c)=>'<circle cx="'+(45+c*23)+'" cy="'+(45+r*23)+'" r="4" fill="#c4a15c" stroke="#ccc" stroke-width="1"/>').join('')).join('')+'</svg>'
 const bytes=await sharp(Buffer.from(svg)).png().toBuffer()
 const originalFetch=global.fetch;let outbound=0;global.fetch=()=>{outbound++;throw Error('network disabled in test')}
 try{
  const result=await triageImage(bytes);assert.equal(result.status,'provisional');assert.equal(outbound,0);assert(CATEGORIES.includes(result.category));assert(result.candidates.length>=3);assert(result.candidates.every(c=>Number.isFinite(c.score)&&c.score>=0&&c.score<=1));assert.equal(result.physicalValidation,false);assert.equal(result.authenticityVerified,false);assert.equal(result.nominalValueVerified,false)
 }finally{global.fetch=originalFetch}
})
