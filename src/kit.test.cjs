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

const offer=(id,variant,quantity,priceCents,extra={})=>({id,title:'Resistor 10k',offers:[{variant,quantity,priceCents,currency:'BRL',date:'2026-12-30T01:00:00Z',...extra}]})
test('cotação unitária escolhe menor custo de pacotes inteiros, não menor preço unitário',()=>{
 const rows=[offer('12345678','Resistor 10k 10pcs',10,500),offer('12345679','Resistor 10k 2pcs',2,200)]
 const q=K.quoteEquipment({need:{R10:3},stock:{R10:1},rows,labels:{R10:'Resistor 10 kΩ'}})
 assert.equal(q.lines[0].choice.id,'12345679')
 assert.equal(q.lines[0].choice.packs,1)
 assert.equal(q.lines[0].choice.surplus,0)
 assert.equal(q.totalCents,200)
 assert.equal(q.deliveryPending,true)
})
test('cotação evita variantes ambíguas, só de título ou moeda desconhecida',()=>{
 const rows=[offer('12345678','10pcs',10,100),offer('12345679','Resistor 10k / 100k',10,100),offer('12345680','Resistor 10k 10pcs',10,100,{currency:'USD'})]
 const q=K.quoteEquipment({need:{R10:1,C10:1},rows,labels:{R10:'Resistor 10 kΩ',C10:'Capacitor 10 nF'}})
 assert.equal(q.totalCents,null)
 assert.equal(q.pricedTypes,0)
 assert.ok(q.lines[0].leads.length>0)
})
test('cotação não trata faltas ou entregas desconhecidas como preço zero',()=>{
 const q=K.quoteEquipment({need:{R10:2,C10:1},rows:[offer('12345678','Resistor 10k 2pcs',2,500,{shippingCents:100,totalCents:null})]})
 assert.equal(q.totalCents,null)
 assert.equal(q.subtotalCents,600)
 assert.equal(q.pricedTypes,1)
 assert.equal(q.missingTypes,2)
 assert.equal(q.deliveryPending,true)
})
test('estoque cobre gratuitamente, lote conferido usa preço entregue e quantidade real',()=>{
 const q=K.quoteEquipment({need:{R10:4,C10:2},stock:{C10:2},lots:[{id:'12345678',name:'Resistor',variant:'10k',parts:{R10:2},packSize:2,maxPacks:2,priceCents:300,deliveredCents:400}]})
 assert.equal(q.totalCents,800)
 assert.equal(q.lines[0].choice.packs,2)
 assert.equal(q.lines[1].missing,0)
 assert.equal(q.deliveryPending,false)
})
test('quote does not compare a price from another delivery country and marks unverified destination pending',()=>{
 const rows=[offer('12345678','Resistor 10k 1pcs',1,100,{country:'BR',countryVerified:true,totalCents:200}),offer('12345679','Resistor 10k 1pcs',1,300,{country:'CA',countryVerified:false,totalCents:400})]
 const q=K.quoteEquipment({need:{R10:1},country:'CA',rows})
 assert.equal(q.lines[0].choice.id,'12345679')
 assert.equal(q.totalCents,300)
 assert.equal(q.deliveryPending,true)
})
