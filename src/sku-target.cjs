'use strict'
const {listingFamily,linearPot,unsuitableMaterial,nominalValues}=require('./sourcing.js')
const {parseQuantity,safeImage}=require('./offer-data.cjs')
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[µμ]/g,'u').replace(/ω/gi,'ohm').toLowerCase()
function nominals(text,family){
 const kind={resistor:'R',inductor:'L',capacitor:'C'}[family]
 const {values,ambiguous}=nominalValues(kind,text)
 if(ambiguous)return []
 // Search signatures are expressed in ohms, microhenries and picofarads.
 const scale=kind==='R'?1:kind==='L'?1e6:1e12
 return [...new Set(values.filter(Number.isFinite).map(v=>Number((v*scale).toPrecision(14))))]
}
function dimensions(s){const m=normalize(s).match(/\b(\d{1,3})\s*(mm|cm)?\s*[x×]\s*(\d{1,3})\s*(mm|cm)\b/);if(!m)return null;const mm=(n,u)=>Number(n)*(u==='cm'?10:1);return [mm(m[1],m[2]||m[4]),mm(m[3],m[4])].sort((a,b)=>a-b).join('x')}
function measure(text,kind){
 const re=kind==='length'?/\b(\d+(?:[.,]\d+)?)\s*(meters?|metres?|metros?|cm|m)\b/g:/\b(\d+(?:[.,]\d+)?)\s*(grams?|gramas?|g)\b/g
 const v=[...normalize(text).matchAll(re)].map(m=>Number(m[1].replace(',','.'))/(m[2]==='cm'?100:1))
 return v.length===1?v[0]:null
}
// Only exact, typed electrical ratings. A second axis with a color,
// package or unknown descriptor must remain a manual selection.
function ratingValue(label,family){
 const s=normalize(label).trim()
 if(family==='capacitor'){
  const m=/^(\d+(?:[.,]\d+)?)\s*v(?:dc)?$/.exec(s)
  return m?Number(m[1].replace(',','.')):null
 }
 if(family==='resistor'){
  const m=/^(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?\s*(mw|w)$/.exec(s)
  if(!m||Number(m[2])===0)return null
  return Number(m[1].replace(',','.'))/Number(m[2]||1)/(m[3]==='mw'?1000:1)
 }
 return null
}
function requestedRating(term,family){
 if(!['capacitor','resistor'].includes(family))return null
 const ratings=normalize(term).match(/(?<![\d.,/])\b\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?\s*(?:mw|w|v(?:dc)?)\b/g)||[]
 const values=ratings.map(label=>ratingValue(label,family)).filter(v=>v>0)
 return values.length===1?values[0]:null
}
function parseTarget(term){
 const text=normalize(term)
 let family=/resistor|resistencia/.test(text)?'resistor':/capacitor|condensador/.test(text)?'capacitor':/inductor|indutor|choke|bobina/.test(text)?'inductor':/jumper|dupont/.test(text)?'jumper':/protoboard|breadboard|perfboard|isolated pad|placa perfurada/.test(text)?'board':/jack|conector.*6\.35|female.*socket/.test(text)?'jack':/potenciomet|potentiomet|wh148|\bb100k\b/.test(text)?'potentiometer':/diod|diode|1n4148/.test(text)?'diode':/battery holder|suporte.*pilha|porta.?pilha/.test(text)?'holder':/\baaa\b.*(?:batter|pilha|alcalin)|(?:batter|pilha|alcalin).*\baaa\b/.test(text)?'battery':/solder wire|rosin flux|fio de solda|estanho.*solda/.test(text)?'solder':/hookup wire|solid core|\d\s*awg\b|fio.*isolad|fio rigido/.test(text)?'wire':/\b(?:cd\d{4,5}|lm\d+|ne\d+|tl\d+)\w*/.test(text)?'chip':null
 const values=['resistor','capacitor','inductor'].includes(family)?nominals(term,family):[]
 const model=text.match(/\b(?:cd\d{4,5}[a-z]*|lm\d+[a-z]*|ne\d+[a-z]*|tl\d+[a-z]*|1n4148)\b/)?.[0]||null
 const board=text.match(/\b(170|400|830)[ -]*(?:points?|pontos?|holes?|furos?)\b/)?.[1]||null
 const pair=(v=>{const m=v.match(/\b(male|female|macho|femea|m|f)\s*(?:to|para|[-/])?\s*(male|female|macho|femea|m|f)\b/);return m?[m[1],m[2]].map(x=>['male','macho','m'].includes(x)?'m':'f').sort().join(''):null})(text)
 const dims=family==='board'?dimensions(text):null
 const polarity=family==='jack'?(/\b(?:female|femea|feminino|feminina)\b/.test(text)?'female':/\b(?:male|macho|masculino|masculina)\b/.test(text)?'male':null):null
 const mono=family==='jack'&&/\b(?:mono|ts)\b/.test(text)
 const required=values.length===1?values[0]:null
 const potCode=family==='potentiometer'?text.match(/\b[ab]\d+(?:k|m)\b/)?.[0]||null:null
 const throughHole=/\b(?:through[ -]?hole|tht|axial|radial|pinos? passantes|furo passante)\b/.test(text)
 const gauge=family==='wire'?Number(text.match(/\b(\d{1,2})\s*awg\b/)?.[1])||null:null
 const length=family==='wire'?measure(text,'length'):null
 const mass=family==='solder'?measure(text,'mass'):null
 const requested=requestedRating(term,family)
 const signature=family&&(required!=null||model||board||polarity||pair||dims||potCode||gauge||mass)?[family,required,model,board,polarity,mono,pair,dims,potCode,throughHole,...(requested?[requested]:[]),...(family==='wire'?[gauge,length]:family==='solder'?[mass]:[])].join('|'):null
 return {gauge,length,mass,requested,term:String(term||'').slice(0,100),family,required,model,board,polarity,mono,pair,dims,potCode,throughHole,signature:signature||null}
}
function matchesTarget(t,label){
 const s=normalize(label)
 if(!t?.family||!s||/\b(?:cart|checkout|purchase|buy now|carrinho|comprar|login|or|ou|either)\b/.test(s))return false
 // Explicit bare alternate numbers after a marked dimension/nominal are not a SKU.
 // Do not reject normal fractions (1/4W) or independent typed dimensions (22AWG-1m).
 if(/\b\d+(?:[.,]\d+)?\s*(?:awg|g|grams?|gramas?|[rkm]|[pnum]f|[um]h|ohms?|mm|cm)\s*[/~–—-]\s*\d+(?:[.,]\d+)?\s*$/.test(s))return false
 if(t.required!=null){const nums=nominals(label,t.family);return nums.length===1&&nums[0]===t.required}
 if(t.gauge){const gs=[...s.matchAll(/\b(\d{1,2})\s*awg\b/g)].map(m=>Number(m[1]));const length=measure(s,'length');return gs.length===1&&gs[0]===t.gauge&&!(t.length&&length!=null&&length<t.length)&&!/\b(?:stranded|multifilar|bare wire|fio nu)\b/.test(s)}
 if(t.mass)return measure(s,'mass')===t.mass
 if(t.potCode){const codes=[...new Set(s.match(/\b[abc]\d+(?:k|m)\b/g)||[])];return codes.length===1&&codes[0]===t.potCode}
 if(t.model){const models=[...new Set(s.match(/\b(?:cd\d{4,5}[a-z]*|lm\d+[a-z]*|ne\d+[a-z]*|tl\d+[a-z]*|1n4148[a-z]*)\b/g)||[])];return models.length===1&&models[0]===t.model}
 if(t.dims){const pairs=[...s.matchAll(/\b(\d{1,3})\s*(?:mm|cm)?\s*[x×]\s*(\d{1,3})\s*(?:mm|cm)?\b/g)];return pairs.length===1&&dimensions(s)===t.dims}
 if(t.family==='jumper'&&t.pair){const m=s.match(/\b(male|female|macho|femea|m|f)\s*(?:to|para|[-/])?\s*(male|female|macho|femea|m|f)\b/);return !!m&&[m[1],m[2]].map(x=>['male','macho','m'].includes(x)?'m':'f').sort().join('')===t.pair}
 if(t.board)return new RegExp('\\b'+t.board+'\\s*(?:points?|pontos?|holes?|furos?)?\\b').test(s)&&!/\b(?:170|400|830)\b.*\b(?:170|400|830)\b/.test(s)
 if(t.family==='jack'&&t.polarity){
  const female=/\b(?:female|femea|feminino|feminina)\b/.test(s),male=/\b(?:male|macho|masculino|masculina)\b/.test(s),mono=/\b(?:mono|ts)\b/.test(s),stereo=/\b(?:trs|trrs|stereo|estereo|3 polos?|3 poles?)\b/.test(s)
  const sizes=[...s.matchAll(/\b(\d+(?:[.,]\d+)?)\s*mm\b/g)].map(m=>Number(m[1].replace(',','.')))
  const wantedP10=/\b(?:6[.,]35\s*(?:mm)?|p10|1\/4)\b/.test(normalize(t.term)),wrongSize=wantedP10&&(sizes.some(n=>n===3.5||n===2.5)||/\b(?:p2|1\/8)\b/.test(s))
  return (t.polarity==='female'?female&&!male:male&&!female)&&(!t.mono||mono&&!stereo)&&!wrongSize&&!/\b(?:cable|cabo|extension|extensao)\b/.test(s)
 }
 return false
}
const FAMILY={jumper:/jumper|dupont|cabo.*protoboard|fio.*protoboard/,board:/protoboard|breadboard|solderless|perfboard|isolated pad|pcb universal|placa perfurada|ilhas? isoladas?|placa (?:de )?(?:circuito impresso|pcb)|circuito impresso universal|universal pcb|prototype board/,jack:/jack|connector|conector|socket|plug/,resistor:/resistor|resistencia|ohm/,capacitor:/capacitor|condensador|\b[0-9]+\s*(?:pf|nf|uf)\b/,inductor:/inductor|indutor|bobina|choke|\b[0-9]+\s*(?:uh|mh)\b/,potentiometer:/potenciomet|potentiomet|wh148|\b[ab]\d+k\b/,holder:/battery holder|suporte.*pilha|porta.?pilha/,battery:/\baaa\b.*(?:batter|pilha|alcalin)|(?:batter|pilha|alcalin).*\baaa\b/,solder:/solder wire|rosin|flux core|fio de solda|estanho.*solda/,wire:/hookup wire|solid core|\d\s*awg\b|fio.*isolad|fio rigido/,diode:/diode|diodo|1n4148/,chip:/integrated circuit|circuito integrado|\b(?:cd\d{4,5}|lm\d+|ne\d+|tl\d+)\w*/}
const SMD=/\b(?:smd|smt|surface mount|montagem superficial|0402|0603|0805|1206|1812|2220)\b/
const THT=/\b(?:through[ -]?hole|tht|axial|radial|furo passante|pinos? passantes)\b/
function relevantTitle(t,title){
 const s=normalize(title)
 if(/\b(?:sueter|sweater|calca|vestido|women|woman|wool|roupa|clothing|hoodie|knitwear|harem)\b/.test(s))return false
 if(!t?.family)return true
 if(unsuitableMaterial(t.family==='wire'?'WIRE':t.family==='solder'?'SOLDER':null,s))return false
 if(t.throughHole&&SMD.test(s)&&!THT.test(s))return false
 if(t.family==='jumper'&&!FAMILY.jumper.test(s)&&/\b(?:kit|conjunto|set)\b/.test(s))return false
 if(t.family==='jack'&&/\b(?:extensao|extension|cabo|cable)\b/.test(s)&&!/\b(?:painel|panel|chassi|chassis)\b/.test(s))return false
 if(t.family==='battery'&&FAMILY.holder.test(s))return false
 if(t.family==='resistor'&&t.required!=null&&!/\b(?:pt1000?|thermistor|termistor|thermometer|termometro)\b/.test(normalize(t.term))&&/\b(?:pt1000?|thermistor|termistor|thermometer|termometro)\b/.test(s))return false
 if(t.family==='board'&&/\b(?:optical|optica|vibration|vibracao|spacer|espacador|blank copper|placa cobreada)\b/.test(s)&&!/\b(?:perfboard|protoboard|breadboard|ilhas isoladas)\b/.test(s))return false
 const known=Object.entries(FAMILY).filter(([,re])=>re.test(s)).map(([k])=>k)
 return !FAMILY[t.family]||!known.length||known.includes(t.family)
}
function discoveryScore(t,row={}){
 const s=normalize(row.title||row.name),term=normalize(t?.term)
 if(!relevantTitle(t,s))return -1e6
 let score=FAMILY[t?.family]?.test(s)?100:0
 const count=parseQuantity(s);if(count!=null&&count>100)score-=Math.min(55,Math.log10(count/100)*35)
 const words=[...new Set(term.split(/[^a-z0-9]+/).filter(x=>x.length>=3))]
 score+=Math.min(20,words.reduce((n,w)=>n+Number(new RegExp('(?:^|[^a-z0-9])'+w+'(?:$|[^a-z0-9])').test(s)),0)*2)
 if(t?.required!=null){const values=nominals(row.title||row.name,t.family);score+=values.includes(t.required)?(values.length===1?130:75):values.length?-60:0}
 if(t?.model)score+=matchesTarget(t,s)?120:0
 if(t?.potCode)score+=matchesTarget(t,s)?120:0
 if(t?.board||t?.dims||t?.pair||t?.polarity||t?.gauge||t?.mass)score+=matchesTarget(t,s)?80:0
 if(t?.family==='jack'&&t.mono){const stereo=/\b(?:trs|stereo|estereo|3 polos?|3 poles?)\b/.test(s);if(stereo)score-=45;if(/\b(?:painel|panel|chassi|chassis)\b/.test(s))score+=20;if(/\b(?:6[.,]35\s*(?:mm)?|p10|1\/4)\b/.test(s))score+=15}
 if(t?.family==='wire'){if(/\b(?:solid core|solid wire|fio rigido|fio solido)\b/.test(s))score+=45;if(/\b(?:insulated|isolado|isolamento)\b/.test(s))score+=15;if(/\b(?:stranded|multifilar|bare wire|fio nu)\b/.test(s))score-=100}
 if(t?.family==='solder'&&/\b(?:flux core|rosin core|resin core|resina|com fluxo|nucleo de resina)\b/.test(s))score+=40
 if(t?.throughHole&&THT.test(s))score+=35
 if(t?.throughHole&&SMD.test(s))score-=50
 // Card display price is only a discovery signal, never a verified variant or pack price.
 // Favor reasonable package outlay without letting a cheap incompatible part beat an exact nominal.
 if(Number.isSafeInteger(row.priceCents)&&row.priceCents>0)score+=10-Math.min(22,6*Math.log10(1+row.priceCents/100))
 // Verified visible marketplace evidence only, capped below any compatibility signal.
 const q=row.quality
 if(q&&['AliExpress visible listing','AliExpress visible product'].includes(q.source)&&q.evidence&&Number.isFinite(Date.parse(q.observedAt))){
  const rating=Number(q.rating),reviews=Math.max(0,q.reviewCount??q.reviewCountLowerBound??0),sales=Math.max(0,q.soldCount??q.soldCountLowerBound??q.orderCount??q.orderCountLowerBound??0)
  if(q.rating!=null&&Number.isFinite(rating)&&rating>=1&&rating<=5)score+=(rating-3)*8*(reviews/(reviews+20))
  score+=Math.min(7,2*Math.log10(1+reviews))+Math.min(7,2*Math.log10(1+sales))
 }
 return score
}
const GROUP='[data-role="sku-group"],[role="radiogroup"][class*="sku"],[class*="sku-property"],[class*="sku--property"],[class*="sku--itemList"],[class*="sku-item--list"]'
const OPTION='[data-role="sku-option"],[role="radio"],[role="option"],[class*="sku-item--item"],[class*="sku-item--text"],[class*="sku-item--image"],'+GROUP.split(',').map(x=>x+' button').join(',')
// Gather only visible SKU-specific controls. Native AliExpress hashed classes often omit a
// named group; use their common immediate sibling container, never a surrounding product panel.
function skuSnapshot({group,option,bind=null}){
 const visible=e=>!e.closest('[hidden],[aria-hidden="true"],[inert]')&&!!e.getClientRects().length&&e.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===true
 const safe=e=>!e.closest('a,form,[class*="cart" i],[class*="checkout" i],[class*="recommend" i],[class*="related" i],[class*="review" i]')&&!(e.tagName==='BUTTON'&&(e.form||e.hasAttribute('form')||e.hasAttribute('formaction')||e.type==='reset'))
 const all=Array.from(document.querySelectorAll(option))
 if(all.length>300)return bind?null:{groups:[],overflow:true}
 const nodes=all.filter(e=>visible(e)&&safe(e)&&(e.closest(group)||e.className?.toString().includes('sku-item--'))&&!all.some(other=>other!==e&&other.contains(e)&&visible(other)&&safe(other)))
 const owner=e=>e.closest(group)||e.parentElement
 let incomplete=false
 const groups=new Map()
 for(const e of nodes){
  const g=owner(e);if(!g||g===document.body||g===document.documentElement)continue
  const native=e.className?.toString().includes('sku-item--')
  if(!e.closest(group)&&!native)continue
  // CSS opacity and hidden descendant text can satisfy DOM 'visible' checks
  // without presenting the selected option to the operator. Fail closed.
  if(Array.from(e.querySelectorAll('*')).some(child=>(child.innerText||child.textContent||'').trim()&&!visible(child))){incomplete=true;continue}
  const label=(e.getAttribute('title')||e.getAttribute('aria-label')||Array.from(e.querySelectorAll('[title]')).find(visible)?.getAttribute('title')||e.innerText||Array.from(e.querySelectorAll('img')).find(visible)?.alt||e.alt||'').trim()
  if(!label||label.length>120){incomplete=true;continue}
  const photos=(e.matches('img')?[e]:Array.from(e.querySelectorAll('img'))).filter(visible)
  const image=photos.length===1?photos[0]:null
  const info={index:all.indexOf(e),label,disabled:e.matches('[disabled],[aria-disabled="true"]')||/disabled|sold-out|unavailable/i.test(e.className),selected:e.matches('[aria-selected="true"],[aria-checked="true"],[aria-pressed="true"],[data-selected="true"]')||/(?:--selected(?:--|\b)|--active(?:--|\b)|\bselected\b)/.test(e.className),image:image?.currentSrc||image?.src||image?.getAttribute('data-src')||null}
  if(!groups.has(g))groups.set(g,[]);groups.get(g).push(info)
 }
 const snapshot={groups:[...groups.values()].filter(x=>x.length),overflow:incomplete||groups.size>20}
 if(!bind)return snapshot
 // Return the actual revalidated node, never a selector index that can
 // resolve to a different control between observation and the click.
 const shape=snapshot.groups.map(g=>g.map(({index,label,selected,disabled})=>({index,label,selected,disabled})))
 if(snapshot.overflow||JSON.stringify(shape)!==JSON.stringify(bind.shape))return null
 const hits=snapshot.groups[bind.axis]?.filter(x=>x.index===bind.index&&x.label===bind.label&&!x.disabled&&!x.selected)||[]
 return hits.length===1?all[bind.index]:null
}
async function inspectSku(page){const result=await page.evaluate(skuSnapshot,{group:GROUP,option:OPTION});return Array.isArray(result?.groups)?result:{groups:[],overflow:true}}
async function clickSku(page,current,axis,choice){
 const shape=current.groups.map(g=>g.map(({index,label,selected,disabled})=>({index,label,selected,disabled})))
 const handle=await page.evaluateHandle(skuSnapshot,{group:GROUP,option:OPTION,bind:{axis,index:choice.index,label:choice.label,shape}})
 try{
  const target=handle.asElement()
  if(!target)return false
  await target.click({timeout:2500})
  return true
 }finally{await handle.dispose()}
}
function exactTitle(t,title){
 const s=normalize(title)
 if(!relevantTitle(t,s)||!FAMILY[t.family]?.test(s)||!matchesTarget(t,title))return false
 if(t.family==='wire'&&(!/\b(?:solid core|solid wire|fio rigido|fio solido)\b/.test(s)||!/\b(?:insulated|isolado|isolamento)\b/.test(s)||!measure(s,'length')||measure(s,'length')<(t.length||1)))return false
 if(t.family==='solder'&&!/\b(?:flux core|rosin core|resin core|nucleo de resina|com fluxo)\b/.test(s))return false
 if(t.family==='jack'&&(/\b(?:trs|stereo|estereo|male|macho|masculino)\b/.test(s)||!/\b(?:6[.,]35\s*(?:mm)?|6[.,]5\s*(?:mm)?|p10|1\/4)\b/.test(s)))return false
 return true
}
function onlyPack(label){return /^(?:(?:pack of|package of|pacote de|lote de)\s+)?\d{1,5}\s*(?:pcs?|pces?|pieces?|pecas?|piezas?|unidades?|units?)$/i.test(normalize(label).trim())?parseQuantity(label):null}
function selectedSkuEvidence(snapshot){
 const groups=snapshot?.groups||[]
 if(snapshot?.overflow||!groups.length)return null
 const selected=groups.map(group=>group.filter(option=>option.selected))
 if(selected.some(group=>group.length!==1||group[0].disabled))return null
 const values=selected.flat(),labels=values.map(x=>x.label)
 if(new Set(labels).size!==labels.length||labels.join(' / ').length>120)return null
 const images=[...new Set(values.map(x=>safeImage(x.image)).filter(Boolean))]
 return {label:labels.join(' / '),image:images.length===1?images[0]:null,labels}
}
// Choose only typed material axes. Keep the existing color or diameter.
function materialPlan(target,snap,title){
 const wire=target.family==='wire'
 if(!selectedSkuEvidence(snap)||!listingFamily(wire?'WIRE':'SOLDER',title))return null
 const choices=new Map(),axes=new Set(),order=[]
 for(const [i,group] of snap.groups.entries()){
  const labels=group.map(x=>normalize(x.label).trim())
  const all=re=>labels.every(label=>re.test(label))
  const enabled=group.filter(x=>!x.disabled)
  let kind,options
  if(wire&&all(/^\d{1,2}\s*awg$/)){
   kind='gauge';options=enabled.filter(x=>matchesTarget(target,x.label))
  }else if(wire&&all(/^\d+(?:[.,]\d+)?\s*(?:meters?|metres?|metros?|cm|m)$/)){
   const length=x=>measure(x.label,'length')
   const shortest=Math.min(...enabled.map(length).filter(n=>n>=(target.length||1)))
   kind='length';options=enabled.filter(x=>length(x)===shortest)
  }else if(wire&&all(/^(?:white|black|blue|green|red|yellow|orange|brown|gr[ae]y|purple|pink|branco|preto|azul|verde|vermelho|amarelo|laranja|marrom|cinza|roxo)$/)){
   kind='color';options=enabled.filter(x=>x.selected)
  }else if(!wire&&all(/^\d+(?:[.,]\d+)?\s*g$/)){
   kind='mass';options=enabled.filter(x=>matchesTarget(target,x.label))
  }else if(!wire&&all(/^(?:\d+\s*pcs?\s*-\s*)?\d+(?:[.,]\d+)?\s*mm(?: tin wire| solder wire)?$/)){
   kind='diameter';options=enabled.filter(x=>x.selected&&!/^(?!1\s*pc)\d+\s*pcs?/i.test(x.label))
  }else return null
  if(axes.has(kind)||options.length!==1)return null
  axes.add(kind);choices.set(i,options[0].label)
  if(kind==='gauge'||kind==='mass')order.unshift(i)
  else order.push(i)
 }
 if(wire?!(axes.has('gauge')&&axes.has('length')):!(axes.has('mass')&&axes.has('diameter')))return null
 return {choices,order}
}
function ratingPlan(target,snap,title){
 if(!target.required||!target.requested||!selectedSkuEvidence(snap)||
    !relevantTitle(target,title)||!FAMILY[target.family]?.test(normalize(title)))return null
 const axes=new Map()
 for(const [i,group] of snap.groups.entries()){
  const available=group.filter(x=>!x.disabled)
  let kind,options
  if(group.every(x=>ratingValue(x.label,target.family)>0)){
   kind='rating';options=available.filter(x=>ratingValue(x.label,target.family)===target.requested)
  }else if(group.every(x=>onlyPack(x.label)!=null)){
   const min=Math.min(...available.map(x=>onlyPack(x.label)))
   kind='pack';options=available.filter(x=>onlyPack(x.label)===min)
  }else{
   kind='nominal';options=available.filter(x=>matchesTarget(target,x.label))
   if(options.some(x=>requestedRating(x.label,target.family)))return null
  }
  if(axes.has(kind)||options.length!==1)return null
  axes.set(kind,{i,label:options[0].label})
 }
 if(!axes.has('nominal')||!axes.has('rating'))return null
 if(axes.has('pack')&&parseQuantity(axes.get('nominal').label)!=null)return null
 const ordered=['nominal','rating','pack'].filter(k=>axes.has(k)).map(k=>axes.get(k))
 return {choices:new Map(ordered.map(x=>[x.i,x.label])),order:ordered.map(x=>x.i)}
}
// Support an independent exact nominal/model axis and a distinct explicit pack
// axis. Unknown or unobserved axes must never be guessed, nor purchased.
async function chooseIndependentPackSku(page,target,guard,snap,evidence){
 if(snap.overflow||snap.groups.length!==2||!selectedSkuEvidence(snap))return {...evidence,status:'multi_axis'}
 const plans=snap.groups.map((group,index)=>({group,index,pack:group.every(x=>onlyPack(x.label)!=null),exact:group.filter(x=>!x.disabled&&matchesTarget(target,x.label))}))
 const packs=plans.filter(x=>x.pack),specs=plans.filter(x=>!x.pack)
 if(packs.length!==1||specs.length!==1||specs[0].exact.length!==1)return {...evidence,status:'multi_axis'}
 const spec=specs[0],pack=packs[0],available=pack.group.filter(x=>!x.disabled)
 if(!available.length)return {...evidence,status:'unresolved'}
 const min=Math.min(...available.map(x=>onlyPack(x.label))),packMatches=available.filter(x=>onlyPack(x.label)===min)
 if(packMatches.length!==1)return {...evidence,status:'no_unique_match'}
 const choices=new Map([[spec.index,spec.exact[0].label],[pack.index,packMatches[0].label]])
 return applyAxisPlan(page,guard,snap,evidence,choices,[spec.index,pack.index],'exact-option-independent-pack')
}
async function applyAxisPlan(page,guard,snap,evidence,choices,order,selectionBasis){
 const unchanged=now=>!now.overflow&&now.groups.length===snap.groups.length&&now.groups.every((g,i)=>
  g.length===snap.groups[i].length&&g.every((x,j)=>x.label===snap.groups[i][j].label))
 const labels=snap.groups.map((_,i)=>choices.get(i))
 if(labels.join(' / ').length>120)return {...evidence,status:'unresolved'}
 let changed=false
 // Select the exact specification before the pack because it can change offer availability.
 for(const axis of order){
  await guard(page)
  const current=await inspectSku(page)
  if(!unchanged(current)||!selectedSkuEvidence(current))return {...evidence,status:'unresolved'}
  const g=current.groups[axis]
  const matches=g.filter(x=>x.label===choices.get(axis)&&!x.disabled)
  if(matches.length!==1)return {...evidence,status:'unresolved'}
  const option=matches[0]
  if(option.selected)continue
  if(!await clickSku(page,current,axis,option))return {...evidence,status:'unresolved'}
  changed=true
  let verified=false
  for(let i=0;i<10;i++){
   await new Promise(r=>setTimeout(r,250));await guard(page)
   const again=await inspectSku(page),sel=unchanged(again)&&again.groups[axis].filter(x=>x.selected&&!x.disabled)
   if(sel&&sel.length===1&&sel[0].label===choices.get(axis)){verified=true;break}
  }
  if(!verified)return {...evidence,status:'unresolved'}
 }
 await guard(page)
 const final=await inspectSku(page),actual=unchanged(final)&&selectedSkuEvidence(final)
 if(!actual||actual.label!==labels.join(' / '))return {...evidence,status:'unresolved'}
 return {...evidence,status:changed?'matched':'already_selected',selectedVariant:actual.label,selectedVariantImage:actual.image,selectionBasis}
}
async function chooseSku(page,target,guard,{title=''}={}){
 const evidence={term:target?.term||'',signature:target?.signature||null,status:'unsupported',selectedVariant:null}
 if(!target?.signature)return evidence
 if(!target.required&&!target.model&&!target.board&&!target.polarity&&!target.pair&&!target.dims&&!target.potCode&&!target.gauge&&!target.mass)return {...evidence,status:'unresolved'}
 const snap=await inspectSku(page),visible=snap.groups
 if(snap.overflow)return {...evidence,status:'multi_axis'}
 if(target.gauge||target.mass){
  if(!relevantTitle(target,title))return {...evidence,status:'unresolved'}
  if(visible.length===2||visible.length===3){
   const plan=materialPlan(target,snap,title)
   if(plan)return applyAxisPlan(page,guard,snap,evidence,plan.choices,plan.order,'exact-material-axes')
  }
 }
 if(target.requested&&[2,3].includes(visible.length)){
  const plan=ratingPlan(target,snap,title)
  if(plan)return applyAxisPlan(page,guard,snap,evidence,plan.choices,plan.order,'exact-nominal-rating')
 }
 if(visible.length===2)return chooseIndependentPackSku(page,target,guard,snap,evidence)
 if(visible.length!==1)return {...evidence,status:visible.length?'multi_axis':'not_found'}
 const conflict=g=>g.filter(x=>x.selected).length>1||g.some(x=>x.selected&&x.disabled)
 if(conflict(visible[0]))return {...evidence,status:'unresolved'}
 const unchanged=now=>!now.overflow&&now.groups.length===1&&now.groups[0].length===visible[0].length&&now.groups[0].every((o,i)=>o.label===visible[0][i].label&&o.index===visible[0][i].index)
 let matches=visible[0].filter(x=>!x.disabled&&matchesTarget(target,x.label)),selectionBasis='exact-option'
 if(!matches.length&&target.potCode==='b100k'){
  matches=visible[0].filter(x=>!x.disabled&&linearPot(x.label,title));selectionBasis='linear-pot-title'
 }
 if(!matches.length&&exactTitle(target,title)&&visible[0].every(x=>onlyPack(x.label)!=null)){
  const packs=visible[0].filter(x=>!x.disabled),min=Math.min(...packs.map(x=>onlyPack(x.label)))
  matches=packs.filter(x=>onlyPack(x.label)===min);selectionBasis='exact-title-smallest-pack'
 }
 if(matches.length!==1)return {...evidence,status:'no_unique_match'}
 const info=matches[0],ok={...evidence,selectedVariant:info.label,selectionBasis,selectedVariantImage:safeImage(info.image)}
 if(info.selected)return selectedSkuEvidence(snap)?.label===info.label?{...ok,status:'already_selected'}:{...evidence,status:'unresolved'}
 await guard(page)
 const current=await inspectSku(page),before=current.groups.length===1&&current.groups[0].find(x=>x.index===info.index&&x.label===info.label&&!x.disabled)
 if(!before||!unchanged(current)||conflict(current.groups[0]))return {...evidence,status:'unresolved'}
 if(before.selected)return selectedSkuEvidence(current)?.label===info.label?{...ok,status:'already_selected'}:{...evidence,status:'unresolved'}
 if(!await clickSku(page,current,0,before))return {...evidence,status:'unresolved'}
 for(let i=0;i<10;i++){
  await new Promise(r=>setTimeout(r,250));await guard(page)
  const now=await inspectSku(page),selected=unchanged(now)&&selectedSkuEvidence(now)
  if(selected?.label===info.label){
   await new Promise(r=>setTimeout(r,650));await guard(page)
   const settled=await inspectSku(page),actual=unchanged(settled)&&selectedSkuEvidence(settled)
   if(!actual||actual.label!==info.label)return {...evidence,status:'unresolved'}
   return {...ok,status:'matched',selectedVariantImage:actual.image||ok.selectedVariantImage}
  }
 }
 return {...evidence,status:'unresolved'}
}
module.exports={parseTarget,matchesTarget,relevantTitle,discoveryScore,chooseSku,inspectSku,selectedSkuEvidence,exactTitle}
