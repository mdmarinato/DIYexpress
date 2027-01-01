'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {parseTarget,matchesTarget,relevantTitle}=require('./sku-target.cjs')
test('target matches exact nominal and never substring numbers',()=>{
 const r=parseTarget('resistor 10 kΩ through hole')
 assert(matchesTarget(r,'10K'));assert(!matchesTarget(r,'100K'));assert(!matchesTarget(r,'10K-100K'))
 const c=parseTarget('capacitor 47nF');assert(matchesTarget(c,'47 nF'));assert(!matchesTarget(c,'470nF'));assert(!matchesTarget(c,'47pF'))
})
test('electronic jumpers exclude clothing titles',()=>{
 const t=parseTarget('Dupont jumper wires male female 2.54mm electronics')
 assert(relevantTitle(t,'40 peças fios jumper Dupont macho fêmea'))
 assert(!relevantTitle(t,'Conjunto feminino suéter calça de lã'))
})
test('jumper gender and perfboard dimensions are matched exactly',()=>{
 const jumper=parseTarget('Dupont male male jumper wires breadboard electronics')
 assert(matchesTarget(jumper,'M-M 40pcs'));assert(!matchesTarget(jumper,'M-F 40pcs'))
 const board=parseTarget('universal PCB isolated pad perfboard 70x90mm 2.54mm through hole')
 assert(matchesTarget(board,'90x70 mm'));assert(!matchesTarget(board,'70x100mm'))
})
test('discovery favors exact nominal and requested axial package over high-volume incompatible parts',()=>{
 const {discoveryScore}=require('./sku-target.cjs'),t=parseTarget('10k ohm metal film resistor axial 1/4W 1 percent')
 const huge={quality:{source:'AliExpress visible listing',rating:5,soldCount:1000000},title:'100k ohm SMD 1206 resistor'}
 const good={title:'10 kΩ 1/4W axial metal film resistor'}
 assert(discoveryScore(t,good)>discoveryScore(t,huge));assert(!relevantTitle(t,huge.title))
})
test('PCB, hookup wire, solder, inductor, B100K and AAA family filters are sensible',()=>{
 const rows=[['universal PCB isolated pad perfboard 70x90mm','PCB universal placa perfurada ilhas isoladas'],['22 AWG hookup wire electronics','fio rígido isolado 22 AWG'],['electronics rosin flux core solder wire','fio de solda estanho fluxo'],['inductor 100uH axial','indutor 100uH axial'],['B100K potentiometer linear','potenciômetro B100K'],['3 AAA battery holder','suporte 3 pilhas AAA'],['AAA alkaline batteries','pilha AAA alcalina']]
 for(const [q,title] of rows){const t=parseTarget(q);assert(t.family,q);assert(relevantTitle(t,title),title)}
})
test('Portuguese dimensions and explicit electronic feminine connectors are not treated as attire',()=>{
 const jack=parseTarget('6.35mm mono TS female panel jack solder terminal')
 assert(relevantTitle(jack,'Conector feminino de jack TS mono 6,35 mm para painel'))
 assert(!relevantTitle(jack,'Suéter feminino roupa de inverno'))
 const board=parseTarget('universal PCB isolated pad perfboard 70x90mm 2.54mm through hole')
 assert(matchesTarget(board,'7 X 9 cm'))
 const {discoveryScore}=require('./sku-target.cjs'),cap=parseTarget('100nF 104 nonpolar capacitor through hole 50V')
 assert(discoveryScore(cap,{title:'10 peças 100nF capacitor filme radial 50V'})>discoveryScore(cap,{title:'5000PCS capacitor 100nF 47nF 50V axial'}))
})
test('wire gauge and solder mass get explicit exact selector signatures',()=>{
 const wire=parseTarget('22 AWG insulated solid core hookup wire electronics 1 meter')
 const solder=parseTarget('electronics rosin flux core solder wire 10g')
 assert(wire.signature);assert(solder.signature)
 assert(matchesTarget(wire,'22AWG 5m'));assert(!matchesTarget(wire,'20AWG 5m'));assert(!matchesTarget(wire,'22AWG or 24AWG'))
 assert(!matchesTarget(wire,'22 corrente elétrica'));assert(!matchesTarget(wire,'22AWG 50cm'))
 assert(matchesTarget(solder,'0.8mm 10g'));assert(!matchesTarget(solder,'0.8mm 100g'));assert(!matchesTarget(solder,'10g / 11g'))
})
test('discovery demotes stereo ambiguity and filters unrelated thermal sensors and optical plates',()=>{
 const {discoveryScore}=require('./sku-target.cjs'),jack=parseTarget('6.35mm mono TS female panel jack solder terminal'),board=parseTarget('universal PCB isolated pad perfboard 70x90mm 2.54mm through hole'),res=parseTarget('15k ohm metal film resistor axial 0.25W 1 percent')
 assert(discoveryScore(jack,{title:'Conector feminino Jack 6.35mm Mono TS para painel solda'})>discoveryScore(jack,{title:'REAN TRS estéreo 6.35mm fêmea jack 3 pólos TS mono painel PCB'}))
 assert(!relevantTitle(board,'Placa plana óptica M4 M6, isolamento de vibração, plataforma experimental'))
 assert(!relevantTitle(res,'Alta precisão resistor de platina PT1000 2B termômetro'))
})
test('page champions prefer reasonable observed pack display price and credible reviews at comparable nominal relevance',()=>{
 const {discoveryScore}=require('./sku-target.cjs'),t=parseTarget('47nF film capacitor axial'),title='47nF capacitor axial filme 10pcs'
 const q={source:'AliExpress visible listing',evidence:{rating:'4.8',reviewCount:'100 reviews'},observedAt:'2026-12-30T10:00:00Z',rating:4.8,reviewCount:100,soldCount:500}
 const cheap={title,priceCents:500,quality:q},expensive={title,priceCents:25000,quality:q}
 assert(discoveryScore(t,cheap)>discoveryScore(t,expensive))
 assert(discoveryScore(t,cheap)>discoveryScore(t,{title,priceCents:500,quality:{...q,rating:2}}))
 assert(discoveryScore(t,cheap)>discoveryScore(t,{title:'470nF capacitor axial filme 10pcs',priceCents:50,quality:{...q,rating:5,reviewCount:10000,soldCount:100000}}))
})
test('explicit SKU alternatives and contradictory dimensions/model/polarity are never exact matches',()=>{
 const examples=[
 ['6.35mm mono TS female panel jack solder terminal','TS mono / TRS stereo female'],
 ['6.35mm mono TS female panel jack solder terminal','TS mono male female'],
 ['6.35mm mono TS female panel jack solder terminal','TS mono female 3.5mm'],
 ['22 AWG insulated solid core hookup wire electronics 1 meter','22AWG or 24'],
 ['22 AWG insulated solid core hookup wire electronics 1 meter','22AWG / 24'],
 ['electronics rosin flux core solder wire 10g','10g / 11'],
 ['10k ohm resistor axial 0.25W','10K / 100'],
 ['CD40106BE DIP14 through hole','CD40106BE CD4017BE'],
 ['B100K potentiometer linear','A100K B100K'],
 ['universal PCB isolated pad perfboard 70x90mm 2.54mm','7x9cm / 8x12cm']
 ]
 for(const [q,label] of examples)assert(!matchesTarget(parseTarget(q),label),label)
 for(const [q,label] of [
 ['6.35mm mono TS female panel jack solder terminal','6.35mm 1/4 mono TS female'],
 ['22 AWG insulated solid core hookup wire electronics 1 meter','22AWG-1m'],
 ['electronics rosin flux core solder wire 10g','0.8mm 10g'],
 ['10k ohm resistor axial 0.25W','10K 1/4W'],
 ['47nF film capacitor','0.047uF/630V 47nF'],
 ['CD40106BE DIP14 through hole','CD40106BE DIP14'],
 ['B100K potentiometer linear','B100K'],
 ['universal PCB isolated pad perfboard 70x90mm 2.54mm','7x9 cm 2.54mm']
 ])assert(matchesTarget(parseTarget(q),label),label)
})

