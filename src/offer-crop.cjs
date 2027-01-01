'use strict'
// Visible product-price OCR is a secondary local observation. Never screenshot
// the full page, account, shipping controls, challenge, or arbitrary URLs.
const {parsePrice}=require('./offer-data.cjs')
const selector='[class*="price--current"],[class*="price-default--current"],[class*="product-price-value"],[class*="product-price--current"],[data-role="product-current-price"]'
// An element screenshot includes any overlapping page pixels. Reject
// unrelated content before capture, including pointer-events:none overlays.
function isolatedPrice(e){
 const sensitive='s,del,strike,input,textarea,select,form,[contenteditable],iframe,[role="dialog"],dialog,[aria-modal="true"],header,nav,footer,[class*="recommend" i],[class*="related" i],[class*="account" i],[class*="address" i],[class*="shipping" i],[class*="delivery" i],[class*="coupon" i],[class*="discount" i],[class*="cart" i],[class*="login" i],[class*="captcha" i]'
 const shown=node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'
 // The crop target needs stronger rendering evidence than the conservative
 // blocker/overlap checks. An opacity-zero layout box can expose different
 // pixels to an element screenshot. Keep blocking all overlapping boxes.
 const rendered=node=>shown(node)&&!node.closest('[hidden],[aria-hidden="true"],[inert]')&&
  node.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true
 if(!e.isConnected||!rendered(e)||e.closest(sensitive)||e.querySelector(sensitive))return false
 if(Array.from(e.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!rendered(child)))return false
 if(Array.from(document.querySelectorAll('dialog,[role="dialog"],[aria-modal="true"],input[type=password],iframe[src*="captcha" i],iframe[src*="login" i],#nocaptcha,[class*="captcha" i]')).some(shown))return false
 if(!/^(?:R\$|BRL)?[\s.,\d]*$/i.test(e.innerText.trim())||/\d{7}/.test(e.innerText))return false
 const adjacent=(el,dir)=>{for(let n=el[dir];n;n=n[dir]){const value=n.nodeType===3?n.textContent:n.nodeType===1&&shown(n)?n.innerText:'';if(value?.trim())return value.trim()}return ''}
 let scope=null
 for(let parent=e.parentElement,depth=0;parent&&depth<4&&!['BODY','HTML','MAIN'].includes(parent.tagName);parent=parent.parentElement,depth++)if(parent.matches?.('[class*="price" i],[data-role*="price" i],[data-testid*="price" i]'))scope=parent
 // Never crop just the number while excluding a nearby unit, installment
 // or starting-price qualification. Keep all prior isolation checks.
 for(let node=e,depth=0;node&&depth<5&&!['BODY','HTML','MAIN'].includes(node.tagName);node=node.parentElement,depth++){
  const before=adjacent(node,'previousSibling'),after=adjacent(node,'nextSibling')
  if(String(getComputedStyle(node).textDecorationLine||'').includes('line-through')||
     /(?:from|starting (?:at|from)|a partir de|desde|shipping|frete|env[ií]o|desconto|discount|coupon|cupom|tax|impostos?|total)\s*:?$/i.test(before)||
     /^(?:\/|per\b|por\b|each\b|cada\b|[-–—]|(?:to|a|até)\s+(?:R\$|BRL|\d)|\d+\s*[x×]|(?:in|em|en)\s+\d+\s*(?:[x×]|installments?|parcelas?|cuotas?)|monthly\b|mensal\b|mensual\b|installments?\b|parcelas?\b|cuotas?\b)/i.test(after))return false
  if(node===scope)break
 }
 const b=e.getBoundingClientRect()
 if(!b.width||!b.height||b.width>700||b.height>220||b.left<0||b.top<0||b.right>innerWidth||b.bottom>innerHeight)return false
 const nodes=document.body.querySelectorAll('*')
 if(nodes.length>15000)return false
 for(const other of nodes){
  if(other.contains(e)||e.contains(other))continue
  const r=other.getBoundingClientRect()
  if(r.width&&r.height&&r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top&&shown(other))return false
 }
 return true
}
async function readVisiblePriceCrop(page,{ocr=require('./visual-evidence.cjs'),guard}={}){
 if(typeof guard!=='function')throw new Error('A marketplace visibility guard is required.')
 await guard()
 try{if(ocr.status()?.ocr?.ready!==true)return {state:'unavailable'}}catch{return {state:'unavailable'}}
 const all=page.locator(selector);let boxes
 try{
  const count=await all.count();if(count>20)return {state:'ambiguous'}
  boxes=[]
  for(let i=0;i<count;i++){
   const candidate=await all.nth(i).elementHandle({timeout:1500})
   if(await candidate.isVisible()&&await candidate.evaluate(isolatedPrice)){
    const bounds=await candidate.boundingBox()
    if(bounds&&bounds.width>0&&bounds.height>0&&bounds.width<=700&&bounds.height<=220)boxes.push({candidate,bounds})
   }
  }
 }catch{return {state:'failed'}}
 if(!boxes.length)return {state:'not_found'}
 if(boxes.length!==1)return {state:'ambiguous'}
 await guard()
 let bytes
 try{
  const {candidate}=boxes[0]
  if(!await candidate.evaluate(isolatedPrice))return {state:'not_found'}
  // Playwright waits for fonts and a stable layout inside this timeout.
  // Allow a slow renderer to settle without retrying or widening the crop.
  bytes=await candidate.screenshot({type:'png',timeout:5000,scale:'css'})
  if(bytes.length>500*1024||!await candidate.evaluate(isolatedPrice))return {state:'failed'}
 }catch{return {state:'failed'}}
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
