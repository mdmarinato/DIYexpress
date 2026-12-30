'use strict'
// Visible product-price OCR is a secondary local observation. Never screenshot
// the full page, account, shipping controls, challenge, or arbitrary URLs.
const {parsePrice}=require('./offer-data.cjs')
const selector='[class*="price--current"],[class*="price-default--current"],[class*="product-price-value"],[class*="product-price--current"],[data-role="product-current-price"]'
async function readVisiblePriceCrop(page,{ocr=require('./visual-evidence.cjs'),guard}={}){
 if(typeof guard!=='function')throw new Error('A marketplace visibility guard is required.')
 await guard()
 try{if(ocr.status()?.ocr?.ready!==true)return {state:'unavailable'}}catch{return {state:'unavailable'}}
 const all=page.locator(selector);let boxes
 try{
  const count=await all.count();if(count>20)return {state:'ambiguous'}
  boxes=[]
  for(let i=0;i<count;i++){
   const candidate=all.nth(i)
   if(await candidate.isVisible()&&!await candidate.evaluate(e=>!!e.closest('[class*="recommend"],[class*="related"],header,nav,footer,[role="dialog"],[aria-modal="true"]'))){
    const bounds=await candidate.boundingBox()
    if(bounds&&bounds.width>0&&bounds.height>0&&bounds.width<=700&&bounds.height<=220)boxes.push({candidate,bounds})
   }
  }
 }catch{return {state:'failed'}}
 if(!boxes.length)return {state:'not_found'}
 if(boxes.length!==1)return {state:'ambiguous'}
 await guard()
 let bytes
 try{bytes=await boxes[0].candidate.screenshot({type:'png',timeout:1500,scale:'css'});if(bytes.length>500*1024)return {state:'failed'}}catch{return {state:'failed'}}
 await guard()
 let recognized
 try{recognized=await ocr.analyse({bytes,engines:{ocr:true,barcode:false}})}catch{return {state:'failed'}}
 await guard()
 if(recognized?.engineStatus?.ocr!=='ok')return {state:'failed'}
 // Require a single literal currency amount with high recognition confidence.
 // Never treat a range, suffix, shipping or arbitrary recognized text as price.
 const rows=(recognized.extractedMarkings||[]).filter(x=>typeof x.text==='string'&&x.text.trim())
 if(rows.length!==1)return {state:'ambiguous'}
 const r=rows[0],text=r.text.trim()
 if(!Number.isFinite(r.confidence)||r.confidence<85||r.confidence>100||!/^(?:R\$|BRL)\s*\d{1,10}(?:[.,]\d{2})$/i.test(text))return {state:'ambiguous'}
 const priceCents=parsePrice(text);if(!Number.isSafeInteger(priceCents)||priceCents<=0)return {state:'ambiguous'}
 return {state:'observed',priceCents,confidence:r.confidence}
}
module.exports={readVisiblePriceCrop}
