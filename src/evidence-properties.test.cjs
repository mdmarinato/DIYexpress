'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fc=require('fast-check')
const {MAX_CENTS,parsePrice,normalizeOffer,reconcileDelivered}=require('./offer-data.cjs')
const {reconciles}=require('./checkout-summary.cjs'),{assess}=require('./checkout.cjs')
const {assessCoupon,parseCodes}=require('./coupons.cjs')

// Reproducible, offline generated observations. No store page or data is
// loaded. fast-check and its RNG are development-only (MIT).
const check=(property,seed,numRuns=1000)=>fc.assert(property,{seed,numRuns,verbose:true})
const bounded=(min,max)=>fc.integer({min,max})
const amount=bounded(0,Math.floor(MAX_CENTS/4)),positive=bounded(1,Math.floor(MAX_CENTS/4))
const optionalAmount=fc.option(amount,{nil:null})
const cents=(n,locale,code='R$')=>{
 const whole=Math.floor(n/100).toLocaleString(locale),fraction=String(n%100).padStart(2,'0')
 return code+' '+whole+(locale==='pt-BR'?',':'.')+fraction
}

test('generated BRL display amounts roundtrip in integer cents at both locale formats',()=>{
 check(fc.property(bounded(1,MAX_CENTS),n=>{
  assert.equal(parsePrice(cents(n,'pt-BR')),n)
  assert.equal(parsePrice(cents(n,'en-US','BRL')),n)
  assert.equal(parsePrice(cents(n,'pt-BR')+' /month'),null)
 }),20261231,1800)
})
test('generated manual delivered totals respect independent BigInt floor and explicit discount evidence',()=>{
 check(fc.property(positive,optionalAmount,optionalAmount,amount,fc.boolean(),(price,shipping,tax,givenDiscount,applied)=>{
  const discount=Math.min(price,givenDiscount),floor=BigInt(price)+BigInt(shipping??0)+BigInt(tax??0)-(applied?BigInt(discount):0n)
  const raw={name:'Synthetic lot',quantity:1,cents:price,shippingCents:shipping,taxCents:tax,discountCents:discount,discountApplied:applied}
  const exact=Number(floor>0n?floor:1n)
  const good=normalizeOffer({...raw,totalCents:exact},{manual:true})
  assert.equal(good.totalCents,exact)
  assert.equal(good.shippingCents,shipping)
  assert.equal(good.taxCents,tax)
  if(floor>1n){
   const bad=normalizeOffer({...raw,totalCents:Number(floor-1n)},{manual:true})
   assert.equal(bad.totalCents,null)
   assert.equal(bad.deliveryConflict,true)
   assert.equal(bad.observedTotalCents,Number(floor-1n))
   assert.equal(bad.knownDeliveryFloorCents,Number(floor))
  }
  const missing=normalizeOffer({...raw,discountApplied:true,discountCents:null,totalCents:exact},{manual:true})
  assert.equal(missing.totalCents,null)
 }),20261232,1800)
})
test('generated quote reconciliation cannot report budget from incomplete or inconsistent observations',()=>{
 check(fc.property(positive,amount,amount,amount,amount,fc.option(bounded(0,MAX_CENTS),{nil:null}),(subtotal,shipping,tax,discountCandidate,extra,cap)=>{
  const charge=BigInt(subtotal)+BigInt(shipping)+BigInt(tax)
  const discount=Number(BigInt(discountCandidate)>charge?charge:BigInt(discountCandidate))
  const total=Number(charge-BigInt(discount)),summary={subtotal,shipping,tax,discount,total}
  const cost=Number(BigInt(total)+BigInt(extra))
  assert.equal(reconciles(summary),true)
  const result=assess(summary,cap,extra)
  assert.equal(result.cost,cost)
  assert.equal(result.budget,cap===null?'uncapped':cost<=cap?'within':'over')
  assert.equal(result.remaining,cap===null?null:cap-cost)
  for(const field of ['subtotal','shipping','tax','total']){
   assert.equal(assess({...summary,[field]:null},cap,extra).budget,'pending')
  }
  assert.equal(assess({...summary,total:total+1},cap,extra).budget,'pending')
 }),20261233,1800)
})
test('generated coupon transitions cannot confirm a changed basket or unknown delivery charge',()=>{
 check(fc.property(positive,amount,amount,positive,(subtotal,shipping,tax,discountCandidate)=>{
  const discount=Math.min(subtotal,discountCandidate),before={subtotal,shipping,tax,discount:0,total:subtotal+shipping+tax}
  const after={...before,discount,total:before.total-discount}
  assert.equal(assessCoupon(before,after,false,false),'applied')
  for(const key of ['subtotal','shipping','tax']){
   assert.equal(assessCoupon(before,{...after,[key]:after[key]+1,total:after.total+1},false,true),'pending')
   assert.equal(assessCoupon(before,{...after,[key]:null},false,true),'pending')
  }
  assert.equal(assessCoupon(before,after,true,true),'pending')
 }),20261234,1200)
})
test('generated coupon codes deduplicate case-insensitively in the original order',()=>{
 const alnum=fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz')
 const char=fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz-_')
 const code=fc.tuple(alnum,fc.string({unit:char,maxLength:12})).map(([a,b])=>a+b)
 check(fc.property(fc.array(code,{minLength:1,maxLength:15}),codes=>{
  const input=codes.flatMap(c=>[c,c.toUpperCase(),c.toLowerCase()])
  const expected=[];for(const c of input)if(!expected.some(old=>old.toUpperCase()===c.toUpperCase()))expected.push(c)
  assert.deepEqual(parseCodes(input.join('\n')),expected)
 }),20261235,1000)
})

