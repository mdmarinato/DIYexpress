'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {inspect,evidence,listingIds}=require('./offer-check.cjs')
const {chromium}=require('playwright-core')
const chrome=process.env.CHROME_PATH
test('public inspection accepts only bounded catalog IDs and no arbitrary destination',()=>{
 const ids=listingIds([])
 assert.equal(ids.length,2)
 assert.deepEqual(listingIds([ids[0],ids[0]]),[ids[0]])
 for(const invalid of [['https://pt.aliexpress.com/'],['123456789'],[ids[0]+'?buy'],[...ids,ids[0]]])assert.throws(()=>listingIds(invalid))
})
test('listing evidence cannot prove a pack or delivered total without visible support',()=>{
 const offer={priceCents:400,packPriceCents:400,priceEvidence:'variant',quantity:10,variant:'10pcs',shippingCents:100,taxCents:0,totalCents:500}
 const item={offers:[offer]},market={countryVerified:true,currencyObserved:true}
 assert.equal(evidence(item,market).deliveredCents,500)
 assert.equal(evidence(item,market).taxCents,0)
 assert.equal(evidence(item,{...market,countryVerified:false}).deliveredCents,null)
 assert.equal(evidence(item,{...market,currencyConflict:true}).listingCents,null)
 assert.equal(evidence({...item,priceAmbiguous:true},market).listingCents,null)
 assert.equal(evidence({offers:[{...offer,priceEvidence:'display'}]},market).packCents,null)
 assert.equal(evidence({offers:[{...offer,deliveryConflict:true}]},market).deliveredCents,null)
})
async function fixture(t,body,status=200){
 const browser=await chromium.launch({executablePath:chrome})
 t.after(()=>browser.close())
 const context=await browser.newContext({serviceWorkers:'block'})
 const seen=[]
 // This handler consumes all requests that survived the product policy.
 await context.route('**/*',r=>{
  seen.push([r.request().method(),r.request().url()])
  return r.fulfill({status,body,contentType:'text/html; charset=utf-8'})
 })
 return {seen,context}
}
test('public inspection reads only a rendered listing, never an action or a write',{skip:!chrome},async t=>{
 const {context,seen}=await fixture(t,`<h1>WH148</h1><div class="ship-to--menuItem">Brasil BRL</div>
 <div class="price--current">R$ 10,00</div>
 <div data-role="sku-group"><button data-role="sku-option" aria-selected="true">B100K 10pcs</button></div>
 <button>Add to cart</button><button>Buy now</button>
 <script>window.clicks=0;document.onclick=()=>clicks++;fetch('/cart',{method:'POST'}).catch(()=>{});fetch('/checkout').catch(()=>{})</script>`)
 const [id]=listingIds([])
 const [row]=await inspect(context,[id])
 assert.deepEqual(seen,[['GET','https://pt.aliexpress.com/item/'+id+'.html']])
 assert.equal(row.status,'observed')
 assert.equal(row.packCents,1000)
 assert.equal(row.deliveredCents,null)
 assert.equal(await context.pages()[0].evaluate(()=>clicks),0)
})
test('public inspection stops after a block and never requests the second listing',{skip:!chrome},async t=>{
 const {context,seen}=await fixture(t,'Unavailable',403)
 const rows=await inspect(context,listingIds([]))
 assert.equal(seen.length,1)
 assert.equal(rows.length,1)
 assert.equal(rows[0].code,'blocked')
 assert.equal(rows[0].listingCents,null)
})
