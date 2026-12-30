/* DIYexpress 3: contagem explícita da composição do kit e histórico local. */
;(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./sourcing.js'));else root.PatchKit=factory(root.PatchSourcing)})(typeof globalThis==='undefined'?globalThis:this,function(S){
'use strict'
const safe=(x)=>Number.isSafeInteger(x)&&x>=0?x:0
function composition(lot,missing={}){
 const counts=Object.entries(lot.parts||{}).filter(([k,n])=>/^[A-Z][A-Z0-9_-]{0,31}$/.test(k)&&Number.isSafeInteger(n)&&n>0)
 const mapped=counts.reduce((a,[,n])=>a+n,0),declared=safe(lot.packSize),useful=counts.reduce((a,[k,n])=>a+Math.min(n,safe(missing[k])),0)
 const itemPrice=Number.isSafeInteger(lot.priceCents)&&lot.priceCents>=0&&(lot.priceCents>0||lot.confirmedFree===true)?lot.priceCents:null,deliveryKnown=Number.isSafeInteger(lot.deliveredCents)&&lot.deliveredCents>=0||itemPrice!=null&&Number.isSafeInteger(lot.shippingCents)&&lot.shippingCents>=0&&Number.isSafeInteger(lot.taxCents)&&lot.taxCents>=0
 const merchandiseCents=itemPrice==null?null:Math.max(0,itemPrice-(lot.discountApplied?safe(lot.discountCents):0)),estimate=Number.isSafeInteger(lot.deliveredCents)&&lot.deliveredCents>=0?lot.deliveredCents:merchandiseCents==null?null:merchandiseCents+safe(lot.shippingCents)+safe(lot.taxCents)
 return {mapped,declared,useful,unmapped:Math.max(0,declared-mapped),excess:Math.max(0,mapped-useful),inconsistent:declared>0&&mapped>declared,costCents:estimate,merchandiseCents,deliveryKnown,costUsefulCents:useful&&estimate!=null?Math.round(estimate/useful):null,components:counts.map(([code,qty])=>({code,qty,useful:Math.min(qty,safe(missing[code])),excess:Math.max(0,qty-safe(missing[code]))}))}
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
function quoteEquipment({need={},stock={},rows=[],lots=[],labels={},terms={},country=null,deliveryEvidence=null}={}){
 const currentDelivery=(o,region,packs)=>packs===1&&!!country&&region===country&&o.countryVerified===true&&o.source==='vitrine AliExpress'&&deliveryEvidence?.country===country&&Number.isFinite(Date.parse(deliveryEvidence.since))&&Date.parse(o.date)>=Date.parse(deliveryEvidence.since);
 const lines=[],usedIds=new Set();let subtotalCents=0,merchandiseSubtotalCents=0,pricedTypes=0,missingTypes=0,deliveryPending=false,unverifiedImports=0
 for(const [code,required] of Object.entries(need)){
  if(!Number.isSafeInteger(required)||required<1)continue
  const owned=Math.min(required,safe(stock[code])),missing=required-owned,term=terms[code]||labels[code]||code
  const known=['BOARD','JUMP','P','J','HOLDER','CELL','OSC','SEQ','R10','R100','C10','C100','C1','E10','D'].includes(code)
  const line={code,label:labels[code]||code,term,required,owned,missing,leads:[],choice:null,alternatives:[],recommendation:null,comparisonBasis:null}
  lines.push(line);if(!missing)continue
  missingTypes++
  const options=[],other=region=>!!country&&!!region&&country!==region
  for(const x of lots){
   if(other(x.country)||!priced(x.priceCents)||!x.parts||Object.keys(x.parts).filter(k=>safe(x.parts[k])>0).length!==1||!safe(x.parts[code]))continue
   const quantity=x.parts[code],packs=Math.ceil(missing/quantity)
   if(packs>safe(x.maxPacks)||packs*quantity>Number.MAX_SAFE_INTEGER)continue
   // Manual and cached shipping remain useful leads, not current per-order evidence.
   const manualCurrent=packs===1&&country===x.country&&x.countryVerified===true&&Array.isArray(deliveryEvidence?.manualLots)&&deliveryEvidence.manualLots.includes(x);const base=manualCurrent?x:{...x,shippingCents:null,taxCents:null,deliveredCents:null};const r=composition(base,{[code]:missing})
   if(r.inconsistent||!priced(r.costCents)||!Number.isSafeInteger(r.costCents*packs))continue
   options.push({...base,quantity,packs,costCents:r.costCents*packs,surplus:packs*quantity-missing,deliveryPending:!r.deliveryKnown,merchandiseCents:r.merchandiseCents*packs,confirmed:true,confidence:'conferido',eligible:true})
  }
  for(const row of rows){
   if(!validId(row.id))continue
   const title=row.name||row.title||''
   const titleHints=S.recognise(title).hints
   const lead=known?titleHints.some(h=>h.code===code):plain(title).includes(plain(term))
   if(lead)line.leads.push(row)
   for(const o of (Array.isArray(row.offers)?row.offers:[])){
    const region=o.country||row.country;if(other(region))continue;const quantity=safe(o.quantity??o.packQty)
    if(o.currency!=='BRL'||!priced(o.priceCents)||!quantity||!o.variant||!matches(code,o.variant,term,known))continue
    // A range or alternate variant is a lead, not a calculable pack.
    if(S.packHint(o.variant)?.ambiguous||/\b(?:ou|or)\b|\//i.test(o.variant))continue
    const packs=Math.ceil(missing/quantity),imported=row.imported===true||String(o.source||'').includes('importação não conferida'),verified=!imported&&currentDelivery(o,region,packs),unit=verified&&priced(o.totalCents)?o.totalCents:o.priceCents+(verified?safe(o.shippingCents):0)
    if(!Number.isSafeInteger(unit*packs)||unit*packs>1e12)continue
    options.push({...row,...o,...(!verified?{shippingCents:null,totalCents:null,deliveredCents:null,subtotalCents:null}:{}),id:String(row.id),title,quantity,packs,costCents:unit*packs,surplus:packs*quantity-missing,deliveryPending:!verified||!priced(o.totalCents),merchandiseCents:o.priceCents*packs,confirmed:false,confidence:imported?'importado':'vitrine',eligible:!imported})
   }
  }
  // Do not allocate the same apparent marketplace variant to another part.
  // Explicitly checked mixed kits belong to the separate global optimizer.
  const available=options.filter(x=>!validId(x.id)||!usedIds.has(String(x.id)+'|'+String(x.variant).toLowerCase()))
  const trusted=available.filter(x=>x.eligible)
  const pool=trusted.length?trusted:available
  const landed=pool.filter(x=>!x.deliveryPending).sort((a,b)=>a.costCents-b.costCents)
  const allLanded=pool.length>0&&landed.length===pool.length
  const provenCheaper=landed.length&&pool.every(x=>!x.deliveryPending?x.costCents>=landed[0].costCents:x.merchandiseCents>=landed[0].costCents)
  const basis=allLanded||provenCheaper?'entregue':'mercadoria'
  const cmp=(a,b)=>(basis==='entregue'?(a.deliveryPending?Infinity:a.costCents)-(b.deliveryPending?Infinity:b.costCents):a.merchandiseCents-b.merchandiseCents)||Number(b.confirmed)-Number(a.confirmed)||Number(a.deliveryPending)-Number(b.deliveryPending)||a.surplus-b.surplus
  line.comparisonBasis=basis
  const ordered=pool.slice().sort(cmp)
  const choice=ordered[0]||null
  line.alternatives=available.slice().sort((a,b)=>Number(b.eligible)-Number(a.eligible)||cmp(a,b)).map(x=>({...x,comparisonBasis:x.deliveryPending?'mercadoria':'entregue',unitUsefulCents:Math.round((x.deliveryPending?x.merchandiseCents:x.costCents)/missing),reason:x.confidence==='importado'?'Preço informado no arquivo, ainda não conferido.':x.deliveryPending?'Preço de mercadoria; entrega pendente.':'Entrega informada para a variante e destino atuais.'}))
  unverifiedImports+=available.filter(x=>x.confidence==='importado').length
  line.choice=choice
  if(choice){
   line.recommendation=(choice.confidence==='importado'?'Estimativa importada provisória; confirme no anúncio. ':basis==='entregue'?'Menor custo entregue entre as ofertas comparáveis. ':'Menor custo de mercadoria para cobrir a falta; entrega pode mudar a ordem. ')+choice.packs+' pacote(s), '+choice.surplus+' peça(s) de sobra.'
   if(validId(choice.id))usedIds.add(String(choice.id)+'|'+String(choice.variant).toLowerCase())
   if(!Number.isSafeInteger(subtotalCents+choice.costCents)||subtotalCents+choice.costCents>1e12){line.choice=null;continue}
   pricedTypes++;subtotalCents+=choice.costCents;merchandiseSubtotalCents+=choice.merchandiseCents;deliveryPending||=choice.deliveryPending
  }
  line.leads=line.leads.slice(0,4)
 }
 return {lines,missingTypes,pricedTypes,subtotalCents,merchandiseSubtotalCents,totalCents:pricedTypes===missingTypes?subtotalCents:null,landedLineSubtotalCents:pricedTypes===missingTypes&&!deliveryPending?subtotalCents:null,verifiedDeliveredTotalCents:pricedTypes===missingTypes&&!deliveryPending&&missingTypes<=1?subtotalCents:null,comparisonBasis:lines.some(x=>x.comparisonBasis==='mercadoria')?'mercadoria':'entregue',unverifiedImports,deliveryPending:deliveryPending||pricedTypes<missingTypes||missingTypes>1}
}
return Object.freeze({composition,keyOf,record,trend,quoteEquipment})
})
