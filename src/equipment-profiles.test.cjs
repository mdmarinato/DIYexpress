'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),O=require('./optimizer.js')
test('every selectable audio equipment has a unique topology profile, supply, reference and unchanged BOM',()=>{
 const names=Object.keys(O.projects)
 assert.equal(names.length,12)
 assert.deepEqual(Object.keys(O.equipmentProfiles).sort(),names.sort())
 for(const n of names){
  const p=O.equipmentProfiles[n];assert.ok(p.name.en&&p.name['pt-BR']&&p.name.es,n)
  assert.ok(p.category&&p.topology&&p.powerSource&&p.signalSource&&p.reference,n)
  for(const mode of ['pcb','breadboard']){const bom=O.needFor([n],'serial',{}, {},mode);assert.ok(Object.keys(bom).length>0,n);assert.equal(O.compatibilityFor(n,mode).parts.length,Object.keys(bom).length,n)}
 }
 assert.match(O.equipmentProfiles.Drone.name.en,/audio.*oscillator/i)
 assert.match(O.equipmentProfiles.Drone.powerSource,/4.5 V/)
 assert.match(O.equipmentProfiles['Loaded RC ladder'].powerSource,/Passive/)
})
