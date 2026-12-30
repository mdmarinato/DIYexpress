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
 const external=S.nominalMatch(code,text);if(external)return external.matched&&!external.conflict
 const hints=S.recognise(String(text||'')).hints.map(h=>h.code)
 if(known)return hints.includes(code)&&hints.every(h=>h===code)
 const t=plain(term),v=plain(text)
 return t.length>=4&&(' '+v+' ').includes(' '+t+' ')||relevantLead(code,text,term,false)
}
function relevantLead(code,title,term,known){
 const external=S.nominalMatch(code,title);if(external)return external.matched
 const text=plain(title),needle=plain(term)
 if(known)return S.recognise(title).hints.some(h=>h.code===code)
 if(needle.length>=4&&text.includes(needle))return true
 const values=needle.match(/(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:k(?:ohm)?|m(?:ohm)?|uf|nf|pf|ohm|Ω|v)\b/g)||[]
 const words=needle.match(/\b(?:resistor|capacitor|diodo|diode|indutor|inductor|potenciometro|potentiometer)\b/g)||[]
 const compact=x=>x.replace(/\s+/g,'').replace(',','.')
 const advertised=(text.match(/(?<![a-z0-9.,])\d+(?:[.,]\d+)?\s*(?:k(?:ohm)?|m(?:ohm)?|uf|nf|pf|ohm|Ω|v)\b/g)||[]).map(compact)
 return values.length>0&&values.every(v=>advertised.includes(compact(v)))&&(!words.length||words.some(w=>text.includes(w)))
}
function quoteEquipment({need={},stock={},rows=[],lots=[],labels={},terms={},country=null,deliveryEvidence=null,budgetCents=null,reserveCents=0,requirements={}}={}){
 const currentDelivery=(o,region,packs)=>packs===1&&!!country&&region===country&&o.countryVerified===true&&o.source==='vitrine AliExpress'&&deliveryEvidence?.country===country&&Number.isFinite(Date.parse(deliveryEvidence.since))&&Date.parse(o.date)>=Date.parse(deliveryEvidence.since);
 const lines=[],usedIds=new Set();let subtotalCents=0,merchandiseSubtotalCents=0,pricedTypes=0,missingTypes=0,deliveryPending=false,unverifiedImports=0
 for(const [code,required] of Object.entries(need)){
  if(!Number.isSafeInteger(required)||required<1)continue
  const owned=Math.min(required,safe(stock[code])),missing=required-owned,term=terms[code]||labels[code]||code
  const known=['BOARD','JUMP','P','J','HOLDER','CELL','OSC','SEQ','R10','R100','C10','C100','C1','E10','D','PCB','WIRE','SOLDER'].includes(code)
  const line={code,label:labels[code]||code,term,required,owned,missing,leads:[],choice:null,alternatives:[],recommendation:null,comparisonBasis:null,diagnostics:{leads:0,semVariante:0,semQuantidade:0,semPreco:0,moedaIncompativel:0,variantesAmbiguas:0,incompatibilidade:0,importadas:0}}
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
   const lead=relevantLead(code,title,term,known)
   if(lead)line.diagnostics.leads++;if(lead)line.leads.push({...row,leadReason:'Anúncio relacionado; variante, quantidade ou preço ainda não conferidos.',qualityEvidence:S.qualityEvidence(row),compatibility:S.compatibility(code,{...row,variant:title},requirements[code]||{})})
   if(lead&&(!Array.isArray(row.offers)||!row.offers.length))line.diagnostics.semVariante++
   for(const o of (Array.isArray(row.offers)?row.offers:[])){
    const region=o.country||row.country;if(other(region))continue;let quantity=safe(o.quantity??o.packQty),quantityEvidence=quantity?'selected-variant':null
    if(!o.variant){if(lead)line.diagnostics.semVariante++;continue}
    if(o.currency!=='BRL'){if(lead)line.diagnostics.moedaIncompativel++;continue}
    if(!priced(o.priceCents)){if(lead)line.diagnostics.semPreco++;continue}
    if(!quantity){const pack=S.packHint(title),variantPack=S.packHint(o.variant),match=S.nominalMatch(code,o.variant);if(lead&&match?.matched&&!match.conflict&&pack&&!pack.ambiguous&&(!variantPack||!variantPack.ambiguous&&variantPack.min===pack.min)){quantity=pack.min;quantityEvidence='listing-title'}else{if(lead)line.diagnostics.semQuantidade++;continue}}
    const matched=matches(code,o.variant,term,known);if(!matched&&!lead)continue
    // A range or alternate variant is a lead, not a calculable pack.
    if(S.packHint(o.variant)?.ambiguous||/\b(?:ou|or)\b/i.test(o.variant)){line.diagnostics.variantesAmbiguas++;continue}
    const packs=Math.ceil(missing/quantity),imported=row.imported===true||String(o.source||'').includes('importação não conferida'),verified=!imported&&quantityEvidence!=='listing-title'&&currentDelivery(o,region,packs),unit=verified&&priced(o.totalCents)?o.totalCents:o.priceCents+(verified?safe(o.shippingCents):0)
    if(!Number.isSafeInteger(unit*packs)||unit*packs>1e12)continue
    options.push({...row,...o,...(!verified?{shippingCents:null,totalCents:null,deliveredCents:null,subtotalCents:null}:{}),id:String(row.id),title,quantity,packs,costCents:unit*packs,surplus:packs*quantity-missing,deliveryPending:!verified||!priced(o.totalCents),merchandiseCents:o.priceCents*packs,confirmed:false,confidence:imported?'importado':'vitrine',eligible:!imported,nominalMatched:matched,quantityEvidence,titleContext:lead})
   }
  }
  const enriched=options.map(x=>{
   const compatibility=S.compatibility(code,x,requirements[code]||{})
   if(x.quantityEvidence==='listing-title'&&compatibility.status!=='incompatível'){compatibility.status='provisório';compatibility.unknown.push('quantidade inferida do título; conferir variante e pacote')}
   if(x.nominalMatched===false){compatibility.status='incompatível';compatibility.conflicts.push('variante não identifica o modelo/valor exigido')}
   const qualityEvidence=S.qualityEvidence(x)
   return {...x,compatibility,qualityEvidence,eligible:x.eligible&&compatibility.status!=='incompatível'}
  })
  line.diagnostics.incompatibilidade=enriched.filter(x=>x.compatibility.status==='incompatível').length
  line.diagnostics.importadas=enriched.filter(x=>x.confidence==='importado').length
  if(line.diagnostics.incompatibilidade&&line.diagnostics.incompatibilidade===enriched.length)line.recommendation='As variantes com preço apresentam conflito de compatibilidade. Confira as alternativas antes de comprar.'
  if(line.diagnostics.leads&&!options.length)line.recommendation='Há anúncios relacionados, mas ainda sem variante, quantidade e preço compatíveis conferidos.'
  const available=enriched.filter(x=>x.compatibility.status!=='incompatível')
  const trusted=available.filter(x=>x.eligible)
  const pool=trusted.length?trusted:available
  const landed=pool.filter(x=>!x.deliveryPending).sort((a,b)=>a.costCents-b.costCents)
  const allLanded=pool.length>0&&landed.length===pool.length
  const provenCheaper=landed.length&&pool.every(x=>!x.deliveryPending?x.costCents>=landed[0].costCents:x.merchandiseCents>=landed[0].costCents)
  const basis=allLanded||provenCheaper?'entregue':'mercadoria'
  const comparable=x=>basis==='entregue'&&!x.deliveryPending?x.costCents:x.merchandiseCents
  const minCost=Math.min(...pool.map(comparable))
  const utility=x=>x.qualityEvidence.score+(x.compatibility.status==='compatível nominal'?12:0)-35*Math.log(Math.max(1,comparable(x)/Math.max(1,minCost)))-(basis==='entregue'&&x.deliveryPending?20:0)
  const cmp=(a,b)=>utility(b)-utility(a)||comparable(a)-comparable(b)||Number(b.confirmed)-Number(a.confirmed)||Number(a.deliveryPending)-Number(b.deliveryPending)||a.surplus-b.surplus
  line.comparisonBasis=basis
  line.alternatives=enriched.slice().sort((a,b)=>Number(b.compatibility.status!=='incompatível')-Number(a.compatibility.status!=='incompatível')||Number(b.eligible)-Number(a.eligible)||cmp(a,b)).map(x=>({...x,comparisonBasis:x.deliveryPending?'mercadoria':'entregue',unitUsefulCents:Math.round((x.deliveryPending?x.merchandiseCents:x.costCents)/missing),reason:x.compatibility.status==='incompatível'?'Conflito: '+x.compatibility.conflicts.join('; '):x.confidence==='importado'?'Preço informado no arquivo, ainda não conferido.':x.deliveryPending?'Preço de mercadoria; entrega pendente.':'Entrega informada para a variante e destino atuais.'}))
  const ordered=pool.slice().sort(cmp)
  const cheapest=pool.slice().sort((a,b)=>comparable(a)-comparable(b))[0]
  line.pool=[...new Set([...ordered.slice(0,12),...(cheapest?[cheapest]:[])])].map(x=>({...x,utility:utility(x)}))
  line.pruned=ordered.length>line.pool.length
  unverifiedImports+=enriched.filter(x=>x.confidence==='importado').length
  line.leads=line.leads.sort((a,b)=>Number(b.compatibility.status!=='incompatível')-Number(a.compatibility.status!=='incompatível')||b.compatibility.matched.length-a.compatibility.matched.length||b.qualityEvidence.score-a.qualityEvidence.score).slice(0,8)
 }
 // Bounded deterministic whole-BOM beam. No assumed seller shipping discounts.
 const active=lines.filter(x=>x.missing),limit=Number.isSafeInteger(budgetCents)&&budgetCents>=0?Math.max(0,budgetCents-safe(reserveCents)):Infinity
 let exact=!active.some(x=>x.pruned),beam=[{choices:[],used:new Set(),sellers:new Set(),cost:0,score:0,covered:0}]
 const compare=(a,b)=>b.covered-a.covered||Number(b.cost<=limit)-Number(a.cost<=limit)||(a.cost>limit&&b.cost>limit?a.cost-b.cost:0)||b.score-a.score||a.cost-b.cost
 for(const line of active){
  const next=[]
  for(const state of beam)for(const x of [...line.pool,null]){
   const key=x&&validId(x.id)?String(x.id)+'|'+String(x.variant).toLowerCase():null
   if(key&&state.used.has(key))continue
   const cost=state.cost+(x?.costCents||0);if(!Number.isSafeInteger(cost)||cost>1e12)continue
   const seller=x&&typeof x.seller==='string'&&x.seller.trim()&&x.confidence!=='importado'&&(x.confirmed||x.source==='vitrine AliExpress'||x.qualityEvidence?.source)?x.seller.trim():null
   const same=seller&&state.sellers.has(seller),sellers=new Set(state.sellers),used=new Set(state.used)
   if(seller)sellers.add(seller);if(key)used.add(key)
   next.push({choices:[...state.choices,x],used,sellers,cost,score:state.score+(x?x.utility+(same?2:0):0),covered:state.covered+Number(!!x)})
  }
  next.sort(compare);if(next.length>128)exact=false
  beam=next.slice(0,128)
 }
 const selected=beam.sort(compare)[0]||{choices:[],sellers:new Set(),score:0,cost:0}
 active.forEach((line,i)=>{
  const choice=selected.choices[i]||null;line.choice=choice
  delete line.pool;delete line.pruned
  if(!choice)return
  const basis=line.comparisonBasis
  line.recommendation=(choice.confidence==='importado'?'Estimativa importada provisória; confirme no anúncio. ':basis==='entregue'?'Comparação por custo entregue. ':'Comparação por mercadoria; entrega pode mudar a ordem. ')+(choice.qualityEvidence.source?'Evidência de avaliações/vendas do anúncio ponderada. ':'Sem avaliações observadas suficientes. ')+choice.packs+' pacote(s), '+choice.surplus+' peça(s) de sobra. '+(choice.compatibility.unknown.length?'Confira: '+choice.compatibility.unknown.join('; ')+'.':'Compatibilidade nominal indicada, sem teste físico.')
  pricedTypes++;subtotalCents+=choice.costCents;merchandiseSubtotalCents+=choice.merchandiseCents;deliveryPending||=choice.deliveryPending
 })
 const compatibilitySummary={compatibleTypes:active.filter(l=>l.choice?.compatibility.status==='compatível nominal').length,provisionalTypes:active.filter(l=>l.choice?.compatibility.status==='provisório').length,incompatibleAlternatives:active.reduce((n,l)=>n+l.alternatives.filter(x=>x.compatibility.status==='incompatível').length,0),complete:pricedTypes===missingTypes,physicalValidation:false}
 const portfolio={score:Math.round(selected.score*10)/10,qualityEvidenceTypes:active.filter(l=>l.choice?.qualityEvidence.source).length,sellerCount:selected.sellers.size,exact,withinBudget:limit===Infinity?null:selected.cost<=limit,reason:'Cobertura do BOM, compatibilidade nominal, evidência de qualidade e custo; agrupamento de vendedor não presume frete combinado.'}
 return {lines,compatibilitySummary,portfolio,missingTypes,pricedTypes,subtotalCents,merchandiseSubtotalCents,totalCents:pricedTypes===missingTypes?subtotalCents:null,landedLineSubtotalCents:pricedTypes===missingTypes&&!deliveryPending?subtotalCents:null,verifiedDeliveredTotalCents:pricedTypes===missingTypes&&!deliveryPending&&missingTypes<=1?subtotalCents:null,comparisonBasis:lines.some(x=>x.comparisonBasis==='mercadoria')?'mercadoria':'entregue',unverifiedImports,deliveryPending:deliveryPending||pricedTypes<missingTypes||missingTypes>1}
}
return Object.freeze({composition,keyOf,record,trend,quoteEquipment})
})
