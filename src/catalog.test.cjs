'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const O=require('./optimizer.js'),B=require('./bom.js'),C=require('./circuit.js')
const examples={
 'Loaded RC ladder':'.netlist\nR1 in stage 10k\nR2 stage out 15k\nC1 stage 0 100n\nC2 out 0 47n\nRLOAD out 0 22k\n.end\n',
 'Parallel LC resonator':'.netlist\nR1 in out 1k\nC1 out 0 100n\nL1 out 0 10m\n.end\n',
 'RL low-pass':'.netlist\nR1 in a 47\nL1 a out 10mH\nR2 out 0 100\n.end\n'
}
for(const [name,netlist] of Object.entries(examples))test(name+' exact upstream nominal parts plus documented physical adapters',()=>{
 const source=C.parse(netlist,{format:'spice',name})
 assert.equal(source.unresolved.length,0)
 const expected={BOARD:1,JUMP:1,J:2,...source.parts}
 assert.deepEqual(O.projects[name],expected)
 assert.deepEqual(O.needFor([name]),expected)
 assert.ok(Object.keys(expected).every(code=>O.labels[code]))
 assert.deepEqual(B.importCSV(B.exportCSV(expected,{includeExtras:true})).parts,expected)
})
test('expanded catalog leaves legacy A–E reconfigurable nine circuits unchanged',()=>{
 assert.deepEqual(O.presets['D · Bancada reconfigurável'],['Synth','Drone','8 passos','Drum gate','Clipper','Filtro','Mixer passivo','Tremolo quadrado','Sirene de 2 tons'])
 assert.equal(Object.keys(O.projects).length,12)
})
