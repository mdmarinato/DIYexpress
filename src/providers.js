/* Local import gateway for public offer metadata. No provider API, credentials or checkout. */
;(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.PatchProviders=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict'
const ids=/^\d{7,20}$/,clean=(v,n=250)=>typeof v==='string'?v.replace(/[\p{Cc}\p{Cf}]/gu,' ').trim().slice(0,n):''
function productId(x){
 const explicit=String(x.id??x.product_id??x.productId??'')
 if(ids.test(explicit))return explicit
 try{const u=new URL(x.url??x.product_url??x.productUrl??'');if(u.protocol==='https:'&&/(^|\.)aliexpress\.com$/.test(u.hostname))return u.pathname.match(/^\/item\/(\d{7,20})\.html$/)?.[1]}catch{}
}
function image(v){
 try{const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password&&/(^|\.)(alicdn\.com|aliexpress-media\.com)$/.test(u.hostname)){u.search='';u.hash='';return u.href}}catch{}return null
}
function importOffers(json){
 const payload=typeof json==='string'?JSON.parse(json):json
 const rows=Array.isArray(payload)?payload:payload?.products??payload?.items??payload?.results??payload?.data?.products??payload?.data
 if(!Array.isArray(rows)||rows.length>500)throw Error('Use um array de até 500 anúncios públicos.')
 let rejected=0
 const out=[]
 for(const x of rows){
  if(!x||typeof x!=='object'||Array.isArray(x)){rejected++;continue}
  const id=productId(x),title=clean(x.title??x.name??x.product_title,450)
  if(!id||!title){rejected++;continue}
  const variant=clean(x.variant??x.sku_name,120),currency=clean(x.currency??x.price_currency,6).toUpperCase(),raw=x.priceCents??x.price_cents
  // Only explicit integer centavos with BRL. No conversion or inferred price range.
  const cents=currency==='BRL'&&Number.isSafeInteger(raw)&&raw>0&&raw<=1e12?raw:null
  const date=clean(x.date??x.observed_at,50),stamp=date&&Number.isFinite(Date.parse(date))?new Date(date).toISOString():undefined
  const qty=x.quantity??x.packQty??x.pack_qty,quantity=Number.isSafeInteger(qty)&&qty>0&&qty<=100000?qty:null
  const shippingCents=Number.isSafeInteger(x.shippingCents)&&x.shippingCents>=0&&x.shippingCents<=1e12?x.shippingCents:null
  const seller=clean(x.seller??x.shop??x.store_name,120)||null,countryRaw=clean(x.country??x.ship_to_country,2).toUpperCase(),country=/^[A-Z]{2}$/.test(countryRaw)?countryRaw:null
  const offers=cents&&variant&&quantity?[{variant,quantity,priceCents:cents,shippingCents,totalCents:null,currency:'BRL',date:stamp,source:'importação não conferida',confidence:'importado',confirmed:false,country,countryVerified:false,seller}]:[]
  out.push({id,title,variant,seller,country,countryVerified:false,confidence:'importado',currency,group:'Importados • dados públicos',image:image(x.image??x.image_url??x.imageUrl??x.product_image),offers,priceCents:cents,price:cents?'R$ '+(cents/100).toFixed(2).replace('.',',')+' (importado)':'',imported:true,date:date&&Number.isFinite(Date.parse(date))?new Date(date).toISOString():undefined,source:'arquivo do usuário; não conferido'})
 }
 const unique=[...new Map(out.map(x=>[x.id+'|'+x.variant+'|'+(x.country||'')+'|'+(x.seller||''),x])).values()]
 return {rows:unique,rejected,duplicates:out.length-unique.length}
}
return Object.freeze({importOffers})
})
