'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),K=require('./kit.js')
test('kit conta componentes úteis, sobras e conteúdo não identificado sem inferir a variante',()=>{
 const r=K.composition({packSize:100,parts:{R10:10,C10:20},priceCents:2000,shippingCents:300,taxCents:0},{R10:4,C10:3})
 assert.deepEqual([r.mapped,r.useful,r.unmapped,r.excess,r.costCents,r.costUsefulCents],[30,7,70,23,2300,329])
 assert.equal(r.deliveryKnown,true)
 assert.equal(K.composition({packSize:2,parts:{R10:3},priceCents:500},{R10:2}).inconsistent,true)
})
test('histórico manual mantém variantes e vendedores separados, sem CEP ou dados pessoais',()=>{
 let x={},lot={id:'12345678',variant:'10pcs',seller:'Loja A',priceCents:1000,date:'2026-12-30T01:00:00Z',cep:'12345678'}
 x=K.record(x,lot);x=K.record(x,{...lot,priceCents:900,date:'2026-12-30T02:00:00Z'});x=K.record(x,{...lot,seller:'Loja B'})
 assert.equal(Object.keys(x).length,2);assert.equal(K.trend(x[K.keyOf(lot)]).delta,-100);assert.ok(!JSON.stringify(x).includes('cep'))
})
