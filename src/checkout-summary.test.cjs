'use strict'
const test=require('node:test'), assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {readSummary}=require('./checkout-summary.cjs')
const chrome=process.env.CHROME_PATH
const empty={subtotal:null,shipping:null,tax:null,discount:null,total:null}
async function fixture(t){
 const browser=await chromium.launch({executablePath:chrome,args:process.platform==='linux'?['--no-sandbox']:[]})
 t.after(()=>browser.close())
 const page=await browser.newPage()
 await page.route('**/*',r=>r.abort())
 return async body=>{
  await page.setContent(body)
  return readSummary(page)
 }
}
test('visible order summary exports only integer BRL cents and ignores private fields and hidden prices',{skip:!chrome},async t=>{
 const read=await fixture(t)
 const result=await read(`
  <aside class="order-summary--container--abc">
   <h2>Resumo do pedido</h2>
   <div class="address">Private information <div>Total: R$ 5,00</div></div>
   <div class="summary--item"><span>Subtotal (3 itens)</span><strong>R$ 1.234,56</strong></div>
   <div><span>Frete</span><span>Grátis</span></div>
   <div>Impostos: R$ 0,00</div>
   <div><span>Desconto</span><span>− R$ 5,10</span></div>
   <div style="opacity:0">Total R$ 3,00</div>
   <div><b>Total</b><del>R$ 98,00</del><strong>R$ <span>1.229</span><span>,46</span></strong></div>
   <input type="password" value="private">
   <button onclick="throw Error()">Finalizar pedido</button>
  </aside>
  <div class="order-summary" hidden>Total: R$ 88,88</div>
  <div>Total: R$ 30,00</div>`)
 assert.deepEqual(result,{subtotal:123456,shipping:0,tax:0,discount:510,total:122946})
})
test('English and Spanish review rows require exact currency or explicit free shipping',{skip:!chrome},async t=>{
 const read=await fixture(t)
 assert.deepEqual(await read(`<section><h2>Order summary</h2><dl>
  <dt>Items subtotal</dt><dd>BRL 1,000.50</dd><dt>Shipping fee</dt><dd>BRL 3.00</dd>
  <dt>Tax</dt><dd>Included</dd><dt>Order total</dt><dd>BRL 1,003.50</dd>
 </dl></section>`),{...empty,subtotal:100050,shipping:300,total:100350})
 assert.deepEqual(await read(`<div data-role="order-summary"><p>Subtotal: R$ 20</p><p>Envío gratis</p>
 <p>Impuestos: R$ 0,25</p><p>Descuentos: -R$ 2,00</p><p>Total a pagar R$ 18,25</p></div>`),
 {subtotal:2000,shipping:0,tax:25,discount:200,total:1825})
})
test('ambiguous totals, payment plans, conditional discounts and non-BRL amounts remain pending',{skip:!chrome},async t=>{
 const read=await fixture(t)
 for(const html of [
  '<article>Total: R$ 1,00</article>',
  '<div class="summary"><p><span>Free shipping</span> over R$ 50</p><p><span>Total: R$ 50</span> for two orders</p></div>',
  '<div class="summary"><p><span>Frete grátis</span> para pedidos acima de R$ 30</p></div>',
  '<section class="order-summary"><p>Total R$ 20,00</p><p>Total R$ 10,00</p></section>',
  '<section class="summary"><div>Total: USD 5.00</div><div>Subtotal: R$ 1,2</div><p>Frete grátis acima de R$ 50</p><div>Desconto até R$ 8,00</div></section>',
  '<dialog open><section class="order-summary"><p>Total R$ 20,00</p></section></dialog>',
  '<div data-testid="order-summary"><p>Total: 3x R$ 5,00</p><p>Shipping: Free over R$ 20,00</p><p>Tax: 20%</p><p>Discount R$ 1.00 - R$ 10.00</p></div>',
  '<div class="order-summary"><div>Total R$ 99999999999999999</div></div>'
 ])assert.deepEqual(await read(html),empty)
})

test('real DOM: nested conditional amounts are not unconditional totals or free shipping',{skip:!chrome},async t=>{
 const read=await fixture(t)
 for(const [offer,condition] of [
  ['Free shipping','over BRL 50'],
  ['Frete grátis','para pedidos acima de R$ 50'],
  ['Envío gratis','en compras superiores a BRL 50'],
 ]){
  assert.deepEqual(await read(`<aside class="order-summary"><h2>Order summary</h2>
    <div><div>${offer}</div><small>${condition}</small></div>
    <div>Subtotal BRL 20.00</div><div>Tax BRL 0.00</div><div>Total BRL 20.00</div></aside>`),
    {...empty,subtotal:2000,tax:0,total:2000})
 }
 assert.deepEqual(await read('<div class="summary"><div><div>Total BRL 10</div><small>per month</small></div></div>'),empty)
 assert.deepEqual(await read('<div class="summary"><dl><dt>Shipping</dt><dd><div>Free shipping</div><small>over BRL 50</small></dd><dt>Total</dt><dd>BRL 20.00</dd></dl></div>'),{...empty,total:2000})
 assert.deepEqual(await read('<div class="summary"><div><span>Shipping</span><div>Free shipping</div></div><p>Total BRL 20.00</p></div>'),{...empty,shipping:0,total:2000})
})

test('Brazilian shipping and import charges use explicit review amounts only',{skip:!chrome},async t=>{
 const read=await fixture(t)
 assert.deepEqual(await read('<aside class="summary"><div>Custo de envio: BRL 3,49</div><div>Taxas de importação: R$ 2,10</div></aside>'),{...empty,shipping:349,tax:210})
 assert.deepEqual(await read('<aside class="summary"><div>Custo de envio: grátis acima de R$ 99</div><div>Taxas de importação: incluídas</div></aside>'),empty)
})

test('split Brazilian import duty and ICMS are counted once and must agree with any tax aggregate',{skip:!chrome},async t=>{
 const read=await fixture(t)
 const rows='<div><span>Imposto de importação (II)</span><b>R$ 2,01</b></div><div>ICMS (17%): R$ 3,50</div>'
 const summary=body=>read('<aside class="order-summary"><p>Subtotal R$ 20,00</p><div>Frete grátis</div>'+body+'<p>Total do pedido R$ 25,51</p></aside>')
 const complete={subtotal:2000,shipping:0,tax:551,discount:null,total:2551}
 assert.deepEqual(await summary(rows),complete)
 assert.deepEqual(await summary('<div><span>Impostos</span>'+rows+'</div>'),complete)
 assert.deepEqual(await summary('<p>Total de impostos: R$ 5,51</p>'+rows),complete)
 assert.deepEqual(await summary('<dl><dt>II</dt><dd>BRL 0,00</dd><dt>ICMS</dt><dd>BRL 5,51</dd></dl>'),complete)
 for(const fragment of [
  '<div>ICMS R$ 5,51</div>',
  '<div>Imposto de importação (II) R$ 5,51</div>',
  '<p>Impostos R$ 5,51</p><div>ICMS R$ 3,50</div>',
  '<p>Impostos R$ 4,23</p>'+rows,
  rows+'<p>ICMS R$ 2,00</p>',
  '<div>Imposto de importação R$ 5,51</div><div>ICMS incluído</div>',
  '<div>Imposto de importação R$ 5,51</div><div><div>ICMS R$ 0,00</div><small>com cupom</small></div>'
 ])assert.deepEqual(await summary(fragment),{...complete,tax:null},fragment)
})
