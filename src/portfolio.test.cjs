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
