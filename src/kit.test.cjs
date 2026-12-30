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
 assert.equal(q.subtotalCents,500)
 assert.equal(q.pricedTypes,1)
 assert.equal(q.missingTypes,2)
 assert.equal(q.deliveryPending,true)
})
test('estoque cobre gratuitamente, lote conferido usa quantidade real sem extrapolar frete',()=>{
 const q=K.quoteEquipment({need:{R10:4,C10:2},stock:{C10:2},lots:[{id:'12345678',name:'Resistor',variant:'10k',parts:{R10:2},packSize:2,maxPacks:2,priceCents:300,deliveredCents:400}]})
 assert.equal(q.totalCents,600)
 assert.equal(q.lines[0].choice.packs,2)
 assert.equal(q.lines[1].missing,0)
 assert.equal(q.deliveryPending,true)
})
test('quote does not compare a price from another delivery country and marks unverified destination pending',()=>{
 const rows=[offer('12345678','Resistor 10k 1pcs',1,100,{country:'BR',countryVerified:true,totalCents:200}),offer('12345679','Resistor 10k 1pcs',1,300,{country:'CA',countryVerified:false,totalCents:400})]
 const q=K.quoteEquipment({need:{R10:1},country:'CA',rows})
 assert.equal(q.lines[0].choice.id,'12345679')
 assert.equal(q.totalCents,300)
 assert.equal(q.deliveryPending,true)
})
test('cached landed cost is not reused after a destination change, but a fresh one-pack observation may be used',()=>{
 const rows=[offer('12345678','Resistor 10k 2pcs',2,400,{country:'BR',countryVerified:true,totalCents:900,shippingCents:300,source:'vitrine AliExpress'})]
 const common={need:{R10:2},country:'BR',rows}
 const cached=K.quoteEquipment(common)
 assert.equal(cached.totalCents,400);assert.equal(cached.deliveryPending,true);assert.equal(cached.lines[0].choice.totalCents,null)
 const fresh=K.quoteEquipment({...common,deliveryEvidence:{country:'BR',since:'2026-12-30T00:59:00Z'}})
 assert.equal(fresh.totalCents,900);assert.equal(fresh.deliveryPending,false)
 const stale=K.quoteEquipment({...common,deliveryEvidence:{country:'BR',since:'2026-12-30T01:01:00Z'}})
 assert.equal(stale.totalCents,400);assert.equal(stale.deliveryPending,true)
 const two=K.quoteEquipment({...common,need:{R10:4},deliveryEvidence:{country:'BR',since:'2026-12-30T00:59:00Z'}})
 assert.equal(two.totalCents,800);assert.equal(two.deliveryPending,true)
})
test('manual one-pack delivered quote can be used only with same-session destination proof',()=>{
 const lot={id:'12345678',name:'Resistor',variant:'10k',parts:{R10:2},packSize:2,maxPacks:2,priceCents:300,deliveredCents:400,country:'BR',countryVerified:true}
 const common={need:{R10:2},lots:[lot],country:'BR'}
 assert.equal(K.quoteEquipment(common).totalCents,300)
 assert.equal(K.quoteEquipment({...common,deliveryEvidence:{manualLots:[lot]}}).totalCents,400)
 const two=K.quoteEquipment({...common,need:{R10:4},deliveryEvidence:{manualLots:[lot]}})
 assert.equal(two.totalCents,600);assert.equal(two.deliveryPending,true)
})
test('comparação usa a mesma base, preserva alternativas e não chama subtotal de entrega',()=>{
 const rows=[offer('12345678','Resistor 10k 2pcs',2,300,{country:'BR',countryVerified:true,totalCents:700,source:'vitrine AliExpress'}),offer('12345679','Resistor 10k 2pcs',2,500)]
 const q=K.quoteEquipment({need:{R10:2},country:'BR',rows,deliveryEvidence:{country:'BR',since:'2026-12-30T00:59:00Z'}})
 assert.equal(q.lines[0].choice.id,'12345678')
 assert.equal(q.lines[0].comparisonBasis,'mercadoria')
 assert.equal(q.lines[0].alternatives.length,2)
 assert.match(q.lines[0].recommendation,/mercadoria/)
 assert.equal(q.merchandiseSubtotalCents,300)
 assert.equal(q.verifiedDeliveredTotalCents,700,'a escolha possui entrega comprovada, mesmo com alternativa pendente')
})
test('alternativa com entrega certa ganha se for menor até que mercadoria das demais',()=>{
 const rows=[offer('12345678','Resistor 10k 2pcs',2,300,{country:'BR',countryVerified:true,totalCents:350,source:'vitrine AliExpress'}),offer('12345679','Resistor 10k 2pcs',2,500)]
 const q=K.quoteEquipment({need:{R10:2},country:'BR',rows,deliveryEvidence:{country:'BR',since:'2026-12-30T00:59:00Z'}})
 assert.equal(q.lines[0].choice.id,'12345678')
 assert.equal(q.lines[0].comparisonBasis,'entregue')
 assert.equal(q.verifiedDeliveredTotalCents,350)
})
test('importação sem conferência é apenas alternativa e não conta no subtotal',()=>{
 const rows=[offer('12345678','Resistor 10k 2pcs',2,50,{source:'importação não conferida'}),offer('12345679','Resistor 10k 2pcs',2,100)]
 const q=K.quoteEquipment({need:{R10:2},rows})
 assert.equal(q.lines[0].choice.id,'12345679')
 assert.equal(q.lines[0].alternatives.find(x=>x.id==='12345678').eligible,false)
 assert.equal(q.unverifiedImports,1)
})
test('composição de preço desconhecido não representa custo zero',()=>{
 const q=K.composition({parts:{R10:2},packSize:2},{R10:2})
 assert.equal(q.costCents,null)
 assert.equal(q.costUsefulCents,null)
 assert.equal(q.deliveryKnown,false)
})
test('importação precisa permanece disponível como estimativa quando não há cotação atual',()=>{
 const rows=[offer('12345678','Resistor 10k 2pcs',2,250,{source:'importação não conferida',totalCents:300})]
 const q=K.quoteEquipment({need:{R10:2},rows})
 assert.equal(q.totalCents,250)
 assert.equal(q.verifiedDeliveredTotalCents,null)
 assert.equal(q.lines[0].choice.confidence,'importado')
 assert.match(q.lines[0].recommendation,/provisória/)
})
test('múltiplas entregas individuais não comprovam total do carrinho conjunto',()=>{
 const rows=[offer('12345678','Resistor 10k 1pcs',1,100,{country:'BR',countryVerified:true,totalCents:200,source:'vitrine AliExpress'}),{...offer('12345679','Capacitor 10nF 1pcs',1,150,{country:'BR',countryVerified:true,totalCents:250,source:'vitrine AliExpress'}),title:'Capacitor 10nF'}]
 const q=K.quoteEquipment({need:{R10:1,C10:1},rows,country:'BR',deliveryEvidence:{country:'BR',since:'2026-12-30T00:59:00Z'}})
 assert.equal(q.totalCents,450)
 assert.equal(q.landedLineSubtotalCents,450)
 assert.equal(q.verifiedDeliveredTotalCents,null)
 assert.equal(q.deliveryPending,true)
})
test('portfólio privilegia qualidade observada dentro do orçamento e mantém BOM completo',()=>{
 const quality={rating:4.9,reviewCount:300,soldCount:1000,source:'AliExpress visible product',scope:'listing',observedAt:'2026-12-30T12:00:00Z'}
 const rows=[offer('12345678','Resistor 10k 2pcs',2,100),{...offer('12345679','Resistor 10k 2pcs',2,130),quality}]
 let q=K.quoteEquipment({need:{R10:2},rows,budgetCents:140})
 assert.equal(q.lines[0].choice.id,'12345679')
 assert.equal(q.portfolio.withinBudget,true)
 q=K.quoteEquipment({need:{R10:2},rows,budgetCents:100})
 assert.equal(q.lines[0].choice.id,'12345678')
 assert.equal(q.compatibilitySummary.complete,true)
})
test('leads reais sem preço ficam visíveis, ordenados por relevância/qualidade',()=>{
 const quality={rating:4.9,reviewCount:80,soldCount:300,source:'AliExpress visible listing',scope:'listing',observedAt:'2026-12-30T12:00:00Z'}
 const q=K.quoteEquipment({need:{X1:1},terms:{X1:'Resistor 4.7k 1/4W'},rows:[{id:'12345678',title:'Resistor 4.7k 100pcs'},{id:'12345679',title:'100pcs 4.7k ohm resistor axial',quality},{id:'12345680',title:'resistor 47k 100pcs'}]})
 assert.equal(q.totalCents,null)
 assert.equal(q.lines[0].leads[0].id,'12345679')
 assert.match(q.lines[0].leads[0].leadReason,/não conferid|pendente/)
 assert.ok(!q.lines[0].leads.some(x=>x.id==='12345680'))
})
test('BOM completo escolhe combinação de qualidade e custo sob orçamento global',()=>{
 const quality={rating:4.9,reviewCount:300,soldCount:1000,source:'AliExpress visible product',scope:'listing',observedAt:'2026-12-30T12:00:00Z'}
 const rows=[offer('12345678','Resistor 10k 2pcs',2,100),{...offer('12345679','Resistor 10k 2pcs',2,150),quality},{...offer('12345680','Capacitor 10nF 2pcs',2,100),title:'Capacitor 10nF'},{...offer('12345681','Capacitor 10nF 2pcs',2,150),title:'Capacitor 10nF',quality}]
 const q=K.quoteEquipment({need:{R10:2,C10:2},rows,budgetCents:250})
 assert.equal(q.portfolio.withinBudget,true)
 assert.equal(q.compatibilitySummary.complete,true)
 assert.equal(q.portfolio.qualityEvidenceTypes,1)
 assert.equal(q.totalCents,250)
})
test('variante só de valor usa quantidade explícita única no título apenas como estimativa',()=>{
 const row={id:'12345678',title:'100pcs Resistor 10k axial 1/4W',offers:[{variant:'10K',priceCents:300,currency:'BRL',country:'BR',countryVerified:true,totalCents:500,source:'vitrine AliExpress',date:'2026-12-30T01:00:00Z'}]}
 const q=K.quoteEquipment({need:{R10:2},rows:[row],country:'BR',deliveryEvidence:{country:'BR',since:'2026-12-30T00:59:00Z'}})
 assert.equal(q.totalCents,300)
 assert.equal(q.lines[0].choice.quantity,100)
 assert.equal(q.lines[0].choice.quantityEvidence,'listing-title')
 assert.equal(q.lines[0].choice.deliveryPending,true)
 assert.equal(q.lines[0].choice.compatibility.status,'provisório')
 assert.equal(K.quoteEquipment({need:{R10:2},rows:[{...row,title:'10-100pcs Resistor 10k'}]}).totalCents,null)
 assert.equal(K.quoteEquipment({need:{R10:2},rows:[{...row,title:'100pcs Resistor 10k SMD'}]}).totalCents,null)
})
