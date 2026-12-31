'use strict'
const {reconciles}=require('./checkout-summary.cjs')

function parseCodes(text){
 if(typeof text!=='string')throw Error('Enter one coupon code per line.')
 const codes=new Map()
 for(const line of text.split(/\r\n?|\n/)){
  const code=line.trim()
  if(!code)continue
  if(!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(code))throw Error('Use plain coupon codes, one per line.')
  if(!codes.has(code.toUpperCase()))codes.set(code.toUpperCase(),code)
 }
 return [...codes.values()]
}

const field=/^(?:(?:enter|type|add|use|insira|digite|adicione|introduce|introduzca|ingrese|agrega|añade) (?:(?:your|a|the|o|seu|um|tu|el|un) )?)?(?:(?:promo(?:tional)?|coupon|discount|voucher)(?: code)?|c[óo]digo (?:promocional|de (?:cupom|cup[oó]n|desconto|descuento)|do cupom|del cup[oó]n)|cupom(?: de desconto)?|cup[oó]n(?: de descuento)?)[ :.!]*$/i
const apply=/^(?:apply(?: (?:promo code|code|coupon|discount code|voucher))?|aplicar(?: (?:cupom|cup[oó]n|c[óo]digo(?: promocional)?))?)$/i
const rejected=/(?:promo(?:tional)? code|coupon|discount code|voucher|cupom|cup[oó]n|c[óo]digo).{0,55}(?:invalid|expired|not valid|not applicable|already used|cannot be applied|does not apply|inv[áa]lid|expirad|vencid|n[ãa]o [ée] v[áa]lido|n[ãa]o se aplica|no es v[áa]lido|no se aplica|caducad)|(?:invalid|expired) (?:promo(?:tional)? code|coupon|voucher|discount code)|^(?:invalid code|c[óo]digo inv[áa]lido)[.!]?$/i
const accepted=/(?:promo(?:tional)? code|coupon|discount code|voucher|cupom|cup[oó]n|c[óo]digo) (?:was |has been |successfully |foi |se ha )?(?:applied|aplicado)\b/i
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const busy=new WeakSet()

function couponFields(page){
 return page.getByRole('textbox',{name:field}).or(page.getByPlaceholder(field))
  .and(page.locator('input:visible:not([type]),input[type=text i]:visible'))
}

async function controls(page){
 const fields=couponFields(page)
 if(await fields.count()!==1)throw Error('Find one visible promo code field in the order review.')
 const input=await fields.elementHandle({timeout:1200})
 if(!await input.isEditable())throw Error('The promo code field is unavailable.')
 // Walk up to the nearest container with a button. Never use a generic
 // page-wide Apply button, a link or a form submission.
 let container=fields.locator('..')
 for(let depth=0;depth<4;depth++,container=container.locator('..')){
  if(await container.evaluate(el=>el.matches('body,html,main,[role=main]'))||await container.locator('input:visible').count()!==1)break
  const candidates=container.getByRole('button',{name:apply}).filter({visible:true})
  if(!await candidates.count())continue
  if(await candidates.count()!==1)break
  const button=await candidates.elementHandle({timeout:1200})
  if(!await button.isEnabled())break
  const caption=await button.evaluate((el,input)=>{
   if(el.tagName!=='BUTTON'||el.closest('a,[aria-disabled=true],[inert]')||el.querySelector('a,button,input')||
      el.hasAttribute('formaction')||el.hasAttribute('form')||el.type==='reset'||(el.form&&el.type!=='button'))return null
   if(!input.isConnected||!el.isConnected||[input,el].some(node=>{
    for(let p=node;p;p=p.parentElement)if(getComputedStyle(p).opacity==='0')return true
    return false
   }))return null
   return el.innerText.trim().replace(/\s+/g,' ')
  },input)
  if(!caption||!apply.test(caption))break
  return {input,button}
 }
 throw Error('No unique, safe coupon Apply button is available.')
}

// A stale error or success banner from a previous code is not a new result.
async function notice(page,pattern){
 const matches=page.getByText(pattern).filter({visible:true})
 if(await matches.count()!==1)return null
 const element=await matches.elementHandle({timeout:500})
 return {element,text:await element.innerText()}
}
async function fresh(page,pattern,previous){
 const next=await notice(page,pattern)
 if(!next)return false
 return !previous||next.text!==previous.text||!await next.element.evaluate((el,old)=>el===old,previous.element)
}

