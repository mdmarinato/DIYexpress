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
const seen=(id,title,variant,quantity,priceCents,options=[],extra={})=>({id,status:'read',title,name:title,options,offers:[{variant,quantity,priceCents,currency:'BRL',variantEvidence:'selected',source:'vitrine AliExpress',...extra}]})
test('pack-only selected jack variant may use a single unambiguous listing title',()=>{
 const row=seen('99000001','Conector fêmea de áudio jack 6,35 mm mono TS solda painel','10PCS',10,2500,['10PCS','100PCS'])
 const q=K.quoteEquipment({need:{J:2},rows:[row]})
 assert.equal(q.lines[0].choice?.quantity,10)
 assert.equal(q.lines[0].choice?.compatibility.status,'provisório')
 assert.equal(q.totalCents,2500)
 const mixed={...row,title:'Conector jack 6,35 mm mono TS fêmea / estéreo TRS',name:'Conector jack 6,35 mm mono TS fêmea / estéreo TRS'}
 assert.equal(K.quoteEquipment({need:{J:2},rows:[mixed]}).totalCents,null)
})
test('pack-only selected variant is not a nominal if other value variants or conflicting title occur',()=>{
 const row=seen('99000002','100pcs resistor de filme metálico 10k axial 0,25W','100PCS',100,400,['100PCS','200PCS'])
 assert.equal(K.quoteEquipment({need:{R10:1},rows:[row]}).totalCents,400)
 assert.equal(K.quoteEquipment({need:{R10:1},rows:[{...row,options:['100PCS','100K']}]}).totalCents,null)
 const mixed={...row,title:'Resistor 10K 100K',name:'Resistor 10K 100K'}
 assert.equal(K.quoteEquipment({need:{R10:1},rows:[mixed]}).totalCents,null)
})
test('oversized lot remains reviewable but cannot automatically dominate a one-unit BOM',()=>{
 const row=seen('99000003','5000PCS Capacitor cerâmico axial 50V 22NF 100NF','100NF',null,60799,['22NF','100NF'])
 const q=K.quoteEquipment({need:{C100:1},rows:[row]})
 assert.equal(q.pricedTypes,0)
 assert.equal(q.subtotalCents,0)
 assert.ok(q.lines[0].alternatives.some(x=>x.quantity===5000&&!x.eligible))
 const manual={id:'99000003',name:'Capacitor',variant:'100nF',parts:{C100:5000},packSize:5000,maxPacks:1,priceCents:60799}
 assert.equal(K.quoteEquipment({need:{C100:1},lots:[manual]}).totalCents,60799)
})
test('selected PCB dimension variant gives conservative one-board estimate, not a guessed lot count',()=>{
 const row=seen('99000004','PCB universal placa de circuito impresso perfurada dupla face 7x9cm 8x12cm','7X9cm',null,799,['7X9cm','8X12cm','5X7cm'])
 const q=K.quoteEquipment({need:{PCB:1},rows:[row]})
 assert.equal(q.totalCents,799)
 assert.equal(q.lines[0].choice?.quantity,1)
 assert.equal(q.lines[0].choice?.deliveryPending,true)
 const bad={...row,offers:[{...row.offers[0],variant:'5X7cm'}]}
 assert.equal(K.quoteEquipment({need:{PCB:1},rows:[bad]}).totalCents,null)
})
test('Portuguese wire and PCB leads stay visible; related accessories are not leads',()=>{
 const rows=[
 {id:'99000004',title:'Placa de Circuito Impresso Prototipo DIY Universal de Dupla Face para Arduino 7x9 cm'},
 {id:'99000005',title:'500 pces/1 lote suporte placa de circuito pc coluna isolamento espaçador plástico'},
 {id:'99000006',title:'Fio PTFE 1/3M 28/26/24/22 AWG com Isolamento Plástico'},
 {id:'99000007',title:'Fio de solda eletrônica com resina 10g'}]
 const q=K.quoteEquipment({need:{PCB:1,WIRE:1,SOLDER:1},rows})
 assert.deepEqual(q.lines.map(l=>l.leads.map(x=>x.id)),[['99000004'],['99000006'],['99000007']])
 assert.equal(q.totalCents,null)
})
test('selected quantity plus voltage axes use only fixed nominal title, never mixed values',()=>{
 const row=seen('99000008','10pcs-100pcs 0.047uf/630v 47nf capacitor de filme','10pcs / 630V',10,1799,['10pcs','20pcs','630V'])
 assert.equal(K.quoteEquipment({need:{EXT_C_47EN9:1},rows:[row]}).totalCents,1799)
 const mixed={...row,title:'47nF 470nF capacitor',name:'47nF 470nF capacitor'}
 assert.equal(K.quoteEquipment({need:{EXT_C_47EN9:1},rows:[mixed]}).totalCents,null)
})
test('visible fixed listing with no SKU choices and explicit pack is provisional',()=>{
 const row=seen('99000009','10 unidades capacitor de filme 47 nF 50 V',null,null,950,[],{targetEvidence:{status:'fixed_listing'}})
 const q=K.quoteEquipment({need:{EXT_C_47EN9:1},rows:[row]})
 assert.equal(q.totalCents,950);assert.equal(q.lines[0].choice?.quantity,10);assert.equal(q.lines[0].choice?.variant,null)
 assert.equal(q.lines[0].choice?.compatibility.status,'provisório');assert.equal(q.deliveryPending,true)
 assert.equal(K.quoteEquipment({need:{EXT_C_47EN9:1},rows:[{...row,options:['47nF','470nF']}]}).totalCents,null)
})
test('selected solder mass plus diameter is a conservative one-sale-unit estimate',()=>{
 const row=seen('99000010','Fio de Solda Eletrônico Mini 10g com núcleo de resina','10g / 0.8mm Tin Wire',null,807,['10g','0.8mm Tin Wire'])
 const q=K.quoteEquipment({need:{SOLDER:1},rows:[row]})
 assert.equal(q.totalCents,807);assert.equal(q.lines[0].choice?.quantity,1)
 assert.equal(q.lines[0].choice?.compatibility.status,'provisório')
})
test('multi-value listing including requested resistor remains a lead, not an incompatible choice',()=>{
 const row=seen('99000011','100PCS Resistor 10K 15K 22K filme metálico axial 0,25W','22K',null,400,['10K','15K','22K'])
 const q=K.quoteEquipment({need:{R10:1},rows:[row]})
 assert.equal(q.totalCents,null)
 assert.equal(q.lines[0].leads[0].compatibility.status,'provisório')
 assert.deepEqual(q.lines[0].leads[0].matchingOptions,['10K'])
})
test('low-rated listing with representative review volume stays manual review only',()=>{
 const row=seen('99000012','Resistor 10K axial 1/4W','10K 10pcs',10,100)
 row.quality={rating:2.3,reviewCount:150,soldCount:5000,source:'AliExpress visible product',scope:'listing',observedAt:'2026-12-30T12:00:00Z'}
 const q=K.quoteEquipment({need:{R10:1},rows:[row]})
 assert.equal(q.totalCents,null)
 assert.equal(q.lines[0].alternatives[0].eligible,false)
})
test('only variant-linked marketplace image can take priority over general listing image',()=>{
 const row=seen('99000013','Resistor 10K axial 1/4W','10K 10pcs',10,100)
 row.image='https://ae01.alicdn.com/kf/main.jpg'
 row.selectedVariantImage='https://ae01.alicdn.com/kf/different.jpg'
 row.offers[0].selectedVariantImage='https://ae01.alicdn.com/kf/exact.jpg'
 const q=K.quoteEquipment({need:{R10:1},rows:[row]})
 assert.equal(q.lines[0].choice.image,row.offers[0].selectedVariantImage)
 const bad={...row,offers:[{...row.offers[0],selectedVariantImage:'https://example.com/bogus.png'}]}
 const badChoice=K.quoteEquipment({need:{R10:1},rows:[bad]}).lines[0].choice
 assert.equal(badChoice.image,row.image);assert.equal(badChoice.selectedVariantImage,null)
})
test('wire selected length and gauge prevail over other advertised gauges, never guess gauge',()=>{
 const row=seen('99000014','Fio isolado PTFE 28 AWG / 26 AWG / 22 AWG / 18 AWG','White / 1 Meter / 22AWG',null,386,['White','1 Meter','22AWG','28AWG'])
 const q=K.quoteEquipment({need:{WIRE:1},rows:[row]})
 assert.equal(q.totalCents,386);assert.equal(q.lines[0].choice.quantity,1)
 assert.equal(q.lines[0].choice.compatibility.status,'provisório')
 const bad={...row,offers:[{...row.offers[0],variant:'White / 1 Meter / 28AWG'}]}
 assert.equal(K.quoteEquipment({need:{WIRE:1},rows:[bad]}).totalCents,null)
})
test('fixed listing cannot turn raw count or landed price into proof without consistent title pack',()=>{
 const row=seen('99000015','10 unidades capacitor de filme 47nF 50V',null,10,950,[],{targetEvidence:{status:'fixed_listing'},country:'BR',countryVerified:true,totalCents:1300,date:'2026-12-30T13:00:00Z'})
 const common={need:{EXT_C_47EN9:1},country:'BR',deliveryEvidence:{country:'BR',since:'2026-12-30T12:00:00Z'}}
 const q=K.quoteEquipment({...common,rows:[row]});assert.equal(q.totalCents,950);assert.equal(q.deliveryPending,true)
 const bad={...row,offers:[{...row.offers[0],quantity:100}]}
 assert.equal(K.quoteEquipment({...common,rows:[bad]}).totalCents,null)
})
test('reserve uses distinct eligible listing, known seller diversity when close, no double count',()=>{
 const row=(id,priceCents,seller)=>seen(id,'Resistor de filme metálico axial 10k 1/4 W','10K 10PCS',10,priceCents,['10K 10PCS'],{seller})
 const rows=[row('99000020',300,'Store A'),row('99000020',301,'Store A'),row('99000021',305,'Store A'),row('99000022',330,'Store B')]
 const q=K.quoteEquipment({need:{R10:1},rows})
 const line=q.lines[0];assert.equal(line.choice.id,'99000020');assert.equal(line.backup.id,'99000022')
 assert.equal(line.backupReason,'different-seller-close');assert.equal(line.backup.availability.status,'unknown')
 assert.equal(q.totalCents,300);assert.equal(q.pricedTypes,1)
})
test('reserve cannot choose same listing, import, oversized lot, low-rated listing or conflicting nominal',()=>{
 const base=seen('99000023','Resistor axial 10k','10K 10pcs',10,300)
 const same={...base,offers:[{...base.offers[0],priceCents:320,variant:'10K 20pcs',quantity:20}]}
 const imported={...base,id:'99000024',imported:true}
 const bulk=seen('99000025','Resistor 10k','10K 5000pcs',5000,200)
 const low={...base,id:'99000026',quality:{rating:2,reviewCount:100,source:'AliExpress visible product',scope:'listing',observedAt:'2026-12-30T12:00:00Z'}}
 const wrong=seen('99000027','Resistor 10k 100k','100K 10pcs',10,200)
 const q=K.quoteEquipment({need:{R10:1},rows:[base,same,imported,bulk,low,wrong]})
 assert.equal(q.lines[0].choice.id,'99000023');assert.equal(q.lines[0].backup,null)
 assert.equal(q.totalCents,300)
})
test('observed variant-specific stock can disqualify inadequate packages; unknown never becomes in stock',()=>{
 const row=seen('99000028','Resistor de filme metálico axial 10k','10K 10pcs',10,100)
 const stock={source:'AliExpress visible product',scope:'variant',observedAt:'2026-12-30T13:00:00Z',variant:'10K 10pcs',availablePacks:1}
 row.offers[0].stockEvidence=stock;row.offers[0].date='2026-12-30T13:00:00Z'
 const fallback=seen('99000029','Resistor de filme metálico axial 10k','10K 10pcs',10,200)
 let q=K.quoteEquipment({need:{R10:15},rows:[row,fallback]})
 assert.equal(q.lines[0].choice.id,'99000029');assert.equal(q.lines[0].choice.availability.status,'unknown');assert.equal(q.lines[0].backup,null)
 q=K.quoteEquipment({need:{R10:1},rows:[row,fallback]})
 assert.equal(q.lines[0].choice.availability.status,'observed-sufficient');assert.equal(q.lines[0].backup.availability.status,'unknown')
 const stale={...row,offers:[{...row.offers[0],stockEvidence:{...stock,variant:'100K 10pcs'}}]}
 assert.equal(K.quoteEquipment({need:{R10:15},rows:[stale,fallback]}).lines[0].choice.availability.status,'unknown')
})
test('explicit max is hard cap: incomplete within cap, full-cost advisory separate, zero valid',()=>{
 const rows=[seen('99000030','Resistor axial 10K','10K 10pcs',10,100),seen('99000031','Capacitor cerâmico 100NF','100NF 10pcs',10,150)]
 let q=K.quoteEquipment({need:{R10:1,C100:1},rows,budgetCents:200})
 assert.equal(q.pricedTypes,1);assert.equal(q.subtotalCents,100);assert.equal(q.totalCents,null)
 assert.equal(q.portfolio.minimumCompleteCents,250);assert.equal(q.portfolio.withinBudget,true)
 assert.equal(q.compatibilitySummary.complete,false)
 q=K.quoteEquipment({need:{R10:1,C100:1},rows,budgetCents:0})
 assert.equal(q.subtotalCents,0);assert.equal(q.pricedTypes,0);assert.equal(q.portfolio.minimumCompleteCents,250)
 q=K.quoteEquipment({need:{R10:1,C100:1},rows,budgetCents:300,reserveCents:60})
 assert.equal(q.pricedTypes,1);assert.equal(q.portfolio.minimumCompleteCents,250)
 q=K.quoteEquipment({need:{R10:1,C100:1},rows,budgetCents:300,reserveCents:50})
 assert.equal(q.totalCents,250);assert.equal(q.portfolio.withinBudget,true)
})
test('best within cap prioritizes more part types over one quality-heavy purchase',()=>{
 const rows=[seen('99000032','Resistor axial 10K','10K 10pcs',10,120),seen('99000033','Capacitor cerâmico 100NF','100NF 10pcs',10,50),seen('99000034','Capacitor cerâmico 47NF','47NF 10pcs',10,50)]
 const q=K.quoteEquipment({need:{R10:1,C100:1,EXT_C_47EN9:1},rows,budgetCents:120})
 assert.equal(q.pricedTypes,2);assert.equal(q.subtotalCents,100);assert.equal(q.portfolio.minimumCompleteCents,220)
 assert.equal(q.lines[0].choice,null)
})
test('manual preferred offer switches one part only and retains default choices elsewhere',()=>{
 const rows=[seen('99000040','Resistor axial 10K','10K 10pcs',10,100),seen('99000041','Resistor axial 10K','10K 20pcs',20,160),seen('99000042','Capacitor cerâmico 100NF','100NF 10pcs',10,90)]
 const common={need:{R10:1,C100:1},rows,budgetCents:260}
 assert.equal(K.quoteEquipment(common).lines[0].choice.id,'99000040')
 const q=K.quoteEquipment({...common,preferredOffers:{R10:{id:'99000041',variant:'10K 20pcs'}}})
 assert.equal(q.totalCents,250)
 assert.equal(q.lines[0].choice.id,'99000041');assert.equal(q.lines[0].preferredApplied,true);assert.equal(q.lines[0].preferredUnavailable,false)
 assert.equal(q.lines[1].choice.id,'99000042');assert.equal(q.lines[1].preferredApplied,false)
 assert.equal(q.lines[0].backup.id,'99000040')
})
test('manual preferred offer that cannot fit full quote under max is unavailable, not forced',()=>{
 const rows=[seen('99000043','Resistor axial 10K','10K 10pcs',10,100),seen('99000044','Resistor axial 10K','10K 20pcs',20,160),seen('99000045','Capacitor cerâmico 100NF','100NF 10pcs',10,90)]
 const q=K.quoteEquipment({need:{R10:1,C100:1},rows,budgetCents:200,preferredOffers:{R10:{id:'99000044',variant:'10K 20pcs'}}})
 assert.equal(q.totalCents,190);assert.equal(q.lines[0].preferredApplied,false);assert.equal(q.lines[0].preferredUnavailable,true)
 assert.equal(q.lines[0].choice.id,'99000043')
})
test('manual selection cannot pin bulk, imported, bad quality, wrong nominal, stock-short or wrong variant',()=>{
 const base=seen('99000046','Resistor axial 10K','10K 10pcs',10,100)
 const bulk=seen('99000047','Resistor axial 10K','10K 5000pcs',5000,40)
 const imported={...base,id:'99000048',imported:true}
 const poor={...base,id:'99000049',quality:{rating:2,reviewCount:100,source:'AliExpress visible product',scope:'listing',observedAt:'2026-12-30T12:00:00Z'}}
 const wrong=seen('99000050','Resistor 10K 100K','100K 10pcs',10,40)
 const unavailable=seen('99000051','Resistor axial 10K','10K 10pcs',10,40,[],{date:'2026-12-30T13:00:00Z',stockEvidence:{source:'AliExpress visible product',scope:'variant',observedAt:'2026-12-30T13:00:00Z',variant:'10K 10pcs',availablePacks:0}})
 const rows=[base,bulk,imported,poor,wrong,unavailable]
 for(const pin of [...rows.slice(1).map(x=>({id:x.id,variant:x.offers[0].variant})),{id:base.id,variant:'10K 20pcs'}]){
   const q=K.quoteEquipment({need:{R10:1},rows,preferredOffers:{R10:pin}})
   assert.equal(q.totalCents,100);assert.equal(q.lines[0].choice.id,base.id)
   assert.equal(q.lines[0].preferredUnavailable,true);assert.equal(q.lines[0].preferredApplied,false)
 }
})
test('explicit pin can select an eligible candidate below default beam shortlist',()=>{
 const rows=Array.from({length:16},(_,i)=>seen(String(99000060+i),'Resistor axial 10K','10K 10pcs',10,100+i))
 const q=K.quoteEquipment({need:{R10:1},rows,preferredOffers:{R10:{id:rows[15].id,variant:'10K 10pcs'}}})
 assert.equal(q.lines[0].choice.id,rows[15].id);assert.equal(q.lines[0].preferredApplied,true)
})
test('two part pins cannot consume the same exact listing variant twice',()=>{
 const rows=[seen('99000080','Resistor 10K','Resistor 10K 10pcs',10,100),seen('99000081','Resistor 10K','Resistor 10K 10pcs',10,150)]
 const pin={id:rows[0].id,variant:rows[0].offers[0].variant}
 const q=K.quoteEquipment({need:{X1:1,X2:1},terms:{X1:'Resistor 10K',X2:'Resistor 10K'},rows,preferredOffers:{X1:pin,X2:pin}})
 assert.equal(q.totalCents,250);assert.notEqual(q.lines[0].choice.id,q.lines[1].choice.id)
 assert.equal(q.lines.filter(l=>l.preferredApplied).length,1);assert.equal(q.lines.filter(l=>l.preferredUnavailable).length,1)
})
test('per-part spend cap filters primary and reserve but preserves over-cap offers for review',()=>{
 const rows=[seen('99000100','Resistor axial 10K','10K 10pcs',10,100),seen('99000101','Resistor axial 10K','10K 20pcs',20,160),seen('99000102','Capacitor cerâmico 100NF','100NF 10pcs',10,90)]
 const common={need:{R10:1,C100:1},rows,budgetCents:400}
 let q=K.quoteEquipment({...common,partBudgets:{R10:120}})
 assert.equal(q.totalCents,190);assert.equal(q.lines[0].partBudgetCents,120);assert.equal(q.lines[0].backup,null)
 const over=q.lines[0].alternatives.find(x=>x.id==='99000101');assert.equal(over.overPartBudget,true);assert.equal(over.eligible,false)
 q=K.quoteEquipment({...common,partBudgets:{R10:120},preferredOffers:{R10:{id:'99000101',variant:'10K 20pcs'}}})
 assert.equal(q.lines[0].choice.id,'99000100');assert.equal(q.lines[0].preferredUnavailable,true)
 q=K.quoteEquipment({...common,partBudgets:{R10:0}})
 assert.equal(q.pricedTypes,1);assert.equal(q.lines[0].choice,null);assert.equal(q.lines[0].budgetExcluded,true);assert.equal(q.lines[0].partBudgetCents,0)
 assert.equal(q.subtotalCents,90)
 q=K.quoteEquipment({...common,partBudgets:{R10:null}})
 assert.equal(q.totalCents,190);assert.equal(q.lines[0].partBudgetCents,null);assert.equal(q.lines[0].backup.id,'99000101')
})
test('part cap compares purchase outlay for all required packs, not advertised unit price',()=>{
 const row=seen('99000103','Resistor axial 10K','10K 10pcs',10,100)
 const q=K.quoteEquipment({need:{R10:15},rows:[row],partBudgets:{R10:100}})
 assert.equal(q.totalCents,null);assert.equal(q.lines[0].budgetExcluded,true)
 assert.equal(q.lines[0].alternatives[0].packs,2);assert.equal(q.lines[0].alternatives[0].overPartBudget,true)
})

