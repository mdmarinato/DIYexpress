/* DIYexpress 2 — integer-centavo, inventory-aware basket solver. No network or checkout. */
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
    E10:'Capacitor 10 µF radial', D:'Diodo 1N4148 axial'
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
    'Sirene de 2 tons':{...osc,P:3,R10:2,R100:3,E10:1,C10:2,C1:1,D:2}
  })
  const names = Object.keys(projects)
  const presets = Object.freeze({
    'A · FX passivos':['Clipper','Filtro','Mixer passivo'],
    'B · Drone':['Synth','Drone','Sirene de 2 tons'],
    'C · Ritmo':['Synth','Drone','8 passos','Drum gate','Sirene de 2 tons'],
    'D · Bancada reconfigurável':names.slice(),
    'E · Trio ao vivo':['Drone','Drum gate','Mixer passivo']
  })
  Object.values(projects).forEach(Object.freeze)
  Object.values(presets).forEach(Object.freeze)
  const safeCode = /^[A-Z][A-Z0-9_-]{0,31}$/
  function int(n, name, max=100000000) {
    if (!Number.isSafeInteger(n) || n<0 || n>max) throw new Error(name+' inválido.')
    return n
  }
  function parseBRL(value) {
    const s = String(value).trim().replace(/^R\$\s*/i,'')
    const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(s)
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
  function validNames(selected) {
    if(!Array.isArray(selected)||selected.some(n=>!Object.hasOwn(projects,n))) throw new Error('Projeto inválido.')
    return [...new Set(selected)]
  }
  function needFor(selected,mode='serial',requiredExtras={}) {
    selected=validNames(selected)
    if(!['serial','simultaneous'].includes(mode))throw new Error('Modo inválido.')
    const result={}
    for(const name of selected) for(const [k,v] of Object.entries(projects[name]))
      result[k]=mode==='serial'?Math.max(result[k]||0,v):(result[k]||0)+v
    // Global mandatory equipment consumes its quantity once in every basket.
    if(selected.length) for(const [k,v] of Object.entries(normaliseParts(requiredExtras)))result[k]=(result[k]||0)+v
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
    const discount=row.discountApplied===true?int(row.discountCents??0,'Desconto'):0
    // Discounts may apply to merchandise; full delivered quotes can override the landed calculation.
    if(discount>price)throw new Error('Desconto maior que o preço.')
    const subtotal=price-discount
    const ship=row.shippingCents==null?null:int(row.shippingCents,'Frete')
    const tax=row.taxCents==null?null:int(row.taxCents,'Tributos')
    const delivered=row.deliveredCents==null?null:int(row.deliveredCents,'Total entregue')
    if(delivered!=null && delivered<subtotal)throw new Error('Total entregue menor que subtotal; confira desconto e preço.')
    const cost=delivered??(subtotal+(ship??0)+(tax??0))
    const pending=delivered==null&&(ship==null||tax==null)
    const maxPacks=int(row.maxPacks??1,'Número de pacotes',1000)
    return {...row,index:i,parts:normaliseParts(row.parts??{}),unitSubtotalCents:subtotal,
      unitCostCents:cost,unitDeliveryCents:cost-subtotal,pending,maxPacks}
  }
  const maxSum = 2 ** names.length
  function solve(opts) {
    const selected=validNames(opts.selected??presets['C · Ritmo'])
    if(!selected.length)throw new Error('Selecione ao menos um projeto.')
    const mode=opts.mode??'serial'
    const budget=int(opts.budgetCents??20000,'Teto',20000)
    const reserve=int(opts.reserveCents??0,'Reserva',20000)
    const stock=normaliseParts(opts.stock??{})
    const extras=normaliseParts(opts.requiredExtras??{})
    const needs=needFor(selected,mode,extras)
    const rawLots=opts.lots??[]
    if(!Array.isArray(rawLots)||rawLots.length>120)throw new Error('Use até 120 ofertas por comparação.')
    const lots=rawLots.map(prepareLot).filter(Boolean)
    const ignoredLots=rawLots.length-lots.length
    const allKeys=[...new Set([...keys,...Object.keys(extras),...Object.keys(stock),...lots.flatMap(l=>Object.keys(l.parts))])]
    const toVector=obj=>allKeys.map(k=>obj[k]||0)
    const toObject=a=>Object.fromEntries(allKeys.map((k,i)=>[k,a[i]]).filter(([,v])=>v>0))
    const fullNeeds=needFor(names,'simultaneous',extras)
    const cap=toVector(fullNeeds)
    const initial=toVector(stock)
    // The search caps inventory only for state identity. Reported stock and leftovers are exact.
    const rowVectors=lots.map(l=>toVector(l.parts))
    const bitmask=selected.reduce((a,n)=>a|(1<<names.indexOf(n)),0)
    const nsByMask=Array.from({length:maxSum},(_,m)=>names.filter((_,i)=>m&(1<<i)))
    const sumByMask=nsByMask.map(ns=>toVector(needFor(ns,'simultaneous',extras)))
    const keyOf=s=>s.q.map((n,j)=>Math.min(cap[j],n)).join(',')+'|'+Number(s.pending)+'|'+Math.min(reserve,s.delivery)
    const fits=(q,need)=>q.every((n,j)=>n>=need[j])
    const order=nsByMask.map((ns,m)=>m).sort((a,b)=>nsByMask[b].length-nsByMask[a].length||a-b)
    const singletonMasks=names.map((_,i)=>1<<i)
    const coverageCache=new Map()
    function coverage(q) {
      const k=q.map((n,j)=>Math.min(cap[j],n)).join(',')
      let result=coverageCache.get(k);if(result)return result
      let all=0
      for(const m of singletonMasks)if(fits(q,sumByMask[m]))all|=m
      const serial=all&bitmask
      let simultaneous=0
      for(const m of order){if((m&serial)===m&&fits(q,sumByMask[m])){simultaneous=m;break}}
      result={all,serial,simultaneous,chosen:mode==='simultaneous'?simultaneous:serial}
      coverageCache.set(k,result);return result
    }
    const count=m=>nsByMask[m].length
    // Known delivery offsets the global contingency reserve. It is not added twice.
    const held=s=>s.pending?Math.max(0,reserve-s.delivery):0
    const effective=s=>s.cost+held(s)
    const maxStates=int(opts.maxStates??25000,'Limite de busca',100000)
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
          for(let n=1;n<=limit;n++) {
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
      if(!previous||better(s,previous)||effective(s)===effective(previous)&&s.cost===previous.cost&&count(cv.all)>count(coverage(previous.q).all))byCount.set(n,s)
    }
    const ranked=[...byCount.entries()].sort((a,b)=>a[0]-b[0]).filter(([n,s])=>![...byCount].some(([m,t])=>m>n&&effective(t)<=effective(s)))
    function makePlan(s) {
      const cv=coverage(s.q), chosen=selected.filter(n=>cv.chosen&(1<<names.indexOf(n)))
      const serialProjects=names.filter(n=>cv.all&(1<<names.indexOf(n)))
      const simultaneousProjects=selected.filter(n=>cv.simultaneous&(1<<names.indexOf(n)))
      const used=toVector(needFor(chosen,mode,extras))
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
      const missingByProject={}
      for(const n of selected.filter(n=>!chosen.includes(n))){
        const requirement=mode==='simultaneous'?needFor([...chosen,n],mode,extras):needFor([n],mode,extras)
        missingByProject[n]=gap(requirement,inventory)
      }
      return {costCents:s.cost,subtotalCents:s.subtotal,knownDeliveryCents:s.delivery,
        deliveryPending:s.pending,finalTotalVerified:false,reserveHeldCents:held(s),
        remainingBudgetCents:budget-effective(s),selectedProjects:chosen,serialProjects,simultaneousProjects,items,
        stock:{...stock},inventory,remaining,missing:gap(needs,inventory),missingByProject,
        additionalCents:null,nextProjects:[],nextRequiresReplacement:false,additionalItems:[]}
    }
    const plans=ranked.map(([,s])=>makePlan(s))
    // Find the least-cost *additional* known lots that keep current projects and unlock another.
    // The search ceiling is the legal R$200 overall limit, not the current lower selected budget.
    // Relative costs are never inferred from two unrelated baskets.
    for(let j=0;j<plans.length;j++){
      const current=ranked[j][1],plan=plans[j],cv=coverage(current.q)
      if(plan.selectedProjects.length===selected.length||current.cost>20000)continue
      const currentPacks=Object.fromEntries(current.chosen)
      let candidate=null,addedMask=0
      const extensionStart={...current,chosen:[],n:0}
      const extension=enumerate(extensionStart,20000,currentPacks)
      for(const t of extension){
        if(t.cost===current.cost&&t.chosen.length===0)continue
        if(effective(t)>20000)continue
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
    return {plans,cheapest,best,next,missing:gap(needs,stock),needs,exact,visited,ignoredLots}
  }
  // A landed checkout quote belongs to the exact current basket. Suggest reductions, but
  // shipping/tax/coupon recalculation means the resulting total can only be estimated.
  function proposeCuts(plan,opts) {
    if(!plan||!Array.isArray(plan.items))throw new Error('Escolha um carrinho.')
    const budget=int(opts.budgetCents,'Teto',20000)
    const verified=int(opts.verifiedTotalCents,'Total entregue')
    if(verified<=budget)return {removed:[],lostProjects:[],estimatedFinalCents:verified,requiresRequote:false,withinEstimate:true,exact:true}
    const overshoot=verified-budget
    const trim=plan.items.map((l,i)=>({...l,maxPacks:l.packs,cutKey:i}))
    const comparison=solve({selected:opts.selected??plan.selectedProjects,mode:opts.mode??'serial',
      stock:plan.stock,requiredExtras:opts.requiredExtras??{},budgetCents:Math.max(0,plan.costCents-overshoot),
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
  return Object.freeze({labels,keys,projects,presets,normaliseParts,needFor,solve,proposeCuts,parseBRL,formatBRL})
})
