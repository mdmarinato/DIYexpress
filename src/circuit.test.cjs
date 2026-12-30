const {test}=require('node:test')
const assert=require('node:assert/strict')
const {parse}=require('./circuit.js')
const codes=r=>Object.keys(r.parts)
const codeFor=(r,label)=>Object.keys(r.labels).find(k=>r.labels[k]===label)
test('CSV documentado soma valores equivalentes e usa componentes conhecidos',()=>{
  const r=parse('type,value,qty\nR,10k,1\nC,0.1uF,1\nC,100nF,2',{name:'Filtro próprio'})
  assert.equal(r.format,'csv')
  assert.deepEqual(r.parts,{R10:1,C100:3})
  assert.deepEqual(r.customProjects,{'Filtro próprio':{R10:1,C100:3}})
  assert.equal(r.requiresReview,true)
  assert.equal(r.completeNominal,true)
})
test('Estoque em texto e CSV de ponto e vírgula: extras e novos valores são estáveis',()=>{
  const a=parse('R 4k7 2\nL 10mH 3\nIC TL074 1\nD 1N4148 2',{filename:'estoque.txt'})
  const b=parse('type;value;qty\nR;4700;2\nL;0.01H;3\nIC;tl074;1\nD;1N4148;2',{filename:'inventory.csv'})
  assert.deepEqual(a.parts,b.parts)
  assert.equal(a.parts.D,2)
  assert.ok(codes(a).every(k=>/^[A-Z][A-Z0-9_-]{0,31}$/.test(k)))
  assert.ok(a.suggestions.some(s=>s.quantity===2 && /4.7 kΩ/.test(s.term)))
  assert.ok(a.suggestions.some(s=>/10 mH/.test(s.term)))
  assert.ok(a.suggestions.some(s=>/TL074/.test(s.term)))
})
test('Não adivinha M ambíguo em CSV nem modelo genérico; não cria projeto parcial',()=>{
  const r=parse('R,10M,1\nD,DSI,1\nIC,,1\nR,10k,1',{format:'csv',name:'Parcial'})
  assert.deepEqual(r.parts,{R10:1})
  assert.equal(r.unresolved.length,3)
  assert.equal(r.completeNominal,false)
  assert.deepEqual(r.customProjects,{})
})
test('Netlist real Circuit2DSP v0.10.1 examples/loaded_rc.cir',()=>{
  const r=parse('.netlist\nR1 in stage 10k\nR2 stage out 15k\nC1 stage 0 100n\nC2 out 0 47n\nRLOAD out 0 22k\n.end\n',{filename:'loaded_rc.cir'})
  assert.equal(r.format,'spice')
  assert.equal(r.name,'loaded_rc')
  assert.equal(r.rows.length,5)
  assert.equal(r.parts.R10,1)
  assert.equal(r.parts.C100,1)
  assert.equal(codes(r).length,5)
  assert.deepEqual(r.unresolved,[])
  assert.equal(r.completeNominal,true)
})
test('Netlist real bridge_rc.cir usa valores RKM e 10n; normaliza mega/milli corretamente',()=>{
  const r=parse('.netlist\nR1 in a 4k7\nR2 a 0 10k\nR3 in out 2k2\nR4 out 0 6k8\nC1 a out 47nF\nC2 out 0 10n\n.end',{filename:'bridge_rc.cir'})
  assert.equal(r.rows.length,6)
  assert.equal(r.parts.R10,1)
  assert.equal(r.parts.C10,1)
  const m=parse('R1 in out 1M\nR2 out 0 1meg\nR3 in 0 1MΩ\nR4 in mid 1e3\nC1 mid 0 1E-8\n.end',{format:'spice'})
  assert.equal(m.parts.C10,1)
  assert.equal(codes(m).length,4)
  assert.ok(Object.values(m.parts).includes(2))
  assert.ok(Object.values(m.labels).some(x=>/1 MΩ/.test(x)))
  assert.ok(Object.values(m.labels).some(x=>/1 mΩ/.test(x)))
})
test('Markdown mantém linha original e só aceita um bloco de netlist fechado',()=>{
  const r=parse('# teste\nTexto\n~~~spice\nR1 in out 10k\nC1 out 0 100n\n.end\n~~~',{filename:'filtro.md'})
  assert.deepEqual(r.parts,{R10:1,C100:1})
  assert.equal(r.rows[0].line,4)
  assert.throws(()=>parse('~~~spice\nR1 in out 10k',{filename:'a.md'}),/feche/i)
  assert.throws(()=>parse('~~~spice\nR1 in out 10k\n~~~\n~~~netlist\nC1 out 0 100n\n~~~',{filename:'a.md'}),/um bloco/i)
})
test('Recusa dependência, variante, subcircuito, múltiplos decks, duplicidade; não lê arquivo externo',()=>{
  for(const directive of ['.include segredos.txt','.lib modelos.lib','.if V=1','.subckt X a b','.param R=10k','.end\nR2 out 0 10k']){
    const body='R1 in out 10k\n'+directive+'\n'
    assert.throws(()=>parse(body,{format:'spice'}))
  }
  assert.throws(()=>parse('R1 in out 10k\nr1 out 0 10k',{format:'spice'}),/duplicado/i)
})
test('Deck de teste não confunde alimentação e modelo virtual com peças físicas',()=>{
  const r=parse('Original 1 V Schmitt relaxation fixture (not a hardware recreation)\nVDD supply 0 1\nRP supply square 100\nRT square ramp 10k\nCT ramp 0 100n ic=0.4\nS1 square 0 ramp 0 SCH OFF\n.model SCH SW (RON=1m ROFF=1e12 VT=0.5 VH=0.1)\n.tran 0.25u 10m 0 0.25u uic\n.end\n',{filename:'schmitt-oscillator.cir'})
  assert.equal(r.parts.R10,1)
  assert.equal(r.parts.C100,1)
  assert.ok(r.unresolved.some(x=>x.id==='VDD'))
  assert.ok(r.unresolved.some(x=>x.id==='S1'))
  assert.equal(r.completeNominal,false)
})
test('JSON reconhecido do Circuit2DSP: version 1 e campos oficiais, envelope graph',()=>{
  const g={version:1,nodes:['0','in','out'],components:[
    {id:'r1',kind:'r',pins:[{role:'1',node:'in'},{role:'2',node:'out'}],value:10000,literal:'10k',origin:{kind:'text',line:2}},
    {id:'c1',kind:'c',pins:[{role:'1',node:'out'},{role:'2',node:'0'}],value:1e-7,literal:'100n',origin:{kind:'text',line:3}},
    {id:'d1',kind:'d',pins:[{role:'anode',node:'out'},{role:'cathode',node:'0'}],value:null,literal:'1n4148',origin:{kind:'text',line:4}}]}
  const raw=JSON.stringify(g),env=JSON.stringify({graph:g,netlist:'R1 in out 10k'})
  for(const input of [raw,env]){
    const r=parse(input,{filename:'recognized.json'})
    assert.equal(r.format,'graph')
    assert.deepEqual(r.parts,{R10:1,C100:1,D:1})
    assert.equal(r.rows[0].line,2)
  }
  g.components[0].value=100000
  const bad=parse(JSON.stringify(g),{filename:'recognized.json'})
  assert.equal(bad.unresolved.length,1)
  assert.equal(bad.parts.R10,undefined)
})
test('JSON de inspeção provisória, XML e dados inesperados são bloqueados',()=>{
  assert.throws(()=>parse(JSON.stringify({mode:'image',components:[]}),{filename:'inspection.json'}),/grafo reconhecido/i)
  assert.throws(()=>parse('<export><components/></export>',{filename:'ki.xml'}),/XML/i)
  assert.throws(()=>parse('x'.repeat(500001),{}),/grande/i)
  assert.throws(()=>parse('type,value,qty\nR,10k,1000000',{format:'csv'}),/quantidade/i)
  assert.throws(()=>parse('type,value,qty\nR,10k,999999\nR,10k,2',{format:'csv'}),/acumulada/i)
})
test('Nominais exigem revisão e dígitos de marcação não equivalem automaticamente à capacitância',()=>{
  const a=parse('C,104,1\nVR,100k,1\nIC,CD40106BE,1',{format:'csv'})
  assert.equal(a.parts.C100,undefined)
  assert.equal(a.parts.P,1)
  assert.equal(a.parts.OSC,1)
  assert.ok(a.rows.every(x=>x.note||x.reason))
  assert.ok(a.warnings.length)
})
test('Browser global UMD sem Node, sem rede e sem eval',()=>{
  const fs=require('node:fs'),vm=require('node:vm')
  const sandbox={};vm.createContext(sandbox)
  vm.runInContext(fs.readFileSync(require.resolve('./circuit.js'),'utf8'),sandbox)
  const r=sandbox.PatchCircuit.parse('R,10k,1',{format:'csv'})
  assert.equal(r.parts.R10,1)
})
test('Não conta o título convencional de fixture como dispositivo O',()=>{
  const r=parse('Original 1 V Schmitt relaxation fixture (not a hardware recreation)\nVDD supply 0 1\nRP supply square 100\n.end',{filename:'schmitt-oscillator.cir'})
  assert.equal(r.rows.length,2)
  assert.equal(r.unresolved.length,1)
  assert.equal(r.unresolved[0].id,'VDD')
})
test('M maiúsculo com unidade Ohm é mega; B100K linear explícito continua compatível',()=>{
  const r=parse('R,1MOhm,1\nR,1meg,1\nVR,B100K,1',{format:'csv'})
  assert.equal(r.parts.P,1)
  assert.ok(r.suggestions.some(s=>s.quantity===2&&s.term.includes('1 MΩ')))
  assert.equal(r.unresolved.length,0)
})
test('Grafo sem valor numérico ou com pinos incompletos não confirma nominal',()=>{
  const g={version:1,nodes:['0','in','out'],components:[
    {id:'r1',kind:'r',pins:[{role:'1',node:'in'},{role:'2',node:'out'}],literal:'10k'},
    {id:'c1',kind:'c',pins:[{role:'1',node:'out'}],literal:'100n',value:1e-7}]}
  const r=parse(JSON.stringify(g),{format:'graph'})
  assert.deepEqual(r.parts,{})
  assert.equal(r.completeNominal,false)
  assert.equal(r.unresolved.length,2)
})
test('Exporta CSV de lista nominal normalizado sem inventar modelos não suportados',()=>{
  const api=require('./circuit.js')
  const r=api.parse('R1 in out 1M\nR2 out 0 1MΩ\nC1 out 0 100n\nD1 out 0 DSI\nQ1 supply out 0 2N3904\n.end',{format:'spice'})
  const exported=api.exportReport(r)
  assert.match(exported.csv,/type,value,qty/)
  assert.match(exported.csv,/R,1m,1/)
  assert.match(exported.csv,/R,1meg,1/)
  assert.match(exported.csv,/C,100n,1/)
  assert.equal(exported.omitted.length,2)
  assert.equal(exported.requiresReview,true)
  const roundtrip=api.parse(exported.csv,{format:'csv'})
  assert.equal(roundtrip.parts.C100,1)
  assert.equal(Object.keys(roundtrip.parts).length,3)
})