test('SKU snapshot refuses a transparent selected control or its hidden label',async()=>{
 const {inspectSku,selectedSkuEvidence}=require('./sku-target.cjs')
 const doc=global.document,style=global.getComputedStyle
 try{
  const g={}
  const control={
   className:'sku-item--item sku-item--selected',
   getClientRects:()=>[{}],closest:s=>s.includes('data-role="sku-group"')?g:null,
   contains:()=>false,getAttribute:()=>null,querySelectorAll:()=>[],
   innerText:'DIP14',matches:()=>false,checkVisibility:()=>true,
  }
  global.document={body:{},documentElement:{},querySelectorAll:()=>[control]}
  global.getComputedStyle=()=>({visibility:'visible',display:'block'})
  const page={evaluate:async(f,args)=>f(args)}
  assert.equal(selectedSkuEvidence(await inspectSku(page)).label,'DIP14')
  control.checkVisibility=()=>false
  assert.equal(selectedSkuEvidence(await inspectSku(page)),null,'transparent control is not selected evidence')
  control.checkVisibility=()=>true
  control.querySelectorAll=s=>s==='*'?[{innerText:'DIP14',closest:()=>null,getClientRects:()=>[{}],checkVisibility:()=>false}]:[]
  assert.equal(selectedSkuEvidence(await inspectSku(page)),null,'transparent descendant text is not a visible label')
 }finally{global.document=doc;global.getComputedStyle=style}
})