test('collector v3 storefront-only and legacy observed offers cannot inflate the kit subtotal',()=>{
 const base=seen('99000123','10pcs Resistor 10k axial','10K 10pcs',10,120,['10K 10pcs'])
 const display={...base,collectorRevision:3,offers:[{...base.offers[0],priceEvidence:'display',packPriceCents:null,quantitySource:'selected-label'}]}
 const legacy={...base,collectorRevision:2}
 for(const row of [display,legacy]){
  const q=K.quoteEquipment({need:{R10:3},rows:[row]})
  assert.equal(q.totalCents,null)
  assert.equal(q.lines[0].choice,null)
  assert.equal(q.lines[0].leads[0].id,row.id)
 }
})
test('collector v3 uses only proven variant pack and compares exact package cost within budget',()=>{
 const base=seen('99000124','10pcs Resistor 10k axial','10K 10pcs',10,199,['10K 10pcs'])
 const row={...base,collectorRevision:3,offers:[{...base.offers[0],priceEvidence:'variant',packPriceCents:199,quantitySource:'selected-label',unitPriceCents:19.9}]}
 const q=K.quoteEquipment({need:{R10:12},rows:[row],budgetCents:398})
 assert.equal(q.totalCents,398)
 assert.equal(q.lines[0].choice.packs,2)
 assert.equal(q.lines[0].choice.quantity,10)
 const unknown={...row,offers:[{...row.offers[0],quantity:null,quantitySource:null}]}
 assert.equal(K.quoteEquipment({need:{R10:3},rows:[unknown]}).totalCents,null)
})

