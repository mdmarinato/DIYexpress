'use strict'
const {test}=require('node:test'), assert=require('node:assert/strict')
const O=require('./optimizer.js')
const pick=n=>Object.keys(O.presets)[n]
const solve=(selected,other={})=>O.solve({selected,mode:'serial',budgetCents:20000,reserveCents:0,...other})
const lot=(name,parts,priceCents,others={})=>({id:'10000000'+name.length,name,variant:name,parts,priceCents,...others})
test('centavos brasileiros exatos; rejeita frações de centavo',()=>{
 assert.equal(O.parseBRL('R$ 200,01'),20001)
 assert.equal(O.parseBRL('14.50'),1450)
 assert.equal(O.parseBRL('0'),0)
 assert.throws(()=>O.parseBRL('1,001'))
})
test('cinco presets válidos; nove remontagens em D e trio independente em E',()=>{
 assert.equal(Object.keys(O.presets).length,5)
 for(const names of Object.values(O.presets))for(const n of names)assert.ok(O.projects[n])
 const d=O.presets[pick(3)],e=O.presets[pick(4)]
 assert.equal(d.length,9)
 let res=solve(d,{budgetCents:0,stock:O.needFor(d,'serial')})
 assert.equal(res.best.serialProjects.length,9); assert.equal(res.best.costCents,0)
 assert.ok(res.best.simultaneousProjects.length<9)
 res=solve(e,{mode:'simultaneous',budgetCents:0,stock:O.needFor(e,'simultaneous')})
 assert.deepEqual(res.best.simultaneousProjects,e)
})
test('migração de kits: protoboard e jumpers separados',()=>{
 assert.deepEqual(O.normaliseParts({BB:2,BAT:1}),{BOARD:2,JUMP:2,HOLDER:1,CELL:3})
 const n='Clipper',stock={...O.needFor([n],'serial')};delete stock.BOARD;delete stock.JUMP
 const a=solve([n],{stock,lots:[lot('placa',{BOARD:1},100),lot('fios',{JUMP:1},200)]})
 assert.equal(a.best.costCents,300)
 assert.equal(a.best.items.length,2)
})
test('orçamento de R$200; diferença de um centavo, reserva e entrega confirmada',()=>{
 const n='Clipper',parts=O.needFor([n],'serial')
 let a=solve([n],{lots:[lot('kit',parts,20000)]})
 assert.equal(a.best.costCents,20000);assert.equal(a.best.deliveryPending,true)
 assert.equal(solve([n],{lots:[lot('kit',parts,20001)]}).best,null)
 assert.equal(solve([n],{reserveCents:1,lots:[lot('kit',parts,20000)]}).best,null)
 a=solve([n],{reserveCents:3000,lots:[lot('kit',parts,18900,{shippingCents:1200,taxCents:100,discountCents:200,discountApplied:true,deliveredCents:20000})]})
 assert.equal(a.best.costCents,20000);assert.equal(a.best.deliveryPending,false);assert.equal(a.best.subtotalCents,18700)
 assert.equal(solve([n],{lots:[lot('kit',parts,20000,{discountCents:100})],reserveCents:100}).best,null,'desconto não aplicado sem confirmação')
})
test('preço desconhecido não vira zero; equipamento obrigatório consome orçamento',()=>{
 const n='Clipper',stock=O.needFor([n],'serial')
 assert.equal(solve([n],{lots:[{name:'unknown',parts:stock}]}).best,null)
 assert.equal(solve([n],{stock,requiredExtras:{AMP:1}}).best,null)
 assert.equal(solve([n],{stock,requiredExtras:{AMP:1},lots:[lot('amp',{AMP:1},3500)]}).best.costCents,3500)
})
test('pacotes repetidos e variantes; kit útil e sobras exatas',()=>{
 const n='Clipper',stock=O.needFor([n],'serial');delete stock.D
 const a=solve([n],{stock,lots:[lot('avulso',{D:1},300,{maxPacks:2}),lot('kit',{D:5},499),lot('outro',{D:2},700)]})
 assert.equal(a.best.costCents,499)
 assert.equal(a.best.items[0].name,'kit');assert.equal(a.best.remaining.D,3)
 assert.equal(a.best.items[0].usefulParts,2)
 assert.equal(a.best.items[0].unitUsefulCents,249.5)
 const b=solve([n],{stock,lots:[lot('avulso',{D:1},200,{maxPacks:2}),lot('kit',{D:5},499)]})
 assert.equal(b.best.items[0].packs,2)
 assert.equal(b.best.costCents,400)
})
test('somente descontos confirmados; peças faltantes e expansão',()=>{
 const names=['Filtro','Clipper'], stock=O.needFor(['Filtro'],'serial')
 const a=solve(names,{stock,lots:[lot('expansão',{D:2,C1:1},1000,{discountCents:100,discountApplied:true})]})
 assert.equal(a.cheapest.costCents,0);assert.equal(a.best.costCents,900)
 assert.equal(a.cheapest.additionalCents,900)
 assert.deepEqual(a.cheapest.missingByProject.Clipper,{C1:1,D:2})
 assert.deepEqual(a.cheapest.nextProjects,['Clipper'])
})
test('desconto acima do custo rejeitado; reserva não duplica entrega conhecida',()=>{
 const parts=O.needFor(['Filtro'],'serial')
 assert.throws(()=>solve(['Filtro'],{lots:[lot('invalid',parts,100,{discountCents:101,discountApplied:true})]}))
 const a=solve(['Filtro'],{lots:[lot('known',parts,18000,{shippingCents:1000,taxCents:1000})],reserveCents:1000})
 assert.equal(a.best.costCents,20000)
 assert.equal(a.best.deliveryPending,false)
})
test('auditoria técnica: isolamento da sirene e resistor do tremolo',()=>{
 assert.equal(O.projects['Tremolo quadrado'].R10,2)
 assert.equal(O.projects['Sirene de 2 tons'].R100,3)
 assert.equal(O.projects['Sirene de 2 tons'].C10,2)
 assert.equal(O.projects['Sirene de 2 tons'].D,2)
 assert.equal(O.needFor(O.presets[pick(3)],'serial').R100,3)
})
test('total acima do orçamento recomenda cortes com menor perda e nova cotação',()=>{
 const names=['Filtro','Clipper'],stock={}
 const a=solve(names,{stock,lots:[lot('base',O.needFor(['Filtro'],'serial'),5000),lot('expansão',{D:2,C1:1},1000)]})
 const cut=O.proposeCuts(a.best,{selected:names,mode:'serial',budgetCents:6000,verifiedTotalCents:7000})
 assert.equal(cut.estimatedFinalCents,6000)
 assert.deepEqual(cut.lostProjects,['Clipper'])
 assert.equal(cut.removed[0].name,'expansão')
 assert.equal(cut.requiresRequote,true)
})
test('comparação exaustiva determinística de 30 carrinhos pequenos',()=>{
 let seed=1971;const rand=n=>(seed=(seed*1664525+1013904223)>>>0)%n
 const selected=['Clipper','Filtro','Mixer passivo'],keys=Object.keys(O.needFor(selected,'simultaneous'))
 for(let run=0;run<30;run++){
  const stock=Object.fromEntries(keys.map(k=>[k,rand(3)])), cap=500+100*rand(15),mode=run%2?'serial':'simultaneous'
  const lots=Array.from({length:5},(_,i)=>lot('offer '+i,Object.fromEntries(keys.map(k=>[k,rand(3)])),100+100*rand(8),{maxPacks:2}))
  let bestCount=0,bestCost=Infinity
  for(let m=0;m<3**lots.length;m++){
   let q={...stock},cost=0,x=m
   for(const l of lots){let n=x%3;x=Math.floor(x/3);cost+=l.priceCents*n;for(const [k,v] of Object.entries(l.parts))q[k]=(q[k]||0)+v*n}
   if(cost>cap)continue
   for(let mask=1;mask<2**selected.length;mask++){
    const subset=selected.filter((_,j)=>mask&(1<<j)),need=O.needFor(subset,mode)
    const fit=Object.entries(need).every(([k,n])=>(q[k]||0)>=n)
    if(fit&&(subset.length>bestCount||subset.length===bestCount&&cost<bestCost)){bestCount=subset.length;bestCost=cost}
   }
  }
  const a=solve(selected,{stock,lots,budgetCents:cap,mode})
  assert.equal(a.exact,true)
  assert.equal(a.best?.selectedProjects.length??0,bestCount)
  assert.equal(a.best?.costCents??Infinity,bestCost)
 }
})
test('orçamento sem teto comercial fixo e expansão acima de R$200',()=>{
 const n=['Filtro','Clipper'], stock=O.needFor(['Filtro'],'serial')
 const res=solve(n,{stock,budgetCents:50000,lots:[lot('expansão',{D:2,C1:1},75000)]})
 assert.equal(res.cheapest.additionalCents,75000)
 assert.equal(res.cheapest.expansionWithinBudget,false)
 assert.equal(solve(n,{stock,budgetCents:75000,lots:[lot('expansão',{D:2,C1:1},75000)]}).best.costCents,75000)
 assert.equal(O.parseBRL('10000000000,00'),O.MAX_CENTS)
 assert.throws(()=>O.parseBRL('10000000000,01'))
})
test('BOM personalizado: estoque, nomes e códigos arbitrários, coexistência com A–E',()=>{
 const customProjects={'Sintetizador de teste':{NEW_CHIP:2,foo_47:1},'Compressor BOM':{NEW_CHIP:1}}
 const selected=Object.keys(customProjects)
 assert.deepEqual(O.needFor(selected,'simultaneous',{},customProjects),{NEW_CHIP:3,FOO_47:1})
 const res=solve(selected,{mode:'simultaneous',budgetCents:100000,customProjects,stock:{FOO_47:1},lots:[lot('chip',{NEW_CHIP:1},30000,{maxPacks:3})]})
 assert.deepEqual(res.best.selectedProjects,selected)
 assert.equal(res.best.costCents,90000)
 assert.equal(res.best.items[0].packs,3)
 assert.ok(O.projectBook(customProjects).Drone)
 assert.throws(()=>O.projectBook({Drone:{NEW_CHIP:1}}),/já existe/)
})
test('comparação de vendedores e cotação entregue confirmada por itens',()=>{
 const customProjects={Custom:{A1:1,B1:1}}
 const a=solve(['Custom'],{customProjects,budgetCents:100000,lots:[lot('lote A',{A1:1},6000,{seller:'Loja A'}),lot('lote B',{B1:1},7000,{seller:'Loja B'})]}).best
 assert.equal(a.sellers.length,2)
 const quotes=a.sellers.map((s,i)=>({seller:s.seller,items:s.items.map(x=>({id:x.id,variant:x.variant,packs:x.packs})),totalCents:10000+i*1000,confirmed:true}))
 const v=O.verifyBasket(a,quotes)
 assert.equal(v.finalTotalVerified,true)
 assert.equal(v.verifiedTotalCents,21000)
 assert.equal(O.verifyBasket(a,quotes.slice(0,1)).finalTotalVerified,false)
 assert.throws(()=>O.verifyBasket(a,[{...quotes[0],items:[]}]),/itens/)
})
test('descontos de frete apenas confirmados e reserva independente opcional',()=>{
 const parts=O.needFor(['Filtro'],'serial')
 const a=solve(['Filtro'],{budgetCents:100000,reserveCents:500, reserveMode:'extra',lots:[lot('frete',{...parts},10000,{shippingCents:2000,taxCents:0,shippingDiscountCents:1000,shippingDiscountApplied:true})]}).best
 assert.equal(a.costCents,11000)
 assert.equal(a.reserveHeldCents,500)
 const b=solve(['Filtro'],{budgetCents:100000,lots:[lot('frete',parts,10000,{shippingCents:2000,taxCents:0,shippingDiscountCents:1000})]}).best
 assert.equal(b.costCents,12000)
})

