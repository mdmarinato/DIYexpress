'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const {readSummary}=require('./checkout-summary.cjs')
const {assess}=require('./checkout.cjs')
const empty={subtotal:null,shipping:null,tax:null,discount:null,total:null}

// Exercise the exact serialized browser evaluator against explicit synthetic
// DOM trees. This harness models only the node/visibility operations the
// evaluator uses; the separate Chromium fixtures exercise real DOM layout.
function element(tag,...children){
 const el={nodeType:1,tagName:tag.toUpperCase(),childNodes:[],parentElement:null,
  matches(selector){return selector.split(',').some(s=>s===tag||s==='[role="heading"]'&&el.roleHeading||s==='.summary'&&el.summary)},
  closest(selector){
   for(let n=el;n;n=n.parentElement){
    if(selector.startsWith('input,select,textarea')&&(n.excluded||['INPUT','BUTTON','DEL','S','SCRIPT','DIALOG'].includes(n.tagName)))return n
    if(n.matches(selector))return n
   }
   return null
  },
  getClientRects(){return el.hidden?[]:[{}]},
  checkVisibility(){return !el.hidden},
  contains(n){return el.childNodes.some(c=>c===n||c.nodeType===1&&c.contains(n))},
  querySelectorAll(selector){
   assert.equal(selector,'*')
   return el.childNodes.flatMap(c=>c.nodeType===1?[c,...c.querySelectorAll('*')]:[])
  },
  get innerText(){return el.childNodes.map(c=>c.nodeType===3?c.data:c.innerText).join(' ')}
 }
 el.childNodes=children.map(c=>typeof c==='string'?{nodeType:3,data:c}:c)
 const elements=el.childNodes.filter(c=>c.nodeType===1)
 for(const child of el.childNodes)child.parentElement=el
 for(let i=0;i<elements.length;i++)elements[i].nextElementSibling=elements[i+1]??null
 return el
}
const div=(...children)=>element('div',...children)
const small=text=>element('small',text)
const span=text=>element('span',text)
const group=(row,qualifier)=>div(div(row),small(qualifier))
async function synthetic(...children){
 const root=div(...children);root.summary=true
 const page={evaluate(fn){
  const document={body:{},querySelectorAll(selector){return selector.startsWith('h1,h2')?
   root.querySelectorAll('*').filter(el=>/^H[1-4]$/.test(el.tagName)): [root]}}
  const result=vm.runInNewContext('('+fn.toString()+')()',{
   document,getComputedStyle:()=>({visibility:'visible',textDecorationLine:'none'})
  },{timeout:1000})
  return JSON.parse(JSON.stringify(result))
 }}
 return readSummary(page)
}

test('conditional nested free shipping stays unknown and cannot reconcile a budget',async()=>{
 for(const [offer,condition] of [
  ['Free shipping','over BRL 50'],
  ['Frete grátis','para pedidos acima de R$ 50'],
  ['Envío gratis','en compras superiores a BRL 50'],
 ]){
  const result=await synthetic(group(offer,condition),div('Subtotal BRL 20.00'),div('Tax BRL 0.00'),div('Total BRL 20.00'))
  assert.deepEqual(result,{...empty,subtotal:2000,tax:0,total:2000})
  assert.equal(assess(result,2000).budget,'pending')
 }
})

test('qualifiers outside nested price blocks prevent false totals, fees and discounts',async()=>{
 for(const [row,condition] of [
  ['Total BRL 10.00','per month'],
  ['Total R$ 10,00','por parcela'],
  ['Desconto R$ 5,00','somente para a primeira compra'],
  ['Shipping BRL 3.00','estimated for another destination'],
  ['Tax BRL 0.00','if eligible'],
  ['Total BRL 10.00','x'.repeat(220)],
 ]){
  assert.deepEqual(await synthetic(group(row,condition)),empty)
 }
 const result=await synthetic(div(div('Subtotal BRL 20.00'),div('Discount BRL 5.00'),small('conditional first-order promotion')),div('Shipping BRL 3.00'))
 assert.deepEqual(result,{...empty,shipping:300})
})

test('explicit unconditional rows, repeated labels, and complete definition-list values remain usable',async()=>{
 const summary=await synthetic(element('h2','Order summary'),
  div(span('Shipping'),div('Free shipping')),
  div(span('Subtotal (3 items)'),element('strong','BRL 19.00')),
  div('Tax BRL 0.00'),div('Discount BRL 1.00'),div('Order total BRL 18.00'))
 assert.deepEqual(summary,{subtotal:1900,shipping:0,tax:0,discount:100,total:1800})
 assert.equal(assess(summary,1800).budget,'within')
 const dl=element('dl',
  element('dt','Items subtotal'),element('dd',element('strong','BRL 1,000.50')),
  element('dt','Shipping fee'),element('dd',div('Free shipping'),small('over BRL 1200')),
  element('dt','Tax'),element('dd','Included'),
  element('dt','Order total'),element('dd','BRL 1,000.50'))
 assert.deepEqual(await synthetic(element('h2','Price details'),dl),{...empty,subtotal:100050,total:100050})
 const exact=element('dl',element('dt','Frete'),element('dd',div('Grátis')),element('dt','Total'),element('dd','BRL 10.00'))
 assert.deepEqual(await synthetic(exact),{...empty,shipping:0,total:1000})
})

test('duplicate and hidden rows do not turn unresolved evidence into an amount',async()=>{
 const hidden=div('Total BRL 99.00');hidden.hidden=true
 const excluded=div('Subtotal BRL 99.00');excluded.excluded=true
 assert.deepEqual(await synthetic(div('Total BRL 20.00'),hidden,excluded),{...empty,total:2000})
 assert.deepEqual(await synthetic(div('Total BRL 20.00'),div('Total BRL 20.00')),{...empty,total:2000})
 assert.deepEqual(await synthetic(div('Total BRL 20.00'),div('Total BRL 21.00')),empty)
 assert.deepEqual(await synthetic(group('Shipping BRL 0.00','if coupon applies'),div('Shipping BRL 0.00')),empty)
})
