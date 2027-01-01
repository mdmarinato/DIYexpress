'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {quoteEquipment}=require('./kit'),{compatibility}=require('./sourcing')
const {partSpecs}=require('./optimizer'),{createCrawler}=require('./crawler.cjs')
const date='2026-12-30T01:00:00Z'
const quality={source:'AliExpress visible product',scope:'listing',rating:4.9,reviewCount:500,orderCount:900,sellerRating:4.8,observedAt:date}
const row=(id,variant,priceCents,extra={})=>({
 id:String(10000000+id),title:variant,status:'read',collectorRevision:3,
 offers:[{variant:variant+' 1pcs',variantEvidence:'selected',source:'vitrine AliExpress',priceCents,
  priceEvidence:'variant',quantitySource:'selected-label',packPriceCents:priceCents,currency:'BRL',quantity:1,date,...extra}]
})

test('discovery keeps a low display price and credible quality on each of three pages, never unit bait',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'diy-portfolio-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const details=[],cards=[]
 for(const page of [1,2,3]){
  for(let j=0;j<6;j++)cards.push({id:String(10000000+page*100+j),searchPage:page,title:'10k resistor axial 10pcs',
   price:j===0?'R$ 0,10 / piece':j===1?'R$ 1,00':'R$ 3,00',
   quality:j>1?{rating:j===5?'5 stars':'4.8 stars',reviews:'400 reviews',sold:'900 sold'}:null})
 }
 const c=createCrawler({file:path.join(dir,'state.json'),render:false,delay:0,reader:async t=>{
  if(!t.id)return cards
  details.push(t.id)
  return {name:'10k resistor',price:'R$ 2,00'}
 }})
 await c.start({term:'10k resistor axial'})
 assert.equal(details.length,9)
 for(const page of [1,2,3]){
  assert(details.includes(String(10000000+page*100+1)))
  assert(details.includes(String(10000000+page*100+5)))
  assert(!details.includes(String(10000000+page*100)))
 }
})

test('bounded quality search preserves complete affordable baskets even under heavy pruning',()=>{
 const need={R10:1,R100:1,C100:1,C10:1,C1:1},rows=[]
 for(const variant of ['10K','100K','100nF','10nF','1uF']){
  for(let j=0;j<9;j++)rows.push({...row(rows.length,variant,j?120:100),searchPage:1+Math.floor(j/3),quality:j?quality:null})
 }
 const exactFit=quoteEquipment({need,rows,budgetCents:500})
 assert.equal(exactFit.portfolio.exact,false)
 assert.equal(exactFit.totalCents,500)
 assert.equal(exactFit.portfolio.alternative,null)
 assert.equal(exactFit.pricedTypes,5)
 const flexible=quoteEquipment({need,rows,budgetCents:520})
 assert.equal(flexible.totalCents,520)
 assert.equal(flexible.portfolio.qualityEvidenceTypes,1)
 assert.equal(flexible.portfolio.alternative.items.length,5)
 assert(flexible.portfolio.alternative.costCents<=520)
 assert(flexible.portfolio.alternative.deliveryPending)
 assert.deepEqual(flexible.lines[0].pageChampions.map(x=>x.page),[1,2,3])
 assert.equal(flexible.lines[0].pageChampions[0].cost.id,rows[0].id)
 assert.equal(flexible.lines[0].pageChampions[0].quality.id,rows[1].id)
})

test('remaining stock, pack outlay and total kit cap apply to every alternate basket',()=>{
 const rows=[row(1,'10K',100),row(2,'10K',120),row(3,'100nF',100),row(4,'100nF',120)]
 const q=quoteEquipment({need:{R10:3,C100:1},stock:{R10:1},rows,budgetCents:340,partBudgets:{R10:240}})
 assert.equal(q.totalCents,300)
 const alt=q.portfolio.alternative
 assert.equal(alt.items.find(x=>x.code==='R10').packs,2)
 assert(alt.costCents<=340)
 assert.equal(alt.items.reduce((n,x)=>n+x.costCents,0),alt.costCents)
 assert(alt.items.some((x,i)=>x.id!==q.lines[i].choice.id))
 assert.equal(quoteEquipment({need:{R10:1},rows,budgetCents:0}).portfolio.alternative,null)
})