test('an explicit delivered total cannot undercut already-known charges',()=>{
 const n='Filtro',parts=O.needFor([n],'serial')
 const base={shippingCents:300,taxCents:200}
 const check=(extra)=>solve([n],{budgetCents:1500,lots:[lot('kit',parts,1000,{...base,...extra})]})
 for(const extra of [
   {deliveredCents:1100},
   {deliveredCents:1499},
   {taxCents:null,deliveredCents:1299},
   {deliveredCents:1400,discountCents:100,discountApplied:false},
 ])assert.throws(()=>check(extra),/encargos conhecidos/)
 assert.equal(check({deliveredCents:1500}).best.costCents,1500)
 assert.equal(check({deliveredCents:1400,discountCents:100,discountApplied:true}).best.costCents,1400)
 assert.equal(check({deliveredCents:1350,discountCents:100,discountApplied:true,shippingDiscountApplied:true,shippingDiscountCents:50}).best.costCents,1350)
})

test('optimizer does not infer an applied discount from missing cents',()=>{
 const n='Filtro',parts=O.needFor([n],'serial')
 for(const extra of [{discountApplied:true},{discountApplied:true,discountCents:null},{shippingDiscountApplied:true,shippingCents:0}]){
  assert.throws(()=>solve([n],{lots:[lot('kit',parts,1000,extra)]}),/inválido/)
 }
 const valid=solve([n],{lots:[lot('kit',parts,1000,{discountApplied:true,discountCents:0,shippingCents:0,shippingDiscountApplied:true,shippingDiscountCents:0,taxCents:0})]})
 assert.equal(valid.best.costCents,1000)
})

