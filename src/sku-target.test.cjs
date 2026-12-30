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
