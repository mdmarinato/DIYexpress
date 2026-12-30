'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const O=require('./optimizer.js'),B=require('./bom.js'),C=require('./circuit.js')
test('PCB assembly transforms only built-in board and jumpers',()=>{
 const old=O.needFor(['Loaded RC ladder'])
 assert.equal(old.BOARD,1);assert.equal(old.JUMP,1)
 const pcb=O.needFor(['Loaded RC ladder'],'serial',{}, {},'pcb')
 const {BOARD,JUMP,...parts}=old
 assert.deepEqual(pcb,{...parts,PCB:1,WIRE:1,SOLDER:1})
 const custom={one:{BOARD:2,JUMP:4,R10:1}}
 assert.deepEqual(O.needFor(['one'],'serial',{},custom,'pcb'),custom.one)
 assert.throws(()=>O.needFor(['Loaded RC ladder'],'serial',{}, {},'wrong'))
 assert.deepEqual(O.needFor(['Loaded RC ladder']),old)
})
test('PCB optimizer cannot claim breadboard stock fulfills soldered assembly',()=>{
 const selected=['Loaded RC ladder'],stock=O.needFor(selected)
 const missing=O.solve({selected,stock,assembly:'pcb',lots:[],budgetCents:1000})
 assert.deepEqual(missing.missing,{PCB:1,WIRE:1,SOLDER:1})
 assert.equal(missing.best,null)
 const lots=[{id:'a',parts:{PCB:1,WIRE:1,SOLDER:1},priceCents:300,deliveredCents:300}]
 const ok=O.solve({selected,stock,assembly:'pcb',lots,budgetCents:1000})
 assert.ok(ok.best);assert.equal(ok.best.assembly,'pcb')
 const cuts=O.proposeCuts(ok.best,{selected,budgetCents:10,verifiedTotalCents:300})
 assert.ok(cuts.lostProjects.includes(selected[0]))
})
test('PCB accessories roundtrip locally, remain excluded from Circuit2DSP native stock CSV',()=>{
 const parts={PCB:1,WIRE:2,SOLDER:1}
 const all=B.exportReport(parts,{includeExtras:true})
 assert.deepEqual(B.importCSV(all.csv).parts,parts)
 assert.deepEqual(C.parse(all.csv,{format:'csv'}).parts,parts)
 assert.deepEqual(B.exportReport(parts).omitted,parts)
})
test('each built-in part and project has compatibility metadata, not hardware claims',()=>{
 assert.ok(O.assemblyModes.includes('pcb'))
 for(const [name,bom] of Object.entries(O.projects)){
  const x=O.compatibilityFor(name,'pcb')
  for(const k of ['source','signal','power','load','external','cautions'])assert.ok(x[k],name+' '+k)
  assert.match(x.caveat,/not.*(verified|guarantee)/i)
  for(const {code,quantity,spec} of x.parts){
   assert.ok(quantity>0); assert.ok(spec)
   for(const k of ['nominal','package','tolerance','power','voltage','polarity','notes'])assert.ok(spec[k],code+' '+k)
  }
 }
 assert.match(O.projectSpecs['RL low-pass'].load,/147 Ω/)
 assert.match(O.partSpecs.PCB.package,/2.54 mm/)
})