function assess(before,after,denied,acceptedNow){
 if(denied&&acceptedNow)return 'pending'
 // A banner alone cannot verify the prices for subsequent coupon attempts.
 // Keep the same basket and delivery basis, and require both complete visible
 // summaries to reconcile before recording/continuing a comparison.
 if(!reconciles(before)||!reconciles(after))return 'pending'
 const same=key=>before[key]===after[key]
 if(!['subtotal','shipping','tax'].every(same))return 'pending'
 if(denied)return ['discount','total'].every(same)?'rejected':'pending'
 if(!(after.discount>0))return 'pending'
 if(acceptedNow)return 'applied'
 const saved=before.total-after.total
 return saved!==0&&saved===after.discount-(before.discount??0)?'applied':'pending'
}

async function testCodes(page,{codes,check,read,delayMs=1600,onResult}){
 if(!Array.isArray(codes)||codes.some(c=>typeof c!=='string'||parseCodes(c)[0]!==c)||
    ![check,read,onResult].every(f=>typeof f==='function')||!Number.isFinite(delayMs)||delayMs<0)throw Error('Invalid coupon test options.')
 if(busy.has(page))throw Error('A coupon check is already in progress.')
 let checkFailure
 const guard=async()=>{
  // The host validates the exact review route, blocks and manual checks.
  try{await check()}catch(error){checkFailure=error;throw error}
  const url=new URL(page.url())
  if(url.protocol!=='https:'||url.port||url.username||url.password||!/(^|\.)aliexpress\.com$/i.test(url.hostname)||/cart/i.test(url.pathname))
   throw Error('Open the AliExpress order review before checking coupons.')
 }
 busy.add(page)
 try{
  let previousCode=null
  for(const code of parseCodes(codes.join('\n'))){
   if(previousCode)await sleep(delayMs)
   await guard()
   const before=await read()
   // No attempt is recorded when the prerequisite review is incomplete;
   // the user can resolve it and then retry this untouched code.
   if(!reconciles(before))throw Error('Review the complete BRL order summary before checking coupons.')
   let summary=before,status='pending',sent=false
   try{
    await guard()
    // Apply can start disabled until the field has been filled.
    const fields=couponFields(page)
    if(await fields.count()!==1)throw Error('Coupon input unavailable.')
    const input=await fields.elementHandle({timeout:1200})
    if(!await input.isEditable()||!await input.evaluate(el=>{
     if(el.closest('[aria-hidden=true],[inert],a')||el.autocomplete.startsWith('cc-'))return false
     for(let p=el;p;p=p.parentElement)if(getComputedStyle(p).opacity==='0')return false
     return true
    }))throw Error('Coupon input unavailable.')
    const value=await input.inputValue()
    if(value&&value!==previousCode)throw Error('Coupon input already in use.')
    await guard()
    await input.fill(code,{timeout:1500})
    await guard()
    const oldError=await notice(page,rejected),oldSuccess=await notice(page,accepted)
    await guard()
    const {input:current,button}=await controls(page)
    if(await current.inputValue()!==code||!apply.test((await button.innerText()).trim()))throw Error('Coupon controls changed.')
    sent=true
    await button.click({timeout:1800})
    let prior=null
    for(let i=0;i<16;i++){
     await guard()
     await sleep(220)
     await guard()
     summary=await read()
     const result=assess(before,summary,await fresh(page,rejected,oldError),await fresh(page,accepted,oldSuccess))
     const sample=JSON.stringify([result,summary])
     if(result!=='pending'&&sample===prior){status=result;break}
     prior=sample
    }
    await guard()
   }catch(error){
    if(sent)await onResult({code,status:'pending',summary})
    if(error===checkFailure||error?.checkout||['BLOQUEADO','VERIFICAR'].includes(error?.message))throw error
    await guard()
    throw Error('Coupon check interrupted. Review the visible promo field and total manually.')
   }
   await onResult({code,status,summary})
   if(status==='pending')break
   previousCode=code
  }
 }finally{busy.delete(page)}
}

module.exports={parseCodes,testCodes,assessCoupon:assess}
