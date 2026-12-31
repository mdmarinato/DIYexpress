'use strict'
const {reconciles}=require('./checkout-summary.cjs')

const {parseCodes,MAX_TEXT_LENGTH,remainingCodes}=require('./coupon-rules.js')

const field=/^(?:(?:enter|type|add|use|insira|digite|adicione|introduce|introduzca|ingrese|agrega|añade) (?:(?:your|a|the|o|seu|um|tu|el|un) )?)?(?:(?:promo(?:tional)?|coupon|discount|voucher)(?: code)?|c[óo]digo (?:promocional|de (?:cupom|cup[oó]n|desconto|descuento)|do cupom|del cup[oó]n)|cupom(?: de desconto)?|cup[oó]n(?: de descuento)?)[ :.!]*$/i
const apply=/^(?:apply(?: (?:promo code|code|coupon|discount code|voucher))?|aplicar(?: (?:cupom|cup[oó]n|c[óo]digo(?: promocional)?))?)$/i
const rejected=/(?:promo(?:tional)? code|coupon|discount code|voucher|cupom|cup[oó]n|c[óo]digo).{0,55}(?:invalid|expired|not valid|not applicable|already used|cannot be applied|does not apply|inv[áa]lid|expirad|vencid|n[ãa]o [ée] v[áa]lido|n[ãa]o se aplica|no es v[áa]lido|no se aplica|caducad)|(?:invalid|expired) (?:promo(?:tional)? code|coupon|voucher|discount code)|^(?:invalid code|c[óo]digo inv[áa]lido)[.!]?$/i
const accepted=/(?:promo(?:tional)? code|coupon|discount code|voucher|cupom|cup[oó]n|c[óo]digo) (?:was |has been |successfully |foi |se ha )?(?:applied|aplicado)\b/i
// A match inside a question, a negation or instructions is ambiguous.
const positive=new RegExp('^(?:(?:your|the|seu|o|tu|el) )?'+accepted.source+'(?: successfully| com sucesso| con [ée]xito| correctamente)?$','i')
const sameAmounts=(a,b)=>['subtotal','shipping','tax','discount','total'].every(key=>a[key]===b[key])
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const busy=new WeakSet()

function couponFields(page){
 return page.getByRole('textbox',{name:field}).or(page.getByPlaceholder(field))
  .and(page.locator('input:visible:not([type]),input[type=text i]:visible'))
}

// Resolve both controls before typing, even when Apply starts disabled. Keep
// the same native nodes, local container and labels across input handlers.
async function controls(page,pinned){
 const fields=couponFields(page)
 const input=await fields.elementHandle({timeout:1200})
 const handles=[input]
 try{
  if(!await input.isEditable())throw Error('The promo code field is unavailable.')
  let container=fields.locator('..')
  for(let depth=0;depth<4;depth++,container=container.locator('..')){
   if(await container.evaluate(el=>el.matches('body,html,main,[role=main]'))||await container.locator('input:visible').count()!==1)break
   const candidates=container.getByRole('button',{name:apply}).filter({visible:true})
   if(!await candidates.count())continue
   const button=await candidates.elementHandle({timeout:1200})
   handles.push(button)
   const area=await container.elementHandle({timeout:1200})
   handles.push(area)
   if(pinned&&!await button.isEnabled())break
   const identity=await button.evaluate((el,{input,area,pinned})=>{
    const rendered=node=>node.isConnected&&!node.closest('[hidden],[aria-hidden="true" i],[inert],a,[class*="payment" i],[class*="order-submit" i]')&&
     node.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&
     Array.from(node.getClientRects()).some(rect=>rect.width>0&&rect.height>0)
    if(pinned&&(el!==pinned.button||input!==pinned.input||area!==pinned.area))return null
    if(!area.contains(el)||!area.contains(input)||!rendered(el)||!rendered(input)||
       input.closest('[aria-disabled="true" i]')||/\bcc-/i.test(input.autocomplete)||
       el.tagName!=='BUTTON'||el.closest('fieldset[disabled]')||el.querySelector('a,button,input,select,textarea')||
       el.hasAttribute('formaction')||el.hasAttribute('form')||el.type==='reset'||(el.form&&el.type!=='button')||
       (pinned&&(el.disabled||el.closest('[aria-disabled="true" i]'))))return null
    if(Array.from(el.querySelectorAll('*')).some(child=>child.textContent.trim()&&!rendered(child)))return null
    return [el.innerText.trim().replace(/\s+/g,' '),el.getAttribute('aria-label'),input.placeholder,input.getAttribute('aria-label')]
   },{input,area,pinned})
   if(!identity||!apply.test(identity[0])||(pinned&&JSON.stringify(identity)!==JSON.stringify(pinned.identity)))break
   if(pinned)return
   const bound={input,button,area,identity}
   handles.length=0
   return bound
  }
  throw Error('No unique, safe coupon Apply button is available.')
 }finally{await Promise.all(handles.map(h=>h.dispose().catch(()=>{})))}
}

