'use strict'
const {MAX_CENTS}=require('./optimizer.js')
const validCents=value=>Number.isSafeInteger(value)&&value>=0&&value<=MAX_CENTS

// Shared by coupon outcomes and final budget review: unknown charges cannot
// become zero. A missing discount is allowed only if no saving is needed to
// reconcile the visible total.
function reconciles(summary){
 if(!summary||typeof summary!=='object')return false
 const {subtotal,shipping,tax,discount,total}=summary
 return [subtotal,shipping,tax,total].every(validCents)&&subtotal>0&&
  (discount===null||validCents(discount))&&subtotal+shipping+tax-(discount??0)===total
}

// The caller checks the marketplace origin, route and verification state.
// Keep all DOM text in the browser. Return only the five numeric fields.
async function readSummary(page){
 return page.evaluate(()=>{
  const empty={subtotal:null,shipping:null,tax:null,discount:null,total:null}
  const labels={
   subtotal:/^(?:(?:items?|products?|merchandise) )?subtotal(?: (?:dos? (?:produtos|itens)|de (?:los )?(?:productos|articulos)))?(?:\s*\(\d{1,4}\s*(?:items?|item|itens|produtos?|products?|articulos?)?\))?(?=\s|:|$)/,
   shipping:/^(?:shipping(?: cost| fee| fees| and handling)?|delivery fee|frete|custo (?:do|de) (?:frete|envio)|valor do frete|taxa de entrega|envio|gastos de envio|costo de envio)(?=\s|:|$)/,
   duty:/^(?:imposto de importacao(?: \(ii\))?|ii(?: \(imposto de importacao\))?|import duty)(?: \(\d{1,2}(?:[.,]\d{1,2})?%\))?(?=\s|:|$)/,
   icms:/^(?:icms|imposto estadual \(icms\))(?: \(\d{1,2}(?:[.,]\d{1,2})?%\))?(?=\s|:|$)/,
   tax:/^(?:tax(?:es)?|import tax(?:es)?|total de impostos|impostos \(ii \+ icms\)|impostos?(?: de importacao)?|taxas? de importacao|impuestos?(?: de importacion)?|tributos?)(?=\s|:|$)/,
   discount:/^(?:(?:total |order )?discounts?|descontos?(?: totais| total)?|descuentos?(?: totales| total)?)(?=\s|:|$)/,
   total:/^(?:grand total|order total|total amount|amount to pay|total payable|total \(brl\)|total(?: do pedido| del pedido| a pagar| geral| da compra)?)(?=\s|:|$)/
  }
  const normalize=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase()
  function amount(key,raw){
   let value=raw.replace(/^\s*:?\s*/,'')
   if(key==='shipping'&&/^(?:free(?: shipping)?|gratis|gratuito|gratuita)$/.test(value))return 0
   if(key==='discount')value=value.replace(/^[-−]\s*/,'')
   const m=/^(?:r\$|brl)\s*([\d.,]+)$/.exec(value.replace(/\s*([.,])\s*/g,'$1'))
   if(!m)return null
   // Accept localized grouped thousands only with an explicit fraction.
   const number=m[1]
   if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+,\d\d|\d{1,3}(?:,\d{3})+\.\d\d|\d+[.,]\d\d)$/.test(number))return null
   const cents=Number(/[.,]/.test(number)?number.replace(/[.,]/g,''):number+'00')
   return Number.isSafeInteger(cents)&&cents<=1e12?cents:null
  }
  const exclude='input,select,textarea,button,iframe,script,style,svg,del,s,strike,dialog,[role="dialog"],[hidden],[aria-hidden="true"],[inert],[contenteditable],[class*="address" i],[class*="payment" i],[class*="account" i],[class*="recommend" i],[class*="recipient" i],[class*="contact" i],[class*="captcha" i]'
  function visible(el){
   if(el.closest(exclude)||!el.getClientRects().length)return false
   const style=getComputedStyle(el)
   return style.visibility==='visible'&&!style.textDecorationLine.includes('line-through')&&el.checkVisibility({opacityProperty:true,visibilityProperty:true})
  }
  const selector='.summary,#order-summary,#orderSummary,.order-price,.checkout-total,[class*="summary--summary" i],[class*="order-summary" i],[class*="ordersummary" i],[class*="order_summary" i],[class*="checkout-summary" i],[class*="price-summary" i],[class*="summary--container" i],[class*="summary--wrap" i],[class*="summary--root" i],[data-testid*="summary" i],[data-role*="summary" i]'
  const candidates=[...document.querySelectorAll(selector)].filter(visible)
  for(const heading of document.querySelectorAll('h1,h2,h3,h4,[role="heading"]')){
   if(!visible(heading)||!/^(?:order summary|resumo do pedido|resumen del pedido)$/.test(normalize(heading.innerText)))continue
   const area=heading.closest(selector)||heading.closest('aside,section,article')||heading.parentElement
   if(area&&area!==document.body&&visible(area))candidates.push(area)
  }
  const roots=[...new Set(candidates)].filter(el=>!candidates.some(other=>other!==el&&other.contains(el)))
  if(roots.length!==1||roots[0].matches('html,body')||roots[0].querySelectorAll('*').length>600)return empty
  const seen=new Map()
  function record(key,value){
   if(seen.has(key)&&seen.get(key)!==value)value=null
   seen.set(key,value)
  }
  // Defer committing child rows until their enclosing visible context is
  // checked. A nested block such as <div>Free shipping</div><small>over ...
  // </small> is not an unconditional zero. Never discard unclaimed text
  // before assessing the candidates it may qualify.
  const headingText=/^(?:order summary|price details|resumo do pedido|resumo da compra|detalhes do preco|resumen del pedido|detalles del precio)$/
  function labelOnly(text){
   for(const [key,pattern] of Object.entries(labels)){
    const m=pattern.exec(text)
    if(m&&/^\s*:?$/.test(text.slice(m[0].length)))return key
   }
   return null
  }
  function visibleText(el){
   const parts=[]
   for(const node of el.childNodes){
    if(node.nodeType===3){if(node.data.trim())parts.push(normalize(node.data))}
    else if(node.nodeType===1&&visible(node))parts.push(visibleText(node))
   }
   return parts.filter(Boolean).join(' ')
  }
  function scan(el){
   const parts=[],rows=[],paired=new Set()
   for(const node of el.childNodes){
    if(node.nodeType===3){if(node.data.trim())parts.push(normalize(node.data))}
    else if(node.nodeType===1&&visible(node)&&!paired.has(node)){
     // A definition-list pair is one row: read the entire visible value,
     // including nested modifiers, once and never re-scan the DD separately.
     if(node.tagName==='DT'&&node.nextElementSibling?.tagName==='DD'&&visible(node.nextElementSibling)){
      const key=labelOnly(visibleText(node))
      if(key){
       rows.push({key,value:amount(key,visibleText(node.nextElementSibling))})
       paired.add(node.nextElementSibling)
       continue
      }
     }
     const child=scan(node)
     rows.push(...child.rows)
     if(child.text)parts.push(child.text)
    }
   }
   const text=parts.join(' ')
   if(rows.length){
    // A repeated label and a recognized summary heading are structural.
    // Any other unresolved text can qualify the values in this group.
    // Keep ambiguity local to the containing group; surrounding separate
    // rows still retain their own evidence.
    const repeated=labelOnly(text)
    const taxGroup=repeated==='tax'&&rows.every(row=>['tax','icms','duty'].includes(row.key))
    const clean=!text||headingText.test(text)||taxGroup||repeated&&rows.every(row=>row.key===repeated)
    return {text:'',rows:clean?rows:rows.map(row=>({key:row.key,value:null}))}
   }
   // A long unparsed fragment is ambiguity, not an empty string.
   if(text.length>160)return {text:'[unparsed visible text]',rows:[]}
   if(headingText.test(text)&&el.matches('h1,h2,h3,h4,[role="heading"]'))return {text:'',rows:[]}
   if(text==='free shipping'&&el.matches('li,p,div,tr,section,aside'))return {text:'',rows:[{key:'shipping',value:0}]}
   for(const [key,pattern] of Object.entries(labels)){
    const label=pattern.exec(text)
    if(!label)continue
    const value=text.slice(label[0].length).trim()
    if(!value||value===':'||el.matches('span,b,strong,em,i,small')&&el!==roots[0])return {text,rows:[]}
    return {text:'',rows:[{key,value:amount(key,value)}]}
   }
   return {text,rows:[]}
  }
  for(const {key,value} of scan(roots[0]).rows)record(key,value)
  // Explicit Brazilian duty and ICMS rows describe one combined charge.
  // Both must be present, including explicit zeros. An aggregate, if
  // displayed alongside them, must reconcile to the cent.
  if(seen.has('duty')||seen.has('icms')){
   const duty=seen.get('duty'),icms=seen.get('icms')
   const combined=Number.isSafeInteger(duty)&&Number.isSafeInteger(icms)?duty+icms:null
   record('tax',combined!=null&&combined<=1e12?combined:null)
   seen.delete('duty')
   seen.delete('icms')
  }
  return {...empty,...Object.fromEntries(seen)}
 })
}
module.exports={readSummary,reconciles}