test('v3 fixed listing with actual explicit package count is quoteable without a piece count in title',()=>{
 const row={id:'99000125',status:'read',collectorRevision:3,title:'Resistor 10k axial',name:'Resistor 10k axial',options:[],offers:[{variant:'Resistor 10k axial',variantEvidence:'fixed',targetEvidence:{status:'fixed_listing'},source:'vitrine AliExpress',currency:'BRL',quantity:5,quantitySource:'explicit-product-pack',priceCents:180,packPriceCents:180,priceEvidence:'variant'}]}
 const q=K.quoteEquipment({need:{R10:2},rows:[row]})
 assert.equal(q.totalCents,180)
 assert.equal(q.lines[0].choice.quantityEvidence,'explicit-product-pack')
})

test('targeted single-pack estimates preserve price evidence and require review',()=>{
 const date='2026-07-01T00:00:00Z'
 function candidate(title,variant){
  const targetEvidence={status:'matched',signature:'resistor|10000',selectedVariant:variant}
  return {id:'13579246',name:title,title,status:'read',date,collectorRevision:3,targetEvidence,extractionEvidence:{skuGroups:1},options:[variant],
   offers:[{variant,variantEvidence:'selected',source:'vitrine AliExpress',priceCents:800,currency:'BRL',country:'BR',countryVerified:true,
    totalCents:900,priceEvidence:'variant',date,targetEvidence}]}
 }
 const row=candidate('100 peças resistor 10k 1/4W axial','10K')
 const quote=(r,code='R10',n=1,extra={})=>K.quoteEquipment({need:{[code]:n},rows:[r],country:'BR',deliveryEvidence:{country:'BR',since:date},...extra})
 const q=quote(row)
 assert.equal(q.packReviewTypes,1)
 assert.equal(q.lines[0].choice.quantityEvidence,'listing-title')
 assert.equal(q.subtotalCents,800)
 assert.equal(q.verifiedDeliveredTotalCents,null)
 assert.equal(q.lines[0].choice.totalCents,null)
 assert.equal(quote(row,'R10',2).totalCents,null)
 assert.equal(quote(row,'R10',1,{lots:[{id:row.id,variant:'10K',priceCents:950,parts:{R10:50},maxPacks:1}]}).subtotalCents,950)
 for(const bad of [{...row,imported:true},{...row,name:'50pcs resistor 10k'},{...row,options:['10pcs','100pcs']},candidate('10-100pcs resistor 10k','10K'),
  ...[{priceEvidence:'display'},{currency:'USD'},{variant:'100K'},{quantityConflict:true},{priceBasis:'unit'},{packQuantityTexts:['10 units']}].map(x=>({...row,offers:[{...row.offers[0],...x}]}))]){
  assert.equal(quote(bad).pricedTypes,0)
 }
 const pcb=candidate('Placa de prototipagem universal PCB 2.54mm','7X9cm')
 assert.equal(quote(pcb,'PCB').lines[0].choice.quantityEvidence,'selected-minimum')
 assert.equal(quote(candidate('Resistor axial 10k','10K')).lines[0].diagnostics.semQuantidade,1)
 assert.equal(quote(candidate('Pasta de solda eletrônica','10g'),'SOLDER').lines[0].leads.length,0)
 assert.equal(quote(candidate('22 AWG servo extension wire','22AWG 1m'),'WIRE').lines[0].leads.length,0)
})

