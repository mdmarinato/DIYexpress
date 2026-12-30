'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{readVisiblePriceCrop}=require('./offer-crop.cjs')
const chrome=process.env.CHROME_PATH
async function fixture(html,fn){
 const browser=await chromium.launch({executablePath:chrome,args:process.platform==='linux'?['--no-sandbox']:[]})
 try{const page=await browser.newPage();await page.setContent(html);await fn(page)}finally{await browser.close()}
}
const ocrResult=(text,confidence=95)=>({status:'observed',engineStatus:{ocr:'ok'},extractedMarkings:[{text,confidence}]})
test('missing optional OCR does not capture a page or run engines',async()=>{
 let captured=false;const result=await readVisiblePriceCrop({locator(){captured=true;throw Error()}},{ocr:{status:()=>({ocr:{ready:false}})},guard:async()=>{}})
 assert.deepEqual(result,{state:'unavailable'});assert.equal(captured,false)
})
test('unique visible current-price crop is bounded and OCR yields only a listing hint',{skip:!chrome},()=>fixture('<div data-role="product-current-price" style="width:130px;height:30px">R$ 12,90</div><div hidden data-role="product-current-price">R$ 1,00</div>',async page=>{
 let captured=0;const ocr={status:()=>({ocr:{ready:true}}),analyse:async input=>{captured++;assert.equal(input.engines.barcode,false);assert.ok(input.bytes.length<100000);assert.equal(input.bytes.toString('ascii',1,4),'PNG');return ocrResult('R$ 12,90')}}
 let guard=0;const r=await readVisiblePriceCrop(page,{ocr,guard:async()=>{guard++}});assert.deepEqual(r,{state:'observed',priceCents:1290,confidence:95});assert.equal(captured,1);assert.ok(guard>=2)
}))
test('ambiguous, low-confidence, and oversized current-price observations never become hints',{skip:!chrome},()=>fixture('<div data-role="product-current-price" style="width:120px">R$ 12,90</div><div data-role="product-current-price" style="width:120px">R$ 22,90</div>',async page=>{
 let calls=0;const ocr={status:()=>({ocr:{ready:true}}),analyse:async()=>{calls++;return ocrResult('R$ 12,90 - R$ 22,90')}}
 const guard=async()=>{}
 assert.equal((await readVisiblePriceCrop(page,{ocr,guard})).state,'ambiguous');assert.equal(calls,0)
 await page.setContent('<div data-role="product-current-price" style="width:900px;height:300px">R$ 12,90</div>');assert.equal((await readVisiblePriceCrop(page,{ocr,guard})).state,'not_found');assert.equal(calls,0)
 await page.setContent('<div data-role="product-current-price" style="width:120px">R$ 12,90</div>')
 assert.equal((await readVisiblePriceCrop(page,{ocr,guard})).state,'ambiguous')
 ocr.analyse=async()=>ocrResult('R$ 12,90',52)
 assert.equal((await readVisiblePriceCrop(page,{ocr,guard})).state,'ambiguous')
}))
test('block detected before crop propagates without invoking OCR',{skip:!chrome},()=>fixture('<div data-role="product-current-price">R$ 10,00</div>',async page=>{
 let calls=0;const ocr={status:()=>({ocr:{ready:true}}),analyse:async()=>{calls++;return ocrResult('R$ 10,00')}}
 await assert.rejects(readVisiblePriceCrop(page,{ocr,guard:async()=>{throw Object.assign(Error('BLOQUEADO'),{code:'unusual_traffic'})}}),{code:'unusual_traffic'});assert.equal(calls,0)
}))
test('real optional OCR reads a rendered current-price crop locally',{skip:!chrome||process.env.DIYEXPRESS_TEST_VISUAL!=='1'},()=>fixture('<div data-role="product-current-price" style="width:230px;height:75px;padding:8px;font:bold 36px Arial;color:black;background:white">R$ 12,90</div>',async page=>{
 const result=await readVisiblePriceCrop(page,{guard:async()=>{}})
 assert.equal(result.state,'observed');assert.equal(result.priceCents,1290);assert.ok(result.confidence>=85)
}))
