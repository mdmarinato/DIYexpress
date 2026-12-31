'use strict'

// The caller checks the marketplace origin, route and verification state.
// Keep all DOM text in the browser. Return only the five numeric fields.
async function readSummary(page){
 return page.evaluate(()=>{
  const empty={subtotal:null,shipping:null,tax:null,discount:null,total:null}
  const labels={
   subtotal:/^(?:(?:items?|products?|merchandise) )?subtotal(?: (?:dos? (?:produtos|itens)|de (?:los )?(?:productos|articulos)))?(?:\s*\(\d{1,4}\s*(?:items?|item|itens|produtos?|products?|articulos?)?\))?(?=\s|:|$)/,
   shipping:/^(?:shipping(?: cost| fee| fees| and handling)?|delivery fee|frete|custo (?:do|de) frete|envio|gastos de envio|costo de envio)(?=\s|:|$)/,
   tax:/^(?:tax(?:es)?|import tax(?:es)?|impostos?(?: de importacao)?|impuestos?(?: de importacion)?|tributos?)(?=\s|:|$)/,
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
  // Read the smallest row that contains both a label and its value.
  // Never search the page body for prices, read inputs or follow links.
  function scan(el){
   const parts=[]
   for(const node of el.childNodes){
    if(node.nodeType===3){if(node.data.trim())parts.push(normalize(node.data))}
    else if(node.nodeType===1&&visible(node)){
     const result=scan(node)
     if(result)parts.push(result)
    }
   }
   const text=parts.join(' ')
   if(text.length>160)return ''
   if(text==='free shipping'&&el.matches('li,p,div,tr,section,aside')){record('shipping',0);return ''}
   for(const [key,pattern] of Object.entries(labels)){
    const label=pattern.exec(text)
    if(!label)continue
    if(el.tagName==='DT'&&/^\s*:?$/.test(text.slice(label[0].length))&&el.nextElementSibling?.tagName==='DD'&&visible(el.nextElementSibling)){
     record(key,amount(key,scan(el.nextElementSibling)))
     return ''
    }
    const value=text.slice(label[0].length).trim()
    if(!value||value===':')return text
    if(el.matches('span,b,strong,em,i,small')&&el!==roots[0])return text
    record(key,amount(key,value))
    return ''
   }
   return text
  }
  scan(roots[0])
  return {...empty,...Object.fromEntries(seen)}
 })
}
module.exports={readSummary}