test('solder wire accepts a typed single spool and rejects mixtures',()=>{
 const S=require('./sourcing.js'),title='Rosin core solder wire'
 assert.ok(S.selectedMinimum('SOLDER','10g / 1pc-0.8mm',title))
 for(const variant of ['5g / 1pc-0.8mm','10g / 2pcs-0.8mm','10g / 1pc-0.8mm 20g'])assert.equal(S.selectedMinimum('SOLDER',variant,title),false)
})

test('contradictory delivered total never creates a verified bargain',()=>{
 const lot={id:'12345678',name:'Resistor',variant:'10k',parts:{R10:1},packSize:1,maxPacks:1,priceCents:1000,shippingCents:300,taxCents:200,deliveredCents:1100,country:'BR',countryVerified:true}
 const r=K.composition(lot,{R10:1})
 assert.equal(r.deliveryConflict,true)
 assert.equal(r.deliveryKnown,false)
 assert.equal(r.merchandiseCents,1000)
 assert.equal(r.costCents,1500)
 const common={need:{R10:1},country:'BR',lots:[lot],deliveryEvidence:{manualLots:[lot]}}
 const q=K.quoteEquipment({...common,budgetCents:1200})
 assert.equal(q.pricedTypes,0)
 assert.equal(q.totalCents,null)
 assert.equal(q.verifiedDeliveredTotalCents,null)
 assert.equal(q.portfolio.minimumCompleteCents,1500)
 const pending=K.quoteEquipment({...common,budgetCents:1500})
 assert.equal(pending.lines[0].choice.deliveryConflict,true)
 assert.equal(pending.lines[0].choice.deliveredCents,null)
 assert.equal(pending.deliveryPending,true)
 assert.equal(pending.verifiedDeliveredTotalCents,null)
 assert.equal(pending.totalCents,1500)
 const fixed={...lot,deliveredCents:1500}
 assert.equal(K.quoteEquipment({...common,lots:[fixed],deliveryEvidence:{manualLots:[fixed]},budgetCents:1500}).verifiedDeliveredTotalCents,1500)
})

