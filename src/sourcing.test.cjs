'use strict'
const {test}=require('node:test'), assert=require('node:assert/strict'), S=require('./sourcing.js')
test('menor pacote anunciado é sugestão; mantém faixa e variantes',()=>{
 assert.deepEqual(S.recognise('kit 5-20pcs diodos 1N4148').pack,{min:5,max:20,ambiguous:true})
 assert.deepEqual(S.recognise('20PCS/50PCS').pack,{min:20,max:50,ambiguous:true})
 assert.deepEqual(S.recognise('resistor 10k 100 unidades').pack,{min:100,max:100,ambiguous:false})
 assert.equal(S.recognise('CD40106BE DIP14').pack,null)
})
test('reconhecimento respeita sufixo e valor nominal',()=>{
 const codes=t=>S.recognise(t).hints.map(x=>x.code)
 assert.deepEqual(codes('CD40106BE DIP14 5 pcs'),['OSC'])
 assert.deepEqual(codes('CD40106BM SOIC 5 pcs'),[])
 assert.deepEqual(codes('resistores 10k e 100k 50 pcs').sort(),['R10','R100'])
 assert.deepEqual(codes('resistor 110k'),[])
 assert.deepEqual(codes('100nF 0.1uF capacitor'),['C100'])
 assert.equal(S.recognise('potenciômetro B100K').reviewRequired,true)
})
test('filtro bilíngue prioriza código exato e separa variantes',()=>{
 const rows=[{id:'10000000',title:'CD40106BM surface mount'},{id:'10000001',title:'CD40106BE DIP14',variant:'5pcs'},{id:'10000001',title:'CD40106BE DIP14',variant:'10pcs'}]
 const a=S.rankOffers(rows,'CD40106BE',{wantedParts:{OSC:1}})
 assert.equal(a[0].id,'10000001')
 assert.equal(a.filter(x=>x.id==='10000001').length,2)
 assert.equal(a[0].sourcing.priceKnown,false)
 const b=S.rankOffers([{title:'resistor 10k'},{title:'capacitor 10nF'}],'resistores')
 assert.equal(b[0].title,'resistor 10k')
})
test('custo útil confirmado não depende de quantidade de título ou preço ausente',()=>{
 const lot={title:'kit 500 pcs',parts:{R10:200,C100:300},priceCents:1000,deliveredCents:1400}
 const a=S.rankOffers([lot,{title:'kit R10 100 pcs'}],'kit',{wantedParts:{R10:5,C100:5}})
 assert.equal(a[0].sourcing.unitUsefulCents,140)
 assert.equal(a[1].sourcing.unitUsefulCents,null)
 assert.equal(a[0].sourcing.priceKnown,true)
 assert.equal(S.rankOffers([lot],'kit',{maxPriceCents:1300}).length,0)
})
test('histórico compara apenas mesma variante, quantidade e base de preço',()=>{
 const row={variantKey:'a',quantity:5,history:[
   {variantKey:'a',variant:'5pç',quantity:5,priceCents:1000,totalCents:1400,date:'2026-12-20T00:00:00Z',source:'leitura'},
   {variantKey:'a',variant:'5pç',quantity:5,priceCents:850,totalCents:1200,date:'2026-12-30T00:00:00Z',source:'leitura'},
   {variantKey:'a',variant:'5pç',quantity:10,priceCents:1600,totalCents:2000,date:'2026-12-29T00:00:00Z',source:'leitura'},
   {variantKey:'b',variant:'10pç',quantity:10,priceCents:9000,date:'2026-12-30T00:00:00Z',source:'leitura'}
 ]}
 const t=S.priceTrend(row)
 assert.equal(t.metric,'totalCents')
 assert.equal(t.observations,2);assert.equal(t.deltaCents,-200)
 assert.equal(t.direction,'queda')
 assert.equal(S.priceTrend({...row,history:row.history.slice(0,1)}).direction,'insuficiente')
 const ranked=S.rankOffers([{...row,title:'kit'}],'kit')
 assert.equal(ranked[0].sourcing.trend.deltaCents,-200)
})
test('histórico nunca mistura preço de vitrine com total entregue',()=>{
 const row={history:[{variantKey:'g',priceCents:500,date:'2026-12-20'},{variantKey:'g',priceCents:700,totalCents:1000,date:'2026-12-30'}]}
 const t=S.priceTrend(row)
 assert.equal(t.metric,'priceCents')
 assert.equal(t.deltaCents,200)
 assert.equal(t.direction,'alta')
})
test('ranking explicita confiança da origem e rejeita moeda estrangeira',()=>{
 const a=S.rankOffers([{title:'Resistor 10k',priceCents:100,imported:true,currency:'BRL'},{title:'Resistor 10k',priceCents:200,currency:'BRL'},{title:'Resistor 10k',priceCents:1,currency:'USD'}],'resistor')
 assert.equal(a[0].sourcing.confidence,'vitrine')
 assert.equal(a.find(x=>x.imported).sourcing.confidence,'importado')
 assert.equal(a.find(x=>x.currency==='USD').sourcing.priceKnown,false)
})
test('qualidade usa avaliações observadas, volume e amostra; não aceita importadas',()=>{
 const q={rating:4.8,reviewCount:150,soldCount:700,source:'AliExpress visible product',scope:'listing',observedAt:'2026-12-30T12:00:00Z'}
 const a=S.qualityEvidence({quality:q})
 assert.ok(a.score>0);assert.equal(a.reviewCount,150)
 assert.equal(S.qualityEvidence({imported:true,quality:q}).score,0)
 assert.ok(a.score>S.qualityEvidence({quality:{...q,reviewCount:1,soldCount:1}}).score)
})
test('compatibilidade rejeita encapsulamento e polaridade conflitantes; ausências provisórias',()=>{
 assert.equal(S.compatibility('OSC',{variant:'CD40106BE SOIC-14'}).status,'incompatível')
 assert.equal(S.compatibility('C1',{variant:'Capacitor 1uF eletrolítico polarizado 16V'}).status,'incompatível')
 assert.equal(S.compatibility('C1',{variant:'Capacitor 1uF'}).status,'provisório')
 assert.equal(S.compatibility('C1',{variant:'Capacitor 1uF filme não polar 50V'}).status,'compatível nominal')
})
test('valores EXT exatos: 4,7 kΩ não é 47 kΩ; resistores e capacitores respeitam montagem',()=>{
 assert.equal(S.compatibility('EXT_R_47EP2',{variant:'Resistor 4.7k axial 1/4W'}).status,'compatível nominal')
 assert.equal(S.compatibility('EXT_R_47EP2',{variant:'Resistor 47k SMD 1/8W'}).status,'incompatível')
 assert.equal(S.compatibility('EXT_R_15EP3',{variant:'Resistor 15k SMD 1/8W'}).status,'incompatível')
 assert.equal(S.compatibility('EXT_C_47EN9',{variant:'Capacitor 47nF filme 50V radial'}).status,'compatível nominal')
 assert.equal(S.compatibility('EXT_C_47EN9',{variant:'Capacitor 4.7nF 6.3V SMD'}).status,'incompatível')
})
test('PCB rejeita protoboard sem solda e converte dimensões em cm',()=>{
 assert.equal(S.compatibility('PCB',{variant:'Perfboard solderless breadboard 7x9 cm 2.54mm'}).status,'incompatível')
 assert.equal(S.compatibility('PCB',{variant:'Perfboard isolated pads 7 x 9 cm 2.54mm'}).status,'compatível nominal')
 assert.equal(S.compatibility('PCB',{variant:'Perfboard isolated pads 6 x 9 cm 2.54mm'}).status,'incompatível')
})
test('métricas de vendedor só aparecem com evidência real',()=>{
 const quality={scope:'listing',source:'AliExpress visible product',observedAt:'2026-12-30T12:00:00Z',sellerRating:4.7,sellerPositivePercent:98}
 assert.equal(S.qualityEvidence({quality}).sellerRating,4.7)
 assert.equal(S.qualityEvidence({quality}).sellerPositivePercent,98)
 assert.equal(S.qualityEvidence({quality,imported:true}).sellerRating,null)
})
test('nominal resistor labels include R notation and distinguish electrical values from pack counts',()=>{
 assert.equal(S.nominalMatch('EXT_R_47EP0','47R').matched,true)
 assert.equal(S.nominalMatch('EXT_R_47EP0','47R 100R').conflict,true)
 assert.equal(S.nominalMatch('R10','100PCS-10K').matched,true)
 assert.equal(S.nominalMatch('EXT_R_47EP0','47 unidades').matched,false)
})
test('poor ratings are not boosted by massive orders and review volume',()=>{
 const quality={scope:'listing',source:'AliExpress visible product',observedAt:'2026-12-30T12:00:00Z',rating:1.4,reviewCount:12000,soldCount:50000}
 assert.ok(S.qualityEvidence({quality}).score<0)
})
test('adjacent explicit voltage and capacitance units still identify exact capacitor',()=>{
 assert.equal(S.nominalMatch('EXT_C_47EN9','630V0.047UF').matched,true)
})
test('shared trailing board units preserve all advertised sizes and do not make last size definitive',()=>{
 const title='9x15 8x12 7x9 6x8 5x7 4x6 3x7 2x8 CM Placa de Circuito Impresso Prototipo DIY Universal de Dupla Face'
 assert.equal(S.dimensions(title).length,8)
 assert.equal(S.compatibility('PCB',{variant:title}).status,'provisório')
})
