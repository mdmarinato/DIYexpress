// Shared with the host. Keep only catalog counts and BRL cents, never a
// postal code, coupon, order, store URL or an arbitrary customer-entered name.
;(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./optimizer.js'))
 else root.DIYQuoteReview=factory(root.PatchOptimizer)
})(typeof globalThis!=='undefined'?globalThis:this,function(O){
'use strict'
const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<=O.MAX_CENTS
function history(rows){
 if(!Array.isArray(rows))return []
 const result=[]
 for(const r of rows.slice(0,20)){
  if(!r||typeof r.equipment!=='string'||(!Object.hasOwn(O.projects,r.equipment)&&!Object.hasOwn(O.presets,r.equipment)))continue
  if(!['pcb','breadboard'].includes(r.assembly)||typeof r.country!=='string'||!/^[A-Z]{2}$/.test(r.country)||
     !Number.isSafeInteger(r.at)||r.at<1||r.at>8640000000000000||!Array.isArray(r.parts)||!r.parts.length||r.parts.length>120)continue
  const parts=[]
  for(const pair of r.parts){
   if(!Array.isArray(pair)||typeof pair[0]!=='string'||!Object.hasOwn(O.labels,pair[0])||
      !Number.isSafeInteger(pair[1])||pair[1]<1||pair[1]>1000000)break
   parts.push([pair[0],pair[1]])
  }
  if(parts.length!==r.parts.length||new Set(parts.map(([code])=>code)).size!==parts.length)continue
  if(!Number.isInteger(r.priced)||r.priced<1||r.priced>parts.length||!amount(r.goods))continue
  const complete=r.priced===parts.length&&r.provisional===false
  result.push({at:r.at,equipment:r.equipment,assembly:r.assembly,country:r.country,parts,priced:r.priced,
   goods:r.goods,provisional:!complete,shipping:complete&&amount(r.shipping)?r.shipping:null,tax:complete&&amount(r.tax)?r.tax:null})
 }
 return result
}
function reason(line){
 if(!line.missing)return 'stock'
 const x=line.choice,d=line.diagnostics||{}
 if(line.budgetExcluded)return 'budget'
 if(!x){
  if(d.incompatibilidade)return 'spec'
  if(d.estoqueInsuficiente)return 'availability'
  if(d.moedaIncompativel)return 'currency'
  if(d.semVariante||d.variantesAmbiguas)return 'sku'
  if(d.semQuantidade||d.loteExcessivo)return 'pack'
  return 'price'
 }
 if(x.requiresPackReview)return 'pack'
 if(x.deliveryConflict)return 'conflict'
 if(x.packs!==1)return 'packs'
 if(!amount(x.shippingCents)&&!amount(x.taxCents))return 'fees'
 if(!amount(x.shippingCents))return 'shipping'
 if(!amount(x.taxCents))return 'tax'
 return 'quoted'
}
function counts(q){
 const summary={}
 for(const l of q.lines){const key=reason(l);summary[key]=(summary[key]||0)+1}
 return summary
}
function comparable(a,b){
 return !!a&&!!b&&!a.provisional&&!b.provisional&&a.equipment===b.equipment&&a.assembly===b.assembly&&
  a.country===b.country&&JSON.stringify(a.parts)===JSON.stringify(b.parts)
}
return Object.freeze({history,reason,counts,comparable})
})
