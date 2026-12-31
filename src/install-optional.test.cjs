'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {Readable,Writable}=require('node:stream')
const fs=require('node:fs')
const path=require('node:path')

async function exercise(lines,install,initial=[]){
 const {runMenu}=require('./install-optional.cjs')
 let text=''
 const output=new Writable({write(chunk,encoding,next){text+=chunk.toString();next()}})
 const installed=new Set(initial),reports=[]
 const code=await runMenu({input:Readable.from([lines]),output,install:async id=>{const ok=await install(id);if(ok)installed.add(id);return ok},getDiagnostics:()=>({engines:['ocr','vision','mcp'].map(id=>({id,status:installed.has(id)?'ready':'missing'}))}),persist:report=>{reports.push(report);return 'DIYexpress-optional-diagnostics.json'}})
 return {text,code,reports}
}
test('optional installer accepts several selections in one session and prompts with a space',async()=>{
 const calls=[]
 const {text,code}=await exercise('1\n2\n3\nq\n',id=>{calls.push(id);return true})
 assert.deepEqual(calls,['ocr','vision','mcp'])
 assert.equal(code,0)
 assert.match(text,/Choose 1, 2, 3, 4, A, D or Q: /)
 assert.equal((text.match(/Choose 1, 2, 3, 4, A, D or Q: /g)||[]).length,4)
 assert.match(text,/OCR and barcode decoding.*\[OK\]/i)
})
test('invalid answer and failed install return to menu; all retries only remaining engines',async()=>{
 const calls=[]
 const {text,code}=await exercise('x\n1\n4\n4\nQ\n',id=>{calls.push(id);return id!=='vision'||calls.filter(x=>x==='vision').length>1})
 assert.deepEqual(calls,['ocr','vision','mcp','vision'])
 assert.equal(code,0)
 assert.match(text,/Invalid choice/i)
 assert.match(text,/failed/i)
 assert.match(text,/Local vision model.*\[OK\]/i)
})
test('Windows installer delegates to the menu and runtime script ships in ZIP',()=>{
 const root=path.join(__dirname,'..')
 assert.match(fs.readFileSync(path.join(root,'Install optional tools.cmd'),'utf8'),/node "src\\install-optional\.cjs"/i)
 assert.match(fs.readFileSync(path.join(root,'scripts/package.py'),'utf8'),/'install-optional\.cjs'/)
})

test('menu detects an option from a previous installation and D exports debug report',async()=>{
 const calls=[]
 const {text,reports}=await exercise('4\nD\nQ\n',id=>{calls.push(id);return true},['ocr'])
 assert.deepEqual(calls,['vision','mcp'])
 assert.match(text,/\[OK\].*OCR and barcode decoding|OCR and barcode decoding.*\[OK\]/)
 assert.match(text,/\[MISSING\]/)
 assert.match(text,/DIYexpress-optional-diagnostics.json/)
 assert.equal(reports.at(-1).engines.every(e=>e.status==='ready'),true)
})
