'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const postal=require('./postal-format.js'),{normalizePostal}=require('./offer-data.cjs')
test('same attributed postal format rules work in the standalone browser and server',()=>{
 const source=fs.readFileSync(path.join(__dirname,'postal-format.js'),'utf8'),ctx=vm.createContext({})
 vm.runInContext(source,ctx)
 const browser=ctx.DIYPostalFormat
 const accepted=[['BR','12345-678','12345678'],['US','90210 1234','90210-1234'],['CA','h2b-1a0','H2B 1A0'],['JP','1000001','100-0001'],['PL','00123','00-123'],['AU','0123','0123'],['DE','10115','10115'],['GB','SW1A 1AA','SW1A 1AA']]
 for(const [country,value,expected] of accepted){
  assert.equal(postal.normalize(country,value),expected)
  assert.equal(browser.normalize(country,value),expected)
  assert.equal(normalizePostal(country,value),expected)
 }
 for(const [country,value] of [['US','ABCDE'],['CA','123456'],['BR','12-345678'],['JP','1000'],['DE','ABCDE'],['GB','<script>']]){
  for(const fn of [postal.normalize,browser.normalize,normalizePostal])assert.throws(()=>fn(country,value))
 }
 assert.equal(browser.hasFormat('US'),true)
 assert.equal(browser.hasFormat('GB'),false)
 const html=fs.readFileSync(path.join(__dirname,'../Dashboard.html'),'utf8')
 assert.ok(html.includes(source.replace(/<\/script/gi,'<\\/script')),'offline dashboard includes the same module')
})
