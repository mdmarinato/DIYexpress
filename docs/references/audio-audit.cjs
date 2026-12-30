'use strict';
// Conferência independente: análise RC / lógica / divisores (idealizados).
// Não é SPICE, modelo de fabricante ou bancada física.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const base = { BOARD:1, JUMP:1, P:1, J:1 };
const osc = {...base, HOLDER:1, CELL:3, OSC:1, C100:1};
const beat = {...osc, SEQ:1, C100:2, P:2, E10:1, R10:1, R100:1, D:2, C10:1};
const project = {
  Synth:{...osc,P:2,R10:1,C10:1,C1:1,R100:1},
  Drone:{...osc,P:3,R10:2,R100:2,C10:2,C1:1},
  '8 passos':beat,
  'Drum gate':{...beat,P:3,R10:2,R100:2,D:3,C1:1},
  Clipper:{...base,J:2,D:2,C1:1,R10:1},
  Filtro:{...base,J:2,C10:1,R10:1},
  'Mixer passivo':{...base,J:3,R100:2},
  'Tremolo quadrado':{...osc,J:2,P:2,R10:2,R100:2,E10:1,C1:2,D:1},
  'Sirene de 2 tons':{...osc,P:3,R10:2,R100:3,E10:1,C10:2,C1:1,D:2},
};
const p = Object.keys(project);
const agg = (indices, simultaneous=false) => indices.reduce((acc,i) => {
  for (const [k,v] of Object.entries(project[p[i]]))
    acc[k] = simultaneous ? (acc[k]||0)+v : Math.max(acc[k]||0,v);
  return acc;
}, {});
const presets = {
  A:agg([4,5,6]),
  B:agg([0,1,8]),
  C:agg([0,1,2,3,8]),
  D:agg([0,1,2,3,4,5,6,7,8]),
  E:agg([1,3,6],true),
};
const docs = fs.readFileSync(path.join(__dirname,'../projects.txt'),'utf8');
let checks=0;
function test(label, f) {
  f();
  checks++;
  console.log('PASS | '+label);
}
for (const [letter,bom] of Object.entries(presets)) {
  test('BOM '+letter+' concorda com projects.txt',()=>{
    const line=docs.match(new RegExp('^'+letter+'  •[^\n]+\n(BOARD=[^\n]+)','m'))?.[1];
    assert.ok(line,'Faltou lista '+letter);
    const parsed=Object.fromEntries(line.split(' ').map(s=>s.split('=')).map(([k,v])=>[k,Number(v)]));
    assert.deepEqual(parsed,bom);
  });
}
test('E cobre nove remontagens e trio simultâneo, sem dividir componentes',()=>{
  assert.ok(Object.entries(presets.D).every(([k,v])=>presets.E[k]>=v));
  assert.equal(presets.E.BOARD,3);
  assert.equal(presets.E.JUMP,3);
  assert.equal(presets.E.P,7);
  assert.equal(presets.E.J,5);
  assert.equal(presets.E.CELL,6);
});
// Frações de limiar baseadas nos típicos de 5 V/25 °C do TI CD40106B;
// escala ideal proporcional a 4,5 V somente para demonstrar o princípio.
const V=4.5, lo=V*1.9/5, hi=V*2.9/5;
function hz(r,c) {
  const k=Math.log((V-lo)/(V-hi))+Math.log(hi/lo);
  return 1/(r*c*k);
}
const f1=hz(33e3,10e-9), f2=hz(52e3,10e-9), clock=hz(60e3,10e-6);
test('01 Synth: frequência RC audível com controle monotônico',()=>{
  assert.ok(f1>20 && f1<20000);
  assert.ok(hz(10e3,10e-9)>hz(110e3,10e-9));
});
test('02 Drone: duas frequências distintas e soma por resistores',()=>{
  assert.notEqual(f1,f2);
  const sum=(V/100e3+0/100e3)/(2/100e3+1/100e3);
  assert.ok(sum>0 && sum<V);
});
const counts=Array.from({length:24},(_,i)=>i%8);
const hits=counts.map(x=>x===0||x===4);
test('03 Oito passos: reset ideal em Q8, passos ativos 0/4',()=>{
  assert.deepEqual(counts.slice(0,10),[0,1,2,3,4,5,6,7,0,1]);
  assert.equal(hits.filter(Boolean).length,6);
  assert.ok(clock>0 && clock<50);
});
test('04 Drum gate: sequência ideal libera tom e bloqueia nos demais passos',()=>{
  const vd=0.65; // hipótese, não valor garantido
  assert.ok(vd<lo && V-vd>hi);
  const enabled=hits.map(active=>active?f1:0);
  assert.equal(enabled.filter(x=>x>0).length,6);
  assert.equal(enabled.filter(x=>x===0).length,18);
});
test('05 Clipper: aproximação de corte simétrico com diodos',()=>{
  const clamp=x=>Math.min(.65,Math.max(-.65,x));
  assert.equal(clamp(.1),.1);
  assert.equal(clamp(1),.65);
  assert.equal(clamp(-1),-.65);
});
test('06 Filtro: corte RC ideal varia 145–1592 Hz',()=>{
  const cut=r=>1/(2*Math.PI*r*10e-9);
  assert.ok(Math.abs(cut(110e3)-144.69)<.1);
  assert.ok(Math.abs(cut(10e3)-1591.55)<.1);
  const gain=f=>1/Math.sqrt(1+(f/cut(10e3))**2);
  assert.ok(gain(100)>gain(1000) && gain(1000)>gain(10000));
});
test('07 Mixer: KCL, atenuação e isolamento de fontes',()=>{
  function mix(a,b) {return (a/100e3+b/100e3)/(1/100e3+1/100e3+1/100e3+1/1e6);}
  assert.ok(mix(1,0)>.2 && mix(1,0)<1);
  assert.ok(Math.abs(mix(1,-1))<1e-9);
});
test('08 Tremolo: diodo polarizado alterna carga no modelo AC linearizado',()=>{
  // Estado ON: corrente aproximada, resistência incremental e C considerado curto.
  // Estado OFF: diodo ideal aberto. Modelo omite vazamento e estalos.
  const id=(V-.65)/(100e3+100e3);
  const rd=2*.02585/id;
  const par=(a,b)=>1/(1/a+1/b);
  const load=par(100e3,par(100e3,1e6));
  const seen=par(100e3,rd+load);
  const gain=seen/(10e3+seen)*load/(rd+load);
  assert.ok(id>0 && id<1e-3);
  assert.ok(gain>.5 && gain<1);
  const rOff=1e9; // hipótese de resistência off efetiva alta
  const seenOff=par(100e3,rOff+load);
  const gainOff=seenOff/(10e3+seenOff)*load/(rOff+load);
  assert.ok(gainOff<.001 && gain/gainOff>100);
});
test('09 Sirene: controles complementares selecionam duas frequências distintas',()=>{
  const tones=[0,1,0,1].map(state=>state?f1:f2);
  assert.equal(new Set(tones).size,2);
  assert.equal(tones[0],tones[2]);
  assert.ok(hz(100e3,10e-6)<10);
});
console.log('Frequências exemplificativas, não garantidas: '+f1.toFixed(1)+' Hz, '+f2.toFixed(1)+' Hz; clock '+clock.toFixed(2)+' Hz.');
console.log('TOTAL '+checks+' conferências de software/modelo ideal. Físico: NÃO EXECUTADO. SPICE: NÃO EXECUTADO.');