test('single-axis selection cannot claim a match when selected markers conflict or disappear after settling',async()=>{
 const {chooseSku,selectedSkuEvidence}=require('./sku-target.cjs'),target=parseTarget('10k ohm resistor axial')
 const snap=(labels,selected,disabled=[],overflow=false)=>({groups:[labels.map((label,index)=>({index,label,selected:selected.includes(index),disabled:disabled.includes(index)}))],overflow})
 const original=snap(['100K','10K'],[0]),chosen=snap(['100K','10K'],[1])
 function fixture(sequence,refuseBinding=false){
  let n=0,clicks=0
  return {page:{evaluate:async()=>sequence[Math.min(n++,sequence.length-1)],locator:()=>({nth:()=>({isVisible:async()=>true,click:async()=>{clicks++}})}),evaluateHandle:async()=>({asElement:()=>refuseBinding?null:{click:async()=>{clicks++}},dispose:async()=>{}})},clicks:()=>clicks}
 }
 const conflict=snap(['100K','10K'],[0,1],[0])
 assert.equal(selectedSkuEvidence(conflict),null)
 const existing=fixture([snap(['100K','10K'],[0,1])])
 assert.equal((await chooseSku(existing.page,target,async()=>{})).status,'unresolved')
 assert.equal(existing.clicks(),0)
 const changed=fixture([original,snap(['20K','10K'],[0])])
 assert.equal((await chooseSku(changed.page,target,async()=>{})).status,'unresolved')
 assert.equal(changed.clicks(),0)
 const stale=fixture([original,original,chosen,chosen],true)
 assert.equal((await chooseSku(stale.page,target,async()=>{})).status,'unresolved')
 assert.equal(stale.clicks(),0)
 const transient=fixture([original,original,chosen,original])
 assert.equal((await chooseSku(transient.page,target,async()=>{})).status,'unresolved')
 assert.equal(transient.clicks(),1)
 const stable=fixture([original,original,chosen,chosen])
 assert.equal((await chooseSku(stable.page,target,async()=>{})).status,'matched')
 assert.equal(stable.clicks(),1)
})

