/* DIYexpress — local parts list interchange, compatible with Circuit2DSP's documented CSV. */
;(function (root,factory) {
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./optimizer.js'))
  else root.PatchBOM=factory(root.PatchOptimizer)
})(typeof globalThis!=='undefined'?globalThis:this,function (optimizer) {
  'use strict'
  const definitions={
    R10:['R','10k','Confira a resistência, tolerância e potência do resistor.'],
    R100:['R','100k','Confira a resistência, tolerância e potência do resistor.'],
    C10:['C','10nF','Confira tensão, tipo e valor nominal.'],
    C100:['C','100nF','Confira tensão, tipo e valor nominal.'],
    C1:['C','1uF','Confirme capacitor não polar e tensão adequada.'],
    E10:['C','10uF','Confirme capacitor radial, polaridade e tensão.'],
    P:['VR','100k','Confirme potenciômetro linear B100K, terminais e fios.'],
    OSC:['IC','CD40106BE','Confirme o sufixo BE, encapsulamento DIP14 e pinagem.'],
    SEQ:['IC','CD4017BE','Confirme o sufixo BE, encapsulamento DIP16 e pinagem.'],
    D:['D','1N4148','Confirme tipo e encapsulamento axial.'],
    EXT_R_15EP3:['R','15k','Confira resistência, tolerância e potência.'],
    EXT_R_22EP3:['R','22k','Confira resistência, tolerância e potência.'],
    EXT_C_47EN9:['C','47nF','Confira tensão nominal, tipo e tolerância.'],
    EXT_R_1EP3:['R','1k','Confira resistência, tolerância e potência.'],
    EXT_L_1EN2:['L','10mH','Confira indutância, corrente nominal, resistência DC e núcleo.'],
    EXT_R_47EP0:['R','47','Confira resistência, tolerância e potência.'],
    EXT_R_1EP2:['R','100','Confira resistência, tolerância e potência.'],
    BOARD:['BOARD','830pt','Confirme protoboard e contatos.'],
    PCB:['PCB','isolated-pad-70x90mm','Confirme ilhas isoladas, passo 2,54 mm, dimensões e montagem.'],
    WIRE:['WIRE','insulated-solid-1m','Confirme comprimento, bitola 22–26 AWG e isolamento.'],
    SOLDER:['SOLDER','electronics-flux-core-10g','Confirme solda eletrônica com fluxo, massa e ferramentas.'],
    JUMP:['JUMP','set','Confirme conjunto de jumpers suficiente por placa.'],
    HOLDER:['HOLDER','3AAA','Confirme suporte 3 AAA com chave e fios.'],
    CELL:['CELL','AAA','Confirme pilhas AAA adequadas.'],
    J:['JACK','P10-TS','Confirme jack fêmea TS mono com fios/adaptação.']
  }
  const circuitTypes=new Set(['R','C','L','VR','IC','D'])
  function parseRows(text) {
    if(typeof text!=='string'||text.length>500000)throw Error('CSV muito grande ou inválido.')
    text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
    const first=text.split('\n').find(x=>x.trim())||''
    const delim=first.includes(',')?',':first.includes(';')?';':null
    if(!delim)return text.split('\n').map((v,i)=>({line:i+1,cells:v.trim().split(/\s+/)})).filter(x=>x.cells[0])
    let line=1,cells=[],field='',rows=[],quoted=false,afterQuote=false,start=1
    const finishField=()=>{cells.push(field.trim());field='';afterQuote=false}
    const finishRow=()=>{finishField();if(cells.some(Boolean))rows.push({line:start,cells});cells=[];start=line+1}
    for(let i=0;i<text.length;i++){
      const c=text[i]
      if(quoted){
        if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;afterQuote=true}}
        else {field+=c;if(c==='\n')line++}
      }else if(c===delim)finishField()
      else if(c==='\n'){finishRow();line++}
      else if(c==='"'){if(field.trim()||afterQuote)throw Error('CSV inválido na linha '+line+'.');quoted=true}
      else if(afterQuote&&!/\s/.test(c))throw Error('CSV inválido após aspas na linha '+line+'.')
      else field+=c
    }
    if(quoted)throw Error('CSV com aspas abertas na linha '+start+'.')
    if(field||cells.length)finishRow()
    return rows
  }
  // Preserve uppercase M/m distinction; don't mistake 10 megaohms for 10 milliohms.
  function resistance(v) {
    const s=v.trim().replace(/Ω|ohms?/gi,'').trim()
    const m=/^(\d+(?:\.\d+)?)([kKmM]|meg)?$/i.exec(s)
    if(!m)return null
    const u=m[2]||''
    const factor=u==='M'||u.toLowerCase()==='meg'?1e6:u==='m'?1e-3:u.toLowerCase()==='k'?1e3:1
    return Number(m[1])*factor
  }
  function capacitance(v){
    const s=v.trim().replace(/[μµ]/g,'u')
    const m=/^(\d+(?:\.\d+)?)(p|n|u|m)?(?:F)?$/i.exec(s)
    if(!m)return null
    // Nominal values are measured as picofarads. No guessing resistor-like codes (104).
    const scale={p:1,n:1000,u:1000000,m:1000000000}
    if(!m[2])return /f$/i.test(s)?Number(m[1])*1e12:null
    return Number(m[1])*scale[m[2].toLowerCase()]
  }
  function codeFor(type,value) {
    const t=type.toUpperCase(),v=value.trim()
    if(t==='R')return ({10000:'R10',100000:'R100',15000:'EXT_R_15EP3',22000:'EXT_R_22EP3',1000:'EXT_R_1EP3',47:'EXT_R_47EP0',100:'EXT_R_1EP2'})[resistance(v)]||null
    if(t==='VR')return resistance(v)===100000||v.toUpperCase()==='B100K'?'P':null
    if(t==='C')return ({10000:'C10',100000:'C100',1000000:'C1',10000000:'E10',47000:'EXT_C_47EN9'})[capacitance(v)]||null
    if(t==='L')return /^(?:10(?:\.0+)?m[hH]?|0\.01(?:0*)[hH]?)$/.test(v)?'EXT_L_1EN2':null
    if(t==='IC')return ({CD40106BE:'OSC',CD4017BE:'SEQ'})[v.toUpperCase()]||null
    if(t==='D')return v.toUpperCase()==='1N4148'?'D':null
    for(const [code,[kind,val]]of Object.entries(definitions))if(!circuitTypes.has(kind)&&t===kind&&v.toUpperCase()===val.toUpperCase())return code
    return null
  }
  function importCSV(text){
    let entries=parseRows(text)
    if(entries[0]?.cells.map(x=>x.toLowerCase()).join(',')==='type,value,qty')entries=entries.slice(1)
    if(entries.length>10000)throw Error('CSV tem mais de 10.000 linhas.')
    const rows=[],parts={},unmapped=[],reviewRequired=[]
    for(const {line,cells}of entries){
      const [type,value,qty]=cells
      if(cells.length!==3||!type||!value||type.length>32||value.length>256||/[\p{Cc}\p{Cf}]/u.test(type+value))throw Error('CSV inválido na linha '+line+'.')
      if(!/^[1-9]\d{0,5}$/.test(qty))throw Error('Quantidade inválida na linha '+line+'.')
      const n=Number(qty),code=codeFor(type,value),row={type,value,qty:n,line,code}
      rows.push(row)
      if(!code){unmapped.push({...row,reason:'Sem correspondência nominal exata na matriz DIYexpress.'});continue}
      const sum=(parts[code]||0)+n
      if(sum>999999)throw Error('Quantidade acumulada inválida na linha '+line+'.')
      parts[code]=sum
      reviewRequired.push({...row,note:definitions[code][2]})
    }
    return {parts,unmapped,rows,reviewRequired}
  }
  function exportReport(parts,opts={}){
    if(!optimizer)throw Error('Carregue o otimizador antes da troca CSV.')
    parts=optimizer.normaliseParts(parts)
    const lines=['type,value,qty'],omitted={}
    for(const [code,n] of Object.entries(parts)){
      const spec=definitions[code]
      if(n>999999)throw Error('Quantidade grande demais para CSV: '+code)
      if(!spec||(!opts.includeExtras&&!circuitTypes.has(spec[0]))){omitted[code]=n;continue}
      lines.push([spec[0],spec[1],n].join(','))
    }
    return {csv:lines.join('\r\n')+'\r\n',omitted,requiresReview:true}
  }
  // InvenTree separates part identities, stock items, manufacturer parts and
  // supplier parts. These are portable CSV mapping worksheets, not a live
  // InvenTree import or an assertion that marketplace offers are stock.
  const ipnPattern=/^[A-Z][A-Z0-9_-]{0,31}$/
  function portableText(s,max=256){
    return typeof s==='string'?s.replace(/[\p{Cc}\p{Cf}]/gu,' ').trim().slice(0,max):''
  }
  function portableCell(value){
    const raw=String(value??'')
    const safe=/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(raw)?"'"+raw:raw
    return '"'+safe.replace(/"/g,'""')+'"'
  }
  const portableCSV=(headers,data)=>[headers,...data].map(row=>row.map(portableCell).join(',')).join('\r\n')+'\r\n'
  const countValue=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000?n:null
  const priceValue=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000000000?n:null
  function publicListing(candidate){
    const id=typeof candidate?.id==='string'?candidate.id:''
    if(!/^\d{7,20}$/.test(id))return null
    if(candidate.url!=null){
      try{const u=new URL(candidate.url);if(u.protocol!=='https:'||u.username||u.password||u.port||!/(?:^|\.)aliexpress\.com$/i.test(u.hostname)||u.pathname!=='/item/'+id+'.html')return null}catch{return null}
    }
    return {id,url:'https://pt.aliexpress.com/item/'+id+'.html'}
  }
  function exportInvenTree(opts={}){
    if(!optimizer)throw Error('Optimizer is required for InvenTree mapping export.')
    if(!opts||typeof opts!=='object'||Array.isArray(opts))throw Error('Invalid InvenTree export options.')
    const quoteLines=opts.quote?.lines??[]
    if(!Array.isArray(quoteLines)||quoteLines.length>1000)throw Error('InvenTree export exceeds the quote line limit.')
    const quoteParts={},lineCodes=new Set()
    for(const line of quoteLines){
      if(!line||typeof line.code!=='string'||!ipnPattern.test(line.code)||lineCodes.has(line.code))throw Error('Invalid or duplicate InvenTree quote part identity.')
      lineCodes.add(line.code)
      if(countValue(line.required))quoteParts[line.code]=line.required
    }
    const requirements=optimizer.normaliseParts(opts.parts??quoteParts),stock=optimizer.normaliseParts(opts.stock??{})
    const codes=[...new Set([...Object.keys(requirements),...Object.keys(stock)])].sort()
    if(codes.length>1000)throw Error('InvenTree export exceeds 1,000 part identities.')
    const codeSet=new Set(codes),sourceRows=opts.rows??[]
    if(!Array.isArray(sourceRows)||sourceRows.length>10000)throw Error('InvenTree export exceeds the source row limit.')
    const byCode=new Map()
    for(const row of sourceRows){
      if(!row||row.excluded||row.reason||!codeSet.has(row.code))continue
      const data={references:[...new Set((Array.isArray(row.references)?row.references:[row.id]).filter(x=>typeof x==='string'&&/^[A-Za-z][A-Za-z0-9_.$-]{0,79}$/.test(x)))].slice(0,10000),
        footprint:portableText(row.footprint),mpn:portableText(row.mpn,100),manufacturer:portableText(row.manufacturer),description:portableText(row.description,500)}
      if(!byCode.has(row.code))byCode.set(row.code,[])
      byCode.get(row.code).push(data)
    }
    const partRows=[],stockRows=[],manufacturerRows=[],supplierRows=[],supplierKeys=new Set()
    for(const code of codes){
      const source=byCode.get(code)||[],unique=new Set(source.map(x=>JSON.stringify([x.footprint,x.mpn,x.manufacturer]))),conflict=unique.size>1
      const item=source[0]||{},references=[...new Set(source.flatMap(x=>x.references))].slice(0,10000)
      const footprint=conflict?'':item.footprint||'',mpn=conflict?'':item.mpn||'',manufacturer=conflict?'':item.manufacturer||''
      const description=source.length&&source.every(x=>x.description===item.description)?item.description:''
      const label=portableText(opts.labels?.[code]??optimizer.labels?.[code]??code,100)||code
      const unit=portableText(optimizer.partSpecs?.[code]?.nominal,120)||'DIYexpress BOM unit (review)'
      const metadataStatus=conflict?'conflicting':source.length?'consistent':'not-provided'
      partRows.push([code,label,description,'',requirements[code]??'',unit,references.join(', '),footprint,mpn,manufacturer,metadataStatus,true])
      // Only user-declared on-hand quantities are stock. A quote never creates stock.
      if(stock[code]>0)stockRows.push([code,stock[code],'',unit,'user-declared-local-stock',true])
      if(manufacturer&&mpn&&/^[A-Za-z0-9][A-Za-z0-9._+:/-]{0,79}$/.test(mpn))manufacturerRows.push([code,manufacturer,mpn,footprint,'source-bom-metadata',true])
    }
    for(const line of quoteLines){
      if(!codeSet.has(line.code))continue
      for(const [role,candidate] of [['primary',line.choice??line.primary],['reserve',line.backup]]){
        if(!candidate||candidate.eligible===false||candidate.imported===true||candidate.confidence==='importado'||/importa/i.test(candidate.source||''))continue
        if(candidate.compatibility?.status==='incompatível'||candidate.compatible==='incompatível'||candidate.compatibility?.status==='incompatible'||candidate.compatible==='incompatible')continue
        const manual=candidate.confirmed===true||candidate.confidence==='conferido'||candidate.source==='conferência manual'
        const observed=candidate.source==='vitrine AliExpress'||candidate.confidence==='vitrine'
        if(!manual&&!observed)continue
        const listing=publicListing(candidate);if(!listing)continue
        const variant=portableText(candidate.variant,120),key=[line.code,listing.id,variant.toLowerCase()].join('|')
        if(supplierKeys.has(key))continue;supplierKeys.add(key)
        const quantity=countValue(candidate.quantity),quantityEvidence=manual?'manual-review':portableText(candidate.quantityEvidence,80)
        const observedQuantity=!manual&&quantityEvidence==='selected-variant'?quantity:null
        const estimatedQuantity=!manual&&['listing-title','selected-minimum'].includes(quantityEvidence)?quantity:null
        const manualQuantity=manual?quantity:null
        const currency=typeof candidate.currency==='string'&&/^[A-Z]{3}$/.test(candidate.currency)?candidate.currency:null
        // Preserve the observed/displayed per-offer price, never divide a cart
        // total or fabricate a pack price. No delivered price or stock import.
        const displayed=currency?priceValue(candidate.priceCents??candidate.observedPriceCents):null
        const date=typeof candidate.date==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(candidate.date)&&Number.isFinite(Date.parse(candidate.date))?candidate.date:''
        supplierRows.push([line.code,role,'AliExpress',portableText(candidate.seller||candidate.shop,100),'',listing.id,listing.url,variant,observedQuantity,estimatedQuantity,manualQuantity,quantityEvidence,displayed,currency,manual?'manual-review':'marketplace-display',date,false,true])
      }
    }
    return {partsCsv:portableCSV(['part_ipn','name','description','category_reference','required_quantity','unit_definition','source_references','footprint','mpn','manufacturer_name','source_metadata_status','review_required'],partRows),
      inventoryCsv:portableCSV(['part_ipn','quantity','location_reference','unit_definition','quantity_source','review_required'],stockRows),
      manufacturerPartsCsv:portableCSV(['part_ipn','manufacturer_name','mpn','footprint','source','review_required'],manufacturerRows),
      supplierPartsCsv:portableCSV(['part_ipn','selection_role','marketplace','seller_name','supplier_sku','listing_id','listing_url','variant','observed_pack_quantity','estimated_pack_quantity','manual_pack_quantity','quantity_evidence','displayed_pack_price_cents','currency','price_evidence','observed_at','delivery_confirmed','review_required'],supplierRows),
      counts:{parts:partRows.length,inventory:stockRows.length,manufacturerParts:manufacturerRows.length,supplierParts:supplierRows.length},
      requiresReview:true,noFileWritten:true,advisory:'Portable InvenTree mapping worksheets only. Match local IPNs, categories, stock locations, manufacturer and supplier records in your own instance. A marketplace listing ID is not a supplier SKU. Verify exact variant, packaging, currency and price; no delivery, seller stock, purchase or remote write is confirmed.'}
  }

  const exportCSV=(parts,opts)=>exportReport(parts,opts).csv
  return Object.freeze({importCSV,exportCSV,exportReport,exportInvenTree})
})
