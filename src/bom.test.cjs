'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const B=require('./bom.js')
test('imports Circuit2DSP example and merges equivalent nominal values',()=>{
 const a=B.importCSV('\uFEFFtype,value,qty\r\nR,10k,1\r\nC,0.1uF,1\r\nC,100nF,2\r\nR,10000,3\r\n')
 assert.deepEqual(a.parts,{R10:4,C100:3})
 assert.equal(a.unmapped.length,0)
})
test('accepts headerless space and semicolon lists, with honest nominal review notes',()=>{
 const a=B.importCSV('VR 100k 2\nIC CD40106BE 1\nD 1N4148 3\nC 1uF 2\nC 10uF 1')
 assert.deepEqual(a.parts,{P:2,OSC:1,D:3,C1:2,E10:1})
 assert.ok(a.reviewRequired.some(x=>x.code==='C1'&&x.note.includes('polar')))
 assert.deepEqual(B.importCSV('type;value;qty\nR;100k;2').parts,{R100:2})
})
test('unsupported package/value cannot silently become matching inventory; unresolved rows remain visible',()=>{
 const a=B.importCSV('type,value,qty\nIC,CD40106BM,1\nR,10M,2\nR,1.2k,4\nC,100uF,2\nVR,10k,1\nIC,4017,1')
 assert.deepEqual(a.parts,{})
 assert.equal(a.unmapped.length,6)
})
test('rejects invalid quantities, too-long, broken quoting, malformed rows without partially importing',()=>{
 for(const input of ['R,10k,0','R,10k,-2','R,10k,1.5','R,10k,1000000','R,10k','R,"10k,2','R,10k,2,3'])assert.throws(()=>B.importCSV(input),/linha|CSV|quantidade/i)
})
test('default export includes supported Circuit2DSP rows only, explicitly reports omitted physical accessories',()=>{
 const x=B.exportReport({R10:3,C100:1,C1:2,OSC:1,BOARD:2,CELL:3})
 assert.match(x.csv,/type,value,qty/)
 assert.deepEqual(B.importCSV(x.csv).parts,{R10:3,C100:1,C1:2,OSC:1})
 assert.deepEqual(x.omitted,{BOARD:2,CELL:3})
 assert.equal(B.exportCSV({R10:1}),'type,value,qty\r\nR,10k,1\r\n')
})
test('explicit complete DIYexpress exchange includes physical accessories and normalizes legacy aliases',()=>{
 const x=B.exportReport({BB:1,BAT:2,J:3,P:2},{includeExtras:true})
 assert.deepEqual(B.importCSV(x.csv).parts,{BOARD:1,JUMP:1,HOLDER:2,CELL:6,J:3,P:2})
 assert.deepEqual(x.omitted,{})
})
test('new passive catalog nominal values and inductor units are conservative',()=>{
 const x=B.importCSV('R,15k,1\nR,22000,1\nC,0.047uF,1\nL,10mH,1\nL,0.01H,1\nL,10M,1\nL,10uH,1')
 assert.deepEqual(x.parts,{EXT_R_15EP3:1,EXT_R_22EP3:1,EXT_C_47EN9:1,EXT_L_1EN2:2})
 assert.equal(x.unmapped.length,2)
})
