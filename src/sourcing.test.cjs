'use strict'
const {test}=require('node:test'), assert=require('node:assert/strict'), S=require('./sourcing.js')
test('preserves smallest declared pack as a hint while recording range or variants',()=>{
 assert.deepEqual(S.recognise('kit 5-20pcs diodos 1N4148').pack,{min:5,max:20,ambiguous:true})
 assert.deepEqual(S.recognise('20PCS/50PCS').pack,{min:20,max:50,ambiguous:true})
 assert.deepEqual(S.recognise('resistor 10k 100 unidades').pack,{min:100,max:100,ambiguous:false})
 assert.equal(S.recognise('CD40106BE DIP14').pack,null)
})
test('part recognition respects suffix and nominal values',()=>{
 const codes=t=>S.recognise(t).hints.map(x=>x.code)
 assert.deepEqual(codes('CD40106BE DIP14 5 pcs'),['OSC'])
 assert.deepEqual(codes('CD40106BM SOIC 5 pcs'),[])
 assert.deepEqual(codes('resistores 10k e 100k 50 pcs').sort(),['R10','R100'])
 assert.deepEqual(codes('resistor 110k'),[])
 assert.deepEqual(codes('100nF 0.1uF capacitor'),['C100'])
 assert.equal(S.recognise('potenciômetro B100K').reviewRequired,true)
})
test('bilingual filtering prioritizes exact parts, does not conflate two variants',()=>{
 const rows=[{id:'10000000',title:'CD40106BM surface mount'},{id:'10000001',title:'CD40106BE DIP14',variant:'5pcs'},{id:'10000001',title:'CD40106BE DIP14',variant:'10pcs'}]
 const a=S.rankOffers(rows,'CD40106BE',{wantedParts:{OSC:1}})
 assert.equal(a[0].id,'10000001')
 assert.equal(a.filter(x=>x.id==='10000001').length,2)
 assert.equal(a[0].sourcing.priceKnown,false)
 const b=S.rankOffers([{title:'resistor 10k'},{title:'capacitor 10nF'}],'resistores')
 assert.equal(b[0].title,'resistor 10k')
})
test('confirmed useful unit cost is distinct from title quantity and unknown prices',()=>{
 const lot={title:'kit 500 pcs',parts:{R10:200,C100:300},priceCents:1000,deliveredCents:1400}
 const a=S.rankOffers([lot,{title:'kit R10 100 pcs'}],'kit',{wantedParts:{R10:5,C100:5}})
 assert.equal(a[0].sourcing.unitUsefulCents,140)
 assert.equal(a[1].sourcing.unitUsefulCents,null)
 assert.equal(a[0].sourcing.priceKnown,true)
 assert.equal(S.rankOffers([lot],'kit',{maxPriceCents:1300}).length,0)
})