test('generated seller review cannot verify a delivered total below known merchandise without explicit extra discount',()=>{
 const O=require('./optimizer.js')
 check(fc.property(positive,amount,(subtotal,delivery)=>{
  const items=[{id:'12345678',variant:'Synthetic',seller:'Fixture seller',packs:1,subtotalCents:subtotal,costCents:subtotal+delivery}]
  const quote={seller:'Fixture seller',items,confirmed:true,totalCents:subtotal-1}
  assert.throws(()=>O.verifyBasket({items},[quote]),/Total entregue/)
  assert.throws(()=>O.verifyReviewedTotal({items},quote),/Total entregue/)
  assert.throws(()=>O.verifyBasket({items},[{...quote,discountCents:1,discountApplied:false}]),/Total entregue/)
  assert.throws(()=>O.verifyBasket({items},[{...quote,discountApplied:true}]),/Desconto adicional/)
  assert.throws(()=>O.verifyReviewedTotal({items},{...quote,discountCents:subtotal+1,discountApplied:true}),/Desconto adicional/)
  const exact={...quote,discountCents:1,discountApplied:true}
  const accepted=O.verifyBasket({items},[exact])
  assert.equal(accepted.verifiedTotalCents,subtotal-1)
  assert.equal(accepted.verified[0].verifiedAdditionalDiscountCents,1)
  assert.equal(O.verifyReviewedTotal({items},exact).totalCents,subtotal-1)
  assert.equal(O.verifyReviewedTotal({items},{...quote,totalCents:subtotal,discountCents:0,discountApplied:true}).totalCents,subtotal)
 }),20261236,1000)
})

test('generated notices cannot promote stale, duplicate or contradictory evidence on equal totals',()=>{
 const {couponOutcome}=require('./coupons.cjs')
 check(fc.property(positive,positive,fc.integer({min:0,max:3}),fc.integer({min:0,max:3}),fc.boolean(),fc.boolean(),
  (subtotal,saving,errorCount,successCount,oldError,oldSuccess)=>{
   const discount=Math.min(subtotal,saving)
   const order={subtotal,discount,total:subtotal-discount,shipping:0,tax:0}
   const previous=[{errors:oldError?['invalid coupon']:[],successes:[]},
                   {errors:[],successes:oldSuccess?['coupon applied']:[]}]
   const current={errors:Array(errorCount).fill('invalid coupon'),successes:Array(successCount).fill('coupon applied')}
   const rejection=errorCount===1&&!oldError,acceptance=successCount===1&&!oldSuccess
   const expected=errorCount>1||successCount>1||rejection===acceptance?'pending':rejection?'rejected':'applied'
   assert.equal(couponOutcome(order,order,previous,current),expected)
   assert.equal(couponOutcome(order,{...order,shipping:null},previous,current),'pending')
   assert.equal(couponOutcome(order,{...order,tax:1,total:order.total+1},previous,current),'pending')
 }),20261237,1400)
})
