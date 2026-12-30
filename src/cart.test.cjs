'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),{validate,add}=require('./carrinho.cjs')
const item={id:'12345678',name:'DIP14',c:10000}
test('plano de carrinho: orçamento exato, excesso, pacotes e anúncio inválido',()=>{
 assert.equal(validate({items:[{...item,packs:2}],cap:20000}).sum,20000)
 assert.throws(()=>validate({items:[{...item,c:10001,packs:2}],cap:20000}),/acima/)
 assert.throws(()=>validate({items:[{...item,id:'external'}],cap:20000}),/inválido/)
})
test('carrinho simulado: preço alterado, preservação e clique único autorizado',async()=>{
 let clicks=0;const button={count:async()=>1,isVisible:async()=>true,click:async()=>{clicks++}}
 const page={url:()=> 'https://pt.aliexpress.com/item/12345678.html',getByRole:()=>button,locator:()=>({allInnerTexts:async()=>['R$ 100,01']})}
 await assert.rejects(add(page,item),/Preço diferente/);assert.equal(clicks,0)
 page.locator=()=>({allInnerTexts:async()=>['R$ 100,00']})
 await assert.rejects(add(page,{...item,packs:2}),/manualmente/);assert.equal(clicks,0)
 await add(page,item);assert.equal(clicks,1)
})
test('valida orçamento configurável maior que R$ 200 e rejeita overflow',()=>{
 const max=require('./optimizer.js').MAX_CENTS
 assert.equal(validate({items:[{...item,c:1_000_000,packs:10}],cap:10_000_000}).sum,10_000_000)
 assert.throws(()=>validate({items:[{...item,c:max,packs:2}],cap:max}),/acima/)
 assert.throws(()=>validate({items:[item],cap:Number.MAX_SAFE_INTEGER}),/Teto inválido/)
})
