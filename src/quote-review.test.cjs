'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {history,reason,counts,comparable}=require('./quote-review.js')
const row={at:1,equipment:'Filtro',assembly:'pcb',country:'BR',parts:[['R10',2]],priced:1,provisional:false,goods:100,shipping:0,tax:null}
test('history is limited to quote amounts and catalog needs and keeps unknown costs separate from zero',()=>{
 const unsafe={...row,postalCode:'private',order:{},cookie:'private',coupon:'code',seller:'private'}
 const saved=history([unsafe,null,{...row,equipment:'personal project'},{...row,goods:NaN},{...row,parts:[['PRIVATE',3]]}])
 assert.deepEqual(saved,[row])
 assert.equal(history(Array(22).fill(row)).length,20)
 assert.equal(history([{...row,shipping:-1}])[0].shipping,null)
 assert.equal(history([{...row,provisional:true,tax:2}])[0].tax,null)
 assert.equal(comparable(row,{...row,goods:1}),true)
 for(const other of [{country:'ES'},{assembly:'breadboard'},{provisional:true},{parts:[['R10',4]]}])assert.equal(comparable(row,{...row,...other}),false)
})
test('review queue identifies missing evidence and never promotes free shipping to known tax',()=>{
 const line={missing:1,choice:{packs:1,shippingCents:0,taxCents:null}}
 assert.equal(reason(line),'tax')
 assert.equal(reason({...line,choice:{...line.choice,requiresPackReview:true}}),'pack')
 assert.equal(reason({...line,choice:{...line.choice,deliveryConflict:true}}),'conflict')
 assert.deepEqual(counts({lines:[line,{missing:1,diagnostics:{semVariante:1}},{missing:0}]}),{tax:1,sku:1,stock:1})
})