test('unverified taxes remain pending and partial charges count toward both caps without double counting',()=>{
 const extra={country:'BR',countryVerified:true,shippingCents:40,taxCents:15}
 const input={need:{R10:1},country:'BR',deliveryEvidence:{country:'BR',since:date}}
 const quote=(o,opts={})=>quoteEquipment({...input,rows:[row(1,'10K',100,{...extra,...o})],...opts})
 assert.equal(quote({}).totalCents,155)
 assert.equal(quote({}).verifiedDeliveredTotalCents,null)
 assert.equal(quote({totalCents:100}).verifiedDeliveredTotalCents,null)
 assert.equal(quote({totalCents:155}).verifiedDeliveredTotalCents,155)
 assert.equal(quote({},{partBudgets:{R10:154}}).totalCents,null)
 assert.equal(quote({},{budgetCents:154}).totalCents,null)
 const pending=quote({countryVerified:false})
 assert.equal(pending.lines[0].choice.taxCents,null)
 assert.equal(pending.totalCents,100)
 assert.equal(quote({priceBasis:'unit'}).totalCents,null)
})

test('voltage, package, power and tolerance need evidence; preferences stay distinct from hard limits',()=>{
 const spec=partSpecs.R10
 const rate=(variant,req=spec)=>compatibility('R10',{variant},req)
 assert.equal(rate('10K 250mW axial ±1%').status,'compatível nominal')
 assert.equal(rate('10K 250mW axial 5%').status,'provisório')
 assert.equal(rate('10K 1/4W axial 1% off').status,'provisório')
 assert.equal(rate('10K 1/4W axial ±5%',{...spec,tolerance:'±1%'}).status,'incompatível')
 assert.equal(rate('10K axial 0,1W 1%').status,'incompatível')
 assert.equal(compatibility('EXT_L_1EN2',{variant:'10mH surface mount'}).status,'incompatível')
 assert.equal(compatibility('C100',{variant:'100nF film 16V radial'},{voltage:'≥ 25 V'}).status,'incompatível')
 assert.equal(compatibility('C100',{variant:'100nF film',title:'100nF 6.3V',titleContext:true}).status,'incompatível')
 assert.equal(compatibility('C100',{variant:'100nF film',title:'100nF 6.3V 50V',titleContext:true}).status,'provisório')
})

test('all twelve presets in both assemblies use whole packs after inventory, within zero or exact caps',()=>{
 const {projects,assemblyModes,needFor}=require('./optimizer')
 assert.equal(Object.keys(projects).length,12)
 for(const name of Object.keys(projects))for(const assembly of assemblyModes){
  const need=needFor([name],'serial',{},{},assembly)
  const codes=Object.keys(need),stock={[codes[0]]:need[codes[0]]}
  const lots=codes.map((code,i)=>({id:String(30000000+i),variant:'Reviewed pack',priceCents:100,
   maxPacks:1,parts:{[code]:need[code]},packSize:need[code]}))
  const expected=(codes.length-1)*100
  const q=quoteEquipment({need,stock,lots,budgetCents:expected,requirements:partSpecs})
  assert.equal(q.totalCents,expected,name+' '+assembly)
  assert.equal(q.lines[0].choice,null)
  assert.equal(q.deliveryPending,true)
  assert.equal(quoteEquipment({need,stock,lots,budgetCents:0}).totalCents,null)
 }
})

