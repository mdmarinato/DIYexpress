'use strict'
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[µμ]/g,'u').replace(/ω/gi,'ohm').toLowerCase()
function nominals(text,kind){const s=normalize(text),out=[]
 const re=kind==='resistor'?/\b(\d+(?:[.,]\d+)?)\s*(meg|[rkm])\s*(?:ohms?)?\b|\b(\d+)\s*ohms?\b/gi:kind==='inductor'?/\b(\d+(?:[.,]\d+)?)\s*(uh|mh|h)\b/gi:/\b(\d+(?:[.,]\d+)?)\s*(pf|nf|uf|mf)\b/gi
 for(const m of s.matchAll(re)){let value=Number((m[1]||m[3]).replace(',','.'));const unit=m[2]||'';value*=kind==='resistor'?({r:1,k:1000,m:1000000,meg:1000000}[unit]||1):(kind==='inductor'?({uh:1,mh:1000,h:1000000}[unit]||1):({pf:1,nf:1000,uf:1000000,mf:1000000000}[unit]||1));if(Number.isFinite(value))out.push(value)}
 return [...new Set(out)]
}
function parseTarget(term){
 const text=normalize(term)
 let family=/resistor|resistencia/.test(text)?'resistor':/capacitor|condensador/.test(text)?'capacitor':/inductor|indutor|choke|bobina/.test(text)?'inductor':/jumper|dupont/.test(text)?'jumper':/protoboard|breadboard|perfboard|isolated pad|placa perfurada/.test(text)?'board':/jack|conector.*6\.35|female.*socket/.test(text)?'jack':/potenciomet|potentiomet|wh148|\bb100k\b/.test(text)?'potentiometer':/diod|diode|1n4148/.test(text)?'diode':/battery holder|suporte.*pilha|porta.?pilha/.test(text)?'holder':/\baaa\b.*(?:batter|pilha|alcalin)|(?:batter|pilha|alcalin).*\baaa\b/.test(text)?'battery':/solder wire|rosin flux|fio de solda|estanho.*solda/.test(text)?'solder':/hookup wire|solid core|\bawg\b|fio.*isolad|fio rigido/.test(text)?'wire':/\b(?:cd\d{4}|lm\d+|ne\d+|tl\d+)\w*/.test(text)?'chip':null
 const values=['resistor','capacitor','inductor'].includes(family)?nominals(text,family):[]
 const model=text.match(/\b(?:cd\d{4}[a-z]*|lm\d+[a-z]*|ne\d+[a-z]*|tl\d+[a-z]*|1n4148)\b/)?.[0]||null
 const board=text.match(/\b(170|400|830)[ -]*(?:points?|pontos?|holes?|furos?)\b/)?.[1]||null
 const pair=(v=>{const m=v.match(/\b(male|female|macho|femea|m|f)\s*(?:to|para|[-/])?\s*(male|female|macho|femea|m|f)\b/);return m?[m[1],m[2]].map(x=>['male','macho','m'].includes(x)?'m':'f').sort().join(''):null})(text)
 const dims=family==='board'?text.match(/\b(\d{2,3})\s*[x×]\s*(\d{2,3})\s*mm\b/)?.slice(1).sort().join('x')||null:null
 const polarity=family==='jack'?(/\b(?:female|femea)\b/.test(text)?'female':/\b(?:male|macho)\b/.test(text)?'male':null):null
 const mono=family==='jack'&&/\b(?:mono|ts)\b/.test(text)
 const required=values.length===1?values[0]:null
 const potCode=family==='potentiometer'?text.match(/\b[ab]\d+(?:k|m)\b/)?.[0]||null:null
 const throughHole=/\b(?:through[ -]?hole|tht|axial|radial|pinos? passantes|furo passante)\b/.test(text)
 const signature=family&&(required!=null||model||board||polarity||pair||dims||potCode)?[family,required,model,board,polarity,mono,pair,dims,potCode,throughHole].join('|'):null
 return {term:String(term||'').slice(0,100),family,required,model,board,polarity,mono,pair,dims,potCode,throughHole,signature:signature||null}
}
function matchesTarget(t,label){
 const s=normalize(label)
 if(!t?.family||!s||/\b(?:cart|checkout|purchase|buy now|carrinho|comprar|login)\b/.test(s))return false
 if(t.required!=null){const nums=nominals(s,t.family);return nums.length===1&&nums[0]===t.required}
 if(t.potCode)return new RegExp('(?:^|[^a-z0-9])'+t.potCode+'(?:$|[^a-z0-9])','i').test(s)
 if(t.model){return new RegExp('(?:^|[^a-z0-9])'+t.model+'(?:$|[^a-z0-9])','i').test(s)}
 if(t.dims){const d=s.match(/\b(\d{2,3})\s*[x×]\s*(\d{2,3})\s*mm\b/)?.slice(1).sort().join('x');return d===t.dims}
 if(t.family==='jumper'&&t.pair){const m=s.match(/\b(male|female|macho|femea|m|f)\s*(?:to|para|[-/])?\s*(male|female|macho|femea|m|f)\b/);return !!m&&[m[1],m[2]].map(x=>['male','macho','m'].includes(x)?'m':'f').sort().join('')===t.pair}
 if(t.board)return new RegExp('\\b'+t.board+'\\s*(?:points?|pontos?|holes?|furos?)?\\b').test(s)&&!/\b(?:170|400|830)\b.*\b(?:170|400|830)\b/.test(s)
 if(t.family==='jack'&&t.polarity){const polar=t.polarity==='female'?/\b(?:female|femea)\b/:/\b(?:male|macho)\b/;return polar.test(s)&&(!t.mono||/\b(?:mono|ts)\b/.test(s))&&!/\b(?:cable|cabo|extension|extensao)\b/.test(s)}
 return false
}
const FAMILY={jumper:/jumper|dupont|cabo.*protoboard|fio.*protoboard/,board:/protoboard|breadboard|solderless|perfboard|isolated pad|pcb universal|placa perfurada|ilhas? isoladas?/,jack:/jack|connector|conector|socket|plug/,resistor:/resistor|resistencia|ohm/,capacitor:/capacitor|condensador|\b[0-9]+\s*(?:pf|nf|uf)\b/,inductor:/inductor|indutor|bobina|choke|\b[0-9]+\s*(?:uh|mh)\b/,potentiometer:/potenciomet|potentiomet|wh148|\b[ab]\d+k\b/,holder:/battery holder|suporte.*pilha|porta.?pilha/,battery:/\baaa\b.*(?:batter|pilha|alcalin)|(?:batter|pilha|alcalin).*\baaa\b/,solder:/solder wire|rosin|flux core|fio de solda|estanho.*solda/,wire:/hookup wire|solid core|\bawg\b|fio.*isolad|fio rigido/,diode:/diode|diodo|1n4148/,chip:/integrated circuit|circuito integrado|\b(?:cd\d{4}|lm\d+|ne\d+|tl\d+)\w*/}
const SMD=/\b(?:smd|smt|surface mount|montagem superficial|0402|0603|0805|1206|1812|2220)\b/
const THT=/\b(?:through[ -]?hole|tht|axial|radial|furo passante|pinos? passantes)\b/
function relevantTitle(t,title){
 const s=normalize(title)
 if(/\b(?:sueter|sweater|calca|vestido|feminino|women|woman|wool|roupa|clothing|hoodie|knitwear|harem)\b/.test(s))return false
 if(!t?.family)return true
 if(t.throughHole&&SMD.test(s)&&!THT.test(s))return false
 if(t.family==='jumper'&&!FAMILY.jumper.test(s)&&/\b(?:kit|conjunto|set)\b/.test(s))return false
 if(t.family==='jack'&&/\b(?:extensao|extension|cabo|cable)\b/.test(s))return false
 if(t.family==='battery'&&FAMILY.holder.test(s))return false
 const known=Object.entries(FAMILY).filter(([,re])=>re.test(s)).map(([k])=>k)
 return !FAMILY[t.family]||!known.length||known.includes(t.family)
}
function discoveryScore(t,row={}){
 const s=normalize(row.title||row.name),term=normalize(t?.term)
 if(!relevantTitle(t,s))return -1e6
 let score=FAMILY[t?.family]?.test(s)?100:0
 const words=[...new Set(term.split(/[^a-z0-9]+/).filter(x=>x.length>=3))]
 score+=Math.min(20,words.reduce((n,w)=>n+Number(new RegExp('(?:^|[^a-z0-9])'+w+'(?:$|[^a-z0-9])').test(s)),0)*2)
 if(t?.required!=null){const values=nominals(s,t.family);score+=values.includes(t.required)?(values.length===1?130:75):values.length?-60:0}
 if(t?.model)score+=matchesTarget(t,s)?120:0
 if(t?.potCode)score+=matchesTarget(t,s)?120:0
 if(t?.board||t?.dims||t?.pair||t?.polarity)score+=matchesTarget(t,s)?80:0
 if(t?.throughHole&&THT.test(s))score+=35
 if(t?.throughHole&&SMD.test(s))score-=50
 // Verified visible marketplace evidence only, capped below any compatibility signal.
 const q=row.quality
 if(q&&['AliExpress visible listing','AliExpress visible product'].includes(q.source)&&q.evidence&&q.observedAt){const rating=Number(q.rating),reviews=q.reviewCount??q.reviewCountLowerBound??0,sales=q.soldCount??q.soldCountLowerBound??q.orderCount??q.orderCountLowerBound??0;score+=Math.min(4,Number.isFinite(rating)?rating/2:0)+Math.min(2,Math.log10(1+Math.max(0,reviews)))+Math.min(2,Math.log10(1+Math.max(0,sales)))}
 return score
}
const GROUP='[data-role="sku-group"],[role="radiogroup"][class*="sku"],[class*="sku-property"],[class*="sku--property"],[class*="sku--itemList"],[class*="sku-item--list"]'
const OPTION='[data-role="sku-option"],button,[role="radio"],[role="option"],[class*="sku-item--item"]'
async function chooseSku(page,target,guard){
 const evidence={term:target?.term||'',signature:target?.signature||null,status:'unsupported',selectedVariant:null}
 if(!target?.signature)return evidence
 if(!target.required&&!target.model&&!target.board&&!target.polarity&&!target.pair&&!target.dims&&!target.potCode)return {...evidence,status:'unresolved'}
 const groups=page.locator(GROUP),visible=[]
 for(let i=0,n=await groups.count();i<n&&n<=20;i++){const g=groups.nth(i);if(await g.isVisible()&&await g.locator(OPTION).count()&&!await g.evaluate((e,{group,option})=>Array.from(e.querySelectorAll(group)).some(q=>q.getClientRects().length&&q.querySelector(option)),{group:GROUP,option:OPTION}))visible.push(g)}
 if(visible.length!==1)return {...evidence,status:visible.length?'multi_axis':'not_found'}
 const opts=visible[0].locator(OPTION),matches=[]
 for(let i=0,n=await opts.count();i<n&&n<=150;i++){
  const opt=opts.nth(i);if(!await opt.isVisible())continue
  const info=await opt.evaluate((e,selector)=>({nested:!!e.parentElement?.closest(selector),label:e.getAttribute('title')||e.getAttribute('aria-label')||e.innerText||e.querySelector('img')?.alt||'',disabled:e.matches('[disabled],[aria-disabled="true"]')||/disabled|sold-out|unavailable/i.test(e.className),selected:e.matches('[aria-selected="true"],[aria-checked="true"]')||/(?:--selected|--active|\bselected\b)/.test(e.className),safe:!e.closest('a,[class*="cart"],[class*="checkout"],[class*="recommend"],[class*="related"]')}),OPTION)
  if(!info.nested&&info.safe&&!info.disabled&&matchesTarget(target,info.label))matches.push({opt,info})
 }
 if(matches.length!==1)return {...evidence,status:'no_unique_match'}
 const {opt,info}=matches[0];if(info.selected)return {...evidence,status:'already_selected',selectedVariant:info.label}
 await guard(page)
 const label=await opt.evaluate(e=>e.getAttribute('title')||e.getAttribute('aria-label')||e.innerText||e.querySelector('img')?.alt||'')
 if(label!==info.label||!matchesTarget(target,label)||!await opt.isVisible())return {...evidence,status:'unresolved'}
 await opt.click({timeout:2500})
 for(let i=0;i<10;i++){
  await new Promise(r=>setTimeout(r,250));await guard(page)
  const selected=await opt.evaluate(e=>e.matches('[aria-selected="true"],[aria-checked="true"]')||/(?:--selected|--active|\bselected\b)/.test(e.className)).catch(()=>false)
  if(selected){await new Promise(r=>setTimeout(r,650));await guard(page);return {...evidence,status:'matched',selectedVariant:label}}
 }
 return {...evidence,status:'unresolved'}
}
module.exports={parseTarget,matchesTarget,relevantTitle,discoveryScore,chooseSku}