// Rendering libraries may replace a banner without changing its message.
// Compare normalized visible text, not node identity or Playwright :visible,
// which deliberately includes fully transparent elements.
async function notices(page,pattern){
 return page.getByText(pattern).evaluateAll((nodes,source)=>{
  const rendered=node=>node.isConnected&&!node.closest('[hidden],[aria-hidden="true" i],[inert],del,strike,s,script,style,template')&&
   node.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true&&
   Array.from(node.getClientRects()).some(rect=>rect.width>0&&rect.height>0)
  const result=[],pattern=new RegExp(source,'i')
  for(const node of nodes){
   if(!rendered(node)||Array.from(node.querySelectorAll('*')).some(child=>child.textContent.trim()&&!rendered(child)))continue
   const text=node.innerText?.trim().replace(/\s+/g,' ').toLowerCase()
   if(text&&pattern.test(text))result.push(text.replace(/[.!]+$/,''))
  }
  return result
 },pattern.source)
}
async function messages(page){
 const [errors,successes]=await Promise.all([notices(page,rejected),notices(page,accepted)])
 return {errors,successes}
}
function outcome(before,summary,previous,current){
 const {errors,successes}=current
 if(errors.length>1||successes.length>1||successes.some(text=>!positive.test(text)))return 'pending'
 const fresh=(key,list)=>list.length===1&&!previous.some(sample=>sample[key].includes(list[0]))
 return assess(before,summary,fresh('errors',errors),fresh('successes',successes))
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
 if(!Array.isArray(codes)||codes.length>MAX_TEXT_LENGTH||codes.some(c=>typeof c!=='string'||parseCodes(c)[0]!==c)||
    ![check,read,onResult].every(f=>typeof f==='function')||!Number.isFinite(delayMs)||delayMs<0)throw Error('Invalid coupon test options.')
 const normalized=parseCodes(codes.join('\n'))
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
  let previousCode=null,previousAmounts=null
  for(const code of normalized){
   if(previousCode)await sleep(delayMs)
   await guard()
   const before=await read()
   // No attempt is recorded when the prerequisite review is incomplete;
   // the user can resolve it and then retry this untouched code.
   if(!reconciles(before))throw Error('Review the complete BRL order summary before checking coupons.')
   // The next code is authorized for the same order, even if the site
   // refreshes amounts after an apparently settled response.
   if(previousAmounts&&!sameAmounts(previousAmounts,before))throw Error('The order changed between coupon trials.')
   let summary=before,status='pending',sent=false
   try{
    await guard()
    const bound=await controls(page)
    const previous=[]
    try{
     const {input,button}=bound
     const value=await input.inputValue()
     if(value&&value!==previousCode)throw Error('Coupon input already in use.')
     previous.push(await messages(page))
     await guard()
     await input.fill(code,{timeout:1500})
     await guard()
     const ready=await read()
     if(!reconciles(ready)||!sameAmounts(before,ready))
      throw Error('The order changed while entering the code.')
     previous.push(await messages(page))
     await guard()
     await controls(page,bound)
     if(await input.inputValue()!==code)throw Error('Coupon controls changed.')
     sent=true
     await button.click({timeout:1800})
    }finally{
     await Promise.all([bound.input,bound.button,bound.area].map(h=>h.dispose().catch(()=>{})))
    }
    let prior=null
    for(let i=0;i<16;i++){
     await guard()
     await sleep(220)
     await guard()
     summary=await read()
     const current=await messages(page)
     const result=outcome(before,summary,previous,current)
     const sample=JSON.stringify([result,summary,current])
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
   previousAmounts={...summary}
   await onResult({code,status,summary})
   if(status==='pending')break
   previousCode=code
  }
 }finally{busy.delete(page)}
}

module.exports={parseCodes,remainingCodes,testCodes,assessCoupon:assess,couponOutcome:outcome}
