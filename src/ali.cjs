const fs=require('fs'),Registro=require('./registro.cjs')
const root='https://pt.aliexpress.com', item=id=>root+'/item/'+id+'.html'
let tasks=fs.readFileSync('buscas.txt','utf8').trim().split(/\r?\n/).map(s=>s.split('|'))
if(process.argv.includes('--synth'))tasks=tasks.slice(0,13)
if(process.argv.includes('--audio'))tasks=tasks.slice(26,40)
if(process.argv.includes('--termo')){const q=process.argv.at(-1).trim();if(!q||q==='--termo')throw Error('Digite uma busca');tasks=[['Livre',q,q]]}
const queue=(process.argv.includes('--termo')?[1]:[1,2]).flatMap(i=>tasks.map(a=>({group:a[0],q:a[i]})))
const file='progresso.json'
const db=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)): {search:{},details:{}}
function catalog(){
 const rows={}
 for(const [id,title] of Object.entries(require('./links.json')))rows[id]={title,group:'v5'}
 for(const s of fs.readFileSync('historico.txt','utf8').split(/\r?\n/)){
 const [group,url,title]=s.split(' | '),id=url?.match(/item\/(\d+)/)?.[1]
 if(id)rows[id]={group:'Histórico • '+group,title}
 }
 for(const a of Object.values(db.search))for(const x of a)rows[x.id]=x
 return Object.entries(rows).map(([id,x])=>({...x,id,...db.details[id]}))
}
function save(){
 fs.writeFileSync(file+'.tmp',JSON.stringify(db));fs.renameSync(file+'.tmp',file)
 const html=fs.readFileSync('modelo.html','utf8').replace('/*DADOS*/',()=>JSON.stringify(catalog()).replaceAll('<','\\u003c'))
 fs.writeFileSync('../Painel.html',html)
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function read(p,t){
 const url=t.id?item(t.id):root+'/w/wholesale-'+encodeURIComponent(t.q.replaceAll(' ','-'))+'.html'
 await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000})
 for(let i=0;i<24;i++){
 await sleep(600)
 const u=new URL(p.url())
 if(!/(^|\.)aliexpress\.com$/.test(u.hostname)||u.protocol!=='https:')throw Error('Destino externo')
 if(/captcha|punish|login\.|signin|\/login/i.test(u.hostname+u.pathname)||await p.locator('iframe[src*="captcha" i]:visible,#nocaptcha:visible,input[type=password]:visible,[class*="captcha"]:visible').count()||await p.getByText(/slide to verify|deslize para verificar|verify you are human/i).first().isVisible())throw Error('VERIFICAR')
 if(t.id){
 if(u.pathname!='/item/'+t.id+'.html')continue
 const info=await p.evaluate(()=>{
 const pick=s=>Array.from(document.querySelectorAll(s),a=>a.getAttribute('title')||a.alt||a.innerText).filter(Boolean).slice(0,35).map(s=>s.trim().slice(0,120))
 return {name:pick('h1')[0],price:pick('[class*="price--current"],[class*="price-default--current"]')[0],options:pick('[class*="sku-item"] [title],[class*="sku-item"] img,[class*="sku-item--text"]'),shop:pick('[class*="store--name"]')[0]}
 })
 if(info.name&&(info.price||i>=8))return {...info,date:new Date().toISOString()}
 }else{
 const a=await p.evaluate(()=>Array.from(document.links,a=>({id:a.href.match(/\/item\/(\d+)\.html/)?.[1],title:(a.innerText||a.querySelector('img')?.alt||'').replace(/\s+/g,' ').slice(0,460)})).filter(x=>x.id&&x.title.length>8))
 if(a.length&&(i>3||a.length>=10))return [...new Map(a.map(x=>[x.id,{...x,group:t.group,date:new Date().toISOString()}])).values()]
 }
 }
 throw Error('Sem dados legíveis')
}
function products(){
 const seen=new Set(),out=[]
 for(let rank=0;rank<2;rank++)for(const a of tasks){
 const list=[...new Map(a.slice(1).flatMap(q=>db.search[q]||[]).map(x=>[x.id,x])).values()]
 const words=a[2].toLowerCase().split(' ')
 const score=x=>words.reduce((s,w)=>s+Number(x.title.toLowerCase().includes(w)),0)
 const x=list.sort((x,y)=>score(y)-score(x))[rank]
 if(x&&!seen.has(x.id)){seen.add(x.id);out.push(x)}
 }
 return out
}
async function run(){
 save()
 if(process.argv.includes('--offline'))return
 const rec=new Registro()
 const log=s=>{console.log(s);rec.txt('Relatorio.txt',s)}
 let b,p
 try{
 await require('./abrir.cjs')()
 b=await require('playwright-core').chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:12000})
 const ctx=b.contexts()[0]
 p=await ctx.newPage()
 for(const stage of ['buscas','produtos']){
 rec.stage=stage
 const batch=stage==='buscas'?queue:products()
 let n=0
 for(const t of batch){
 const table=t.id?db.details:db.search,key=t.id||t.q
 n++
 if(table[key])continue
 log(stage+' '+n+'/'+batch.length+' '+t.group+' '+key)
 for(let attempt=0;attempt<2;attempt++){
 try{
 if(p.isClosed())p=await ctx.newPage()
 table[key]=await read(p,t)
 save()
 await rec.shot(p,stage)
 break
 }catch(e){
 if(!b.isConnected()||e.code==='ENOSPC')throw e
 if(e.message==='VERIFICAR'){
 log('Verificação no Chrome. Resolva e aperte ENTER para retomar. S + ENTER para salvar e sair.')
 const rl=require('node:readline/promises').createInterface({input:process.stdin,output:process.stdout})
 let ans
 try{ans=await rl.question('> ')}finally{rl.close()}
 if(ans.trim().toLowerCase()==='s')return
 attempt--;continue
 }
 log('Tentativa '+(attempt+1)+' • '+e.message.split('\n')[0].split('?')[0])
 await sleep(1600)
 }
 }
 await sleep(1200)
 }
 }
 }finally{
 save()
 log(Object.keys(db.search).length+' buscas acumuladas, '+Object.keys(db.details).length+' produtos lidos. Confira variantes no Painel.html.')
 for(const f of [file,'../Painel.html'])fs.copyFileSync(f,rec.dir+'/'+require('path').basename(f))
 await b?.close().catch(()=>{})
 fs.cpSync('../docs',rec.dir+'/docs',{recursive:true});await rec.zip()
 }
}
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={db,read,products,save,catalog}