test('manual landed-floor checks preserve explicit zero fees, pending unknowns and confirmed discounts',()=>{
 const base={parts:{R10:1},priceCents:1000,shippingCents:300,taxCents:200,discountCents:100,discountApplied:true,shippingDiscountCents:50,shippingDiscountApplied:true}
 const valid={...base,deliveredCents:1350}
 assert.equal(K.composition(valid).costCents,1350)
 assert.equal(K.composition(valid).deliveryKnown,true)
 assert.equal(K.composition({...valid,deliveredCents:1400}).costCents,1400,'additional explicit charges remain possible')
 assert.equal(K.composition({...valid,deliveredCents:1349}).deliveryConflict,true)
 assert.equal(K.composition({...valid,discountApplied:false}).deliveryConflict,true)
 assert.equal(K.composition({...valid,taxCents:null,deliveredCents:null}).deliveryKnown,false)
 assert.equal(K.composition({...valid,taxCents:null,deliveredCents:1149}).deliveryConflict,true)
 assert.equal(K.composition({...valid,shippingCents:null}).shippingConflict,true)
 assert.equal(K.composition({...valid,discountCents:1001}).costCents,null)
 assert.equal(K.composition({parts:{R10:1},priceCents:1000,shippingCents:0,taxCents:0,deliveredCents:1000}).deliveryKnown,true)
 const lot={...valid,id:'12345678',name:'Resistor',variant:'10k',packSize:1,maxPacks:1,country:'BR',countryVerified:true}
 const q=K.quoteEquipment({need:{R10:1},lots:[lot],country:'BR'})
 assert.equal(q.totalCents,900,'a stale shipping discount does not block the merchandise estimate')
 assert.equal(q.deliveryPending,true)
 assert.equal(q.verifiedDeliveredTotalCents,null)
})

