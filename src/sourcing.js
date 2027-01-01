/* DIYexpress native local sourcing normalization.
 * MIT helper fragments adapted from:
 *  - Electronic Parts Finder MCP, copyright 2026 Parts Finder Contributors
 *    src/search/ranking.ts @ bd7cf9505856d60710009671357ae0c086b9ed99
 *  - AliSearcher, copyright 2019 Yegor
 *    src/entities/product.ts @ 08587c07906461799abfa46c36ef803e55f10b45
 * Complete notices: docs/licenses/parts-finder-mcp.txt and docs/licenses/AliSearcher.txt.
 */
;(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./optimizer.js'))
  else root.PatchSourcing=factory(root.PatchOptimizer)
})(typeof globalThis!=='undefined'?globalThis:this,function(optimizer){
  'use strict'
  // Parts Finder MCP's exact part-number normalization, translated from TypeScript.
  function normalizePartNumber(value) {
    return (value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }
  // AliSearcher's original min-per-title lot parser, expanded to Portuguese and
  // all displayed alternatives. A title remains a lead; this does not verify quantity.
  const regLotByDesc=/\b(?:(\d+)\s*[-–/]\s*)?(\d+)\s*(?:pcs?\b|pces?\b|pieces?\b|piezas?\b|unidades?\b|peças?\b|pçs?\b|unit(?:s)?\b)/gi
  function packHint(text){
    const counts=[]
    for(const m of String(text).matchAll(regLotByDesc)){
      if(m[1])counts.push(Number(m[1]))
      counts.push(Number(m[2]))
    }
    if(!counts.length||counts.some(n=>!Number.isInteger(n)||n<1||n>999999))return null
    const min=Math.min(...counts),max=Math.max(...counts)
    return {min,max,ambiguous:min!==max}
  }
  const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  function recognise(title){
    const text=clean(title).replace(/[μµ]/g,'u')
    const hints=[]
    const add=(code,re)=>{const m=text.match(re);if(m)hints.push({code,evidence:m[0].trim()})}
    add('OSC',/\bcd[ -]?40106[ -]?be\b/)
    add('SEQ',/\bcd[ -]?4017[ -]?be\b/)
    add('D',/\b1n[ -]?4148\b/)
    if(/\b(?:resist(?:or|ores|ors|encia)|ohm|[rR]\d+)\b|Ω/i.test(text)){
      add('R10',/(?<![\d.,])\b(?:10\s*k(?:ohms?)?|10000\s*(?:ohms?|Ω))\b/)
      add('R100',/(?<![\d.,])\b(?:100\s*k(?:ohms?)?|100000\s*(?:ohms?|Ω))\b/)
    }
    if(/\b(?:capacitor(?:es|s)?|condensador)\b|\d\s*[nup]f\b/.test(text)){
      add('C10',/(?<![\d.,])\b(?:10\s*nf|0[.,]01\s*uf|10000\s*pf)\b/)
      add('C100',/(?<![\d.,])\b(?:100\s*nf|0[.,]1\s*uf|100000\s*pf)\b/)
      add('C1',/(?<![\d.,])\b(?:1\s*uf|1000\s*nf)\b/)
      add('E10',/(?<![\d.,])\b(?:10\s*uf|10000\s*nf)\b/)
    }
    add('P',/\bb\s*100\s*k\b/)
    if(/\b(?:breadboard|protoboard)\b/.test(text))add('BOARD',/\b830\b/)
    add('JUMP',/\b(?:jumper wires?|jumpers?|fios jumper)\b/)
    if(/\b(?:holder|suporte|case|caixa)\b/.test(text))add('HOLDER',/\b3\s*aaa\b/)
    // Never infer individual batteries from holders that are sold separately.
    if(!/\b(?:holder|suporte|case|caixa)\b/.test(text)&&/\b(?:battery|batteries|pilhas?)\b/.test(text))add('CELL',/\baaa\b/)
    if(/\b(?:jack|femea|female)\b/.test(text))add('J',/\b(?:p10|6[.,]35\s*mm)\b.*\b(?:mono|ts)\b/)
    add('PCB',/\b(?:perfboard|perforated prototype board|placa (?:universal|perfurada|de circuito impresso)|pcb universal|universal pcb|circuito impresso universal)\b/)
    add('WIRE',/\b(?:solid core wire|hookup wire|fio rigido|fio solido|fio .*awg|cabo .*awg)\b/)
    add('SOLDER',/\b(?:solder wire|soldering wire|fio de solda|estanho para solda)\b/)
    return {hints,pack:packHint(title),reviewRequired:true}
  }
  const aliases={
    resistor:['resistor','resistors','resistores','resistencia'],capacitor:['capacitor','capacitors','capacitores','condensador'],
    board:['breadboard','protoboard'],diode:['diode','diodes','diodo','diodos'],pot:['potentiometer','potenciometro','pot'],
    wire:['jumper','jumpers','fio','fios','wire','wires'],kit:['kit','set','conjunto'],
    holder:['holder','suporte'],battery:['battery','batteries','pilha','pilhas']
  }
  const stop=new Set(['a','an','and','by','for','in','of','on','or','the','to','with','de','da','do','dos','das','para','com','e']) // Adapted from Parts Finder stopWords.
  const groups=new Map(Object.entries(aliases).flatMap(([k,a])=>a.map(x=>[x,k])))
  function tokens(s){return clean(s).replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).filter(v=>v&&!stop.has(v)).map(x=>groups.get(x)||x)}
  function priceOf(row){
    if(row.currency!=null&&row.currency!=='BRL')return null
    if(row.currency==null&&!row.parts&&!row.confirmed)return null
    const value=row.deliveredCents??row.priceCents
    return Number.isSafeInteger(value)&&value>0&&value<=1e12?value:null
  }
  function usefulUnit(row,wanted,price){
    if(!row.parts||price==null||!optimizer)return null
    const p=optimizer.normaliseParts(row.parts)
    const n=Object.entries(wanted).reduce((sum,[k,q])=>sum+Math.min(q,p[k]||0),0)
    // Native adaptation of AliSearcher's unitPriceRaw: count only useful confirmed quantities.
    return n?price/n:null
  }
  function priceTrend(row={},opts={}){
    const observations=(Array.isArray(row)?row:Array.isArray(row.history)?row.history:[]).filter(x=>x&&Number.isFinite(Date.parse(x.date))&&(Number.isSafeInteger(x.priceCents)&&x.priceCents>0||Number.isSafeInteger(x.totalCents)&&x.totalCents>=0))
      .sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))
    const selectedKey=opts.variantKey??row.variantKey
    const selectedVariant=opts.variant??row.variant
    const wantedQty=opts.quantity??row.quantity??row.packSize
    const matching=observations.filter(x=>(selectedKey!=null?x.variantKey===selectedKey:selectedVariant!=null?String(x.variant??'')===String(selectedVariant):true)&&(wantedQty==null||x.quantity===wantedQty))
    const latest=matching.at(-1)
    if(!latest)return {direction:'insuficiente',observations:0,metric:null}
    // Compare only one variant and pack quantity. Never compare a display price with landed price.
    const equal=matching.filter(x=>(latest.variantKey!=null?x.variantKey===latest.variantKey:String(x.variant??'')===String(latest.variant??''))&&(x.quantity??null)===(latest.quantity??null)&&(x.country??null)===(latest.country??null)&&!!x.countryVerified===!!latest.countryVerified)
    const uniq=xs=>[...new Map(xs.map(x=>[x.date,x])).values()]
    const landed=uniq(equal.filter(x=>Number.isSafeInteger(x.totalCents)&&x.totalCents>=0))
    const display=uniq(equal.filter(x=>Number.isSafeInteger(x.priceCents)&&x.priceCents>0))
    const metric=landed.length>=2?'totalCents':'priceCents',series=metric==='totalCents'?landed:display
    if(series.length<2)return {direction:'insuficiente',observations:series.length,metric,variant:latest.variant??null,quantity:latest.quantity??null}
    const first=series[0],last=series.at(-1),values=series.map(x=>x[metric]),delta=last[metric]-first[metric]
    return {direction:delta<0?'queda':delta>0?'alta':'estável',metric,basis:metric==='totalCents'?'total entregue informado':'preço de vitrine/pacote',observations:series.length,
      variant:latest.variant??null,variantKey:latest.variantKey??null,quantity:latest.quantity??null,firstCents:first[metric],lastCents:last[metric],
      minCents:Math.min(...values),maxCents:Math.max(...values),deltaCents:delta,changePercent:first[metric]>0?100*delta/first[metric]:null,firstDate:first.date,lastDate:last.date}
  }
  // Use the same units for discovery, exact SKU selection and the BOM.
  // RKM labels such as 4K7 and 1R5 mark the decimal point. Preserve case
  // here, since the SI prefixes for mega and milli are not interchangeable.
  function nominalValues(kind,value){
    let text=String(value||'').replace(/[μµ]/g,'u').replace(/(\d\s*v)(?=\d)/gi,'$1 ')
    if(kind==='R')text=text.replace(/(?<![\d.,A-Za-z])(\d{1,6})([rRkKM])(\d{1,5})(?=(?:ohms?|Ω)?(?![A-Za-z0-9]))/gi,'$1.$3$2')
    const ambiguous=/\b\d+(?:[.,]\d+)?\s*(?:[/~–—-]|or|ou|a|to)\s*\d+(?:[.,]\d+)?\s*(?:[rkm]|meg|[km]?ohms?|Ω|[pnum]f|[num]h)(?![A-Za-z0-9])/i.test(text)
    const re=kind==='R'?/(?<![\d.,A-Za-z])\b(\d+(?:[.,]\d+)?)\s*(meg(?:ohms?|Ω)?|[kKmM](?:ohms?|Ω)?|ohms?|Ω|[rR])(?![A-Za-z0-9])/gi:kind==='C'?/(?<![\d.,A-Za-z])\b(\d+(?:[.,]\d+)?)\s*([pnuµm]?f)(?![A-Za-z0-9])/gi:/(?<![\d.,A-Za-z])\b(\d+(?:[.,]\d+)?)\s*([num]?h)(?![A-Za-z0-9])/gi
    const values=[...text.matchAll(re)].map(x=>{
      const unit=x[2],first=unit[0],mult=kind==='R'?(/^meg/i.test(unit)||first==='M'?1e6:/^k/i.test(unit)?1e3:first==='m'?1e-3:1):({p:1e-12,n:1e-9,u:1e-6,m:1e-3})[first.toLowerCase()]??1
      return Number(x[1].replace(',','.'))*mult
    })
    return {values,ambiguous}
  }
  function nominalMatch(code,value){
    const canonical={R10:'EXT_R_10EP3',R100:'EXT_R_100EP3',C10:'EXT_C_10EN9',C100:'EXT_C_100EN9',C1:'EXT_C_1EN6',E10:'EXT_C_10EN6'}
    const m=/^EXT_([RCL])_(\d+)E([PN])(\d+)$/.exec(canonical[code]||code)
    if(!m)return null
    const target=Number(m[2])*10**(Number(m[4])*(m[3]==='N'?-1:1))
    const {values,ambiguous}=nominalValues(m[1],value)
    const equal=x=>Math.abs(x-target)<=Math.max(Math.abs(target)*1e-10,1e-20)
    return {matched:values.some(equal),conflict:ambiguous||values.some(x=>!equal(x)),values,target}
  }
  const pcbAccessory=/\b(?:suportes?|holders?|spacers?|espacadores?|standoffs?|parafusos?|optical|optica|plataforma|isolamento de vibracao)\b/
  const pcbContradiction=/\b(?:stripboard|veroboard|copper clad|blank copper|smd only|placa cobreada|tiras de cobre|solderless|breadboard|sem solda)\b/
  function dimensions(value){
    const text=clean(value), found=[...text.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(mm|cm)?\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm)\b/g)].map(m=>{
      const a=Number(m[1].replace(',','.'))*((m[2]||m[4])==='cm'?10:1),b=Number(m[3].replace(',','.'))*(m[4]==='cm'?10:1)
      return [Math.min(a,b),Math.max(a,b)]
    })
    // Listing titles often append one explicit unit to a run of size options.
    // Retain every size rather than treating the last one as the fixed SKU.
    for(const group of text.matchAll(/\b((?:\d+(?:[.,]\d+)?\s*[x×]\s*\d+(?:[.,]\d+)?[\s/,;]+){1,}\d+(?:[.,]\d+)?\s*[x×]\s*\d+(?:[.,]\d+)?)\s*(cm|mm)\b/g)){
      const mult=group[2]==='cm'?10:1
      for(const m of group[1].matchAll(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/g)){const a=Number(m[1].replace(',','.'))*mult,b=Number(m[2].replace(',','.'))*mult;found.push([Math.min(a,b),Math.max(a,b)])}
    }
    return [...new Map(found.map(x=>[x.join('x'),x])).values()]
  }
  function linearPot(label,title){
    const text=clean(title)
    return /^(?:100\s*k(?:\s*ohms?)?|100 mil ohms?)$/.test(clean(label).trim())&&
      /\b(?:potentiometers?|potenciometros?|wh148)\b/.test(text)&&/\blinear\b/.test(text)&&
      /\bb\s*100\s*k\b/.test(text)&&!/\b(?:[ac]\s*\d+\s*[km]|log\w*|trimmer|3386p)\b/.test(text)
  }
  function unsuitableMaterial(code,value){
    const text=clean(value)
    if(code==='WIRE')return /\b(?:stranded|multifilar|multi[ -]?core|multicondutor|(?:[2-9]|\d{2,})\s*(?:cores?|vias?|pinos?|pins?)|tira de led|led strip|extra macio|servo|futaba|extension|extensao|blindado|flexivel|bare wire|fio nu|ribbon cable)\b/.test(text)
    if(code==='SOLDER')return /\b(?:acid flux|fluxo acido|plumbing|paste|pasta|flux gel)\b/.test(text)
    return false
  }
  function listingFamily(code,value){
    if(unsuitableMaterial(code,value))return false
    const text=clean(value)
    if(code==='PCB')return !pcbAccessory.test(text)&&!pcbContradiction.test(text)&&/\b(?:perfboard|prototype board|placa de prototipagem|placa perfurada|placa universal|placa de circuito impresso|circuito impresso universal|pcb)\b/.test(text)&&/\b(?:universal|perfurad[ao]|perfboard|prototip[oa]|prototype|ilhas|isolated)\b/.test(text)
    if(code==='WIRE')return /\b(?:fio|fios|cabos?|wire)\b/.test(text)&&/\d\s*awg\b/.test(text)&&!(/\b(?:solder|solda|jumper|dupont|bare wire|fio nu|stranded|multifilar)\b/.test(text))
    if(code==='SOLDER')return /\b(?:solder(?:ing)? wire|fio de solda|solda eletronica|estanho para solda)\b/.test(text)&&!/\b(?:acid flux|fluxo acido|plumbing)\b/.test(text)
    if(code==='J')return /\b(?:jack|socket|soquete|conector|tomada)\b/.test(text)&&/\b(?:p10|6[.,]35\s*(?:mm)?|6[.,]5\s*mm)\b/.test(text)&&/\b(?:mono|ts)\b/.test(text)&&/\b(?:female|femea|feminino|feminina)\b/.test(text)&&!(/\b(?:cabo|cable|extension|extensao|adaptador)\b/.test(text))
    return null
  }
  function exactPart(code,value){
    const text=clean(value),nominal=nominalMatch(code,value)
    if(nominal)return nominal.matched&&!nominal.conflict
    if(code==='J')return listingFamily(code,value)&&!/\b(?:stereo|estereo|trs|macho|male|3\s*polos?)\b/.test(text)
    if(code==='PCB')return listingFamily(code,value)&&dimensions(value).length===1&&dimensions(value).every(([a,b])=>a>=70&&b>=90)
    if(code==='WIRE'||code==='SOLDER')return false // length, gauge and material are assessed separately
    const hints=recognise(value).hints.map(x=>x.code)
    return hints.includes(code)&&hints.every(h=>h===code)
  }
  function packOnly(value){
    const text=clean(value).trim()
    return /^(?:pack of |pacote de |lote de )?\d{1,5}\s*(?:pcs?|pces?|pieces?|pecas?|piezas?|unidades?|units?)$/.test(text)
  }
  function qualifiedPackOnly(code,value){
    const axes=String(value||'').split(/\s*\/\s*/).filter(Boolean)
    return axes.some(packOnly)&&axes.every(x=>packOnly(x)||(/^(?:C10|C100|C1|E10|EXT_C_)/.test(code)&&/^\d+(?:[.,]\d+)?\s*v(?:dc)?$/i.test(x.trim())))
  }
  function packAxis(code,value){return packOnly(value)||(/^(?:C10|C100|C1|E10|EXT_C_)/.test(code)&&/^\d+(?:[.,]\d+)?\s*v(?:dc)?$/i.test(String(value||'').trim()))}
  function selectedMinimum(code,value,title){
    if(!listingFamily(code,title))return false
    const text=clean(value)
    if(code==='PCB'){
      // The marketplace may expose two axes (size and units per pack).
      // Accept only one dimension and at most one independent piece count.
      const axes=text.split(/\s*\/\s*/)
      const sizes=axes.filter(x=>!packOnly(x))
      if(axes.length>2||sizes.length!==1||!/^\d+(?:[.,]\d+)?\s*(?:mm|cm)?\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:mm|cm)$/.test(sizes[0]))return false
      const d=dimensions(sizes[0])
      return d.length===1&&d[0][0]>=70&&d[0][1]>=90
    }
    if(code==='WIRE'){
      const lengths=[...text.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(cm|meters?|metres?|metros?|m)\b/g)].map(m=>Number(m[1].replace(',','.'))/(m[2]==='cm'?100:1))
      const gauges=[...text.matchAll(/\b(\d+)\s*awg\b/g)].map(x=>Number(x[1]))
      return lengths.length===1&&lengths[0]>=1&&gauges.length===1&&gauges[0]>=22&&gauges[0]<=26&&!/\b(?:\d+\s*cores?|stranded|multifilar|bare)\b/.test(text)
    }
    if(code==='SOLDER'){
      if(/^\d+(?:[.,]\d+)?\s*g\s*\/\s*1\s*pcs?\s*-\s*\d+(?:[.,]\d+)?\s*mm$/.test(text))return Number.parseFloat(text.replace(',','.'))>=10
      const grams=[...text.matchAll(/\b(\d+(?:[.,]\d+)?)\s*g\b/g)];const remainder=text.replace(/\b\d+(?:[.,]\d+)?\s*(?:mm|g)\b/g,'').replace(/\b(?:tin wire|solder wire|fio de solda)\b/g,'').replace(/[\s/]+/g,'');return grams.length===1&&Number(grams[0][1].replace(',','.'))>=10&&!remainder}
    return false
  }
  function qualityEvidence(row={}){
    const q=row.quality||{},trusted=!row.imported&&!String(row.source||'').includes('não conferid')&&['AliExpress visible listing','AliExpress visible product'].includes(q.source)&&q.scope==='listing'&&Number.isFinite(Date.parse(q.observedAt))
    const count=k=>trusted&&Number.isSafeInteger(q[k])&&q[k]>=0?q[k]:null
    const rating=trusted&&Number.isFinite(q.rating)&&q.rating>=1&&q.rating<=5?q.rating:null
    const reviewCount=count('reviewCount'),soldCount=count('soldCount'),orderCount=count('orderCount')
    const reviews=reviewCount??count('reviewCountLowerBound')??0,volume=Math.max(soldCount??count('soldCountLowerBound')??0,orderCount??count('orderCountLowerBound')??0)
    // Shrink small review samples toward neutral. Never equate popularity with authenticity.
    const sentiment=rating==null?0:(rating-3.5)*24*reviews/(reviews+30)
    const volumeScore=rating==null?0:Math.max(0,Math.min(1,(rating-3)/1.5))*(Math.min(24,Math.log10(1+reviews)*8)+Math.min(18,Math.log10(1+volume)*6))
    const sellerScore=trusted&&Number.isFinite(q.sellerPositivePercent)&&q.sellerPositivePercent>=0&&q.sellerPositivePercent<=100?Math.max(-12,Math.min(4,(q.sellerPositivePercent-95)*.8)):0
    const sellerRating=trusted&&Number.isFinite(q.sellerRating)&&q.sellerRating>=1&&q.sellerRating<=5?q.sellerRating:null
    const score=trusted?Math.round(sentiment+volumeScore+sellerScore+(sellerRating==null?0:(sellerRating-4)*3)):0
    return {score, rating,reviewCount,soldCount,orderCount,sellerRating,sellerPositivePercent:trusted&&Number.isFinite(q.sellerPositivePercent)&&q.sellerPositivePercent>=0&&q.sellerPositivePercent<=100?q.sellerPositivePercent:null,reviewCountLowerBound:count('reviewCountLowerBound'),soldCountLowerBound:count('soldCountLowerBound'),orderCountLowerBound:count('orderCountLowerBound'),source:trusted?q.source:null,observedAt:trusted?q.observedAt:null,confidence:trusted?'observado no anúncio':'sem evidência observada'}
  }
  function compatibility(code,row={},requirement={}){
    const text=clean(row.variant||row.name||row.title||'').replace(/[μµ]/g,'u')
    // Explicit product-level specs are only contextual: do not override conflicting variant.
    const specText=clean((Array.isArray(row.specifications)?row.specifications:[]).map(x=>[x.name,x.value].join(' ')).join(' ')).replace(/[μµ]/g,'u')
    const titleEvidence=row.titleContext===true?clean(row.title||''):''
    const descriptionEvidence=row.descriptionContext===true&&typeof row.description==='string'?clean(row.description.slice(0,4000)):''
    const evidence=text+' '+specText+' '+titleEvidence+' '+descriptionEvidence, matched=[],unknown=[],conflicts=[]
    const check=(label,yes,no)=>{if(no)conflicts.push(label);else if(yes)matched.push(label);else unknown.push(label)}
    const hint=recognise(text).hints.map(x=>x.code),external=nominalMatch(code,row.variant||row.name||row.title||''),isResistor=['R10','R100'].includes(code)||/^EXT_R_/.test(code),isCap=['C10','C100','C1','E10'].includes(code)||/^EXT_C_/.test(code)
    const known=['BOARD','JUMP','P','J','HOLDER','CELL','OSC','SEQ','R10','R100','C10','C100','C1','E10','D','PCB','WIRE','SOLDER'].includes(code)
    if(external)check('valor nominal exato',external.matched||row.parts?.[code]>0||row.nominalMatched===true&&row.titleContext===true,external.conflict)
    else if(known)check('valor ou modelo nominal',hint.includes(code)||row.parts?.[code]>0||row.nominalMatched===true&&row.titleContext===true,hint.length>0&&!hint.includes(code))
    else check('modelo nominal exato',!!row.parts?.[code]||!!requirement.nominal&&normalizePartNumber(text).includes(normalizePartNumber(requirement.nominal)),false)
    const smd=/\b(?:smd|smt|surface[ -]mount|montagem superficial|(?:soic|sop|tssop|qfn)(?:[- ]?\d+)?|0402|0603|0805|1206|1812|2220|sod[- ]?\d+)\b/.test(evidence)
    const tht=/\b(?:tht|through hole|through-hole|axial|radial|dip[- ]?1[46]|pinos|terminal lead)\b/.test(evidence)
    if(['OSC','SEQ'].includes(code))check(code==='OSC'?'DIP14':'DIP16',new RegExp(code==='OSC'?'\\bdip[- ]?14\\b':'\\bdip[- ]?16\\b').test(evidence),smd||new RegExp(code==='OSC'?'\\bdip[- ]?16\\b':'\\bdip[- ]?14\\b').test(evidence))
    if(/^EXT_L_/.test(code))check('Through-hole inductor',tht,smd)
    if(isResistor||code==='D')check('terminal axial / THT',tht,smd)
    if(isCap){
      const nonpolar=/\b(?:non[- ]?polari[sz]ed|nao polar(?:izado)?|bipolar|ceramic[oa]?|film|filme)\b/.test(evidence)
      const polar=/\b(?:electrolytic|eletrolitico|polarizado|polari[sz]ed)\b/.test(evidence)&&!nonpolar
      check(code==='E10'?'eletrolítico polar':'não polar',code==='E10'?polar:nonpolar,code==='E10'?nonpolar:polar)
      const ratedSpecs=(Array.isArray(row.specifications)?row.specifications:[]).filter(x=>/rated voltage|voltage rating|tensao nominal|tensao de trabalho/i.test(clean(x.name))).map(x=>x.value).join(' ')
      const voltageText=text+' '+clean(ratedSpecs)
      const volts=[...voltageText.matchAll(/(?<![\d.,])\b(\d+(?:[.,]\d+)?)\s*v(?:dc)?\b/g)].map(m=>Number(m[1].replace(',','.')))
      // A single fixed listing voltage can reveal an unsafe part. A title
      // advertising several ratings cannot establish the selected rating.
      const titleVolts=[...new Set([...titleEvidence.matchAll(/(?<![\d.,])\b(\d+(?:[.,]\d+)?)\s*v(?:dc)?\b/g)].map(m=>Number(m[1].replace(',','.'))))]
      const minimum=clean(requirement.voltage).match(/^≥\s*(\d+(?:[.,]\d+)?)\s*v\b/)
      const minVolts=minimum?Number(minimum[1].replace(',','.')):10
      if(!volts.length&&titleVolts.length===1&&titleVolts[0]<minVolts)volts.push(titleVolts[0])
      check('Rated voltage ≥ '+minVolts+' V',volts.length>0&&volts.every(v=>v>=minVolts),volts.some(v=>v<minVolts))
      if(/^EXT_C_/.test(code)||/through[ -]hole/i.test(requirement.package))check('encapsulamento THT',tht,smd)
      else if(smd)conflicts.push('encapsulamento SMD incompatível com montagem THT')
    }
    if(isResistor){
      const watts=[...(text+' '+specText+' '+titleEvidence).matchAll(/(?<![\d.,/])\b(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?\s*(mw|w|watts?)\b/g)]
       .map(m=>Number(m[1].replace(',','.'))/Number(m[2]||1)/(m[3]==='mw'?1000:1)).filter(Number.isFinite)
      check('Rated power ≥ 1/4 W',watts.length>0&&watts.every(w=>w>=.25),watts.some(w=>w<.25))
    }
    const tolerance=clean(requirement.tolerance).match(/^(?:±|≤|\+\/-)?\s*(\d+(?:[.,]\d+)?)\s*%(?:\s+(preferred))?$/)
    if(tolerance&&(isResistor||isCap||/^EXT_L_/.test(code))){
      const max=Number(tolerance[1].replace(',','.'))
      const tolerances=value=>[...new Set([...value.matchAll(/(?<![\d.,])\b(\d+(?:[.,]\d+)?)\s*(?:%|percent\b)(?!\s*(?:off|desconto|discount))/g)]
       .map(m=>Number(m[1].replace(',','.'))).filter(x=>x>0&&x<=100))]
      const explicit=tolerances(text)
      const specs=(Array.isArray(row.specifications)?row.specifications:[]).filter(x=>/toleran/.test(clean(x.name))).map(x=>x.value).join(' ')
      const observed=explicit.length?explicit:tolerances(clean(specs))
      const fixed=observed.length?observed:tolerances(titleEvidence)
      const single=fixed.length===1?fixed[0]:null
      // A preferred tolerance is a ranking preference. A mandatory
      // tolerance disqualifies an observed looser part.
      check('Tolerance ≤ '+max+'%'+(tolerance[2]?' preferred':''),single!=null&&single<=max,!tolerance[2]&&single!=null&&single>max)
    }
    if(code==='P')check('curva linear B100K',/\bb\s*100\s*k\b/.test(evidence),/\b(?:a|c)\s*100\s*k\b/.test(evidence))
    if(code==='D')check('1N4148 axial',/\b1n[ -]?4148\b/.test(text)&&tht,smd||/\b1n4148w\b/.test(evidence))
    if(code==='CELL')check('AAA 1,5 V',/\baaa\b/.test(text)&&/\b1[.,]5\s*v\b/.test(evidence),/\b(?:3[.,]7|1[.,]2)\s*v\b/.test(evidence))
    if(code==='J'){
      check('conector mono TS fêmea',listingFamily('J',evidence)&&!/\b(?:stereo|estereo|trs|macho|male)\b/.test(evidence),/\b(?:stereo|estereo|trs|macho|male|extension|extensao)\b/.test(text))
    }
    if(code==='PCB'){
      check('placa universal ilhas isoladas',/\b(?:pad per hole|isolated pads|ilhas isoladas)\b/.test(evidence),pcbContradiction.test(evidence)||pcbAccessory.test(evidence))
      check('passo 2,54 mm',/\b2[.,]54\s*mm\b/.test(evidence),/\b(?:1[.,]27|2[.,]00?)\s*mm\b/.test(evidence))
      const dims=dimensions(text),contextDims=dimensions(evidence),dim=(dims.length===1?dims:!dims.length&&contextDims.length===1?contextDims:[])[0]
      check('dimensões ≥70×90 mm',dim&&dim[0]>=70&&dim[1]>=90,dim&&(dim[0]<70||dim[1]<90))
    }
    if(code==='WIRE'){
      check('fio sólido isolado',/\b(?:solid core|solid wire|fio rigido|fio solido)\b/.test(evidence),/\b(?:bare wire|fio nu|stranded|multifilar)\b/.test(evidence))
      const length=text.match(/\b(\d+(?:[.,]\d+)?)\s*(cm|meters?|metres?|metros?|m)\b/)
      const meters=length?Number(length[1].replace(',','.'))/(length[2]==='cm'?100:1):null
      check('comprimento ≥1 m por unidade',meters!=null&&meters>=1,meters!=null&&meters<1)
      const values=v=>[...new Set([...v.matchAll(/\b(\d+)\s*awg\b/g)].map(x=>+x[1]))],selected=values(text),context=values(evidence),awg=selected.length===1?selected[0]:!selected.length&&context.length===1?context[0]:null
      check('22–26 AWG',awg!=null&&awg>=22&&awg<=26,awg!=null&&(awg<22||awg>26))
    }
    if(code==='SOLDER'){check('solda eletrônica com fluxo',/\b(?:flux core|rosin core|flux-core|resin core|com fluxo|nucleo de resina|nucleo de breu|fluxo de)\b/.test(evidence),/\b(?:acid flux|fluxo acido|plumbing)\b/.test(evidence));const mass=text.match(/\b(\d+(?:[.,]\d+)?)\s*g\b/),grams=mass?Number(mass[1].replace(',','.')):null;check('massa ≥10 g por unidade',grams!=null&&grams>=10,grams!=null&&grams<10)}
    return {status:conflicts.length?'incompatível':unknown.length?'provisório':'compatível nominal',matched,unknown,conflicts}
  }
  function rankOffers(rows,query='',opts={}){
    if(!Array.isArray(rows))throw Error('Lista inválida.')
    const target=new Set(tokens(query)),exclude=tokens(opts.exclude||'')
    const wanted=optimizer?optimizer.normaliseParts(opts.wantedParts??{}):{}
    const wantedKeys=Object.keys(wanted),targetMpn=normalizePartNumber(String(query))
    const queryLooksMpn=/^(?:cd\s?\d+[a-z]+|1n\s?\d+)$/i.test(String(query).trim())
    return rows.map((row,index)=>{
      const title=[row.name??row.title??'',row.variant??'',row.group??''].join(' ')
      const available=new Set(tokens(title))
      const r=recognise(title)
      const matched=[...target].filter(t=>available.has(t)).length
      const useful=new Set([...r.hints.map(x=>x.code),...Object.keys(row.parts??{})].filter(k=>wantedKeys.includes(k))).size
      // Exact known package/suffix first, then normalized search tokens and wanted families.
      const exact=queryLooksMpn&&r.hints.some(x=>normalizePartNumber(x.evidence)===targetMpn)
      const confidence=row.imported===true||String(row.source||'').includes('não conferid')?'importado':row.confirmed===true||row.parts&&String(row.source||'').includes('conferência')?'conferido':'vitrine'
      const quality=qualityEvidence(row)
      const score=quality.score/8+(exact?100:0)+matched*12+useful*18+(priceOf(row)!=null?2:0)+(confidence==='conferido'?4:confidence==='importado'?-3:0)
      const price=priceOf(row)
      const unitUsefulCents=usefulUnit(row,wanted,price)
      const checklist=['Confirme variante, fabricante e encapsulamento.', 'Confirme o conteúdo do pacote e quantidade de cada valor.', 'Confira preço entregue; frete, tributos e desconto podem variar.']
      if(r.pack?.ambiguous)checklist.unshift('Título exibe mais de uma quantidade; escolha a variante real.')
      if(r.hints.length)checklist.unshift('Correspondência nominal é uma hipótese de busca, não compatibilidade verificada.')
      return {row,index,available,sourcing:{...r,score,priceKnown:price!=null,priceCents:price,confidence,qualityEvidence:quality,priceVerified:confidence==='conferido'&&price!=null,unitUsefulCents,trend:priceTrend(row,opts.trend??{}),checklist}}
    }).filter(x=>!exclude.some(t=>x.available.has(t))&&!(Number.isInteger(opts.maxPriceCents)&&x.sourcing.priceKnown&&x.sourcing.priceCents>opts.maxPriceCents))
      .sort((a,b)=>b.sourcing.score-a.sourcing.score||(a.sourcing.unitUsefulCents??Infinity)-(b.sourcing.unitUsefulCents??Infinity)||a.index-b.index)
      .map(x=>({...x.row,sourcing:x.sourcing}))
  }
  return Object.freeze({recognise,rankOffers,normalizePartNumber,packHint,priceTrend,qualityEvidence,compatibility,nominalMatch,nominalValues,linearPot,unsuitableMaterial,listingFamily,exactPart,packOnly,qualifiedPackOnly,packAxis,selectedMinimum,dimensions})
})
