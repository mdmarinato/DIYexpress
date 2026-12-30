/* DIYexpress 3: contagem explícita da composição do kit e histórico local. */
;(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./sourcing.js'));else root.PatchKit=factory(root.PatchSourcing)})(typeof globalThis==='undefined'?globalThis:this,function(S){
'use strict'
const safe=(x)=>Number.isSafeInteger(x)&&x>=0?x:0
function composition(lot,missing={}){
 const counts=Object.entries(lot.parts||{}).filter(([k,n])=>/^[A-Z][A-Z0-9_-]{0,31}$/.test(k)&&Number.isSafeInteger(n)&&n>0)
 const mapped=counts.reduce((a,[,n])=>a+n,0),declared=safe(lot.packSize),useful=counts.reduce((a,[k,n])=>a+Math.min(n,safe(missing[k])),0)
 const itemPrice=safe(lot.priceCents),deliveryKnown=Number.isSafeInteger(lot.deliveredCents)||Number.isSafeInteger(lot.shippingCents)&&Number.isSafeInteger(lot.taxCents)
 const estimate=Number.isSafeInteger(lot.deliveredCents)?lot.deliveredCents:Math.max(0,itemPrice-(lot.discountApplied?safe(lot.discountCents):0))+safe(lot.shippingCents)+safe(lot.taxCents)
 return {mapped,declared,useful,unmapped:Math.max(0,declared-mapped),excess:Math.max(0,mapped-useful),inconsistent:declared>0&&mapped>declared,costCents:estimate,deliveryKnown,costUsefulCents:useful&&itemPrice>0?Math.round(estimate/useful):null,components:counts.map(([code,qty])=>({code,qty,useful:Math.min(qty,safe(missing[code])),excess:Math.max(0,qty-safe(missing[code]))}))}
}
function keyOf(x){return [String(x.id||''),String(x.variant||'').trim().toLowerCase(),String(x.seller||'').trim().toLowerCase(),String(x.country||'')].join('|')}
function record(history,lot){
 if(!lot.id||!lot.variant||!Number.isSafeInteger(lot.priceCents)||lot.priceCents<=0)return history
 const key=keyOf(lot),safeDate=lot.date&&Number.isFinite(Date.parse(lot.date))?new Date(lot.date).toISOString():new Date().toISOString()
 const point={date:safeDate,priceCents:lot.priceCents,deliveredCents:Number.isSafeInteger(lot.deliveredCents)?lot.deliveredCents:null,source:'conferência manual',country:typeof lot.country==='string'?lot.country:null}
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

// One equipment: compare real pack outlay, never infer a price from a title.
const priced=n=>Number.isSafeInteger(n)&&n>0&&n<=1e12
const validId=id=>/^\d{7,20}$/.test(String(id||''))
const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[μµ]/g,'u').replace(/\s+/g,' ').trim()
function matches(code,text,term,known){
 const hints=S.recognise(String(text||'')).hints.map(h=>h.code)
 if(known)return hints.includes(code)&&hints.every(h=>h===code)
 const t=plain(term),v=plain(text)
 return t.length>=4&&(' '+v+' ').includes(' '+t+' ')
}
function quoteEquipment({need={},stock={},rows=[],lots=[],labels={},terms={},country=null}={}){
 const lines=[],usedIds=new Set();let subtotalCents=0,pricedTypes=0,missingTypes=0,deliveryPending=false
 for(const [code,required] of Object.entries(need)){
  if(!Number.isSafeInteger(required)||required<1)continue
  const owned=Math.min(required,safe(stock[code])),missing=required-owned,term=terms[code]||labels[code]||code
  const known=['BOARD','JUMP','P','J','HOLDER','CELL','OSC','SEQ','R10','R100','C10','C100','C1','E10','D'].includes(code)
  const line={code,label:labels[code]||code,term,required,owned,missing,leads:[],choice:null}
  lines.push(line);if(!missing)continue
  missingTypes++
  const options=[],other=region=>!!country&&!!region&&country!==region
  for(const x of lots){
   if(other(x.country)||!priced(x.priceCents)||!x.parts||Object.keys(x.parts).filter(k=>safe(x.parts[k])>0).length!==1||!safe(x.parts[code]))continue
   const quantity=x.parts[code],packs=Math.ceil(missing/quantity)
   if(packs>safe(x.maxPacks)||packs*quantity>Number.MAX_SAFE_INTEGER)continue
   const checked=!country||x.country===country&&x.countryVerified===true;const r=composition(checked?x:{...x,shippingCents:null,taxCents:null,deliveredCents:null},{[code]:missing})
   if(r.inconsistent||!priced(r.costCents)||!Number.isSafeInteger(r.costCents*packs))continue
   options.push({...x,quantity,packs,costCents:r.costCents*packs,surplus:packs*quantity-missing,deliveryPending:!r.deliveryKnown,confirmed:true})
  }
  for(const row of rows){
   if(!validId(row.id))continue
   const title=row.name||row.title||''
   const titleHints=S.recognise(title).hints
   const lead=known?titleHints.some(h=>h.code===code):plain(title).includes(plain(term))
   if(lead)line.leads.push(row)
   for(const o of (Array.isArray(row.offers)?row.offers:[])){
    const region=o.country||row.country,verified=!country||region===country&&o.countryVerified===true;if(other(region))continue;const quantity=safe(o.quantity??o.packQty)
    if(o.currency!=='BRL'||!priced(o.priceCents)||!quantity||!o.variant||!matches(code,o.variant,term,known))continue
    // A range or alternate variant is a lead, not a calculable pack.
    if(S.packHint(o.variant)?.ambiguous||/\b(?:ou|or)\b|\//i.test(o.variant))continue
    const packs=Math.ceil(missing/quantity),unit=verified&&priced(o.totalCents)?o.totalCents:o.priceCents+(verified?safe(o.shippingCents):0)
    if(!Number.isSafeInteger(unit*packs)||unit*packs>1e12)continue
    options.push({...row,...o,id:String(row.id),title,quantity,packs,costCents:unit*packs,surplus:packs*quantity-missing,deliveryPending:!verified||!priced(o.totalCents),confirmed:false})
   }
  }
  // Do not allocate the same apparent marketplace variant to another part.
  // Explicitly checked mixed kits belong to the separate global optimizer.
  const ordered=options.sort((a,b)=>a.costCents-b.costCents||Number(b.confirmed)-Number(a.confirmed)||Number(a.deliveryPending)-Number(b.deliveryPending)||a.surplus-b.surplus)
  line.choice=ordered.find(x=>!validId(x.id)||!usedIds.has(String(x.id)+'|'+String(x.variant).toLowerCase()))||null
  if(line.choice){
   if(validId(line.choice.id))usedIds.add(String(line.choice.id)+'|'+String(line.choice.variant).toLowerCase())
   if(!Number.isSafeInteger(subtotalCents+line.choice.costCents)||subtotalCents+line.choice.costCents>1e12){line.choice=null;continue}
   pricedTypes++;subtotalCents+=line.choice.costCents;deliveryPending||=line.choice.deliveryPending
  }
  line.leads=line.leads.slice(0,4)
 }
 return {lines,missingTypes,pricedTypes,subtotalCents,totalCents:pricedTypes===missingTypes?subtotalCents:null,deliveryPending:deliveryPending||pricedTypes<missingTypes}
}
return Object.freeze({composition,keyOf,record,trend,quoteEquipment})
})
