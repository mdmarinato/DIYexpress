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
  const regLotByDesc=/\b(?:(\d+)\s*[-–]\s*)?(\d+)\s*(?:pcs?\b|pieces?\b|unidades?\b|peças?\b|pçs?\b)/gi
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
      const score=(exact?100:0)+matched*12+useful*18+(priceOf(row)!=null?2:0)+(confidence==='conferido'?4:confidence==='importado'?-3:0)
      const price=priceOf(row)
      const unitUsefulCents=usefulUnit(row,wanted,price)
      const checklist=['Confirme variante, fabricante e encapsulamento.', 'Confirme o conteúdo do pacote e quantidade de cada valor.', 'Confira preço entregue; frete, tributos e desconto podem variar.']
      if(r.pack?.ambiguous)checklist.unshift('Título exibe mais de uma quantidade; escolha a variante real.')
      if(r.hints.length)checklist.unshift('Correspondência nominal é uma hipótese de busca, não compatibilidade verificada.')
      return {row,index,available,sourcing:{...r,score,priceKnown:price!=null,priceCents:price,confidence,priceVerified:confidence==='conferido'&&price!=null,unitUsefulCents,trend:priceTrend(row,opts.trend??{}),checklist}}
    }).filter(x=>!exclude.some(t=>x.available.has(t))&&!(Number.isInteger(opts.maxPriceCents)&&x.sourcing.priceKnown&&x.sourcing.priceCents>opts.maxPriceCents))
      .sort((a,b)=>b.sourcing.score-a.sourcing.score||(a.sourcing.unitUsefulCents??Infinity)-(b.sourcing.unitUsefulCents??Infinity)||a.index-b.index)
      .map(x=>({...x.row,sourcing:x.sourcing}))
  }
  return Object.freeze({recognise,rankOffers,normalizePartNumber,packHint,priceTrend})
})
