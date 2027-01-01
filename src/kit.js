/* DIYexpress 3: contagem explícita da composição do kit e histórico local. */
;(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./sourcing.js'));else root.PatchKit=factory(root.PatchSourcing)})(typeof globalThis==='undefined'?globalThis:this,function(S){
'use strict'
const safe=(x)=>Number.isSafeInteger(x)&&x>=0?x:0
const validMoney=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12
function composition(lot,missing={}){
 const counts=Object.entries(lot.parts||{}).filter(([k,n])=>/^[A-Z][A-Z0-9_-]{0,31}$/.test(k)&&Number.isSafeInteger(n)&&n>0)
 const mapped=counts.reduce((a,[,n])=>a+n,0),declared=safe(lot.packSize),useful=counts.reduce((a,[k,n])=>a+Math.min(n,safe(missing[k])),0)
 const itemPrice=validMoney(lot.priceCents)&&(lot.priceCents>0||lot.confirmedFree===true)?lot.priceCents:null
 const discount=lot.discountApplied===true?lot.discountCents:0
 const priceConflict=!validMoney(discount)||(itemPrice!=null&&discount>itemPrice)
 const merchandiseCents=itemPrice==null||priceConflict?null:itemPrice-discount
 const shippingKnown=validMoney(lot.shippingCents),taxKnown=validMoney(lot.taxCents)
 const shippingDiscount=lot.shippingDiscountApplied===true?lot.shippingDiscountCents:0
 const shippingConflict=(lot.shippingCents!=null&&!shippingKnown)||!validMoney(shippingDiscount)||shippingDiscount>0&&(!shippingKnown||shippingDiscount>lot.shippingCents)
 const knownFloor=merchandiseCents==null||shippingConflict||lot.taxCents!=null&&!taxKnown?null:merchandiseCents+safe(lot.shippingCents)-shippingDiscount+safe(lot.taxCents)
 // An explicit total may include additional unitemized charges, but cannot
 // contradict the merchandise and charges actually entered by the user.
 const delivered=validMoney(lot.deliveredCents)?lot.deliveredCents:null
 const amountConflict=(lot.taxCents!=null&&!taxKnown)||(lot.deliveredCents!=null&&delivered==null)||(knownFloor!=null&&!validMoney(knownFloor))
 const deliveryConflict=knownFloor!=null&&delivered!=null&&delivered<knownFloor
 const conflicted=priceConflict||shippingConflict||amountConflict||deliveryConflict
 const deliveryKnown=!conflicted&&merchandiseCents!=null&&(delivered!=null||shippingKnown&&taxKnown)
 const estimate=priceConflict||shippingConflict||amountConflict||merchandiseCents==null?null:deliveryConflict?knownFloor:delivered??knownFloor
 return {mapped,declared,useful,unmapped:Math.max(0,declared-mapped),excess:Math.max(0,mapped-useful),inconsistent:declared>0&&mapped>declared,priceConflict,shippingConflict,amountConflict,deliveryConflict,costCents:estimate,merchandiseCents,deliveryKnown,costUsefulCents:useful&&estimate!=null?Math.round(estimate/useful):null,components:counts.map(([code,qty])=>({code,qty,useful:Math.min(qty,safe(missing[code])),excess:Math.max(0,qty-safe(missing[code]))}))}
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
 if(known)return S.exactPart(code,text)
 const t=plain(term),v=plain(text)
 return t.length>=4&&(' '+v+' ').includes(' '+t+' ')||relevantLead(code,text,term,false)
}
function relevantLead(code,title,term,known){
 const external=S.nominalMatch(code,title);if(external)return external.matched
 const text=plain(title),needle=plain(term)
 if(known){const family=S.listingFamily(code,title);return family==null?S.recognise(title).hints.some(h=>h.code===code):family}
 if(needle.length>=4&&text.includes(needle))return true
 const values=needle.match(/(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:k(?:ohm)?|m(?:ohm)?|uf|nf|pf|ohm|Ω|v)\b/g)||[]
 const words=needle.match(/\b(?:resistor|capacitor|diodo|diode|indutor|inductor|potenciometro|potentiometer)\b/g)||[]
 const compact=x=>x.replace(/\s+/g,'').replace(',','.')
 const advertised=(text.match(/(?<![a-z0-9.,])\d+(?:[.,]\d+)?\s*(?:k(?:ohm)?|m(?:ohm)?|uf|nf|pf|ohm|Ω|v)\b/g)||[]).map(compact)
 return values.length>0&&values.every(v=>advertised.includes(compact(v)))&&(!words.length||words.some(w=>text.includes(w)))
}
function leadCompatibility(code,row,title,requirement){
 const compatibility=S.compatibility(code,{...row,variant:title},requirement)
 // A slash-separated list can make only the last gauge look unit-qualified.
 // An exact available option is a lead, never a price for the current selection.
 if(code==='WIRE'&&row.options?.some(v=>/^22\s*awg$/i.test(v))&&compatibility.conflicts.includes('22–26 AWG')){
  compatibility.conflicts=compatibility.conflicts.filter(x=>x!=='22–26 AWG')
  compatibility.unknown.push('22–26 AWG')
  compatibility.status=compatibility.conflicts.length?'incompatível':'provisório'
 }
 const nominal=S.nominalMatch(code,title)
 if(nominal?.matched&&nominal.conflict){
  compatibility.conflicts=compatibility.conflicts.filter(x=>x!=='valor nominal exato')
  compatibility.unknown.push('anúncio oferece múltiplos valores; verificar variante exata')
  compatibility.status=compatibility.conflicts.length?'incompatível':'provisório'
 }
 return compatibility
}
function variantImage(row,offer){
 const value=offer.selectedVariantImage||((!!offer.variant&&row.targetEvidence?.selectedVariant===offer.variant)?row.selectedVariantImage:null)
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(^|\.)(?:alicdn\.com|aliexpress-media\.com)$/i.test(u.hostname)&&/^\/(?:kf|imgextra|tfs)\/[\w/.%+-]+$/i.test(u.pathname)&&/\.(?:jpe?g|png|webp|avif)(?:_[\w.-]+)?$/i.test(u.pathname)?u.origin+u.pathname:null}catch{return null}
}
function stockAvailability(offer,packs){
 const unknown={status:'unknown',availablePacks:null,observedAt:null}
 const e=offer.stockEvidence,t=Date.parse(e?.observedAt),priceDate=Date.parse(offer.date)
 if(!offer.variant||!e||e.source!=='AliExpress visible product'||e.scope!=='variant'||offer.source!=='vitrine AliExpress'||offer.imported===true||plain(e.variant)!==plain(offer.variant)||!Number.isFinite(t)||!Number.isFinite(priceDate)||Math.abs(t-priceDate)>300000||!Number.isSafeInteger(e.availablePacks)||e.availablePacks<0)return unknown
 return {status:e.availablePacks>=packs?'observed-sufficient':'observed-insufficient',availablePacks:e.availablePacks,observedAt:e.observedAt}
}
// A visible, targeted price for one sale unit may support a provisional
// estimate. It does not prove pack contents, stock, delivery or cart eligibility.
function provisionalPack(code,row,o,missing){
 const target=o.targetEvidence
 if(missing!==1||row.imported||row.status!=='read'||!Number.isInteger(row.collectorRevision)||row.collectorRevision<3||o.variantEvidence!=='selected'||
    o.priceEvidence!=='variant'||o.priceBasis==='unit'||o.currency!=='BRL'||!priced(o.priceCents)||
    o.quantity!=null||o.quantitySource||o.packPriceCents!=null||o.packQuantityTexts?.length||o.quantityConflict||
    !o.variant||!['matched','already_selected'].includes(target?.status)||target.selectedVariant!==o.variant||
    row.targetEvidence?.status!==target.status||row.targetEvidence?.selectedVariant!==o.variant||row.targetEvidence?.signature!==target.signature||
    !target.signature||!Number.isFinite(Date.parse(o.date))||row.date!==o.date||!row.name||!row.title||S.packHint(o.variant))return null
 const titles=[row.name,row.title],counts=titles.map(S.packHint)
 if(['PCB','WIRE','SOLDER'].includes(code)&&!counts.some(Boolean)&&titles.every(t=>S.selectedMinimum(code,o.variant,t))){
  return {quantity:1,evidence:'selected-minimum'}
 }
 // A fixed piece count must appear once in both the listing and the product
 // heading. Reject quantity selectors, ranges, order minima and mixed packs.
 const nominal=S.nominalMatch(code,o.variant)
 // Imported circuit values have the same nominal matcher as the built-in
 // resistors and capacitors. Never extend this rule to an arbitrary BOM label.
 const supported=['R10','R100','C10','C100','C1','E10'].includes(code)||/^EXT_[RC]_\d+E[PN]\d+$/.test(code)
 const passive=supported&&nominal?.matched&&!nominal.conflict&&titles.every(t=>S.nominalMatch(code,t)?.matched)
 const pot=code==='P'&&titles.every(t=>S.linearPot(o.variant,t)||S.exactPart(code,o.variant)&&S.exactPart(code,t))
 if(!(passive||pot)||row.extractionEvidence?.skuGroups!==1||
    !Array.isArray(row.options)||row.options.some(x=>S.packHint(x))||!counts.every(c=>c&&!c.ambiguous&&c.min===counts[0].min&&c.min<=100))return null
 if(!titles.every(t=>{
  const pieces=[...t.matchAll(/(?<![\p{L}\p{N}.,])([0-9]+)\s*(?:pcs?|pieces?|peças?|pçs?|unidades?|units?)\b/giu)]
  return pieces.length===1&&!/(?:minimum|min\.|mínimo|sold|vendid[oa]s?|orders?|sortido|assorted|\d+\s*[x×*~–—/-]\s*\d+\s*(?:pcs?|pieces?|peças?|pçs?|unidades?|units?)\b)/i.test(t)
 }))return null
 return {quantity:counts[0].min,evidence:'listing-title'}
}
// Quote rows already contain destination-scoped evidence. Sum like charges
// only when every missing part has a current, eligible, single-pack reading.
function feeCents(x,fee){
 if(!x||x.packs!==1||x.requiresPackReview||x.deliveryConflict)return null
 const amount=x[fee+'Cents']
 const reduction=fee==='shipping'&&x.shippingDiscountApplied===true?x.shippingDiscountCents:0
 return validMoney(amount)&&validMoney(reduction)&&reduction<=amount?amount-reduction:null
}
function itemized(x){
 const shipping=feeCents(x,'shipping'),tax=feeCents(x,'tax')
 // An explicit total above the sum may include additional charges. It
 // cannot establish a saving against an otherwise itemized alternative.
 return shipping!=null&&tax!=null&&x.costCents===x.merchandiseCents+shipping+tax
}
// A current explicit delivered total is usable even without the fee split.
const costed=x=>!!x&&(!x.deliveryPending||itemized(x))
function deliveryBreakdown(lines){
 const required=lines.filter(line=>line.missing>0)
 const charges={lines:required.length}
 for(const fee of ['shipping','tax']){
  const key=fee+'Cents'
  let sum=0,count=0
  for(const {choice:x} of required){
   const amount=feeCents(x,fee)
   if(amount==null)continue
   sum+=amount
   count++
  }
  charges[fee+'Lines']=count
  charges[key]=count>0&&count===required.length&&validMoney(sum)?sum:null
 }
 return charges
}
function simulateOrder(q,{shipping=q.delivery?.shippingCents,tax=q.delivery?.taxCents,discount=0,extra=0}={}){
 // Order-level entries replace any per-listing fees, never add them twice.
 const base=q.merchandiseSubtotalCents
 if(!q.missingTypes||q.pricedTypes!==q.missingTypes||![base,shipping,tax,discount,extra].every(validMoney))return null
 // The store may have shown additional charges not broken out by fee.
 // Do not silently remove those charges when reusing the defaults.
 if(shipping===q.delivery?.shippingCents&&tax===q.delivery?.taxCents&&
    q.totalCents!=null&&base+shipping+tax!==q.totalCents)return null
 const storeTotal=base+shipping+tax-discount
 return validMoney(storeTotal)&&validMoney(storeTotal+extra)?storeTotal+extra:null
}
function quoteEquipment({need={},stock={},rows=[],lots=[],labels={},terms={},country=null,deliveryEvidence=null,budgetCents=null,reserveCents=0,requirements={},preferredOffers={},partBudgets={}}={}){
 const currentDelivery=(o,region,packs)=>packs===1&&!!country&&region===country&&o.countryVerified===true&&o.source==='vitrine AliExpress'&&deliveryEvidence?.country===country&&Number.isFinite(Date.parse(deliveryEvidence.since))&&Date.parse(o.date)>=Date.parse(deliveryEvidence.since);
 const lines=[];let subtotalCents=0,merchandiseSubtotalCents=0,pricedTypes=0,missingTypes=0,deliveryPending=false,unverifiedImports=0
 for(const [code,required] of Object.entries(need)){
  if(!Number.isSafeInteger(required)||required<1)continue
  const owned=Math.min(required,safe(stock[code])),missing=required-owned,term=terms[code]||labels[code]||code
  const known=['BOARD','JUMP','P','J','HOLDER','CELL','OSC','SEQ','R10','R100','C10','C100','C1','E10','D','PCB','WIRE','SOLDER'].includes(code)
  const preferredRequested=preferredOffers&&typeof preferredOffers==='object'&&!Array.isArray(preferredOffers)&&Object.hasOwn(preferredOffers,code)
  const pin=preferredRequested?preferredOffers[code]:null
  const validPin=pin&&typeof pin==='object'&&typeof pin.id==='string'&&validId(pin.id)&&(pin.variant===null||typeof pin.variant==='string')
  const requestedPartBudget=partBudgets&&typeof partBudgets==='object'&&!Array.isArray(partBudgets)&&Object.hasOwn(partBudgets,code)?partBudgets[code]:null
  const partCap=Number.isSafeInteger(requestedPartBudget)&&requestedPartBudget>=0?requestedPartBudget:Infinity
  const line={code,pageChampions:[],partBudgetCents:partCap===Infinity?null:partCap,preferredApplied:false,preferredUnavailable:!!preferredRequested,label:labels[code]||code,term,required,owned,missing,leads:[],choice:null,backup:null,backupReason:null,budgetExcluded:false,alternatives:[],recommendation:null,comparisonBasis:null,diagnostics:{leads:0,semVariante:0,semQuantidade:0,semPreco:0,moedaIncompativel:0,variantesAmbiguas:0,incompatibilidade:0,importadas:0,loteExcessivo:0,qualidadeInsuficiente:0,estoqueInsuficiente:0,destinoDivergente:0,entregaDivergente:0,fretePendente:0,impostosPendentes:0}}
  lines.push(line);if(!missing)continue
  missingTypes++
  const options=[],other=region=>!!country&&!!region&&country!==region
  for(const x of lots){
   if(other(x.country)||!priced(x.priceCents)||!x.parts||Object.keys(x.parts).filter(k=>safe(x.parts[k])>0).length!==1||!safe(x.parts[code]))continue
   const quantity=x.parts[code],packs=Math.ceil(missing/quantity)
   if(packs>safe(x.maxPacks)||packs*quantity>Number.MAX_SAFE_INTEGER)continue
   // Manual and cached shipping remain useful leads, not current per-order evidence.
   const manualCurrent=packs===1&&country===x.country&&x.countryVerified===true&&Array.isArray(deliveryEvidence?.manualLots)&&deliveryEvidence.manualLots.includes(x);const base=manualCurrent?x:{...x,shippingCents:null,shippingDiscountCents:null,shippingDiscountApplied:false,taxCents:null,deliveredCents:null};const r=composition(base,{[code]:missing})
   if(r.inconsistent||!priced(r.costCents)||!Number.isSafeInteger(r.costCents*packs))continue
   options.push({...base,...(r.deliveryConflict?{deliveredCents:null}:{}),deliveryConflict:r.deliveryConflict,quantity,packs,costCents:r.costCents*packs,surplus:packs*quantity-missing,deliveryPending:!r.deliveryKnown,merchandiseCents:r.merchandiseCents*packs,confirmed:true,confidence:'conferido',eligible:true})
  }
  for(const row of rows){
   if(!validId(row.id))continue
   const title=row.title||row.name||'',otherTitle=row.name||title
   if(S.unsuitableMaterial(code,title)||S.unsuitableMaterial(code,otherTitle))continue
   const lead=relevantLead(code,title,term,known)||relevantLead(code,otherTitle,term,known)
   const fixedTitle=S.exactPart(code,title)&&S.exactPart(code,otherTitle)
   const optionLabels=Array.isArray(row.options)?row.options.filter(Boolean):[]
   if(lead)line.diagnostics.leads++;if(lead)line.leads.push({...row,leadReason:'Anúncio relacionado; variante, quantidade ou preço ainda não conferidos.',matchingOptions:[...new Set(optionLabels.filter(v=>matches(code,v,term,known)||S.selectedMinimum(code,v,title)||code==='P'&&S.linearPot(v,title)||code==='WIRE'&&/^22\s*awg$/i.test(v)))].slice(0,12),qualityEvidence:S.qualityEvidence(row),compatibility:leadCompatibility(code,row,title,requirements[code]||{})})
   if(lead&&(!Array.isArray(row.offers)||!row.offers.length))line.diagnostics.semVariante++
   for(const o of (Array.isArray(row.offers)?row.offers:[])){
    const region=o.country||row.country
    if(other(region)){if(lead)line.diagnostics.destinoDivergente++;continue}
    let quantity=safe(o.quantity??o.packQty),quantityEvidence=quantity?'selected-variant':null
    // Cached legacy collector observations and display-only prices are leads only.
    // Separate one-sale-unit estimates from offers with an observed pack count.
    const strict=(Number.isInteger(row.collectorRevision)&&row.collectorRevision>=2&&o.source==='vitrine AliExpress')||o.priceEvidence==='display'
    const provisional=strict&&lead&&o.source==='vitrine AliExpress'?provisionalPack(code,row,o,missing):null
    if(provisional){
     quantity=provisional.quantity;quantityEvidence=provisional.evidence
    }else if(strict){
     if(o.currency!=='BRL'){if(lead)line.diagnostics.moedaIncompativel++;continue}
     if(!priced(o.priceCents)||o.priceBasis==='unit'){if(lead)line.diagnostics.semPreco++;continue}
     if(o.priceEvidence!=='variant'&&o.priceEvidence!=='manual'){if(lead)line.diagnostics.semVariante++;continue}
     const pack=S.packHint(o.variant)
     if(o.quantityConflict||o.quantitySource==='selected-label'&&pack&&(pack.ambiguous||pack.min!==quantity)){if(lead)line.diagnostics.variantesAmbiguas++;continue}
     if(!quantity||!['selected-label','explicit-product-pack','manual'].includes(o.quantitySource)){if(lead)line.diagnostics.semQuantidade++;continue}
     if(!priced(o.packPriceCents)||o.packPriceCents!==o.priceCents){if(lead)line.diagnostics.semPreco++;continue}
     if(o.quantitySource==='explicit-product-pack')quantityEvidence='explicit-product-pack';
    }
    const selected=o.variantEvidence==='selected'&&o.source==='vitrine AliExpress'&&row.status==='read'&&!row.imported
    const titlePack=S.packHint(title),detailPack=S.packHint(otherTitle)
    const legacyFixed=o.targetEvidence?.status==='fixed_listing'&&o.source==='vitrine AliExpress'&&row.status==='read'&&!row.imported&&!o.variant&&optionLabels.length===0&&fixedTitle&&titlePack&&!titlePack.ambiguous&&(!detailPack||!detailPack.ambiguous&&detailPack.min===titlePack.min)&&(!quantity||quantity===titlePack.min)
    const provenFixed=strict&&o.variantEvidence==='fixed'&&o.targetEvidence?.status==='fixed_listing'&&fixedTitle&&optionLabels.length===0&&o.quantitySource==='explicit-product-pack';
    const fixed=legacyFixed||provenFixed;if(legacyFixed)quantityEvidence='listing-title'
    const contextualPack=selected&&fixedTitle&&S.qualifiedPackOnly(code,o.variant)&&optionLabels.every(x=>S.packAxis(code,x))
    const selectedUnit=selected&&S.selectedMinimum(code,o.variant,title)
    if(!o.variant&&!fixed){if(lead)line.diagnostics.semVariante++;continue}
    if(o.currency!=='BRL'){if(lead)line.diagnostics.moedaIncompativel++;continue}
    if(o.priceBasis==='unit'||!priced(o.priceCents)){if(lead)line.diagnostics.semPreco++;continue}
    const linear=selected&&code==='P'&&S.linearPot(o.variant,title)&&S.linearPot(o.variant,otherTitle)
    const matched=!!(linear||matches(code,o.variant,term,known)||contextualPack||fixed||selectedUnit)
    if(!quantity){
     const pack=S.packHint(title),variantPack=S.packHint(o.variant),otherPack=S.packHint(otherTitle),match=S.nominalMatch(code,o.variant)
     const singlePack=pack&&!pack.ambiguous&&(!otherPack||!otherPack.ambiguous&&otherPack.min===pack.min)
     if(lead&&(match?.matched&&!match.conflict||fixed||contextualPack)&&singlePack&&(!variantPack||!variantPack.ambiguous&&variantPack.min===pack.min)){quantity=pack.min;quantityEvidence='listing-title'}
     else if(selectedUnit&&!pack&&!variantPack){quantity=1;quantityEvidence='selected-minimum'}
     else{if(lead)line.diagnostics.semQuantidade++;continue}
    }
    if(!matched&&!lead)continue
    // A range or alternate variant is a lead, not a calculable pack.
    if(S.packHint(o.variant)?.ambiguous||/\b(?:ou|or)\b/i.test(o.variant)){line.diagnostics.variantesAmbiguas++;continue}
    // Oversized packs stay reviewable. A typical small BOM may still use a 100-piece bag;
    // refuse automatic industrial quantities (over 100x need, minimum 100 units). A
    // consciously entered manual offer is unaffected. Never claim a count inferred from
    // one selected dimension/weight/length is a confirmed package quantity.
    const excessive=quantity>Math.max(100,missing*100)
    const packs=Math.ceil(missing/quantity),imported=row.imported===true||String(o.source||'').includes('importação não conferida'),verified=!imported&&['selected-variant','explicit-product-pack'].includes(quantityEvidence)&&currentDelivery(o,region,packs)
    // Count each known component only once, for the current one-pack destination.
    // Do not infer a delivered quote from partial shipping or tax information.
    // Row-level charges can belong to a different SKU. Override all of
    // them, even if this specific observation omitted one or both fields.
    const shippingCents=verified&&validMoney(o.shippingCents)?o.shippingCents:null
    const taxCents=verified&&validMoney(o.taxCents)?o.taxCents:null
    const partial=o.priceCents+safe(shippingCents)+safe(taxCents)
    const deliveryConflict=verified&&(o.deliveryConflict===true||o.totalCents!=null&&(!priced(o.totalCents)||o.totalCents<partial)||
      o.shippingCents!=null&&shippingCents==null||o.taxCents!=null&&taxCents==null)
    const totalCents=verified&&!deliveryConflict&&priced(o.totalCents)?o.totalCents:null
    const unit=totalCents??partial
    if(!Number.isSafeInteger(unit*packs)||unit*packs>1e12)continue
    options.push({...row,...o,shippingCents,taxCents,shippingDiscountCents:null,shippingDiscountApplied:false,
     deliveredCents:null,subtotalCents:verified?o.subtotalCents??null:null,deliveryConflict,totalCents,id:String(row.id),title,selectedVariantImage:variantImage(row,o),image:variantImage(row,o)||row.image,quantity,packs,costCents:unit*packs,surplus:packs*quantity-missing,deliveryPending:totalCents==null,merchandiseCents:o.priceCents*packs,confirmed:false,requiresPackReview:['listing-title','selected-minimum'].includes(quantityEvidence),confidence:imported?'importado':'vitrine',eligible:!imported&&!excessive,requiresBulkReview:excessive,nominalMatched:matched,quantityEvidence,titleContext:lead,descriptionContext:fixedTitle&&matched,contextualPack:contextualPack||fixed||selectedUnit})
   }
  }
  const enriched=options.map(x=>{
   const compatibility=S.compatibility(code,x,requirements[code]||{})
   if((!['selected-variant','explicit-product-pack'].includes(x.quantityEvidence)&&!x.confirmed||x.contextualPack)&&compatibility.status!=='incompatível'){compatibility.status='provisório';compatibility.unknown.push('variante ou quantidade inferida; conferir anúncio e pacote')}
   if(x.nominalMatched===false){compatibility.status='incompatível';compatibility.conflicts.push('variante não identifica o modelo/valor exigido')}
   const qualityEvidence=S.qualityEvidence(x)
   const reviews=qualityEvidence.reviewCount??qualityEvidence.reviewCountLowerBound??0
   const availability=stockAvailability(x,x.packs),requiresStockReview=availability.status==='observed-insufficient'
   const requiresQualityReview=!x.confirmed&&((qualityEvidence.rating!=null&&qualityEvidence.rating<3.8&&reviews>=20)||(qualityEvidence.sellerPositivePercent!=null&&qualityEvidence.sellerPositivePercent<85))
   const otherwiseEligible=x.eligible&&!requiresStockReview&&!requiresQualityReview&&compatibility.status!=='incompatível'
   const overPartBudget=x.costCents>partCap
   return {...x,compatibility,qualityEvidence,availability,requiresStockReview,requiresQualityReview,overPartBudget,otherwiseEligible,eligible:otherwiseEligible&&!overPartBudget}
  })
  line.diagnostics.incompatibilidade=enriched.filter(x=>x.compatibility.status==='incompatível').length
  line.diagnostics.importadas=enriched.filter(x=>x.confidence==='importado').length
  line.diagnostics.loteExcessivo=enriched.filter(x=>x.requiresBulkReview).length
  line.diagnostics.qualidadeInsuficiente=enriched.filter(x=>x.requiresQualityReview).length
  line.diagnostics.estoqueInsuficiente=enriched.filter(x=>x.requiresStockReview).length
  if(line.diagnostics.incompatibilidade&&line.diagnostics.incompatibilidade===enriched.length)line.recommendation='As variantes com preço apresentam conflito de compatibilidade. Confira as alternativas antes de comprar.'
  if(line.diagnostics.leads&&!options.length)line.recommendation='Há anúncios relacionados, mas ainda sem variante, quantidade e preço compatíveis conferidos.'
  if(partCap!==Infinity&&enriched.some(x=>x.otherwiseEligible&&x.overPartBudget)&&!enriched.some(x=>x.eligible)){line.budgetExcluded=true;line.recommendation='Orçamento insuficiente para incluir esta peça; confira alternativas.'}
  const available=enriched.filter(x=>x.compatibility.status!=='incompatível'&&!x.requiresBulkReview&&!x.requiresQualityReview&&!x.requiresStockReview&&!x.overPartBudget)
  const trusted=available.filter(x=>x.eligible)
  line.diagnostics.fretePendente=trusted.filter(x=>feeCents(x,'shipping')==null).length
  line.diagnostics.impostosPendentes=trusted.filter(x=>feeCents(x,'tax')==null).length
  line.diagnostics.entregaDivergente=enriched.filter(x=>x.deliveryConflict).length
  const proven=trusted.filter(x=>!x.requiresPackReview)
  const pool=proven.length?proven:trusted.length?trusted:available
  const landed=pool.filter(x=>!x.deliveryPending).sort((a,b)=>a.costCents-b.costCents)
  const allLanded=pool.length>0&&landed.length===pool.length
  const provenCheaper=landed.length&&pool.every(x=>!x.deliveryPending?x.costCents>=landed[0].costCents:x.merchandiseCents>=landed[0].costCents)
  const basis=allLanded||provenCheaper?'entregue':'mercadoria'
  const comparable=x=>costed(x)?x.costCents:x.merchandiseCents
  const minCost=Math.min(...pool.map(comparable))
  const utility=x=>x.qualityEvidence.score+(x.availability.status==='observed-sufficient'?4:0)+(x.compatibility.status==='compatível nominal'?12:0)-(x.contextualPack?3:0)-35*Math.log(Math.max(1,comparable(x)/Math.max(1,minCost)))-6*Math.log1p(x.surplus/Math.max(1,missing))-(basis==='entregue'&&x.deliveryPending?20:0)
  const cmp=(a,b)=>Number(costed(b))-Number(costed(a))||utility(b)-utility(a)||comparable(a)-comparable(b)||Number(b.confirmed)-Number(a.confirmed)||Number(a.deliveryPending)-Number(b.deliveryPending)||a.surplus-b.surplus
  line.comparisonBasis=basis
  line.alternatives=enriched.slice().sort((a,b)=>Number(b.compatibility.status!=='incompatível')-Number(a.compatibility.status!=='incompatível')||Number(b.eligible)-Number(a.eligible)||cmp(a,b)).map(x=>({...x,comparisonBasis:x.deliveryPending?'mercadoria':'entregue',unitUsefulCents:Math.round((x.deliveryPending?x.merchandiseCents:x.costCents)/missing),reason:x.overPartBudget?'Acima do limite desta peça; confira alternativas.':x.requiresStockReview?'Quantidade disponível observada insuficiente para os pacotes necessários.':x.requiresBulkReview?'Lote excessivo para esta montagem; confira manualmente antes de incluir.':x.requiresQualityReview?'Avaliações observadas insuficientes para recomendar automaticamente; confira manualmente.':x.compatibility.status==='incompatível'?'Conflito: '+x.compatibility.conflicts.join('; '):x.confidence==='importado'?'Preço informado no arquivo, ainda não conferido.':x.deliveryPending?'Preço de mercadoria; entrega pendente.':'Entrega informada para a variante e destino atuais.'}))
  const ordered=pool.slice().sort(cmp)
  // Retain the actual minimum outlay even when mixed delivery evidence
  // means the comparison display is based only on merchandise.
  const byCost=(a,b)=>a.costCents-b.costCents||cmp(a,b)
  const cheapest=ordered.slice().sort(byCost)[0]
  const costedMinimum=ordered.filter(costed).sort(byCost)[0]
  const champions=[]
  for(const page of [1,2,3]){
   const candidates=ordered.filter(x=>x.searchPage===page&&x.eligible)
   if(!candidates.length)continue
   const quality=candidates.filter(x=>x.qualityEvidence.source&&x.qualityEvidence.score>0).sort((a,b)=>b.qualityEvidence.score-a.qualityEvidence.score||cmp(a,b))[0]
   const cost=candidates.slice().sort((a,b)=>Number(costed(b))-Number(costed(a))||byCost(a,b))[0]
   const summary=x=>({id:x.id,variant:x.variant,packs:x.packs,costCents:x.costCents,deliveryPending:x.deliveryPending})
   line.pageChampions.push({page,quality:quality?summary(quality):null,cost:summary(cost)})
   if(quality)champions.push(quality)
   champions.push(cost)
  }
  const pinned=validPin?ordered.find(x=>x.eligible&&String(x.id)===pin.id&&(x.variant??null)===pin.variant):null
  // Include a requested exact SKU even if it would fall outside the ordinary shortlist.
  // A requested preference is never used to relax the compatibility, source or spend gates.
  line.pool=[...new Set([...ordered.slice(0,12),...champions,...(costedMinimum?[costedMinimum]:[]),...(cheapest?[cheapest]:[]),...(pinned?[pinned]:[])])].map(x=>({...x,utility:utility(x),preferred:x===pinned}))
  line.pruned=ordered.length>line.pool.length
  unverifiedImports+=enriched.filter(x=>x.confidence==='importado').length
  line.leads=line.leads.sort((a,b)=>Number(b.compatibility.status!=='incompatível')-Number(a.compatibility.status!=='incompatível')||Number(b.status==='read'&&priced(b.priceCents))-Number(a.status==='read'&&priced(a.priceCents))||Number(!!b.matchingOptions?.length)-Number(!!a.matchingOptions?.length)||b.compatibility.matched.length-a.compatibility.matched.length||b.qualityEvidence.score-a.qualityEvidence.score||(priced(a.priceCents)?a.priceCents:Infinity)-(priced(b.priceCents)?b.priceCents:Infinity)||String(a.id).localeCompare(String(b.id))).slice(0,8)
 }
 // Bounded deterministic whole-BOM beam. No assumed seller shipping discounts.
 const active=lines.filter(x=>x.missing),hasCap=Number.isSafeInteger(budgetCents)&&budgetCents>=0,reserve=safe(reserveCents),limit=hasCap?Math.max(0,budgetCents-reserve):Infinity
 const initial={choices:[],used:new Set(),sellers:new Set(),cost:0,score:0,covered:0,pins:0,costed:0}
 let exact=!active.some(x=>x.pruned),minimumCompleteExact=exact,beam=[initial],minBeam=[initial]
 const compare=(a,b)=>b.covered-a.covered||b.pins-a.pins||b.costed-a.costed||b.score-a.score||a.cost-b.cost
 const costCompare=(a,b)=>b.covered-a.covered||a.cost-b.cost||b.score-a.score
 const keyOfChoice=x=>x&&validId(x.id)?String(x.id)+'|'+String(x.variant).toLowerCase():null
 function extend(states,line,max,sorter){
  const next=[]
  for(const state of states)for(const x of [...line.pool,null]){
   const key=keyOfChoice(x)
   if(key&&state.used.has(key))continue
   const cost=state.cost+(x?.costCents||0);if(!Number.isSafeInteger(cost)||cost>1e12||cost>max)continue
   const seller=x&&typeof x.seller==='string'&&x.seller.trim()&&x.confidence!=='importado'&&(x.confirmed||x.source==='vitrine AliExpress'||x.qualityEvidence?.source)?x.seller.trim():null
   const same=seller&&state.sellers.has(seller),sellers=new Set(state.sellers),used=new Set(state.used)
   if(seller)sellers.add(seller);if(key)used.add(key)
   next.push({choices:[...state.choices,x],used,sellers,cost,score:state.score+(x?x.utility+(same?2:0):0),covered:state.covered+Number(!!x),pins:state.pins+Number(x?.preferred===true),costed:state.costed+Number(costed(x))})
  }
  next.sort(sorter);return {states:next.slice(0,128),pruned:next.length>128}
 }
 // Reserve the least known outlay for the remaining types when sorting
 // partial baskets. High-rated early choices must not crowd out every
 // affordable complete kit. Shared SKUs can make this bound optimistic.
 const future=new Array(active.length+1).fill(0)
 for(let i=active.length-1;i>=0;i--){
  const costs=active[i].pool.map(x=>x.costCents)
  future[i]=future[i+1]+(costs.length?Math.min(...costs):0)
 }
 for(const [i,line] of active.entries()){
  const fits=s=>s.cost+future[i+1]<=limit
  const capped=extend(beam,line,limit,(a,b)=>b.covered-a.covered||Number(fits(b))-Number(fits(a))||compare(a,b))
  beam=capped.states;if(capped.pruned)exact=false
  const minimum=extend(minBeam,line,Infinity,costCompare);minBeam=minimum.states;if(minimum.pruned)minimumCompleteExact=false
 }
 const ranked=[...beam,...minBeam.filter(x=>x.cost<=limit)].sort(compare)
 const selected=ranked[0]||initial,minComplete=minBeam.find(x=>x.covered===active.length)
 // Each line backup is a single substitution. Expose one independently
 // budgeted complete alternative, never sum unrelated backup estimates.
 const alternative=ranked.filter(s=>s.covered===active.length&&s.choices.every(x=>x.eligible&&validId(x.id))&&
  s.choices.some((x,i)=>keyOfChoice(x)!==keyOfChoice(selected.choices[i])))
  .sort((a,b)=>b.costed-a.costed||(a.costed===active.length?a.cost-b.cost:0)||compare(a,b))[0]
 active.forEach((line,i)=>{
  const choice=selected.choices[i]||null;line.choice=choice
  line.preferredApplied=choice?.preferred===true;if(line.preferredApplied)line.preferredUnavailable=false
  // Backups are substitutions, not additions. No stale/imported, incompatible, oversized
  // or observed stock-short candidates; do not spend beyond the same portfolio cap.
  if(choice){
   const primaryId=String(choice.id||''),candidates=line.alternatives.filter(x=>x.eligible&&validId(x.id)&&String(x.id)!==primaryId&&(x.confirmed||x.source==='vitrine AliExpress')&&!selected.used.has(keyOfChoice(x))&&selected.cost-choice.costCents+x.costCents<=limit)
   const first=candidates[0]
   if(first){
    const cost=x=>!x.deliveryPending&&!first.deliveryPending?x.costCents:x.merchandiseCents
    const diversified=choice.seller&&candidates.find(x=>x.seller&&x.seller!==choice.seller&&cost(x)<=cost(first)*1.15&&x.qualityEvidence.score>=first.qualityEvidence.score-8)
    line.backup=diversified||first;line.backupReason=diversified?'different-seller-close':'next-eligible-listing'
   }
  }else if(hasCap&&line.pool.length&&line.pool.every(x=>x.costCents>limit-selected.cost)){
   line.budgetExcluded=true;line.recommendation='Orçamento insuficiente para incluir esta peça; confira alternativas.'
  }
  delete line.pool;delete line.pruned
  if(!choice)return
  const basis=line.comparisonBasis
  line.recommendation=(choice.confidence==='importado'?'Estimativa importada provisória; confirme no anúncio. ':basis==='entregue'?'Comparação por custo entregue. ':'Comparação por mercadoria; entrega pode mudar a ordem. ')+(choice.qualityEvidence.source?'Evidência de avaliações/vendas do anúncio ponderada. ':'Sem avaliações observadas suficientes. ')+choice.packs+' pacote(s), '+choice.surplus+' peça(s) de sobra. '+(choice.compatibility.unknown.length?'Confira: '+choice.compatibility.unknown.join('; ')+'.':'Compatibilidade nominal indicada, sem teste físico.')
  pricedTypes++;subtotalCents+=choice.costCents;merchandiseSubtotalCents+=choice.merchandiseCents;deliveryPending||=choice.deliveryPending
 })
 const compatibilitySummary={compatibleTypes:active.filter(l=>l.choice?.compatibility.status==='compatível nominal').length,provisionalTypes:active.filter(l=>l.choice?.compatibility.status==='provisório').length,incompatibleAlternatives:active.reduce((n,l)=>n+l.alternatives.filter(x=>x.compatibility.status==='incompatível').length,0),complete:pricedTypes===missingTypes,physicalValidation:false}
 const portfolio={alternative:alternative?{
  costCents:alternative.cost,deliveryPending:alternative.covered>1||alternative.choices.some(x=>x.deliveryPending),
  merchandiseCents:alternative.choices.reduce((sum,x)=>sum+x.merchandiseCents,0),
  sellerCount:alternative.sellers.size,
  delivery:deliveryBreakdown(alternative.choices.map(choice=>({missing:1,choice}))),
  estimatedDifferenceCents:selected.choices.every(itemized)&&alternative.choices.every(itemized)?alternative.cost-selected.cost:null,
  items:alternative.choices.map((x,i)=>({code:active[i].code,id:x.id,variant:x.variant,packs:x.packs,costCents:x.costCents,seller:x.seller||null}))
 }:null,score:Math.round(selected.score*10)/10,qualityEvidenceTypes:active.filter(l=>l.choice?.qualityEvidence.source).length,sellerCount:selected.sellers.size,exact,withinBudget:hasCap?selected.cost+reserve<=budgetCents:null,minimumCompleteCents:minComplete?.cost??null,minimumCompleteExact:!!minComplete&&minimumCompleteExact,reason:'Cobertura do BOM, compatibilidade nominal, evidência de qualidade e custo; agrupamento de vendedor não presume frete combinado.'}
 return {lines,delivery:deliveryBreakdown(lines),compatibilitySummary,portfolio,packReviewTypes:active.filter(l=>l.choice?.requiresPackReview).length,missingTypes,pricedTypes,subtotalCents,merchandiseSubtotalCents,totalCents:pricedTypes===missingTypes?subtotalCents:null,landedLineSubtotalCents:pricedTypes===missingTypes&&!deliveryPending?subtotalCents:null,verifiedDeliveredTotalCents:pricedTypes===missingTypes&&!deliveryPending&&missingTypes<=1?subtotalCents:null,comparisonBasis:lines.some(x=>x.comparisonBasis==='mercadoria')?'mercadoria':'entregue',unverifiedImports,deliveryPending:deliveryPending||pricedTypes<missingTypes||missingTypes>1}
}
return Object.freeze({composition,keyOf,record,trend,quoteEquipment,simulateOrder})
})
