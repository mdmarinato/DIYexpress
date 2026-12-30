'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright-core')
const {makeServer}=require('./server.cjs')
const {createCrawler}=require('./ali.cjs')
const chrome=process.env.CHROME_PATH
test('server loopback, session, state, strict actions',async()=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'diyexpress-server-'));fs.mkdirSync(path.join(dir,'src'));fs.writeFileSync(path.join(dir,'Painel.html'),'test')
 const crawler=createCrawler({file:path.join(dir,'src','progress.json'),render:false,delay:0,reader:async()=>[]})
 const app=makeServer({root:dir,crawler});const url=await app.listen(),origin=new URL(url).origin
 try{
  assert.equal((await fetch(url)).status,200)
  assert.equal((await fetch(url+'api/session',{headers:{Origin:'https://other.example'}})).status,403)
  const {token}=await (await fetch(url+'api/session')).json()
  const post=(route,data,headers={})=>fetch(url+'api/'+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-DIYexpress-Session':token,...headers},body:JSON.stringify(data)})
  assert.equal((await post('command',{action:'openUrl',url:'https://example.com'})).status,400)
  assert.equal((await post('command',{action:'start',groups:['unknown']})).status,400)
  assert.equal((await post('command',{action:'cancel'},{'X-DIYexpress-Session':'bad'})).status,403)
  assert.equal((await post('variant',{confirmed:false,id:'12345678',name:'foo',cents:12,quantity:1})).status,400)
  assert.equal((await post('variant',{confirmed:true,id:'12345678',name:'foo',cents:12,quantity:1})).status,200)
  assert.equal((await post('state',{lots:[],stock:{BOARD:1},selected:['Synth'],cep:'12345'})).status,200)
  assert.equal((await (await fetch(url+'api/state')).json()).data.cep,undefined)
  assert.equal((await fetch(url+'src/estado-local.json')).status,404)
 }finally{app.close();fs.rmSync(dir,{recursive:true,force:true})}
})
test('desktop and mobile real Chromium: offline flow, kits, lot form, stock only, budgets', {skip:!chrome}, async()=>{
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:840}});const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Painel.html')).href)
  await p.getByRole('button',{name:'▥ Ritmo',exact:false}).waitFor()
  assert.equal(await p.locator('.sound[aria-pressed=true]').count(),1)
  assert.equal(await p.locator('#candidateCount').textContent(),'93 candidatos')
  await p.screenshot({path:path.resolve(__dirname,'../docs/screens/desktop.png'),fullPage:true})
  await p.locator('#goFind').click();assert.equal(await p.locator('article').count(),24)
  await p.locator('#kind').selectOption('kit');assert.ok(await p.locator('article').count()>0)
  assert.ok((await p.locator('article .pill').first().textContent()).includes('KIT'))
  await p.screenshot({path:path.resolve(__dirname,'../docs/screens/catalogo.png')})
  await p.locator('#newLot').click();await p.locator('#lotName').fill('Kit sintético de teste');await p.locator('#lotId').fill('12345678');await p.locator('#variant').fill('Kit teste');await p.locator('#lotPrice').fill('15.00');await p.locator('#part-BOARD').fill('1');await p.locator('#confirmed').check();await p.getByRole('button',{name:'Salvar oferta conferida'}).click();assert.equal(await p.locator('#lotCount').textContent(),'1')
  await p.locator('#compare').click();assert.ok((await p.locator('#plans').textContent()).includes('Nenhum'))
  await p.locator('.nav [data-step="1"]').click();await p.locator('#cap').fill('0');await p.locator('#stock').locator('xpath=..').locator('summary').click()
  await p.evaluate(()=>{for(const i of document.querySelectorAll('#stock input'))i.value='20';document.getElementById('externalOk').checked=true})
  await p.locator('.nav [data-step="3"]').click();assert.match(await p.locator('#plans').textContent(),/R\$ 0,00/);assert.match(await p.locator('#plans').textContent(),/Remontagens: 9/)
  await p.locator('.nav [data-step="1"]').click();await p.locator('#cap').fill('200.01');await p.locator('.nav [data-step="3"]').click();assert.match(await p.locator('#resultNotice').textContent(),/Teto inválido/)
  await p.locator('.nav [data-step="1"]').click();await p.locator('#cap').fill('200');await p.locator('#soundCards button').last().click();await p.locator('.nav [data-step="3"]').click();assert.match(await p.locator('#plans').textContent(),/Tocam juntos: 3/)
  assert.deepEqual(errors,[])
  const m=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true});await m.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Painel.html')).href);await m.getByRole('button',{name:'▥ Ritmo',exact:false}).waitFor();assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await m.screenshot({path:path.resolve(__dirname,'../docs/screens/mobile.png'),fullPage:true})
 }finally{await browser.close()}
})
