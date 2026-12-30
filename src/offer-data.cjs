'use strict'
const clean=(v,max=300)=>typeof v==='string'?v.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,max):''
const MAX_CENTS=1e12
const validInt=(n,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=MAX_CENTS
const iso=(v)=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)&&Number.isFinite(Date.parse(v))?v:new Date().toISOString()
function parsePrice(value){
 if(typeof value!=='string')return null
 const m=/^\s*R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?\s*$/i.exec(value)
 if(!m)return null
 const cents=Number(m[1].replaceAll('.',''))*100+Number(m[2]||0)
 return validInt(cents,1)?cents:null
}
function parseQuantity(value){
 const v=clean(value,200)
 if(!v||/\d+\s*(?:ou|or|a|até|to|[-–/])\s*\d+/i.test(v))return null
 const numbers=[...v.matchAll(/\b(\d{1,5})\s*(?:pcs?\b|pieces?\b|peças?\b|unidades?\b|un\.?\b|unid\.?\b)/gi)].map(m=>Number(m[1]))
 return numbers.length===1&&numbers[0]>0?numbers[0]:null
}
function parseShipping(value){
 const v=clean(value,160)
 if(/^(?:frete|envio|entrega)\s*(?:grátis|gratuito|gratuita)$/i.test(v))return 0
 const m=/^(?:frete|envio|entrega)\s*:?\s*(R\$\s*[\d.,]+)$/i.exec(v)
 return m?(/^R\$\s*0(?:,00)?$/i.test(m[1])?0:parsePrice(m[1])):null
}
function parseTax(value){const v=clean(value,160);const m=/^(?:impostos?|tributos?|taxas? de importação)\s*:?\s*(R\$\s*[\d.,]+)$/i.exec(v);return m?(/^R\$\s*0(?:,00)?$/i.test(m[1])?0:parsePrice(m[1])):null}
function parseDelivered(value){
 const v=clean(value,160)
 const m=/^total\s+(?:com\s+(?:frete|envio|entrega)\s+e\s+impostos(?:\s+incluídos)?|entregue\s+com\s+impostos(?:\s+incluídos)?)\s*:?\s*(R\$\s*[\d.,]+)$/i.exec(v)
 return m?parsePrice(m[1]):null
}
function safeImage(value){
 try{
  const u=new URL(value)
  if(u.protocol!=='https:'||u.username||u.password||u.port||!/(^|\.)(?:alicdn\.com|aliexpress-media\.com)$/i.test(u.hostname)||!/^\/(?:kf|imgextra|tfs)\/[\w/.%+-]+$/i.test(u.pathname)||!/\.(?:jpe?g|png|webp|avif)(?:_[\w.-]+)?$/i.test(u.pathname))return null
  return u.origin+u.pathname
 }catch{return null}
}
function imagesFrom(value){
 const list=[value?.image,...(Array.isArray(value?.images)?value.images:[])]
 return [...new Set(list.map(safeImage).filter(Boolean))].slice(0,12)
}
function variantKey(variant,quantity){
 return JSON.stringify([clean(variant,120).toLocaleLowerCase('pt-BR'),validInt(quantity,1)&&quantity<=100000?quantity:null])
}
function normalizeOffer(raw={},opts={}){
 const manual=opts.manual===true
 const variant=clean(raw.variant||raw.name,120)||null
 const quantity=validInt(raw.quantity,1)&&raw.quantity<=100000?raw.quantity:parseQuantity(variant)
 const priceCents=manual?(validInt(raw.cents,1)?raw.cents:null):(parsePrice(raw.price)??(raw.source==='vitrine AliExpress'&&validInt(raw.priceCents,1)?raw.priceCents:null))
 const shippingCents=manual?(validInt(raw.shippingCents)?raw.shippingCents:null):(parseShipping(raw.shippingText)??(raw.source==='vitrine AliExpress'&&validInt(raw.shippingCents)?raw.shippingCents:null))
 const taxCents=manual?(validInt(raw.taxCents)?raw.taxCents:null):(parseTax(raw.taxText)??(raw.source==='vitrine AliExpress'&&validInt(raw.taxCents)?raw.taxCents:null))
 const totalCents=manual?(validInt(raw.totalCents,1)?raw.totalCents:null):(parseDelivered(raw.totalText)??(raw.source==='vitrine AliExpress'&&raw.totalSource==='total com frete e impostos informado na página'&&validInt(raw.totalCents,1)?raw.totalCents:null))
 const priceSource=priceCents!==null?(manual?'conferência manual':'preço de vitrine da página'):null
 const shippingSource=shippingCents!==null?(manual?'conferência manual':'frete informado na página'):null
 const totalSource=totalCents!==null?(manual?'conferência manual do total entregue':'total com frete e impostos informado na página'):null
 const subtotalCents=priceCents!==null&&shippingCents!==null&&validInt(priceCents+shippingCents)?priceCents+shippingCents:null
 return {variant,quantity,variantEvidence:manual?'manual':variant?'selected':'unknown',taxCents,taxSource:taxCents!==null?(manual?'conferência manual':'impostos informados na página'):null,variantKey:variantKey(variant,quantity),country:knownCountry(raw.country),countryVerified:raw.countryVerified===true&&!!knownCountry(raw.country),seller:clean(raw.seller,100)||null,priceCents,shippingCents,subtotalCents,totalCents,priceSource,shippingSource,totalSource,currency:'BRL',date:iso(opts.date||raw.date),source:manual?'conferência manual':'vitrine AliExpress'}
}
function appendHistory(history,id,offer){
 if(!/^\d{7,20}$/.test(String(id))||!offer||!validInt(offer.priceCents,1))return
 const row={variant:clean(offer.variant,120)||null,quantity:validInt(offer.quantity,1)&&offer.quantity<=100000?offer.quantity:null,seller:clean(offer.seller,100)||null,country:knownCountry(offer.country),countryVerified:offer.countryVerified===true&&!!knownCountry(offer.country),priceCents:offer.priceCents,shippingCents:validInt(offer.shippingCents)?offer.shippingCents:null,taxCents:validInt(offer.taxCents)?offer.taxCents:null,subtotalCents:validInt(offer.subtotalCents)?offer.subtotalCents:null,totalCents:validInt(offer.totalCents,1)?offer.totalCents:null,date:iso(offer.date),source:offer.source==='conferência manual'?'conferência manual':'vitrine AliExpress'}
 row.variantKey=variantKey(row.variant,row.quantity)
 const previous=Array.isArray(history[id])?history[id]:[]
 const filtered=previous.filter(x=>!(x.variantKey===row.variantKey&&x.date===row.date&&x.priceCents===row.priceCents&&x.source===row.source&&(x.country??null)===row.country&&x.totalCents===row.totalCents&&x.shippingCents===row.shippingCents&&(x.taxCents??null)===row.taxCents))
 const latest=filtered.concat(row)
 const keys=[...new Set(latest.slice().reverse().map(x=>x.variantKey+'|'+(x.country||'')))].slice(0,50)
 const bounded=[]
 for(const key of keys)bounded.push(...latest.filter(x=>x.variantKey+'|'+(x.country||'')===key).slice(-30))
 history[id]=bounded.sort((a,b)=>a.date.localeCompare(b.date)).slice(-300)
 const ids=Object.keys(history)
 if(ids.length>1000)for(const old of ids.filter(x=>x!==String(id)).sort((a,b)=>(history[a].at(-1)?.date||'').localeCompare(history[b].at(-1)?.date||'')).slice(0,ids.length-1000))delete history[old]
}
function normalizeCep(value){
 if(value===undefined||value===null||value==='')return null
 if(typeof value!=='string'||!/^\d{5}-?\d{3}$/.test(value.trim()))throw Error('CEP inválido. Informe 8 dígitos.')
 return value.trim().replace('-','')
}
const COUNTRIES=new Set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' '))
function knownCountry(value){const c=typeof value==='string'?value.toUpperCase().trim():'';return COUNTRIES.has(c)?c:null}
function normalizeCountry(value){if(value==null||value==='')return 'BR';const c=knownCountry(value);if(!c)throw Error('Invalid country. Use a valid two-letter ISO country code.');return c}
function normalizePostal(country,value){const c=normalizeCountry(country);if(value==null||value==='')return null;if(c==='BR')return normalizeCep(value);if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9 -]{0,10}[A-Za-z0-9]$/.test(value.trim()))throw Error('Invalid postal code. Use 2–12 letters, digits, spaces or hyphens.');return value.trim().toUpperCase()}
module.exports={normalizeCountry,normalizePostal,knownCountry,MAX_CENTS,clean,parsePrice,parseQuantity,parseShipping,parseDelivered,normalizeOffer,safeImage,imagesFrom,appendHistory,normalizeCep}
