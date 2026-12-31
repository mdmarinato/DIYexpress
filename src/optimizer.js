/* DIYexpress 3 — otimizador em centavos com estoque, sem rede nem checkout. */
(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.PatchOptimizer = api
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict'
  // BB and BAT from v1 are migration aliases, not extra components.
  const labels = Object.freeze({
    BOARD:'Protoboard 830 pontos', JUMP:'Conjunto de jumpers', P:'Potenciômetro B100K linear com fios',
    J:'Jack P10 TS fêmea com fios', HOLDER:'Suporte para 3 AAA com chave e fios', CELL:'Pilha AAA',
    OSC:'CD40106BE DIP14', SEQ:'CD4017BE DIP16', R10:'Resistor 10 kΩ', R100:'Resistor 100 kΩ',
    C10:'Capacitor 10 nF', C100:'Capacitor 100 nF', C1:'Capacitor 1 µF não polar',
    E10:'Capacitor 10 µF radial', D:'Diodo 1N4148 axial',
    EXT_R_15EP3:'Resistor 15 kΩ', EXT_R_22EP3:'Resistor 22 kΩ', EXT_C_47EN9:'Capacitor 47 nF',
    EXT_R_1EP3:'Resistor 1 kΩ', EXT_L_1EN2:'Indutor 10 mH', EXT_R_47EP0:'Resistor 47 Ω', EXT_R_1EP2:'Resistor 100 Ω',
    PCB:'Placa universal de ilhas 70 × 90 mm', WIRE:'Fio de ligação isolado 22–26 AWG (1 m)', SOLDER:'Solda eletrônica com fluxo (10 g)'
  })
  const keys = Object.keys(labels)
  const base = {BOARD:1,JUMP:1,P:1,J:1}
  const osc = {...base,HOLDER:1,CELL:3,OSC:1,C100:1}
  const beat = {...osc,SEQ:1,C100:2,P:2,E10:1,R10:1,R100:1,D:2,C10:1}
  const projects = Object.freeze({
    Synth:{...osc,P:2,R10:1,C10:1,C1:1,R100:1},
    Drone:{...osc,P:3,R10:2,R100:2,C10:2,C1:1},
    '8 passos':beat,
    'Drum gate':{...beat,P:3,R10:2,R100:2,D:3,C1:1},
    Clipper:{...base,J:2,D:2,C1:1,R10:1},
    Filtro:{...base,J:2,C10:1,R10:1},
    'Mixer passivo':{...base,J:3,R100:2},
    'Tremolo quadrado':{...osc,J:2,P:2,R10:2,R100:2,E10:1,C1:2,D:1},
    'Sirene de 2 tons':{...osc,P:3,R10:2,R100:3,E10:1,C10:2,C1:1,D:2},
    // Documented Circuit2DSP v0.10.1 passive examples + local breadboard/jacks.
    'Loaded RC ladder':{BOARD:1,JUMP:1,J:2,R10:1,EXT_R_15EP3:1,C100:1,EXT_C_47EN9:1,EXT_R_22EP3:1},
    'Parallel LC resonator':{BOARD:1,JUMP:1,J:2,EXT_R_1EP3:1,C100:1,EXT_L_1EN2:1},
    'RL low-pass':{BOARD:1,JUMP:1,J:2,EXT_R_47EP0:1,EXT_L_1EN2:1,EXT_R_1EP2:1}
  })
  const assemblyModes=Object.freeze(['breadboard','pcb'])
  const unspecified='Not specified; verify actual component'
  const spec=(nominal,pkg,tolerance=unspecified,power=unspecified,voltage=unspecified,polarity='Not applicable',notes='Verify exact listing and dimensions')=>Object.freeze({nominal,package:pkg,tolerance,power,voltage,polarity,notes})
  const resistor=value=>spec(value,'Through-hole axial','1% preferred','≥ 1/4 W',unspecified,'Nonpolar','Confirm exact resistance, tolerance, rating and lead dimensions')
  const capacitor=value=>spec(value,'Through-hole film or ceramic',unspecified,unspecified,'≥ 10 V','Nonpolar','Confirm exact capacitance, dielectric and lead spacing')
  const partSpecs=Object.freeze({
    BOARD:spec('830 points','Solderless breadboard',unspecified,unspecified,'Low voltage only','Not applicable','Verify rails, contacts and fit'),
    JUMP:spec('1 sufficient set','Breadboard jumpers',unspecified,unspecified,'Low voltage only'),
    PCB:spec('≥ 70 × 90 mm','Through-hole isolated-pad universal perfboard, 2.54 mm pitch',unspecified,unspecified,'Low voltage only','Not applicable','Not stripboard, solderless breadboard, blank copper-clad or custom PCB; layout, pad count and physical fit need verification'),
    WIRE:spec('≥ 1 m per unit, 22–26 AWG','Insulated solid hookup wire',unspecified,unspecified,'Low voltage only','Not applicable','Verify insulation, routing and actual length required'),
    SOLDER:spec('≥ 10 g per unit','Electronics flux-core solder',unspecified,unspecified,unspecified,'Not applicable','Verify electronics-compatible alloy/flux, tools, handling and ventilation; no plumbing acid flux'),
    P:spec('100 kΩ B100K linear','Wired through-hole or panel potentiometer',unspecified,unspecified,unspecified,'Not applicable','Confirm linear taper, terminal arrangement and wire adaptation'),
    J:spec('6.35 mm mono TS','Female wired/panel jack',unspecified,unspecified,'Low-level audio','Tip signal / sleeve ground','Confirm TS, contacts, wiring and mounting'),
    HOLDER:spec('3 AAA cells in series','Switched holder with wires',unspecified,unspecified,'4.5 V nominal with alkaline cells','Marked positive/negative','Verify three-cell holder, switch and wires'),
    CELL:spec('AAA alkaline','AAA primary cell',unspecified,unspecified,'1.5 V nominal','Observe marked polarity','Use matched alkaline cells; no substitution assumed'),
    OSC:spec('CD40106BE','Through-hole DIP14',unspecified,unspecified,'3–18 V IC; project 4.5 V nominal','Observe pin 1 and supply pins','Exact suffix/package and datasheet pinout; one 100 nF decoupling capacitor per IC'),
    SEQ:spec('CD4017BE','Through-hole DIP16',unspecified,unspecified,'3–18 V IC; project 4.5 V nominal','Observe pin 1 and supply pins','Exact suffix/package and datasheet pinout; one 100 nF decoupling capacitor per IC'),
    D:spec('1N4148','Axial through-hole',unspecified,unspecified,unspecified,'Cathode stripe','Confirm part number, package and voltage/current at actual bias'),
    R10:resistor('10 kΩ'),R100:resistor('100 kΩ'),EXT_R_15EP3:resistor('15 kΩ'),EXT_R_22EP3:resistor('22 kΩ'),EXT_R_1EP3:resistor('1 kΩ'),EXT_R_47EP0:resistor('47 Ω'),EXT_R_1EP2:resistor('100 Ω'),
    C10:capacitor('10 nF'),C100:capacitor('100 nF'),C1:capacitor('1 µF'),EXT_C_47EN9:capacitor('47 nF'),
    E10:spec('10 µF','Radial through-hole electrolytic',unspecified,unspecified,'≥ 10 V','Polarized','Check negative lead, polarity and timing leakage'),
    EXT_L_1EN2:spec('10 mH','Through-hole inductor',unspecified,unspecified,unspecified,'Nonpolar','Verify current rating, DC resistance, frequency response, core and lead spacing')
  })
  const audioLoad='Prefer high-impedance 1 MΩ monitor or buffer; begin at low gain'
  const external='Compatible audio cables, multimeter, tools, monitor/buffer; PCB additionally requires soldering iron, holder, ventilation, eye protection and mounting plan; enclosure, standoffs, fasteners, strain relief and insulated mounting are not included in nominal BOM'
  const basicSource='docs/circuits.txt; docs/references/SOURCES.md'
  const passiveSource='docs/references/catalog-3.3.md'
  const ps=(source,signal,power,load,cautions)=>Object.freeze({source,signal,power,load,external,cautions})
  const generated='Internal low-voltage generator; AC-coupled output; never connect headphones directly'
  const passiveSignal='DC-free low-level audio from a suitable low-impedance source; no phantom power'
  const cellPower='3 alkaline AAA in series (4.5 V nominal); verify polarity and supply margin'
  const projectSpecs=Object.freeze({
    Synth:ps(basicSource,generated,cellPower,audioLoad,'Oscillator thresholds determine pitch; no physical test'),
    Drone:ps(basicSource,generated,cellPower,audioLoad,'Separate resistors isolate CMOS outputs; never join outputs directly'),
    '8 passos':ps(basicSource,generated,cellPower,audioLoad,'Timing capacitor leakage and reset behavior require verification'),
    'Drum gate':ps(basicSource,generated,cellPower,audioLoad,'Verify diode and Schmitt thresholds, gate timing and supply margin'),
    Clipper:ps(basicSource,passiveSignal,'Passive; no supply',audioLoad,'Check source amplitude and series resistor; a passive guitar may not clip'),
    Filtro:ps(basicSource,passiveSignal,'Passive; no supply',audioLoad,'Load and source impedance change cutoff'),
    'Mixer passivo':ps(basicSource,'Two DC-free mono low-level sources','Passive; no supply',audioLoad,'Keep isolation resistors; do not directly join outputs'),
    'Tremolo quadrado':ps(basicSource,passiveSignal,cellPower,audioLoad,'Experimental diode modulation; verify input current limiting and bias'),
    'Sirene de 2 tons':ps(basicSource,generated,cellPower,audioLoad,'Verify complementary diode gate inhibition and threshold margin'),
    'Loaded RC ladder':ps(passiveSource,passiveSignal,'Passive; no supply',audioLoad,'Fixed explicit 22 kΩ output load; external loading changes response'),
    'Parallel LC resonator':ps(passiveSource,passiveSignal,'Passive; no supply',audioLoad,'Confirm inductor parasitics, current rating, DC resistance and frequency behavior'),
    'RL low-pass':ps(passiveSource,passiveSignal,'Passive; no supply','Input approximately 147 Ω at low frequencies before coil resistance; source must be rated to drive this load; '+audioLoad,'Use a suitable current-capable buffered low-level source; do not use weak pickups or unknown outputs')
  })
  // Display and source metadata; canonical project IDs and nominal BOMs are unchanged.
  const profile=(en,pt,es,category,topology,active,sourceType='original')=>Object.freeze({
    name:Object.freeze({en,'pt-BR':pt,es}),category,topology,active,sourceType,
    powerSource:active?'3 AAA alkaline cells · 4.5 V nominal':'Passive · no external power supply',
    signalSource:active&&category!=='audio-processing'?'Internal oscillator / clock':'External low-level audio source',
    reference:sourceType==='circuit2dsp'?'docs/references/catalog-3.3.md':'docs/circuits.txt',
    referenceLabel:sourceType==='circuit2dsp'?'Circuit2DSP v0.10.1 passive example':'DIYexpress original simplified circuit'
  })
  const equipmentProfiles=Object.freeze({
    Synth:profile('CMOS Synth oscillator','Oscilador sintetizador CMOS','Oscilador sintetizador CMOS','signal-generation','CD40106BE Schmitt-trigger RC oscillator',true),
    Drone:profile('CMOS Drone audio oscillator','Oscilador drone de áudio CMOS','Oscilador drone de audio CMOS','signal-generation','CD40106BE dual RC oscillator / resistive mix',true),
    '8 passos':profile('8-step CMOS sequencer','Sequenciador CMOS de 8 passos','Secuenciador CMOS de 8 pasos','rhythm','CD40106BE clock + CD4017BE counter',true),
    'Drum gate':profile('CMOS drum gate','Gate rítmico CMOS','Puerta rítmica CMOS','rhythm','CD40106BE + CD4017BE diode gate',true),
    Clipper:profile('Passive diode clipper','Clipper passivo de diodos','Recortador pasivo de diodos','audio-processing','1N4148 antiparallel diode clipper',false),
    Filtro:profile('Adjustable RC low-pass filter','Filtro passa-baixas RC ajustável','Filtro pasabajos RC ajustable','passive-filter','Variable-resistance first-order RC filter',false),
    'Mixer passivo':profile('2-channel passive mono mixer','Mixer passivo mono de 2 canais','Mezclador pasivo mono de 2 canales','audio-processing','Two-channel resistor-isolated summing',false),
    'Tremolo quadrado':profile('CMOS square-wave tremolo','Trêmolo CMOS de onda quadrada','Trémolo CMOS de onda cuadrada','audio-processing','CD40106BE oscillator / experimental diode modulation',true),
    'Sirene de 2 tons':profile('CMOS two-tone siren','Sirene CMOS de dois tons','Sirena CMOS de dos tonos','signal-generation','CD40106BE alternating RC oscillators',true),
    'Loaded RC ladder':profile('Loaded RC ladder','Rede RC carregada','Red RC cargada','passive-filter','Two-stage loaded RC network',false,'circuit2dsp'),
    'Parallel LC resonator':profile('Parallel LC resonator','Ressonador LC paralelo','Resonador LC paralelo','passive-filter','Parallel LC resonance network',false,'circuit2dsp'),
    'RL low-pass':profile('RL low-pass filter','Filtro passa-baixas RL','Filtro pasabajos RL','passive-filter','Resistive-inductive low-pass network',false,'circuit2dsp')
  })
  function requireAssembly(assembly){
    if(!assemblyModes.includes(assembly))throw Error('Modo de montagem inválido.')
    return assembly
  }
  function builtInAssembly(bom,assembly){
    if(assembly==='breadboard')return bom
    const {BOARD,JUMP,...rest}=bom
    return {...rest,PCB:BOARD,WIRE:JUMP,SOLDER:BOARD}
  }
  function compatibilityFor(name,assembly='breadboard'){
    requireAssembly(assembly)
    if(!Object.hasOwn(projects,name))return null
    const parts=Object.entries(builtInAssembly(projects[name],assembly)).map(([code,quantity])=>({code,quantity,spec:partSpecs[code]}))
    return {...projectSpecs[name],assembly,parts,caveat:'Nominal requirements only; physical fit, electrical compatibility, seller variant, wiring and operation are not verified. Universal perfboard is not a custom PCB layout.'}
  }
  const names = Object.keys(projects)
  const presets = Object.freeze({
    'A · FX passivos':['Clipper','Filtro','Mixer passivo'],
    'B · Drone':['Synth','Drone','Sirene de 2 tons'],
    'C · Ritmo':['Synth','Drone','8 passos','Drum gate','Sirene de 2 tons'],
    'D · Bancada reconfigurável':names.slice(0,9),
    'E · Trio ao vivo':['Drone','Drum gate','Mixer passivo']
  })
  Object.values(projects).forEach(Object.freeze)
  Object.values(presets).forEach(Object.freeze)
  const safeCode = /^[A-Z][A-Z0-9_-]{0,31}$/
  const MAX_CENTS=1_000_000_000_000 // R$ 10 bilhões: limite técnico, não teto comercial.
  const MAX_SELECTED=12
  function int(n, name, max=MAX_CENTS) {
    if (!Number.isSafeInteger(n) || n<0 || n>max) throw new Error(name+' inválido.')
    return n
  }
  function parseBRL(value) {
    const s = String(value).trim().replace(/^R\$\s*/i,'')
    const m = /^(\d{1,11})(?:[.,](\d{1,2}))?$/.exec(s)
    if (!m) throw new Error('Digite um valor em reais, com no máximo dois centavos.')
    return int(Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')),'Preço')
  }
  const formatBRL = n => 'R$ '+(n/100).toFixed(2).replace('.',',')
  function normaliseParts(parts={}) {
    if (!parts || typeof parts!=='object' || Array.isArray(parts)) throw new Error('Componentes inválidos.')
    const out = {}
    const add=(k,n)=>{if(n)out[k]=int((out[k]||0)+n,'Quantidade',1000000)}
    for (const [raw,n] of Object.entries(parts)) {
      const k=raw.toUpperCase()
      if(!safeCode.test(k))throw new Error('Código de peça inválido: '+raw)
      int(n,'Quantidade',1000000)
      if(k==='BB'){add('BOARD',n);add('JUMP',n)}
      else if(k==='BAT'){add('HOLDER',n);add('CELL',3*n)}
      else add(k,n)
    }
    return out
  }
  function projectBook(customProjects={},assembly='breadboard') {
    requireAssembly(assembly)
    if(!customProjects||typeof customProjects!=='object'||Array.isArray(customProjects))throw Error('Lista de projetos inválida.')
    if(Object.keys(customProjects).length>1000)throw Error('Até 1.000 projetos importados por sessão.')
    const result=Object.fromEntries(Object.entries(projects).map(([name,bom])=>[name,builtInAssembly(bom,assembly)]))
    for(const [name,parts] of Object.entries(customProjects)){
      if(!name.trim()||name.length>100||/[\p{Cc}\p{Cf}]/u.test(name)||['__proto__','constructor','prototype'].includes(name))throw Error('Nome de projeto inválido.')
      if(Object.hasOwn(result,name))throw Error('Projeto já existe: '+name)
      const normalized=normaliseParts(parts)
      if(!Object.keys(normalized).length)throw Error('BOM vazio: '+name)
      result[name]=normalized
    }
    return result
  }
  function validNames(selected,book=projects) {
    if(!Array.isArray(selected)||selected.some(n=>!Object.hasOwn(book,n))) throw new Error('Projeto inválido.')
    return [...new Set(selected)]
  }
  function needFor(selected,mode='serial',requiredExtras={},customProjects={},assembly='breadboard') {
    const book=projectBook(customProjects,assembly)
    return needFromBook(validNames(selected,book),mode,normaliseParts(requiredExtras),book)
  }
  function needFromBook(selected,mode,requiredExtras,book) {
    if(!['serial','simultaneous'].includes(mode))throw new Error('Modo inválido.')
    const result={}
    for(const name of selected) for(const [k,v] of Object.entries(book[name]))
      result[k]=mode==='serial'?Math.max(result[k]||0,v):(result[k]||0)+v
    // Global mandatory equipment consumes its quantity once in every basket.
    if(selected.length) for(const [k,v] of Object.entries(requiredExtras))result[k]=(result[k]||0)+v
    return result
  }
  function gap(needs,stock) {
    return Object.fromEntries(Object.entries(needs).filter(([k,n])=>n>(stock[k]||0)).map(([k,n])=>[k,n-(stock[k]||0)]))
  }
  function prepareLot(row,i) {
    if(!row || typeof row!=='object') throw new Error('Lote inválido.')
    if(row.priceCents==null || row.priceCents==='') return null
    const price=int(row.priceCents,'Preço do pacote')
    if(!price&&!row.confirmedFree) return null // Missing offers must never become free stock.
    const discount=row.discountApplied===true?int(row.discountCents,'Desconto'):0
    // Discounts may apply to merchandise; full delivered quotes can override the landed calculation.
    if(discount>price)throw new Error('Desconto maior que o preço.')
    const subtotal=price-discount
    const shipping=row.shippingCents==null?null:int(row.shippingCents,'Frete')
    const shippingDiscount=row.shippingDiscountApplied===true?int(row.shippingDiscountCents,'Desconto no frete'):0
    if(shippingDiscount&&(shipping==null||shippingDiscount>shipping))throw Error('Desconto no frete exige valor confirmado e não pode excedê-lo.')
    const ship=shipping==null?null:shipping-shippingDiscount
    const tax=row.taxCents==null?null:int(row.taxCents,'Tributos')
    const delivered=row.deliveredCents==null?null:int(row.deliveredCents,'Total entregue')
    if(delivered!=null && delivered<subtotal+(ship??0)+(tax??0))throw new Error('Total entregue menor que o subtotal e os encargos conhecidos; confira os valores.')
    const cost=int(delivered??(subtotal+(ship??0)+(tax??0)),'Custo total do pacote')
    const pending=delivered==null&&(ship==null||tax==null)
    const maxPacks=int(row.maxPacks??1,'Número de pacotes',1000)
    return {...row,index:i,parts:normaliseParts(row.parts??{}),unitSubtotalCents:subtotal,
      unitCostCents:cost,unitDeliveryCents:cost-subtotal,pending,maxPacks}
  }
  function solve(opts={}) {
    const assembly=requireAssembly(opts.assembly??'breadboard')
    const book=projectBook(opts.customProjects??{},assembly)
    const allNames=Object.keys(book)
    const selected=validNames(opts.selected??presets['C · Ritmo'],book)
    const names=selected
    if(selected.length>MAX_SELECTED)throw Error('Selecione até '+MAX_SELECTED+' projetos por cálculo simultâneo; os restantes permanecem no catálogo.')
    const maxSum=2**names.length
    if(!selected.length)throw new Error('Selecione ao menos um projeto.')
    const mode=opts.mode??'serial'
    const budget=int(opts.budgetCents??20000,'Orçamento')
    const reserve=int(opts.reserveCents??0,'Reserva')
    const reserveMode=opts.reserveMode??'delivery'
    if(!['delivery','extra'].includes(reserveMode))throw Error('Modo de reserva inválido.')
    const expansionCeiling=int(opts.expansionCeilingCents??MAX_CENTS,'Limite de expansão')
    if(expansionCeiling<budget)throw Error('Limite de expansão menor que o orçamento.')
    const stock=normaliseParts(opts.stock??{})
    const extras=normaliseParts(opts.requiredExtras??{})
    const need=(ns,md=mode)=>needFromBook(ns,md,extras,book)
    const needs=need(selected)
    const rawLots=opts.lots??[]
    if(!Array.isArray(rawLots)||rawLots.length>120)throw new Error('Use até 120 ofertas por comparação.')
    const lots=rawLots.map(prepareLot).filter(Boolean)
    const ignoredLots=rawLots.length-lots.length
    const allKeys=[...new Set([...keys,...Object.keys(extras),...Object.keys(stock),...Object.values(book).flatMap(Object.keys),...lots.flatMap(l=>Object.keys(l.parts))])]
    const toVector=obj=>allKeys.map(k=>obj[k]||0)
    const toObject=a=>Object.fromEntries(allKeys.map((k,i)=>[k,a[i]]).filter(([,v])=>v>0))
    const fullNeeds=need(names,'simultaneous')
    for(const [k,n] of Object.entries(need(allNames,'serial')))fullNeeds[k]=Math.max(fullNeeds[k]||0,n)
    const cap=toVector(fullNeeds)
    const initial=toVector(stock)
    // The search caps inventory only for state identity. Reported stock and leftovers are exact.
    const rowVectors=lots.map(l=>toVector(l.parts))
    const bitmask=selected.reduce((a,n)=>a|(1<<names.indexOf(n)),0)
    const nsByMask=Array.from({length:maxSum},(_,m)=>names.filter((_,i)=>m&(1<<i)))
    const sumByMask=nsByMask.map(ns=>toVector(need(ns,'simultaneous')))
    const keyOf=s=>s.q.map((n,j)=>Math.min(cap[j],n)).join(',')+'|'+Number(s.pending)+'|'+Math.min(reserve,s.delivery)
    const fits=(q,need)=>q.every((n,j)=>n>=need[j])
    const order=nsByMask.map((ns,m)=>m).sort((a,b)=>nsByMask[b].length-nsByMask[a].length||a-b)
    const singletonMasks=names.map((_,i)=>1<<i)
    const individualNeeds=allNames.map(n=>toVector(need([n],'serial')))
    const coverageCache=new Map()
    function coverage(q) {
      const k=q.map((n,j)=>Math.min(cap[j],n)).join(',')
      let result=coverageCache.get(k);if(result)return result
      let all=0
      for(const m of singletonMasks)if(fits(q,sumByMask[m]))all|=m
      const serial=all&bitmask
      let simultaneous=mode==='simultaneous'?bestTogether(q,serial):null
      result={all,serial,simultaneous,chosen:mode==='simultaneous'?simultaneous:serial}
      if(coverageCache.size>maxStates*4)coverageCache.clear()
      coverageCache.set(k,result);return result
    }
    function bestTogether(q,serial){for(const m of order)if((m&serial)===m&&fits(q,sumByMask[m]))return m;return 0}
    const serialAll=q=>allNames.filter((_,i)=>fits(q,individualNeeds[i]))
    const count=m=>nsByMask[m].length
    // Known delivery offsets the global contingency reserve. It is not added twice.
    const held=s=>reserveMode==='extra'?reserve:s.pending?Math.max(0,reserve-s.delivery):0
    const effective=s=>s.cost+held(s)
    const maxStates=int(opts.maxStates??(selected.length>9?4000:25000),'Limite de busca',100000)
    if(maxStates<1)throw new Error('Limite de busca inválido.')
    let exact=true,visited=0
    // Iterate combinations with one canonical representative for identical capped inventory and
    // comparable delivery state. Never prune a partial route solely on pending reserve.
    const addState=(s,i,packs)=>{
      const lot=lots[i],vec=rowVectors[i]
      return {q:s.q.map((n,j)=>n+vec[j]*packs), cost:s.cost+lot.unitCostCents*packs,
        subtotal:s.subtotal+lot.unitSubtotalCents*packs,delivery:s.delivery+lot.unitDeliveryCents*packs,
        pending:s.pending||lot.pending||packs>1&&lot.repeatDeliveryVerified!==true&&lot.unitDeliveryCents>0,
        chosen:[...s.chosen,[i,packs]],n:s.n+packs}
    }
    function better(a,b) {
      return !b||effective(a)<effective(b)||effective(a)===effective(b)&&(a.cost<b.cost||a.cost===b.cost&&(a.pending<b.pending||a.pending===b.pending&&a.n<b.n))
    }
    function enumerate(start, ceiling, forbid={}) {
      let states=new Map([[keyOf(start),start]])
      for(let i=0;i<lots.length;i++) {
        const l=lots[i],v=rowVectors[i]
        const next=new Map(states)
        for(const s of states.values()) {
          const useful=Math.max(0,...v.map((n,j)=>n?Math.ceil((cap[j]-s.q[j])/n):0))
          const limit=Math.min(useful,l.maxPacks-(forbid[i]||0),l.unitCostCents?Math.floor((ceiling-s.cost)/l.unitCostCents):l.maxPacks)
          // For industrial-size BOMs, bound each layer's transition fanout. When sampling
          // is necessary, keep threshold pack counts and disclose that optimality is not proven.
          const allowance=Math.max(4,Math.floor(100000/states.size))
          let quantities
          if(limit>allowance){
            exact=false
            const thresholds=new Set([1,limit])
            for(const target of [cap,...singletonMasks.map(m=>sumByMask[m])])for(let j=0;j<v.length;j++)if(v[j]){
              const q=Math.ceil((target[j]-s.q[j])/v[j])
              if(q>0&&q<=limit)thresholds.add(q)
            }
            const samples=Math.max(0,allowance-thresholds.size)
            for(let j=1;j<=samples;j++)thresholds.add(Math.ceil(j*limit/(samples+1)))
            quantities=[...thresholds].sort((a,b)=>a-b)
            if(quantities.length>allowance)quantities=[...quantities.slice(0,allowance-1),limit]
          }else quantities=Array.from({length:Math.max(0,limit)},(_,j)=>j+1)
          for(const n of quantities) {
            const t=addState(s,i,n)
            visited++
            const k=keyOf(t),prior=next.get(k)
            if(better(t,prior))next.set(k,t)
          }
        }
        if(next.size>maxStates){
          exact=false
          // Bounded fallback prioritizes viable project coverage, then partial required coverage.
          const ranking=[...next.values()].map(s=>[s,count(coverage(s.q).chosen),s.q.reduce((a,n,j)=>a+Math.min(cap[j],n)/(cap[j]||1),0)])
          ranking.sort((a,b)=>b[1]-a[1]||b[2]-a[2]||effective(a[0])-effective(b[0]))
          states=new Map(ranking.slice(0,maxStates).map(([s])=>[keyOf(s),s]))
        }else states=next
      }
      return [...states.values()]
    }
    const start={q:initial,cost:0,subtotal:0,delivery:0,pending:false,chosen:[],n:0}
    const states=enumerate(start,budget)
    const byCount=new Map()
    for(const s of states){
      if(effective(s)>budget)continue
      const cv=coverage(s.q),n=count(cv.chosen)
      if(!n)continue
      const previous=byCount.get(n)
      if(!previous||better(s,previous)||effective(s)===effective(previous)&&s.cost===previous.cost&&serialAll(s.q).length>serialAll(previous.q).length)byCount.set(n,s)
    }
    const ranked=[...byCount.entries()].sort((a,b)=>a[0]-b[0]).filter(([n,s])=>![...byCount].some(([m,t])=>m>n&&effective(t)<=effective(s)))
    function makePlan(s) {
      const cv=coverage(s.q), chosen=selected.filter(n=>cv.chosen&(1<<names.indexOf(n)))
      const serialProjects=serialAll(s.q)
      const simultaneousMask=cv.simultaneous??bestTogether(s.q,cv.serial)
      const simultaneousProjects=selected.filter(n=>simultaneousMask&(1<<names.indexOf(n)))
      const used=toVector(need(chosen))
      const remaining=toObject(s.q.map((n,j)=>Math.max(0,n-used[j])))
      const usefulNeed=used.map((n,j)=>Math.max(0,n-initial[j]))
      const items=s.chosen.map(([i,packs])=>{
        const lot=lots[i],parts={}
        let usefulParts=0
        allKeys.forEach((k,j)=>{
          const n=Math.min(usefulNeed[j],rowVectors[i][j]*packs)
          if(n>0){parts[k]=n;usefulParts+=n;usefulNeed[j]-=n}
        })
        const costCents=lot.unitCostCents*packs
        return {...lot,packs,costCents,subtotalCents:lot.unitSubtotalCents*packs,usefulParts,usefulPartCounts:parts,
          unitUsefulCents:usefulParts?costCents/usefulParts:null}
      })
      const inventory=toObject(s.q)
      const missingByProject=Object.create(null)
      for(const n of selected.filter(n=>!chosen.includes(n))){
        const requirement=mode==='simultaneous'?need([...chosen,n]):need([n])
        missingByProject[n]=gap(requirement,inventory)
      }
      return {assembly,costCents:s.cost,subtotalCents:s.subtotal,knownDeliveryCents:s.delivery,
        deliveryPending:s.pending,finalTotalVerified:false,reserveHeldCents:held(s),
        remainingBudgetCents:budget-effective(s),selectedProjects:chosen,serialProjects,simultaneousProjects,items,sellers:groupSellers(items),
        stock:{...stock},inventory,remaining,missing:gap(needs,inventory),missingByProject,
        additionalCents:null,nextProjects:[],nextRequiresReplacement:false,additionalItems:[]}
    }
    const plans=ranked.map(([,s])=>makePlan(s))
    // Find the least-cost *additional* known lots that keep current projects and unlock another.
    // Limite técnico configurável de expansão, separado do orçamento atual.
    // Relative costs are never inferred from two unrelated baskets.
    for(let j=0;j<plans.length;j++){
      const current=ranked[j][1],plan=plans[j],cv=coverage(current.q)
      if(plan.selectedProjects.length===selected.length||current.cost>expansionCeiling)continue
      const currentPacks=Object.fromEntries(current.chosen)
      let candidate=null,addedMask=0
      const extensionStart={...current,chosen:[],n:0}
      const extension=enumerate(extensionStart,expansionCeiling,currentPacks)
      for(const t of extension){
        if(t.cost===current.cost&&t.chosen.length===0)continue
        if(effective(t)>expansionCeiling)continue
        const individual=coverage(t.q).serial
        // In simultaneous mode find a feasible superset, not merely another arbitrary max-size set.
        let mask=individual
        if(mode==='simultaneous')mask=order.find(m=>(m&individual)===m&&(m&cv.chosen)===cv.chosen&&fits(t.q,sumByMask[m]))??0
        if((mask&cv.chosen)!==cv.chosen||count(mask)<=count(cv.chosen))continue
        if(!candidate||t.cost<candidate.cost||t.cost===candidate.cost&&count(mask)>count(addedMask)){candidate=t;addedMask=mask}
      }
      if(candidate){
        plan.additionalCents=candidate.cost-current.cost
        plan.nextProjects=selected.filter(n=>(addedMask&~cv.chosen)&(1<<names.indexOf(n)))
        plan.additionalItems=candidate.chosen.map(([i,packs])=>({...lots[i],packs,costCents:lots[i].unitCostCents*packs}))
        plan.expansionWithinBudget=effective(candidate)<=budget
      }
    }
    const cheapest=plans[0]??null,best=plans.at(-1)??null,next=plans.length>2?plans[1]:null
    return {assembly,plans,cheapest,best,next,missing:gap(needs,stock),needs,exact,visited,ignoredLots}
  }
  // A landed checkout quote belongs to the exact current basket. Suggest reductions, but
  // shipping/tax/coupon recalculation means the resulting total can only be estimated.
  function proposeCuts(plan,opts) {
    if(!plan||!Array.isArray(plan.items))throw new Error('Escolha um carrinho.')
    const budget=int(opts.budgetCents,'Orçamento')
    const verified=int(opts.verifiedTotalCents,'Total entregue')
    if(verified<=budget)return {removed:[],lostProjects:[],estimatedFinalCents:verified,requiresRequote:false,withinEstimate:true,exact:true}
    const overshoot=verified-budget
    const trim=plan.items.map((l,i)=>({...l,maxPacks:l.packs,cutKey:i}))
    const comparison=solve({selected:opts.selected??plan.selectedProjects,mode:opts.mode??'serial',assembly:opts.assembly??plan.assembly??'breadboard',
      stock:plan.stock,customProjects:opts.customProjects??{},requiredExtras:opts.requiredExtras??{},budgetCents:Math.max(0,plan.costCents-overshoot),
      reserveCents:0,lots:trim,maxStates:opts.maxStates??4000})
    const chosen=comparison.best, kept=Object.fromEntries((chosen?.items??[]).map(l=>[l.cutKey,l.packs]))
    const removed=trim.filter(l=>l.packs>(kept[l.cutKey]||0)).map(l=>{
      const packs=l.packs-(kept[l.cutKey]||0)
      return {...l,packs,estimatedSavingsCents:l.unitCostCents*packs}
    })
    const estimatedFinalCents=Math.max(0,verified-removed.reduce((s,l)=>s+l.estimatedSavingsCents,0))
    const lostProjects=plan.selectedProjects.filter(n=>!chosen?.selectedProjects.includes(n))
    return {removed,lostProjects,estimatedFinalCents,requiresRequote:true,withinEstimate:estimatedFinalCents<=budget,exact:comparison.exact}
  }
  function sellerName(lot){return String(lot.seller??lot.sellerName??lot.shop??lot.store??'').trim()||null}
  function groupSellers(items){
    const groups=new Map()
    for(const [i,item] of items.entries()){
      const seller=sellerName(item),key=seller??'sem-vendedor:'+i
      const g=groups.get(key)??{key,seller,items:[],subtotalCents:0,costCents:0,deliveryPending:false}
      g.items.push(item);g.subtotalCents=int(g.subtotalCents+int(item.subtotalCents,'Subtotal dos itens'),'Subtotal do vendedor');g.costCents=int(g.costCents+int(item.costCents,'Custo dos itens'),'Custo do vendedor')
      g.deliveryPending ||= item.pending||item.packs>1&&item.repeatDeliveryVerified!==true&&item.unitDeliveryCents>0
      groups.set(key,g)
    }
    return [...groups.values()]
  }
  function itemSignature(items){
    if(!Array.isArray(items))throw Error('Lista de itens da cotação inválida.')
    return JSON.stringify(items.map(x=>[String(x.id??''),String(x.variant??x.name??''),int(x.packs??1,'Pacotes',1000)]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))
  }
  // A seller/basket quote may combine delivery charges, so its reliable
  // floor is the known merchandise subtotal after existing lot discounts.
  // Only an explicitly acknowledged additional discount can reduce it.
  function checkedReviewAmount(subtotal,q){
    const known=int(subtotal,'Subtotal dos itens'),applied=q.discountApplied===true
    const discount=applied?int(q.discountCents,'Desconto adicional'):0
    if(discount>known)throw Error('Desconto adicional maior que o subtotal dos itens.')
    const totalCents=int(q.totalCents,'Total entregue'),merchandiseFloorCents=known-discount
    if(totalCents<merchandiseFloorCents)throw Error('Total entregue menor que o valor conhecido dos itens após descontos confirmados.')
    return {totalCents,discountApplied:applied,discountCents:applied?discount:null,merchandiseFloorCents}
  }
  function verifyReviewedTotal(plan,quote){
    if(!plan||!Array.isArray(plan.items)||!quote||typeof quote!=='object')throw Error('Carrinho ou cotações inválidos.')
    const subtotal=plan.items.reduce((sum,item)=>int(sum+int(item.subtotalCents,'Subtotal dos itens'),'Subtotal dos itens'),0)
    return checkedReviewAmount(subtotal,quote)
  }
  function verifyBasket(plan,quotes=[]){
    if(!plan||!Array.isArray(plan.items)||!Array.isArray(quotes))throw Error('Carrinho ou cotações inválidos.')
    const sellers=groupSellers(plan.items),matched=new Set(),verified=[]
    let total=0
    for(const q of quotes){
      if(!q||q.confirmed!==true)continue
      const g=sellers.find(x=>x.seller&&x.seller===q.seller&&!matched.has(x.key))
      if(!g||itemSignature(g.items)!==itemSignature(q.items))throw Error('Vendedor ou itens da cotação não correspondem ao carrinho.')
      const amount=checkedReviewAmount(g.subtotalCents,q),cents=amount.totalCents
      total=int(total+cents,'Total entregue das lojas')
      matched.add(g.key);verified.push({...g,verifiedTotalCents:cents,verifiedAdditionalDiscountCents:amount.discountCents,verifiedAdditionalDiscountApplied:amount.discountApplied,verifiedMerchandiseFloorCents:amount.merchandiseFloorCents,verifiedAt:q.date??null})
    }
    const finalTotalVerified=matched.size===sellers.length
    return {finalTotalVerified,verifiedTotalCents:finalTotalVerified?total:null,partialVerifiedCents:total,verified,unverifiedSellers:sellers.filter(x=>!matched.has(x.key))}
  }
  return Object.freeze({MAX_CENTS,MAX_SELECTED,labels,keys,projects,presets,assemblyModes,partSpecs,projectSpecs,equipmentProfiles,compatibilityFor,normaliseParts,projectBook,needFor,solve,proposeCuts,parseBRL,formatBRL,groupSellers,verifyBasket,verifyReviewedTotal})
})
