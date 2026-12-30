'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),{validate,add}=require('./carrinho.cjs')
const item={id:'12345678',name:'DIP14',c:10000}
test('cart plan exact cap, above cap, packs, invalid listing',()=>{
 assert.equal(validate({items:[{...item,packs:2}],cap:20000}).sum,20000)
 assert.throws(()=>validate({items:[{...item,c:10001,packs:2}],cap:20000}),/acima/)
 assert.throws(()=>validate({items:[{...item,id:'external'}],cap:20000}),/inválido/)
})
test('simulated cart: changed price, existing cart untouched, explicit single click only',async()=>{
 let clicks=0;const button={count:async()=>1,isVisible:async()=>true,click:async()=>{clicks++}}
 const page={url:()=> 'https://pt.aliexpress.com/item/12345678.html',getByRole:()=>button,locator:()=>({allInnerTexts:async()=>['R$ 100,01']})}
 await assert.rejects(add(page,item),/Preço diferente/);assert.equal(clicks,0)
 page.locator=()=>({allInnerTexts:async()=>['R$ 100,00']})
 await assert.rejects(add(page,{...item,packs:2}),/manualmente/);assert.equal(clicks,0)
 await add(page,item);assert.equal(clicks,1)
})
