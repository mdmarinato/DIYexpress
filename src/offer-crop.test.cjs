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

// Exercise the actual serialized visibility gate; the screenshot and OCR
// counters are synthetic and never capture real pixels or contact a service.
function syntheticCropFixture(flags={}){
 const vm=require('node:vm')
  let captures=0,analyses=0
  const bounds={left:20,top:20,right:140,bottom:70,width:120,height:50}
  const element={
   isConnected:true,tagName:'DIV',innerText:'R$ 12,90',
   parentElement:flags.context?{tagName:'DIV',previousSibling:flags.context.before?{nodeType:3,textContent:flags.context.before}:null,nextSibling:flags.context.after?{nodeType:3,textContent:flags.context.after}:null,parentElement:null,matches:()=>true}:null,
   getClientRects:()=>[{}],getBoundingClientRect:()=>bounds,
   closest:selector=>flags.hidden&&selector.includes('[aria-hidden="true"]')?{}:null,
   querySelector:()=>null,checkVisibility:()=>!flags.transparent,
   querySelectorAll:()=>flags.hiddenChild?[{innerText:'R$ 12,90',getClientRects:()=>[{}],closest:()=>null,checkVisibility:()=>false}]:[],
   contains:node=>node===element,
  }
  const document={body:{querySelectorAll:()=>[element]},querySelectorAll:()=>[]}
  const candidate={isVisible:async()=>true,boundingBox:async()=>bounds,
   evaluate:async fn=>vm.runInNewContext('('+fn.toString()+')(element)',{element,document,innerWidth:800,innerHeight:600,getComputedStyle:n=>({visibility:'visible',textDecorationLine:flags.struck&&n===element?'line-through':'none'})},{timeout:1000}),
   screenshot:async()=>{captures++;return Buffer.from([1,2,3])}}
  const loc={count:async()=>1,nth:()=>({elementHandle:async()=>candidate})}
  const page={locator:()=>loc},ocr={status:()=>({ocr:{ready:true}}),analyse:async()=>{analyses++;return {engineStatus:{ocr:'ok'},extractedMarkings:[{text:'R$ 12,90',confidence:96}]}}}
  return {page,ocr,captures:()=>captures,analyses:()=>analyses}
}
test('a layout-visible transparent price never reaches screenshot or OCR',async()=>{
 for(const flags of [{transparent:true},{hidden:true},{hiddenChild:true}]){
  const f=syntheticCropFixture(flags)
  assert.deepEqual(await readVisiblePriceCrop(f.page,{ocr:f.ocr,guard:async()=>{}}),{state:'not_found'})
  assert.equal(f.captures(),0)
  assert.equal(f.analyses(),0)
 }
 const f=syntheticCropFixture()
 assert.deepEqual(await readVisiblePriceCrop(f.page,{ocr:f.ocr,guard:async()=>{}}),{state:'observed',priceCents:1290,confidence:96})
 assert.equal(f.captures(),1)
 assert.equal(f.analyses(),1)
})

test('real DOM: transparent crop or hidden price fragments never invoke OCR',{skip:!chrome},()=>fixture('',async page=>{
 let calls=0
 const ocr={status:()=>({ocr:{ready:true}}),analyse:async()=>{calls++;return ocrResult('R$ 12,90')}}
 const guard=async()=>{}
 const markup='<section id="outer"><div id="price" data-role="product-current-price" style="width:130px;height:30px"><span>R$ 12,90</span></div></section>'
 for(const css of ['#outer{opacity:0}','#price{opacity:0}','#price span{opacity:0}']){
  await page.setContent(markup+'<style>'+css+'</style>')
  assert.deepEqual(await readVisiblePriceCrop(page,{ocr,guard}),{state:'not_found'})
 }
 await page.setContent(markup)
 await page.locator('#outer').evaluate(e=>e.setAttribute('aria-hidden','true'))
 assert.deepEqual(await readVisiblePriceCrop(page,{ocr,guard}),{state:'not_found'})
 assert.equal(calls,0)
 await page.setContent(markup)
 assert.deepEqual(await readVisiblePriceCrop(page,{ocr,guard}),{state:'observed',priceCents:1290,confidence:95})
 assert.equal(calls,1)
}))

test('OCR refuses a nested starting, per-unit, installment or struck price before capture',async()=>{
 for(const flags of [{context:{before:'From'}},{context:{after:'/ pieza'}},{context:{after:'12x'}},{context:{after:'per month'}},{context:{after:'to BRL 99.00'}},{struck:true}]){
  const f=syntheticCropFixture(flags)
  assert.deepEqual(await readVisiblePriceCrop(f.page,{ocr:f.ocr,guard:async()=>{}}),{state:'not_found'},JSON.stringify(flags))
  assert.equal(f.captures(),0)
  assert.equal(f.analyses(),0)
 }
 const f=syntheticCropFixture({context:{after:'Shipping BRL 5.00'}})
 assert.equal((await readVisiblePriceCrop(f.page,{ocr:f.ocr,guard:async()=>{}})).state,'observed')
 assert.equal(f.captures(),1)
})

test('real DOM: nested qualified and struck price crops are refused before OCR',{skip:!chrome},()=>fixture('',async page=>{
 let calls=0
 const ocr={status:()=>({ocr:{ready:true}}),analyse:async()=>{calls++;return ocrResult('R$ 12,90')}}
 const guard=async()=>{}
 const markup=tail=>'<div class="price--container"><span class="price-wrapper"><span class="price-inner"><span data-role="product-current-price" style="display:inline-block;width:130px;height:30px">R$ 12,90</span></span></span><small>'+tail+'</small></div>'
 for(const qualifier of ['/ pieza','12x','per month','to BRL 99.00']){
  await page.setContent(markup(qualifier))
  assert.deepEqual(await readVisiblePriceCrop(page,{ocr,guard}),{state:'not_found'})
 }
 await page.setContent(markup('')+'<style>.price-wrapper{text-decoration:line-through}</style>')
 assert.deepEqual(await readVisiblePriceCrop(page,{ocr,guard}),{state:'not_found'})
 assert.equal(calls,0)
 await page.setContent(markup(''))
 assert.deepEqual(await readVisiblePriceCrop(page,{ocr,guard}),{state:'observed',priceCents:1290,confidence:95})
 assert.equal(calls,1)
}))

test('a slow font load can settle before the single guarded price crop',{skip:!chrome},()=>fixture('',async page=>{
 let captures=0,loaded=0
 await page.route('**/*',async route=>{
  if(route.request().url()!=='https://fixture.invalid/delayed.woff')return route.abort()
  loaded++
  await new Promise(resolve=>setTimeout(resolve,2100))
  await route.abort().catch(()=>{})
 })
 await page.setContent('<div data-role="product-current-price" style="font-family:delayed,sans-serif;width:130px;height:30px">R$ 12,90</div>')
 const ocr={status:()=>({ocr:{ready:true}}),analyse:async()=>{captures++;return ocrResult('R$ 12,90')}}
 let checks=0
 const guard=async()=>{
  if(++checks===2)await page.evaluate(()=>{
   const font=new FontFace('delayed','url(https://fixture.invalid/delayed.woff)')
   document.fonts.add(font)
   font.load().catch(()=>{})
  })
 }
 const r=await readVisiblePriceCrop(page,{ocr,guard})
 assert.equal(loaded,1)
 assert.deepEqual(r,{state:'observed',priceCents:1290,confidence:95})
 assert.equal(captures,1)
 assert.ok(checks>=4)
}))
