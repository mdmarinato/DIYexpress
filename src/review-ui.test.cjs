'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path')
const O=require('./optimizer.js')

test('actual review handlers invalidate edited seller evidence and export only reconciled aggregate totals',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'dashboard-template.html'),'utf8')
 const review=source.slice(source.indexOf('function openReview(p){'),source.indexOf('const exactQueries='))
 const actions=source.slice(source.indexOf('function optQuote('),source.indexOf('async function api(path,data)'))
 assert.match(review,/function openReview/)
 const all=[],ids=new Map(),exports=[]
 function el(tag,text='',cls=''){
  const e={tag,textContent:text,className:cls,value:'',checked:false,disabled:false,dataset:{},children:[],
   append(...nodes){this.children.push(...nodes)},prepend(...nodes){this.children.unshift(...nodes)},replaceChildren(...nodes){this.children=nodes},
   showModal(){this.open=true},close(){this.open=false},click(){this.onclick?.()}}
  all.push(e);return e
 }
 for(const id of ['reviewItems','reviewTotal','reviewDiscount','reviewStatus','sellerQuotes','reviewDialog','closeReview','exportPlan','cap','extra'])ids.set(id,el('div'))
 ids.get('cap').value='100';ids.get('extra').value='0'
 const $=id=>ids.get(id),value=id=>$(id).value,brl=O.parseBRL,opt=id=>value(id)===''?undefined:brl(value(id))
 const document={createElement:tag=>el(tag),querySelector:selector=>{
  const [,kind,index]=/^\[data-(.+)="(\d+)"\]$/.exec(selector),key=kind.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())
  return all.find(e=>String(e.dataset[key])===index)
 }}
 const ctx={O,reviewPlan:null,$,el,value,opt,brl,money:c=>(c/100).toFixed(2),quoteText:(en,pt)=>pt,document,Blob,
  URL:{createObjectURL:blob=>{exports.push(blob);return 'blob:synthetic'},revokeObjectURL(){}},setTimeout:()=>{},
  selected:[],activeAssembly:()=> 'breadboard',customProjects:{}}
 vm.runInNewContext(review+'\n'+actions,ctx)
 const plan={items:[{id:'12345678',name:'Test lot',variant:'10pcs',seller:'Fixture seller',packs:1,priceCents:1000,subtotalCents:1000,costCents:1500}]}
 ctx.openReview(plan)
 const seller=document.querySelector('[data-seller-index="0"]'),discount=document.querySelector('[data-seller-discount="0"]'),confirm=document.querySelector('[data-seller-confirm="0"]')
 const verify=$('sellerQuotes').children.at(-1)
 seller.value='9.99';confirm.checked=true;verify.click()
 assert.match($('reviewStatus').textContent,/menor que o valor conhecido/)
 assert.equal(plan.verifiedBasket,undefined)
 discount.value='0.01';discount.oninput();verify.click()
 assert.equal(plan.verifiedBasket.verifiedTotalCents,999)
 assert.equal(plan.verifiedBasket.finalTotalVerified,true)
 seller.value='9.98';seller.oninput()
 assert.equal(plan.verifiedBasket,undefined)
 $('reviewTotal').value='9.99';$('reviewTotal').oninput()
 assert.match($('reviewStatus').textContent,/menor que o valor conhecido/)
 $('exportPlan').click()
 const invalid=JSON.parse(await exports.at(-1).text())
 assert.equal(invalid.deliveredCents,null)
 assert.equal(invalid.plan.verifiedBasket,undefined)
 $('reviewDiscount').value='0.01';$('reviewDiscount').oninput()
 assert.match($('reviewStatus').textContent,/Dentro do teto/)
 $('exportPlan').click()
 const valid=JSON.parse(await exports.at(-1).text())
 assert.equal(valid.deliveredCents,999)
 assert.equal(valid.additionalDiscountCents,1)
 assert.equal(valid.additionalDiscountApplied,true)
})