const current={country:'BR',deliveryEvidence:{country:'BR',since:date}}
const charged=(id,variant,price,seller,shippingCents,taxCents,other={})=>row(id,variant,price,{country:'BR',countryVerified:true,seller,shippingCents,taxCents,...other})
test('R6 compares baskets with current itemized charges, preserving seller count without assuming shared postage',()=>{
 const rows=[
  charged(1,'10K',100,'Shop A',800,50),
  charged(2,'10K',200,'Shop B',0,50),
  charged(3,'10K',250,'Shop C',0,20),
  charged(4,'100nF',150,'Shop B',25,5),
  charged(5,'100nF',1,'Shop D',null,null)
 ]
 const q=quoteEquipment({...current,need:{R10:1,C100:1},rows})
 assert.equal(q.totalCents,430)
 assert.equal(q.portfolio.sellerCount,1)
 assert.equal(q.deliveryPending,true)
 assert.equal(q.verifiedDeliveredTotalCents,null)
 assert.equal(q.lines[1].diagnostics.impostosPendentes,1)
 assert.equal(q.lines[1].diagnostics.fretePendente,1)
 const alt=q.portfolio.alternative
 assert.equal(alt.costCents,450)
 assert.equal(alt.merchandiseCents,400)
 assert.equal(alt.sellerCount,2)
 assert.equal(alt.delivery.shippingCents,25)
 assert.equal(alt.delivery.taxCents,25)
 assert.equal(alt.estimatedDifferenceCents,20)
 const pinned=quoteEquipment({...current,need:{R10:1,C100:1},rows,preferredOffers:Object.fromEntries(alt.items.map(x=>[x.code,x]))})
 assert.equal(pinned.totalCents,450)
 assert.equal(pinned.portfolio.alternative.estimatedDifferenceCents,-20)
 const capped=quoteEquipment({...current,need:{R10:1,C100:1},rows,budgetCents:400})
 assert.equal(capped.pricedTypes,2)
 assert.equal(capped.delivery.shippingCents,null)
 assert.equal(capped.portfolio.alternative.estimatedDifferenceCents,null)
})

test('R6 never advertises a saving for incomplete, contradictory or unitemized fees',()=>{
 const a=charged(1,'10K',300,'Shop A',0,10)
 for(const other of [
  {taxCents:null},{shippingCents:null},{countryVerified:false},{date:'2025-12-01T00:00:00Z'},
  {deliveryConflict:true},{totalCents:900},{totalCents:5}
 ]){
  const b=charged(2,'10K',100,'Shop B',0,10,other)
  const q=quoteEquipment({...current,need:{R10:1},rows:[a,b]})
  assert.equal(q.portfolio.alternative.estimatedDifferenceCents,null)
  if(other.deliveryConflict||other.totalCents===5)assert.equal(q.lines[0].diagnostics.entregaDivergente,1)
 }
 const foreign=charged(3,'10K',10,'Shop C',10,5,{country:'ES'})
 assert.equal(quoteEquipment({...current,need:{R10:1},rows:[a,foreign]}).lines[0].diagnostics.destinoDivergente,1)
})

test('R6 selected board size and independent pack count require a proven selection and compatible dimensions',()=>{
 const board=variant=>({...charged(1,variant,200,'Shop A',50,10),title:'Placa perfurada universal PCB ilhas isoladas 2.54mm',name:'Universal PCB isolated pads 2.54mm'})
 const q=quoteEquipment({...current,need:{PCB:1},rows:[board('7x9cm /')]})
 assert.equal(q.totalCents,260)
 assert.equal(q.packReviewTypes,0)
 for(const label of ['5x7cm /','7x9cm / 8x12cm /','7x9cm / large /']){
  assert.equal(quoteEquipment({...current,need:{PCB:1},rows:[board(label)]}).totalCents,null)
 }
})

test('R6 exact resistor values with decimal letter notation must still match the requested part and the pack',()=>{
 const q=quoteEquipment({...current,need:{EXT_R_47EP2:1},rows:[charged(1,'4K7',100,'Shop A',0,10),charged(2,'47K',90,'Shop B',0,0)]})
 assert.equal(q.totalCents,110)
 assert.equal(q.lines[0].choice.variant,'4K7 1pcs')
 for(const o of [{quantityConflict:true},{quantity:15},{variant:'10/100K 1pcs'}]){
  const variant=o.variant?'100K':'10K'
  const code=o.variant?'R100':'R10'
  assert.equal(quoteEquipment({...current,need:{[code]:1},rows:[charged(1,variant,100,'Shop A',0,10,o)]}).totalCents,null)
 }
})