test('real DOM: form-associated SKU and transient selection remain unresolved',{skip:!process.env.CHROME_PATH},async t=>{
 const browser=await require('playwright-core').chromium.launch({executablePath:process.env.CHROME_PATH,args:process.platform==='linux'?['--no-sandbox']:[]})
 t.after(()=>browser.close());const page=await browser.newPage(),{chooseSku}=require('./sku-target.cjs'),target=parseTarget('10k ohm resistor axial')
 await page.setContent('<form id="other"></form><div data-role="sku-group"><button data-role="sku-option" aria-selected="true">100K</button><button data-role="sku-option" form="other" onclick="window.clicks++">10K</button></div>')
 await page.evaluate(()=>{window.clicks=0})
 assert.notEqual((await chooseSku(page,target,async()=>{})).status,'matched')
 assert.equal(await page.evaluate(()=>window.clicks),0)
 await page.setContent('<div data-role="sku-group"><button id="old" data-role="sku-option" aria-selected="true">100K</button><button id="target" data-role="sku-option" aria-selected="false">10K</button></div><script>const old=document.querySelector("#old"),target=document.querySelector("#target");target.onclick=()=>{window.clicks++;old.setAttribute("aria-selected","false");target.setAttribute("aria-selected","true");setTimeout(()=>{old.setAttribute("aria-selected","true");target.setAttribute("aria-selected","false")},450)}</script>')
 await page.evaluate(()=>{window.clicks=0})
 const result=await chooseSku(page,target,async()=>{})
 assert.equal(result.status,'unresolved')
 assert.equal(await page.evaluate(()=>window.clicks),1)
})

test('R6 resistor notation and ambiguous alternatives stay consistent from discovery to SKU matching',()=>{
 const r=parseTarget('4.7 kΩ axial resistor')
 assert.equal(matchesTarget(r,'4K7 10pcs'),true)
 assert.equal(matchesTarget(r,'47K 10pcs'),false)
 assert.equal(matchesTarget(r,'4K7 or 47K'),false)
 assert.equal(matchesTarget(r,'4K7-47K'),false)
 assert.equal(matchesTarget(parseTarget('100k resistor'),'10/100K'),false)
 assert.equal(matchesTarget(parseTarget('100nF capacitor'),'10/100nF'),false)
 assert.equal(matchesTarget(parseTarget('1M resistor'),'1mΩ'),false)
 assert.equal(matchesTarget(parseTarget('1M resistor'),'1MΩ'),true)
 assert.equal(matchesTarget(parseTarget('1.5 ohm resistor'),'1R5'),true)
})

test('R6 controlled SKU selector requires a unique requested electrical rating and a separate pack axis',{skip:!process.env.CHROME_PATH},async t=>{
 const browser=await require('playwright-core').chromium.launch({executablePath:process.env.CHROME_PATH})
 t.after(()=>browser.close())
 const page=await browser.newPage(),{chooseSku}=require('./sku-target.cjs')
 await page.route('**/*',route=>route.abort())
 const select=async(term,groups)=>{
  await page.setContent(groups.map(labels=>'<div data-role="sku-group">'+labels.map((label,i)=>'<button type="button" data-role="sku-option" aria-selected="'+(i===0)+'">'+label+'</button>').join('')+'</div>').join('')+'<button id="order">Buy now</button>')
  await page.evaluate(()=>{
   window.clicked=[]
   for(const b of document.querySelectorAll('button'))b.onclick=()=>{
    window.clicked.push(b.innerText)
    for(const child of b.parentElement.children)child.setAttribute('aria-selected',String(child===b))
   }
  })
  return chooseSku(page,parseTarget(term),async()=>{},{title:term})
 }
 const resistor='10k ohm film resistor axial 0.25W',capacitor='47nF nonpolar film capacitor 50V'
 const groups=[['100K','10K'],['0.5W','1/4W'],['50pcs','10pcs']]
 const r=await select(resistor,groups)
 assert.equal(r.status,'matched')
 assert.equal(r.selectedVariant,'10K / 1/4W / 10pcs')
 assert.deepEqual(await page.evaluate(()=>window.clicked),['10K','1/4W','10pcs'])
 const c=await select(capacitor,[['16V','50V'],['47nF 10pcs','100nF 10pcs']])
 assert.equal(c.selectedVariant,'50V / 47nF 10pcs')
 for(const ratings of [['1W','0.5W'],['250mW','0.25W'],['0.25W','blue'],['10K 0.25W','100K 0.5W']]){
  assert.equal((await select(resistor,[groups[0],ratings,groups[2]])).status,'multi_axis')
  assert.deepEqual(await page.evaluate(()=>window.clicked),[])
 }
})
