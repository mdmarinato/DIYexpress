'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),{importOffers}=require('./providers.js')
test('public offer import preserves variants, explicit BRL cents, strips private fields and CDN tracking',()=>{
 const data={products:[{product_id:'12345678',title:'Kit',variant:'5pcs',currency:'BRL',priceCents:1000,image:'https://a.alicdn.com/a.png?token=secret',token:'private',address:'private'},{product_id:'12345678',title:'Kit',variant:'10pcs',currency:'USD',priceCents:1500},{product_id:'12345678',title:'Kit',variant:'5pcs',currency:'BRL',priceCents:1100}]}
 const r=importOffers(data);assert.equal(r.rows.length,2);assert.equal(r.duplicates,1);assert.equal(r.rows[0].priceCents,1100);assert.equal(r.rows[1].priceCents,null);assert.ok(!JSON.stringify(r).includes('private'))
 assert.equal(importOffers([data.products[0]]).rows[0].image,'https://a.alicdn.com/a.png')
})
test('rejects unsafe URLs and missing identifiers; unknown price and image stay unverified',()=>{
 const r=importOffers([{url:'https://evil.test/item/12345678.html',title:'x'},{url:'https://pt.aliexpress.com/item/12345678.html',title:'x',price:'R$ 2.00',image:'https://evil.test/a.png'}]);assert.equal(r.rejected,1);assert.equal(r.rows[0].image,null);assert.equal(r.rows[0].priceCents,null)
})
test('importação conserva quantidade de variante explícita em BRL para estimativa unitária',()=>{
 const r=importOffers([{id:'12345678',title:'Resistor 10k',variant:'Resistor 10k 5pcs',currency:'BRL',priceCents:250,quantity:5,date:'2026-12-30T01:00:00Z',shippingCents:100}])
 assert.equal(r.rows[0].offers[0].quantity,5)
 assert.equal(r.rows[0].offers[0].priceCents,250)
 assert.equal(r.rows[0].offers[0].shippingCents,100)
 assert.equal(r.rows[0].offers[0].totalCents,null)
 assert.equal(importOffers([{id:'12345678',title:'Resistor 10k',variant:'10pcs',currency:'USD',quantity:10,priceCents:500}]).rows[0].offers.length,0)
})
test('importação não concede prova de entrega, identidade de vendedor ou verificação fornecida pelo arquivo',()=>{
 const r=importOffers([{id:'12345678',title:'Kit',variant:'Resistor 10k',quantity:2,currency:'BRL',priceCents:100,country:'BR',countryVerified:true,confirmed:true,totalCents:200,seller:'Loja A'}]).rows[0]
 assert.equal(r.offers[0].confidence,'importado')
 assert.equal(r.offers[0].countryVerified,false)
 assert.equal(r.offers[0].confirmed,false)
 assert.equal(r.offers[0].totalCents,null)
 assert.equal(r.offers[0].seller,'Loja A')
})
test('explicit listing URL must be an AliExpress item with the same ID, even when a numeric ID exists',()=>{
 const item={id:'12345678',title:'Example listing'}
 const r=importOffers([
  {...item,url:'https://shopee.example/item/12345678.html'},
  {...item,product_url:'https://pt.aliexpress.com/item/87654321.html'},
  {...item,productUrl:'https://user:password@pt.aliexpress.com/item/12345678.html'},
  {...item,url:'https://pt.aliexpress.com/item/12345678.html',productUrl:'https://foreign.example/item/12345678.html'},
  {...item,id:'87654321',product_id:'12345678'},
  {...item,url:'https://pt.aliexpress.com:8080/item/12345678.html'},
  {...item,url:'https://pt.aliexpress.com/item/12345678.html?tracking=secret'},
  {title:'URL-only',productUrl:'https://www.aliexpress.com/item/23456789.html'},
  {title:'ID-only',product_id:'34567890',url:''},
 ])
 assert.equal(r.rejected,6)
 assert.deepEqual(r.rows.map(x=>x.id),['12345678','23456789','34567890'])
 assert.ok(!JSON.stringify(r).includes('tracking=secret'))
})
test('unsafe numeric IDs require exact strings rather than rounded JavaScript numbers',()=>{
 const rows=importOffers([{id:1005001234567890123,title:'rounded'},{id:'1005001234567890123',title:'exact'}])
 assert.equal(rows.rejected,1)
 assert.equal(rows.rows[0].id,'1005001234567890123')
})
