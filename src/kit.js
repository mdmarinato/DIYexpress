/* DIYexpress 3: contagem explícita da composição do kit e histórico local. */
;(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.PatchKit=factory()})(typeof globalThis==='undefined'?globalThis:this,function(){
'use strict'
const safe=(x)=>Number.isSafeInteger(x)&&x>=0?x:0
function composition(lot,missing={}){
 const counts=Object.entries(lot.parts||{}).filter(([k,n])=>/^[A-Z][A-Z0-9_-]{0,31}$/.test(k)&&Number.isSafeInteger(n)&&n>0)
 const mapped=counts.reduce((a,[,n])=>a+n,0),declared=safe(lot.packSize),useful=counts.reduce((a,[k,n])=>a+Math.min(n,safe(missing[k])),0)
 const itemPrice=safe(lot.priceCents),deliveryKnown=Number.isSafeInteger(lot.deliveredCents)||Number.isSafeInteger(lot.shippingCents)&&Number.isSafeInteger(lot.taxCents)
 const estimate=Number.isSafeInteger(lot.deliveredCents)?lot.deliveredCents:Math.max(0,itemPrice-(lot.discountApplied?safe(lot.discountCents):0))+safe(lot.shippingCents)+safe(lot.taxCents)
 return {mapped,declared,useful,unmapped:Math.max(0,declared-mapped),excess:Math.max(0,mapped-useful),inconsistent:declared>0&&mapped>declared,costCents:estimate,deliveryKnown,costUsefulCents:useful&&itemPrice>0?Math.round(estimate/useful):null,components:counts.map(([code,qty])=>({code,qty,useful:Math.min(qty,safe(missing[code])),excess:Math.max(0,qty-safe(missing[code]))}))}
}
function keyOf(x){return [String(x.id||''),String(x.variant||'').trim().toLowerCase(),String(x.seller||'').trim().toLowerCase()].join('|')}
function record(history,lot){
 if(!lot.id||!lot.variant||!Number.isSafeInteger(lot.priceCents)||lot.priceCents<=0)return history
 const key=keyOf(lot),safeDate=lot.date&&Number.isFinite(Date.parse(lot.date))?new Date(lot.date).toISOString():new Date().toISOString()
 const point={date:safeDate,priceCents:lot.priceCents,deliveredCents:Number.isSafeInteger(lot.deliveredCents)?lot.deliveredCents:null,source:'conferência manual'}
 const old=Array.isArray(history[key])?history[key]:[]
 const next={...history,[key]:[...old,point].slice(-30)}
 if(Object.keys(next).length>200)delete next[Object.keys(next)[0]]
 return next
}
function trend(points=[]){
 const prices=points.filter(x=>Number.isSafeInteger(x.priceCents)&&x.priceCents>0).slice().sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))
 if(!prices.length)return null
 const first=prices[0].priceCents,last=prices.at(-1).priceCents
 return {points:prices.length,first,last,min:Math.min(...prices.map(x=>x.priceCents)),max:Math.max(...prices.map(x=>x.priceCents)),delta:last-first}
}
return Object.freeze({composition,keyOf,record,trend})
})