test('seller and aggregate review floor accepts only explicit additional confirmed merchandise discounts',()=>{
 const p={items:[{id:'12345678',variant:'10 pcs',seller:'A',packs:1,subtotalCents:1000,costCents:1500},{id:'12345679',variant:'5 pcs',seller:'A',packs:1,subtotalCents:800,costCents:1000}]}
 const quote={seller:'A',items:p.items,confirmed:true,totalCents:1799}
 assert.throws(()=>O.verifyBasket(p,[quote]),/Total entregue/)
 assert.throws(()=>O.verifyReviewedTotal(p,quote),/Total entregue/)
 const valid={...quote,totalCents:1700,discountApplied:true,discountCents:100}
 const seller=O.verifyBasket(p,[valid])
 assert.equal(seller.finalTotalVerified,true)
 assert.equal(seller.verifiedTotalCents,1700)
 assert.equal(seller.verified[0].verifiedAdditionalDiscountCents,100)
 assert.equal(O.verifyReviewedTotal(p,valid).merchandiseFloorCents,1700)
 // Combined shipping may legitimately be less than the original per-lot estimate.
 assert.equal(O.verifyReviewedTotal(p,{totalCents:1800}).totalCents,1800)
 assert.throws(()=>O.verifyReviewedTotal(p,{totalCents:1700,discountCents:100}),/Total entregue/)
 assert.throws(()=>O.verifyBasket(p,[{...valid,discountCents:null}]),/Desconto adicional/)
})
