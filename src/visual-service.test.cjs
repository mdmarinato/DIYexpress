'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {createVisualService}=require('./visual-service.cjs')
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ak0AAAAASUVORK5CYII=','base64')
const fixture=(extra={})=>{
 const loaded={bytes:png,listingId:'12345678',selectedVariant:'10K',imageSource:'observed-selected-variant',imageObservedAt:'2026-12-30T00:00:00.000Z'}
 const seen=[]
 const ocr={status:()=>({ready:true,ocr:{ready:true},barcode:{ready:true}}),loadObservedImage:async (request,{lookupListing})=>{seen.push(request);assert.equal(lookupListing(request.listingId).id,request.listingId);return loaded},analyse:async options=>({status:'complete',imageSource:options.imageSource||'local-upload',extractedMarkings:[{text:'10K',confidence:98}],barcodes:[]}),...extra.ocr}
 const triage={visualStatus:()=>({status:'ready'}),triageImage:async b=>{assert.ok(b.equals(png));return {status:'provisional',category:'resistor',score:.8}},...extra.triage}
 return {service:createVisualService({lookupListing:id=>({id}),ocr,triage}),seen}
}
test('visual service accepts only local upload bytes or an exact observed listing reference',async()=>{
 const {service,seen}=fixture()
 const a=await service.analyse({listingId:'12345678',variantKey:'["10k",20]',observedDate:'2026-12-30T00:00:00.000Z',triage:true})
 assert.equal(a.source,'observed-selected-variant');assert.equal(a.ocr.extractedMarkings[0].text,'10K');assert.equal(a.triage.status,'provisional');assert.equal(seen.length,1);assert.equal(a.physicalValidation,false)
 const b=await service.analyse({imageBase64:png.toString('base64'),triage:false});assert.equal(b.source,'local-upload');assert.equal(seen.length,1)
 await assert.rejects(service.analyse({url:'https://example.com/p.png'}),/Invalid|Unknown/)
 await assert.rejects(service.analyse({imageBase64:'bad%%%'}),/Invalid/)
 await assert.rejects(service.analyse({imageBase64:png.toString('base64'),listingId:'12345678'}),/Invalid/)
})
test('visual service serializes heavy jobs and optional failures cannot be converted into compatibility proof',async()=>{
 let resolve;const {service}=fixture({ocr:{analyse:()=>new Promise(r=>{resolve=r})}})
 const first=service.analyse({imageBase64:png.toString('base64')})
 await assert.rejects(service.analyse({imageBase64:png.toString('base64')}),/busy/i)
 resolve({status:'unavailable',extractedMarkings:[],barcodes:[]});const r=await first
 assert.equal(r.ocr.status,'unavailable');assert.equal(r.physicalValidation,false)
})
test('loopback visual endpoint is authenticated, bounded and cannot fetch arbitrary URLs',async()=>{
 const {makeServer}=require('./server.cjs'),{service}=fixture()
 const crawler={catalog:()=>[],status:()=>({}),cancel(){}}
 const app=makeServer({crawler,visualService:service})
 try{const origin=(await app.listen()).slice(0,-1),token=(await (await fetch(origin+'/api/session')).json()).token
 const headers={'content-type':'application/json',origin,'x-diyexpress-session':token}
 assert.equal((await fetch(origin+'/api/visual-status')).status,200)
 assert.equal((await fetch(origin+'/api/visual',{method:'POST',headers:{...headers,'x-diyexpress-session':'wrong'},body:'{}'})).status,403)
 const request=async body=>fetch(origin+'/api/visual',{method:'POST',headers,body:JSON.stringify(body)})
 assert.equal((await request({url:'https://example.com/private.png'})).status,400)
 const response=await request({imageBase64:png.toString('base64')})
 assert.equal(response.status,200);assert.equal((await response.json()).source,'local-upload')
 }finally{app.close()}
})

test('an uninstalled optional engine makes no observed image network request',async()=>{const {service,seen}=fixture({ocr:{status:()=>({ocr:{ready:false},barcode:{ready:false}})},triage:{visualStatus:()=>({status:'unavailable'})}});const r=await service.analyse({listingId:'12345678',variantKey:'x',triage:true});assert.equal(r.source,'not-loaded');assert.equal(seen.length,0);assert.equal(r.physicalValidation,false)})