test('applied discounts require explicit cents and oversized or malformed charges never verify delivery',()=>{
 const base={parts:{R10:1},priceCents:1000,shippingCents:0,taxCents:0,deliveredCents:1000}
 for(const discountCents of [undefined,null,-1,0.5,1001]){
  const r=K.composition({...base,discountApplied:true,discountCents})
  assert.equal(r.priceConflict,true)
  assert.equal(r.costCents,null)
  assert.equal(r.deliveryKnown,false)
 }
 for(const extra of [{shippingDiscountApplied:true},{shippingCents:-1},{taxCents:-1},{deliveredCents:-1},{priceCents:1e12,shippingCents:1,taxCents:0,deliveredCents:null}]){
  const r=K.composition({...base,...extra})
  assert.equal(r.costCents,null)
  assert.equal(r.deliveryKnown,false)
 }
 const r=K.composition({...base,discountApplied:true,discountCents:0,shippingDiscountApplied:true,shippingDiscountCents:0})
 assert.equal(r.costCents,1000)
 assert.equal(r.deliveryKnown,true)
})

test('extended 22 kΩ needs a selected value and consistent pack evidence even for a provisional subtotal',()=>{
 const code='EXT_R_22EP3',variant='22K',date='2026-01-02T00:00:00Z'
 const title='20 peças resistor de filme de metal 1W 10K 22K 47K'
 const targetEvidence={status:'matched',signature:'resistor|22000||||false||||true',selectedVariant:variant}
 const offer={variant,variantEvidence:'selected',source:'vitrine AliExpress',currency:'BRL',priceEvidence:'variant',
  priceCents:415,quantity:null,quantitySource:null,packPriceCents:null,date,targetEvidence}
 const row={id:'23579135',name:title,title,status:'read',date,collectorRevision:3,targetEvidence,
  extractionEvidence:{skuGroups:1},options:['10K','22K','47K'],offers:[offer]}
 const quote=(extra={},count=1)=>K.quoteEquipment({need:{[code]:count},country:'BR',rows:[{...row,...extra}]})
 const q=quote()
 assert.equal(q.pricedTypes,1)
 assert.equal(q.subtotalCents,415)
 assert.equal(q.lines[0].choice.requiresPackReview,true)
 assert.equal(q.lines[0].choice.quantityEvidence,'listing-title')
 assert.equal(q.lines[0].choice.packPriceCents,null)
 assert.equal(q.verifiedDeliveredTotalCents,null)
 assert.equal(quote({},2).pricedTypes,0)
 for(const extra of [{name:'100 peças resistor 22K'},{title:'20 peças resistor 2K2'},{options:['22K','100pcs']},
  {extractionEvidence:{skuGroups:2}},{imported:true},{targetEvidence:{...targetEvidence,selectedVariant:'10K'}},
  ...[{variant:'220K'},{priceEvidence:'display'},{quantityConflict:true},{currency:'USD'}].map(x=>({offers:[{...offer,...x}]}))]){
  assert.equal(quote(extra).pricedTypes,0)
 }
})