test('R6 another SKU in the same listing cannot lend shipping, tax or discounts to the chosen SKU',()=>{
 const offer=charged(1,'10K',100,'Shop A',0,0)
 delete offer.offers[0].shippingCents
 delete offer.offers[0].taxCents
 const row={...offer,shippingCents:90,taxCents:20,shippingDiscountCents:5,shippingDiscountApplied:true}
 const q=quoteEquipment({...current,need:{R10:1},rows:[row]})
 assert.equal(q.totalCents,100)
 assert.equal(q.delivery.shippingCents,null)
 assert.equal(q.delivery.taxCents,null)
})

test('R6 an explicit delivered total remains comparable against itemized estimates',()=>{
 const known=charged(1,'10K',100,'Shop A',null,null,{totalCents:105})
 const estimated=charged(2,'10K',300,'Shop B',10,10)
 const q=quoteEquipment({...current,need:{R10:1},rows:[known,estimated]})
 assert.equal(q.totalCents,105)
 assert.equal(q.verifiedDeliveredTotalCents,105)
 assert.equal(q.portfolio.alternative.estimatedDifferenceCents,null)
})

test('R6 generated alternatives reconcile every fee and cap against an exhaustive two-part basket',()=>{
 const fc=require('fast-check')
 const fee=fc.option(fc.integer({min:0,max:150}),{nil:null,freq:6})
 const pack=fc.record({price:fc.integer({min:1,max:800}),shipping:fee,tax:fee})
 fc.assert(fc.property(fc.array(pack,{minLength:4,maxLength:4}),fc.integer({min:0,max:2200}),(data,cap)=>{
  const rows=data.map(({price,shipping,tax},i)=>charged(i,i<2?'10K':'100nF',price,'Shop '+(i%2),shipping,tax))
  const q=quoteEquipment({...current,need:{R10:1,C100:1},rows,budgetCents:cap})
  const possible=[]
  for(const left of [0,1])for(const right of [2,3]){
   const pair=[data[left],data[right]]
   const cost=Number(pair.reduce((n,x)=>n+BigInt(x.price)+BigInt(x.shipping??0)+BigInt(x.tax??0),0n))
   const coverage=pair.filter(x=>x.shipping!=null&&x.tax!=null).length
   const sum=k=>pair.every(x=>x[k]!=null)?pair[0][k]+pair[1][k]:null
   if(cost<=cap)possible.push({ids:[rows[left].id,rows[right].id],cost,coverage,shipping:sum('shipping'),tax:sum('tax')})
  }
  const isChoice=(b,items)=>items.every((x,i)=>x?.id===b.ids[i])
  const chosen=possible.find(b=>isChoice(b,q.lines.map(l=>l.choice)))
  assert.equal(!!chosen,possible.length>0)
  assert.equal(q.verifiedDeliveredTotalCents,null)
  const alt=q.portfolio.alternative
  assert.equal(!!alt,possible.length>1)
  if(!chosen)return
  assert.equal(chosen.coverage,Math.max(...possible.map(b=>b.coverage)))
  assert.equal(chosen.cost,q.totalCents)
  assert.equal(chosen.shipping,q.delivery.shippingCents)
  assert.equal(chosen.tax,q.delivery.taxCents)
  if(!alt)return
  const other=possible.find(b=>isChoice(b,alt.items))
  assert(other&&other!==chosen)
  assert.equal(other.cost,alt.costCents)
  assert.equal(other.shipping,alt.delivery.shippingCents)
  assert.equal(other.tax,alt.delivery.taxCents)
  const rest=possible.filter(b=>b!==chosen)
  assert.equal(other.coverage,Math.max(...rest.map(b=>b.coverage)))
  if(other.coverage===2)assert.equal(other.cost,Math.min(...rest.filter(b=>b.coverage===2).map(b=>b.cost)))
  assert.equal(alt.estimatedDifferenceCents,other.coverage===2&&chosen.coverage===2?other.cost-chosen.cost:null)
 }),{seed:20270101,numRuns:500})
})

test('R6 default simulation cannot silently discard extra charges in a higher visible total',()=>{
 const {simulateOrder}=require('./kit')
 const rows=[charged(1,'10K',100,'Shop A',50,10,{totalCents:200})]
 const q=quoteEquipment({...current,need:{R10:1},rows})
 assert.equal(q.totalCents,200)
 assert.equal(simulateOrder(q),null)
 assert.equal(simulateOrder(q,{shipping:70,tax:30}),200)
})