test('cart simulation counts freight, taxes, extras and discounts once, without resolving missing charges',()=>{
 const rows=[offer('12345678','Resistor 10k 2pcs',2,400,{country:'BR',countryVerified:true,source:'vitrine AliExpress',shippingCents:200,taxCents:100})]
 const quote=since=>K.quoteEquipment({need:{R10:1},rows,country:'BR',deliveryEvidence:{country:'BR',since}})
 const q=quote('2026-12-30T00:00:00Z')
 assert.equal(q.totalCents,700)
 assert.deepEqual(q.delivery,{shippingCents:200,taxCents:100,shippingLines:1,taxLines:1,lines:1})
 assert.equal(K.simulateOrder(q,{extra:20,discount:30}),690)
 assert.equal(K.simulateOrder(q,{shipping:0,tax:0,extra:1}),401)
 assert.equal(K.simulateOrder(q,{shipping:0,tax:0,discount:401}),null)
 assert.equal(K.simulateOrder(q,{shipping:-1}),null)
 assert.equal(q.verifiedDeliveredTotalCents,null)
 const old=quote('2027-01-01T00:00:00Z')
 assert.equal(K.simulateOrder(old),null)
 assert.equal(K.simulateOrder(old,{shipping:0}),null)
 assert.equal(K.simulateOrder(old,{shipping:0,tax:99}),499)
 assert.equal(K.simulateOrder({...q,pricedTypes:0},{shipping:0,tax:0}),null)
})
