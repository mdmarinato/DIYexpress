'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright-core')
const {makeServer}=require('./server.cjs')
const {createCrawler}=require('./crawler.cjs')
const chrome=process.env.CHROME_PATH
test('Servidor restrito, sessão, estado e comandos',async()=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'diyexpress-server-'));fs.mkdirSync(path.join(dir,'src'));fs.writeFileSync(path.join(dir,'Dashboard.html'),'test')
 const crawler=createCrawler({file:path.join(dir,'src','progress.json'),render:false,delay:0,reader:async()=>[]})
 const app=makeServer({root:dir,crawler});const url=await app.listen(),origin=new URL(url).origin
 try{
  assert.equal((await fetch(url)).status,200)
  assert.equal((await fetch(url+'api/session',{headers:{Origin:'https://other.example'}})).status,403)
  const {token}=await (await fetch(url+'api/session')).json()
  const post=(route,data,headers={})=>fetch(url+'api/'+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-DIYexpress-Session':token,...headers},body:JSON.stringify(data)})
  assert.equal((await post('command',{action:'openUrl',url:'https://example.com'})).status,400)
  assert.equal((await post('command',{action:'start',groups:['unknown']})).status,400);assert.equal((await post('command',{action:'start',term:'kit',cep:'000'})).status,400)
  assert.equal((await post('command',{action:'start',term:'kit',country:'US',postalCode:'ABCDE'})).status,400)
  assert.equal((await post('command',{action:'cancel'},{'X-DIYexpress-Session':'bad'})).status,403)
  assert.equal((await post('variant',{confirmed:false,id:'12345678',name:'foo',cents:12,quantity:1})).status,400)
  assert.equal((await post('variant',{confirmed:true,id:'12345678',name:'foo',cents:12,quantity:1})).status,200)
  const lot={confirmed:true,id:'12345679',name:'10 pcs',cents:1000,quantity:10,shippingCents:300,taxCents:200,discountCents:100,deliveredCents:1400}
  assert.equal((await post('variant',{...lot,discountApplied:false})).status,400)
  assert.equal((await post('variant',{...lot,discountApplied:true,discountCents:null})).status,400)
  assert.equal((await post('variant',{...lot,discountApplied:true})).status,200)
  const recorded=crawler.catalog().find(x=>x.id===lot.id)
  assert.equal(recorded.variants[0].taxCents,200)
  assert.equal(recorded.variants[0].discountCents,100)
  assert.equal(recorded.variants[0].discountApplied,true)
  assert.equal(recorded.offers[0].totalCents,1400)
  assert.equal((await post('variant',{...lot,discountApplied:true,deliveredCents:1399})).status,400)
  assert.equal(crawler.catalog().find(x=>x.id===lot.id).offers[0].totalCents,1400)

  assert.equal((await post('state',{lots:[],stock:{BOARD:1},selected:['Synth'],buildAssembly:'breadboard',cep:'12345'})).status,200)
  const state=(await(await fetch(url+'api/state')).json()).data;assert.equal(state.cep,undefined);assert.equal(state.buildAssembly,'breadboard')
  assert.equal((await fetch(url+'src/app-state.json')).status,404)
 }finally{app.close();fs.rmSync(dir,{recursive:true,force:true})}
})
test('Chromium real: desktop, celular, kit, estoque, orçamento e circuito', {skip:!chrome}, async()=>{
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:840}});const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href);await p.locator('#expertToggle').click();await p.locator('#language').selectOption('pt-BR')
  await p.locator('#equipmentSelect').waitFor();await p.locator('#equipmentSelect').selectOption('Filtro');await p.locator('#equipmentAssembly').selectOption('breadboard');assert.equal(await p.locator('#kitPieces').textContent(),'7');await p.locator('#goFind').click();assert.match(await p.locator('#directQuote').textContent(),/Filtro/);assert.match(await p.locator('#quoteAmount').textContent(),/Pendente/);assert.ok(await p.locator('#quoteItems a[href*=wholesale]').count()>0);await p.locator('.nav [data-step="1"]').click();await p.locator('#workbenchMode').click();await p.getByRole('button',{name:'▥ Ritmo',exact:false}).waitFor()
  assert.equal(await p.locator('.sound[aria-pressed=true]').count(),1)
  assert.equal(await p.locator('#candidateCount').textContent(),'93 candidatos');assert.ok(Number(await p.locator('#kitPieces').textContent())>0);assert.ok(Number(await p.locator('#kitMissing').textContent())>0)
  await p.screenshot({path:path.resolve(__dirname,'../dist/screens/desktop.png'),fullPage:true})
  await p.locator('#goFind').click();assert.equal(await p.locator('article').count(),24)
  await p.locator('#kind').selectOption('kit');assert.ok(await p.locator('article').count()>0)
  assert.ok((await p.locator('article .pill').first().textContent()).includes('KIT'))
  await p.screenshot({path:path.resolve(__dirname,'../dist/screens/catalog.png')})
  await p.locator('#newLot').click();await p.locator('#lotName').fill('Kit sintético de teste');await p.locator('#lotId').fill('12345678');await p.locator('#variant').fill('Kit teste');await p.locator('#lotPrice').fill('15.00');await p.locator('#part-BOARD').fill('1');assert.equal(await p.locator('#formMapped').textContent(),'1');assert.equal(await p.locator('#formUseful').textContent(),'1');await p.locator('#shipping').fill('3');await p.locator('#tax').fill('2');await p.locator('#delivered').fill('16');assert.match(await p.locator('#formWarning').textContent(),/encargos conhecidos/);await p.locator('#confirmed').check();await p.getByRole('button',{name:'Salvar oferta conferida'}).click();assert.match(await p.locator('#formError').textContent(),/encargos conhecidos/);assert.equal(await p.locator('#lotCount').textContent(),'0');assert.equal(await p.locator('#lotDialog').evaluate(el=>el.open),true);await p.locator('#shipping').fill('');await p.locator('#tax').fill('');await p.locator('#delivered').fill('');await p.getByRole('button',{name:'Salvar oferta conferida'}).click();assert.equal(await p.locator('#lotCount').textContent(),'1')
  await p.locator('#compare').click();assert.ok((await p.locator('#plans').textContent()).includes('Nenhum'))
  await p.locator('.nav [data-step="1"]').click();await p.locator('#cap').fill('0');await p.locator('#stock').locator('xpath=..').locator('summary').click()
  await p.evaluate(()=>{for(const i of document.querySelectorAll('#stock input'))i.value='20';document.getElementById('externalOk').checked=true})
  await p.locator('.nav [data-step="3"]').click();assert.match(await p.locator('#plans').textContent(),/R\$ 0,00/);assert.match(await p.locator('#plans').textContent(),/Projetos possíveis: 12/) // All 12 independent catalog entries; D still contains the 9 original experiments.
  await p.locator('.nav [data-step="1"]').click();await p.locator('#cap').fill('2500.01');await p.locator('.nav [data-step="3"]').click();assert.match(await p.locator('#plans').textContent(),/R\$ 0,00/);assert.doesNotMatch(await p.locator('#resultNotice').textContent(),/inválido/)
  await p.locator('.nav [data-step="1"]').click();await p.locator('#cap').fill('200');await p.locator('#soundCards button').last().click();await p.locator('.nav [data-step="3"]').click();assert.match(await p.locator('#plans').textContent(),/Tocam juntos: 3/)
  await p.locator('.nav [data-step="1"]').click();p.on('dialog',d=>d.accept());await p.locator('#circuitImport').setInputFiles({name:'custom-filter.csv',mimeType:'text/csv',buffer:Buffer.from('type,value,qty\nR,4k7,2\nC,100nF,3')});await p.locator('#customProjectList button').first().waitFor();assert.equal(await p.locator('#kitPieces').textContent(),'5');assert.match(await p.locator('#kitTable').textContent(),/4.7 kΩ/);const exported=p.waitForEvent('download');await p.locator('#exportCircuit').click();const file=await exported;assert.match(fs.readFileSync(await file.path(),'utf8'),/R,4.7k,2/);assert.ok((await p.locator('#kitMissing').textContent())!=='0');await p.screenshot({path:path.resolve(__dirname,'../dist/screens/circuit.png'),fullPage:true});await p.locator('#cap').fill('5000');await p.locator('#goFind').click();await p.locator('#newLot').click();await p.locator('#lotName').fill('Kit resistor importado');await p.locator('#lotId').fill('12345679');await p.locator('#variant').fill('4k7 2 un.');await p.locator('#seller').fill('Loja de teste');await p.locator('#packSize').fill('2');await p.locator('#lotPrice').fill('500');await p.locator('#shipping').fill('0');await p.locator('#tax').fill('0');const customPart=p.locator('#partFields .partRow').filter({hasText:'4.7 kΩ'}).locator('input');await customPart.fill('2');assert.equal(await p.locator('#formUseful').textContent(),'2');await p.locator('#confirmed').check();await p.getByRole('button',{name:'Salvar oferta conferida'}).click();await p.locator('#compare').click();assert.match(await p.locator('#plans').textContent(),/Loja de teste/);await p.getByRole('button',{name:'Revisar carrinho'}).first().click();const planDownload=p.waitForEvent('download');await p.locator('#exportPlan').click();const planFile=await planDownload;const exportedPlan=JSON.parse(fs.readFileSync(await planFile.path(),'utf8'));assert.ok(exportedPlan.items.some(x=>x.id==='12345679'&&x.variant==='4k7 2 un.'));await p.locator('[data-seller-index="0"]').fill('499');await p.locator('[data-seller-confirm="0"]').check();await p.getByRole('button',{name:'Conferir totais por vendedor'}).click();assert.match(await p.locator('#reviewStatus').textContent(),/menor que o valor conhecido/);await p.locator('[data-seller-discount="0"]').fill('1');await p.getByRole('button',{name:'Conferir totais por vendedor'}).click();assert.match(await p.locator('#reviewStatus').textContent(),/Total final informado e conferido por vendedor/);await p.locator('[data-seller-index="0"]').fill('510');await p.locator('[data-seller-discount="0"]').fill('');await p.getByRole('button',{name:'Conferir totais por vendedor'}).click();assert.match(await p.locator('#reviewStatus').textContent(),/Total final informado e conferido por vendedor/);await p.locator('#reviewTotal').fill('499');assert.match(await p.locator('#reviewStatus').textContent(),/menor que o valor conhecido/);await p.locator('#reviewDiscount').fill('1');assert.match(await p.locator('#reviewStatus').textContent(),/Dentro do teto/);await p.locator('#closeReview').click();await p.screenshot({path:path.resolve(__dirname,'../dist/screens/cart.png'),fullPage:true});
  assert.deepEqual(errors,[])
  const m=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true});await m.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href);await m.locator('#expertToggle').click();await m.locator('#equipmentSelect').waitFor();assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await m.screenshot({path:path.resolve(__dirname,'../dist/screens/mobile.png'),fullPage:true})
 }finally{await browser.close()}
})

test('Chromium real: cotação direta para um equipamento com importação de oferta e estoque', {skip:!chrome},async()=>{
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.route('https://a.alicdn.com/**',r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ak0AAAAASUVORK5CYII=','base64')}))
  await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href);await p.locator('#expertToggle').click();await p.locator('#language').selectOption('pt-BR')
  await p.locator('#equipmentSelect').selectOption('Filtro');await p.locator('#equipmentAssembly').selectOption('breadboard')
  await p.locator('#language').selectOption('en');await p.screenshot({path:path.resolve(__dirname,'../dist/screens/equipment.png'),fullPage:false});await p.locator('#language').selectOption('pt-BR')
  for(const name of ['Protoboard 830 pontos','Conjunto de jumpers','Potenciômetro B100K linear com fios','Jack P10 TS fêmea com fios','Capacitor 10 nF']){
   await p.getByLabel('Estoque de '+name,{exact:true}).fill('2')
   await p.getByLabel('Estoque de '+name,{exact:true}).press('Tab')
  }
  await p.locator('#goFind').click()
  await p.locator('#providerImport').setInputFiles({name:'example-offers.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{id:'12345678',title:'Resistor 10k - oferta fictícia de teste',variant:'Resistor 10k 5pcs',quantity:5,currency:'BRL',priceCents:250,shippingCents:100,date:'2026-12-30T01:00:00Z',image:'https://a.alicdn.com/kf/test.png'}]))})
  await p.getByText('R$ 2,50',{exact:true}).first().waitFor()
  assert.match(await p.locator('#quoteItems').textContent(),/1 pacote\(s\) · 4 sobram/)
  assert.ok(await p.locator('#quoteItems a[href="https://pt.aliexpress.com/item/12345678.html"]').count()>=1)
  const exported=p.waitForEvent('download');await p.locator('#quoteExport').click();assert.match(fs.readFileSync(await (await exported).path(),'utf8'),/250/)
  await p.locator('#language').selectOption('en');await p.screenshot({path:path.resolve(__dirname,'../dist/screens/quote-example.png'),fullPage:false});await p.locator('#language').selectOption('pt-BR')
  assert.deepEqual(errors,[])
  const m=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true})
  await m.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href);await m.locator('#expertToggle').click();await m.locator('#goFind').click()
  assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await p.locator('.nav [data-step="1"]').click();await p.locator('.pasteBom summary').click();await p.locator('#manualProjectName').fill('Pedal próprio');await p.locator('#manualProjectBom').fill('type,value,qty\nR,4k7,2\nIC,TL072,1');p.on('dialog',d=>d.accept());await p.locator('#manualProjectSave').click();assert.equal(await p.locator('#equipmentSelect').inputValue(),'Pedal próprio');assert.equal(await p.locator('#kitPieces').textContent(),'3');await p.locator('#goFind').click();assert.match(await p.locator('#quoteItems').textContent(),/TL072/);
 }finally{await browser.close()}
})

test('Interface languages, persisted choice and country controls', {skip:!chrome}, async()=>{
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message))
  const url=require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href
  await p.goto(url);await p.locator('#expertToggle').click();assert.equal(await p.locator('#language').inputValue(),'en')
  assert.match(await p.locator('#expertArea h1').innerText(),/From circuit/)
  assert.equal(await p.locator('#country').inputValue(),'BR')
  await p.locator('#equipmentSearch').fill('Filter');assert.equal(await p.locator('#equipmentSelect').inputValue(),'Filtro')
  await p.locator('#equipmentSearch').fill('Unknown equipment');assert.equal(await p.locator('#equipmentSearchNotice').isVisible(),true)
  await p.locator('#equipmentSearch').fill('');await p.locator('#language').selectOption('es');assert.match(await p.locator('#expertArea h1').innerText(),/Del circuito/)
  await p.locator('#country').selectOption('ES');await p.locator('#cep').fill('28001');await p.locator('#cepUse').check()
  await p.reload();await p.locator('#expertToggle').click();assert.equal(await p.locator('#language').inputValue(),'es');assert.equal(await p.locator('#country').inputValue(),'ES');assert.equal(await p.locator('#cep').inputValue(),'')
  await p.locator('#language').selectOption('pt-BR');assert.match(await p.locator('#expertArea h1').innerText(),/Do circuito/)
  await p.locator('#language').selectOption('en');await p.locator('#goFind').click();assert.match(await p.locator('#quoteTitle').innerText(),/Adjustable RC low-pass filter.*1 unit/i)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('Simple first-run flow: one screen, one quote action, advanced tools opt-in', {skip:!chrome}, async()=>{
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:1366,height:660}}),errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href)
  assert.equal(await p.locator('#quickEquipment').isVisible(),true)
  assert.equal(await p.locator('#expertArea').isVisible(),false)
  assert.equal(await p.locator('#quickResults').isVisible(),false)
  assert.equal(await p.locator('#quickBudget').isVisible(),true);assert.equal(await p.locator('#quickBudget').inputValue(),'');
  const box=await p.locator('#quickQuote').boundingBox();assert.ok(box.y+box.height<=660)
  await p.locator('#quickEquipment').selectOption('Drone')
  await p.locator('#quickCountry').selectOption('BR');await p.screenshot({path:path.resolve(__dirname,'../dist/screens/quick-home.png')});await p.locator('#quickBudget').fill('0');await p.locator('#quickPostal').fill('12345-678')
  await p.locator('#quickQuote').click()
  assert.equal(await p.locator('#quickResults').isVisible(),true)
  assert.equal(await p.locator('#quickForm').isVisible(),false)
  assert.match(await p.locator('#quickResultTitle').innerText(),/Drone/)
  assert.match(await p.locator('#quickTotal').innerText(),/Pending/);assert.match(await p.locator('#quickBudgetStatus').innerText(),/Maximum budget: R\$\s*0,00/);
  assert.ok(await p.locator('#quickParts a[href*=aliexpress]').count()>0);assert.ok((await p.locator('#quickParts a[href*=wholesale]').evaluateAll(xs=>xs.map(a=>a.href))).every(u=>!/%2f|%25/i.test(u)))
  assert.equal(await p.locator('#expertArea').isVisible(),false)
  await p.screenshot({path:path.resolve(__dirname,'../dist/screens/quick-results.png'),fullPage:false})
  await p.locator('#expertToggle').click();assert.equal(await p.locator('#expertArea').isVisible(),true)
  await p.locator('#expertToggle').click();assert.equal(await p.locator('#quickArea').isVisible(),true)
  await p.reload();assert.equal(await p.locator('#quickPostal').inputValue(),'');assert.equal(await p.locator('#quickBudget').inputValue(),'0')
  assert.deepEqual(errors,[])
  const m=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await m.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href);assert.ok(await m.locator('#quickQuote').isVisible());assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 }finally{await browser.close()}
})

test('Quick quote connects to local server, submits destination, and shows priced fixture result', {skip:!chrome}, async()=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'diy-simple-'));fs.mkdirSync(path.join(dir,'src'));fs.copyFileSync(path.resolve(__dirname,'../Dashboard.html'),path.join(dir,'Dashboard.html'))
 const dst='12345678', seen=[]
 const crawler=createCrawler({file:path.join(dir,'src','progress.json'),render:false,delay:0,reader:async(t,context)=>{
  seen.push({country:context.country,postal:context.postalCode});if(context.postalCode==='87654321')throw Error('BLOQUEADO');context.onMarket({countryVerified:true,currencyObserved:true});context.onLocale('applied');
  return t.id?{name:'Resistor 10k test fixture',price:t.id===dst?'R$ 2,50':'R$ 3,50',shop:t.id===dst?'Fixture seller':'Backup seller',selectedVariant:'Resistor 10k 5pcs',variantEvidence:'selected',priceEvidence:'variant',shippingText:'Frete: R$ 1,00',totalText:t.id===dst?'Total com frete e impostos: R$ 3,50':'Total com frete e impostos: R$ 4,50'}:[{id:dst,title:'Resistor 10k test fixture',group:t.group},{id:'12345679',title:'Resistor 10k backup fixture',group:t.group}]
 }})
 const app=makeServer({root:dir,crawler});const url=await app.listen()
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:1366,height:768}})
  // A paired device can be ahead of the PC that collects the offers.
  await p.addInitScript(()=>{const now=Date.now;Date.now=()=>now()+300000})
  await p.goto(url)
  await p.waitForFunction(()=>document.querySelector('#connection').textContent.includes('CONNECTED'))
  // Stock can be entered via the advanced tools, but it is not on the default screen.
  await p.locator('#expertToggle').click();await p.locator('#equipmentSelect').selectOption('Filtro')
  await p.evaluate(()=>{for(const i of document.querySelectorAll('#stock input')){i.value=i.dataset.part==='R10'?'0':'20';i.dispatchEvent(new Event('input'))}})
  await p.locator('#expertToggle').click();await p.locator('#quickEquipment').selectOption('Filtro');await p.locator('#quickAssembly').selectOption('breadboard');await p.locator('#quickCountry').selectOption('BR');await p.locator('#quickPostal').fill('98765-432')
  await p.locator('#quickQuote').click();await p.getByText('R$ 3,50',{exact:true}).first().waitFor({timeout:15000})
  assert.equal(await p.locator('#quickParts a[href="https://pt.aliexpress.com/item/12345678.html"]').count(),1)
  assert.match(await p.locator('#quickParts').textContent(),/Fixture seller/);assert.match(await p.locator('#quickParts').textContent(),/\d+ extra units/);assert.match(await p.locator('#quickParts').textContent(),/Merchandise per unit/);await p.waitForFunction(()=>document.querySelector('.quickBackup')?.textContent.includes('Backup listing'));assert.match(await p.locator('.quickBackup').innerText(),/Stock not verified/);assert.match(await p.locator('#quickParts').textContent(),/Exact variant photo not available/);await p.getByText('Find another compatible offer',{exact:true}).click({timeout:2000});await p.getByRole('button',{name:'Use this offer'}).first().click();await p.waitForFunction(()=>document.getElementById('quickTotal').textContent.includes('4,50'));assert.ok(await p.locator('#quickParts .quickLink[href*="/item/12345679.html"]').count());await p.getByText('Find another compatible offer',{exact:true}).click();await p.getByRole('button',{name:'Use this offer'}).first().click();await p.waitForFunction(()=>document.getElementById('quickTotal').textContent.includes('3,50'));const queriesBefore=seen.length;await p.getByText('Adjust quote budget',{exact:true}).click();await p.locator('#quickResultBudget').fill('3');await p.locator('#quickApplyBudget').click();await p.waitForFunction(()=>document.getElementById('quickTotal').textContent==='Pending');await p.locator('#quickResultBudget').fill('');await p.locator('#quickApplyBudget').click();await p.waitForFunction(()=>document.getElementById('quickTotal').textContent.includes('3,50'));await p.getByText('Find another compatible offer',{exact:true}).click();const partMax=p.locator('.alternativesPicker input').first();await partMax.fill('3');await p.getByRole('button',{name:'Apply part budget'}).first().click();await p.waitForFunction(()=>document.getElementById('quickTotal').textContent==='Pending');await p.getByText('Find another compatible offer',{exact:true}).click();await p.locator('.alternativesPicker input').first().fill('');await p.getByRole('button',{name:'Apply part budget'}).first().click();await p.waitForFunction(()=>document.getElementById('quickTotal').textContent.includes('3,50'));assert.equal(seen.length,queriesBefore);assert.ok(seen.length>0&&seen.every(x=>x.country==='BR'&&x.postal==='98765432'))
  assert.ok(!fs.readFileSync(path.join(dir,'src','progress.json'),'utf8').includes('98765432'));
  await p.locator('#quoteDelivery summary').click()
  assert.match(await p.locator('#quoteDelivery .feeGrid').first().innerText(),/Shipping.*1\/1/)
  assert.match(await p.locator('#simResult').innerText(),/Pending/)
  await p.locator('#simTax').fill('0,50')
  await p.locator('#simShipping').fill('1,50')
  await p.locator('#simDiscount').fill('0,25')
  assert.match(await p.locator('#simResult').innerText(),/4,25/)
  assert.equal(await p.locator('#quickTotal').textContent(),'R$ 3,50')
  await p.locator('#simTax').fill('xx')
  assert.match(await p.locator('#simResult').innerText(),/Check BRL/)
  await p.locator('#simTax').fill('0')
  assert.match(await p.locator('#simResult').innerText(),/3,75/)
  await p.locator('#quoteDelivery summary').click()
  await p.locator('#quoteHistory summary').click()
  await p.locator('#saveEstimate').click({timeout:4000})
  await p.waitForFunction(()=>document.querySelector('#quoteHistory .historyRow'))
  assert.match(await p.locator('.historyRow').innerText(),/R\$ 2,50[\s\S]*Shipping R\$ 1,00.*Taxes Pending/)
  const saved=JSON.parse(fs.readFileSync(path.join(dir,'src','app-state.json'),'utf8')).quoteHistory
  assert.equal(saved.length,1)
  assert.equal(saved[0].tax,null)
  assert.equal(saved[0].shipping,100)
  assert.doesNotMatch(JSON.stringify(saved),/98765|12345678/)
  await p.locator('#reviewStep').click()
  assert.equal(await p.locator('#cartAdd').isDisabled(),true)
  assert.match(await p.locator('#cartPlanStatus').innerText(),/0 \/ 1/)
  await p.locator('#cartChecked').click()
  assert.equal(await p.locator('#cartChecked').getAttribute('aria-pressed'),'true')
  assert.match(await p.locator('#cartPlanStatus').innerText(),/1 \/ 1/)
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}}))
  await p.locator('#couponPrompt').click()
  const prompt=await p.evaluate(()=>window.copied)
  assert.match(prompt,/AliExpress.*BR.*one code per line/)
  assert.doesNotMatch(prompt,/98765|Fixture seller|12345678/)
  await p.locator('#cartReview input[type=file]').setInputFiles({name:'coupons.txt',mimeType:'text/plain',buffer:Buffer.from('OLD\nSAVE')})
  await p.waitForFunction(()=>document.querySelector('#couponCodes').value==='OLD\nSAVE')
  let request
  await p.route('**/api/checkout',r=>{
   request=r.request().postDataJSON()
   return r.fulfill({json:{state:'summary',current:{subtotal:250,shipping:100,tax:20,discount:70,total:300,cost:300,budget:'within'},attempts:[
    {code:'PREVIOUS',status:'applied',summary:{subtotal:200,shipping:100,tax:20,discount:70,total:250}},
    {code:'SAVE',status:'applied',summary:{subtotal:250,shipping:100,tax:20,discount:70,total:300}}
   ]}})
  })
  p.once('dialog',d=>d.accept())
  await p.locator('#couponTest').click()
  await p.waitForFunction(()=>document.querySelector('#cartStatus').innerText.includes('Within budget'))
  const report=await p.locator('#cartStatus').innerText()
  assert.match(report,/Lowest observed[^\n]+SAVE/)
  assert.doesNotMatch(report,/Lowest observed[^\n]+PREVIOUS/)
  assert.equal(request.action,'test')
  assert.equal(request.text,'OLD\nSAVE')
  assert.equal(request.extra,0)
  assert.equal(request.items[0].id,'12345678')
  assert.match(await p.locator('#cartShippingDelta').innerText(),/0,00/)
  assert.match(await p.locator('#checkoutReading').innerText(),/3,00/)
  const download=p.waitForEvent('download')
  await p.locator('#quickExportMenu summary').click()
  await p.locator('#quickDownload').click({timeout:2000})
  const csv=fs.readFileSync(await (await download).path(),'utf8')
  assert.match(csv,/Last checkout reading/)
  assert.match(csv,/"Shipping";"100"/)
  assert.match(csv,/"Taxes";"20"/)
  assert.doesNotMatch(csv,/98765|SAVE|PREVIOUS/)
  await p.locator('#quickExportMenu summary').click()
  assert(!JSON.stringify(request).includes('98765'))
  await p.locator('#cartReview summary').click()
  await p.locator('#quickBasket summary').click()
  await p.getByRole('button',{name:'Use alternative basket'}).click()
  assert.equal(await p.locator('#quickTotal').textContent(),'R$ 4,50')
  assert.equal(await p.locator('#checkoutReading').count(),0)
  assert.equal(await p.locator('#simShipping').inputValue(),'')
  await p.locator('#saveEstimate').click()
  await p.waitForFunction(()=>document.querySelectorAll('#quoteHistory .historyRow').length===2)
  assert.match(await p.locator('.historyRow').first().innerText(),/Δ \+R\$ 1,00/)
  await p.locator('#quoteHistory summary').click()
  assert.equal(seen.length,queriesBefore)
  await p.waitForFunction(()=>!document.querySelector('#quickEdit').disabled);await p.locator('#quickEdit').click();
  await p.locator('#quickPostal').fill('87654-321');await p.locator('#quickQuote').click();
  await p.getByText('R$ 2,50',{exact:true}).first().waitFor({timeout:15000});
  await p.waitForFunction(()=>document.querySelector('#quickStatus').textContent.includes('blocked')||document.querySelector('#quickStatus').textContent.includes('blocked access')||document.querySelector('#quickStatus').textContent.includes('Acesso bloqueado'));
  assert.equal(await p.locator('#quickTotal').textContent(),'R$ 2,50');
  assert.match(await p.locator('#quickSubtotal').textContent(),/Delivery pending/);
  assert.ok(seen.some(x=>x.postal==='87654321'));
  assert.ok(!fs.readFileSync(path.join(dir,'src','progress.json'),'utf8').includes('87654321'));assert.ok(!fs.readFileSync(path.join(dir,'src','app-state.json'),'utf8').includes('98765-432'));
  await p.waitForFunction(()=>!document.querySelector('#quickEdit').disabled);await p.locator('#quickEdit').click();await p.locator('#quickBudget').fill('2.00');await p.locator('#quickQuote').click();await p.waitForFunction(()=>document.querySelector('#quickParts').textContent.includes('Part excluded by maximum budget'));assert.equal(await p.locator('#quickTotal').textContent(),'Pending');assert.match(await p.locator('#quickBudgetStatus').innerText(),/exceeds budget by R\$\s*0,50/);assert.equal(await p.locator('.quickBackup').count(),0)
 }finally{await browser.close();app.close();fs.rmSync(dir,{recursive:true,force:true})}
})

test('Quick quote shows real phased progress and a persistent human action notice, with PDF and CSV exports', {skip:!chrome}, async()=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'diy-progress-'));fs.mkdirSync(path.join(dir,'src'));fs.copyFileSync(path.resolve(__dirname,'../Dashboard.html'),path.join(dir,'Dashboard.html'))
 const base={state:'idle',phase:'idle',done:0,total:0,failed:[],locale:{country:'BR'},metrics:{}}
 let status={...base},resumes=0,requestedRefresh=false;
 const crawler={status:()=>status,catalog:()=>[],cancel(){status={...status,state:'cancelled'}},resume(){resumes++;status={...status,state:'running',attention:null,errorCode:null};return true},start:async(opt)=>{requestedRefresh=opt.refresh===true;status={...base,state:'running',phase:'search',current:{group:'Circuit',query:'resistor 10k',id:null,searchPage:2,searchPagesMax:3,searchListings:24},done:1,total:3,progress:{completed:1,total:3,totalFinal:false,queries:{completed:1,total:3},products:{completed:0,total:0}}}},recordVariant(){}}
 const app=makeServer({root:dir,crawler});const url=await app.listen()
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url);await p.waitForFunction(()=>document.querySelector('#connection').textContent.includes('CONNECTED'));await p.locator('#quickQuote').click();
  await p.locator('#quickProgressBox').waitFor();await p.waitForFunction(()=>document.getElementById('quickStageCounts').textContent.includes('1 / 3'));assert.equal(await p.locator('#quickMeter').getAttribute('value'),null);assert.match(await p.locator('#quickStageCounts').innerText(),/1\s*\/\s*3/);assert.match(await p.locator('#quickCurrent').innerText(),/resistor 10k/);assert.match(await p.locator('#quickCurrent').innerText(),/Page 2 \/ 3.*24 listings/);assert.equal(requestedRefresh,true);
  status={...status,state:'verification',attention:{id:'captcha-1',kind:'captcha',message:'Confirme o CAPTCHA na janela da loja.',action:'resume',since:new Date().toISOString()}}
  await p.locator('#quickAttention').waitFor();assert.match(await p.locator('#quickAttention').innerText(),/CAPTCHA/i);await p.screenshot({path:path.resolve(__dirname,'../dist/screens/quick-attention.png'),fullPage:false});assert.match(await p.title(),/Action required/);assert.equal(await p.locator('#quickResume').isVisible(),true);
  await p.locator('#language').selectOption('es');assert.match(await p.locator('#quickAttention').innerText(),/Acción requerida/i);await p.locator('#language').selectOption('pt-BR');assert.match(await p.locator('#quickAttention').innerText(),/Ação necessária/i)
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await p.locator('#quickResume').click();await p.waitForFunction(()=>document.querySelector('#quickAttention').hidden);assert.equal(resumes,1)
  status={...status,state:'verification',attention:{id:'destination-1',kind:'destination',action:'resume',since:new Date().toISOString()}};await p.locator('#quickAttention').waitFor();assert.match(await p.locator('#quickAttention').innerText(),/código postal/);await p.locator('#language').selectOption('en');assert.match(await p.locator('#quickAttention').innerText(),/confirm the country and postal code/i);await p.locator('#quickResume').click();await p.waitForFunction(()=>document.querySelector('#quickAttention').hidden);assert.equal(resumes,2);await p.locator('#language').selectOption('pt-BR');
  status={...status,phase:'products',done:3,total:5,progress:{completed:3,total:5,totalFinal:true,queries:{completed:3,total:3},products:{completed:0,total:2}}}
  await p.waitForFunction(()=>document.querySelector('#quickMeter')?.value===3);assert.equal(await p.locator('#quickMeter').getAttribute('max'),'5');assert.match(await p.locator('#quickStageCounts').innerText(),/0\s*\/\s*2/);await p.screenshot({path:path.resolve(__dirname,'../dist/screens/quick-progress.png'),fullPage:false});
  status={...status,state:'blocked',errorCode:'unusual_traffic',error:'O AliExpress detectou tráfego incomum. Pesquisa interrompida; resultados parciais salvos. Aguarde a loja liberar o acesso.'};await p.waitForFunction(()=>document.getElementById('quickProgressBox').dataset.state==='blocked');assert.equal(await p.locator('#quickAttention').isVisible(),false);assert.notEqual(await p.locator('#quickMeter').getAttribute('value'),'5');assert.equal(await p.locator('#quickEdit').isEnabled(),true);assert.equal(await p.locator('#quickResume').isVisible(),true);await p.evaluate(()=>{window.confirm=()=>false});await p.locator('#quickResume').click();assert.equal(resumes,2)
  await p.locator('#language').selectOption('en');await p.locator('#quickExportMenu summary').click();const download=p.waitForEvent('download');await p.locator('#quickDownload').click();const csv=fs.readFileSync(await (await download).path(),'utf8');assert.match(csv,/Image URL/);assert.match(csv,/Country/);assert.match(csv,/aliexpress/);assert.doesNotMatch(csv,/12345678|98765432/);
  const diagDownload=p.waitForEvent('download');await p.locator('#quickDiagnostics').click();const diagnostics=JSON.parse(fs.readFileSync(await (await diagDownload).path(),'utf8'));assert.equal(diagnostics.schema,'diyexpress-diagnostic-v1');assert.equal(diagnostics.search.state,'blocked');assert.equal(diagnostics.search.errorCode,'unusual_traffic');assert.equal(diagnostics.search.statusSource,'live');assert.equal(diagnostics.country,'BR');assert.ok(diagnostics.parts.length>0);assert.doesNotMatch(JSON.stringify(diagnostics),/12345678|98765432|98765-432|postalCode|token|cookie/i)
  await p.evaluate(()=>{window.print=()=>{document.body.dataset.printed='yes'}});await p.locator('#quickPrint').click();assert.equal(await p.locator('body').getAttribute('data-printed'),'yes')
  await p.emulateMedia({media:'print'});assert.equal(await p.locator('#quickParts').isVisible(),true);assert.equal(await p.locator('#quickExportMenu').isVisible(),false);assert.equal(await p.locator('#quickProgressBox').isVisible(),false);assert.ok(await p.locator('#quickParts svg').count()>0);const pdf=await p.pdf({format:'A4',printBackground:true});assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(pdf.length>10000)
  assert.deepEqual(errors,[])
 }finally{await browser.close();app.close();fs.rmSync(dir,{recursive:true,force:true})}
})

test('Equipment categories are localized, exhaustive and preserve the selected circuit', {skip:!chrome}, async()=>{
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href)
  const categories=async id=>p.locator('#'+id+' optgroup').evaluateAll(xs=>xs.map(g=>({label:g.label,values:[...g.querySelectorAll('option')].map(o=>o.value)})))
  const known=await categories('quickEquipment')
  assert.deepEqual(known.map(g=>g.label),['Synths & oscillators','Rhythm & sequencers','Effects & mixers','Filters & resonators'])
  assert.equal(new Set(known.flatMap(g=>g.values)).size,12);assert.equal(known.flatMap(g=>g.values).length,12)
  assert.deepEqual(known[1].values,['8 passos','Drum gate'])
  assert.ok(known[3].values.includes('Loaded RC ladder'))
  await p.locator('#quickEquipment').selectOption('Loaded RC ladder')
  await p.locator('#language').selectOption('pt-BR')
  assert.deepEqual((await categories('quickEquipment')).map(g=>g.label),['Sintetizadores e osciladores','Ritmo e sequenciadores','Efeitos e mixers','Filtros e ressonadores'])
  assert.equal(await p.locator('#quickEquipment').inputValue(),'Loaded RC ladder')
  await p.locator('#language').selectOption('es');assert.match((await categories('quickEquipment'))[3].label,/Filtros y resonadores/)
  await p.locator('#quickQuote').click();assert.match(await p.locator('#quickResultTitle').innerText(),/Red RC cargada|RC/i)
  assert.ok(await p.locator('#quickParts .quickPart').count()>0)
  await p.locator('#quickEdit').click();await p.locator('#expertToggle').click()
  await p.locator('#language').selectOption('en')
  assert.equal((await categories('equipmentSelect')).length,4)
  await p.locator('#equipmentSearch').fill('Filters & resonators')
  assert.equal((await categories('equipmentSelect')).length,1)
  assert.equal((await categories('equipmentSelect'))[0].values.length,4)
  await p.locator('#equipmentSearch').fill('Missing equipment');assert.equal(await p.locator('#equipmentSearchNotice').isVisible(),true);assert.equal(await p.locator('#goFind').isEnabled(),false)
  await p.locator('#equipmentSearch').fill('');await p.locator('#expertToggle').click();
  await p.locator('#quickCustom summary').click();await p.locator('#quickCustomName').fill('My circuit example');await p.locator('#quickCustomBom').fill('type,value,qty\nR,10k,2');
  p.on('dialog',d=>d.accept());await p.locator('#quickCustomSave').click();
  assert.equal(await p.locator('#quickEquipment').inputValue(),'My circuit example');const custom=await categories('quickEquipment');assert.deepEqual(custom.at(-1),{label:'My circuits',values:['My circuit example']});
  await p.locator('#language').selectOption('pt-BR');assert.equal((await categories('quickEquipment')).at(-1).label,'Meus circuitos');assert.equal(await p.locator('#quickEquipment').inputValue(),'My circuit example');
  await p.reload();assert.equal(await p.locator('#quickEquipment').inputValue(),'My circuit example');assert.equal((await categories('quickEquipment')).at(-1).label,'Meus circuitos')
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[])
 }finally{await browser.close()}
})

test('Single equipment defaults to soldered PCB, supports prototype and preserves footer/header localization', {skip:!chrome},async()=>{
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:760}});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href)
  assert.equal(await p.locator('#quickAssembly').inputValue(),'pcb')
  await p.locator('#quickEquipment').selectOption('Loaded RC ladder')
  assert.match(await p.locator('footer').innerText(),/No automated orders, payments or removals/)
  assert.doesNotMatch(await p.locator('footer').innerText(),/pedido|pagamento|Preços/)
  await p.evaluate(()=>document.querySelector('#exit').hidden=false)
  const boxes=await Promise.all(['#language','#exit','#expertToggle'].map(id=>p.locator(id).boundingBox()))
  assert.ok(boxes.every(b=>Math.abs(b.y-boxes[0].y)<1&&Math.abs(b.height-boxes[0].height)<1))
  await p.locator('#quickQuote').click()
  assert.match(await p.locator('#quickParts').innerText(),/universal.*perfboard/i)
  assert.match(await p.locator('#quickParts').innerText(),/hookup wire/i)
  assert.match(await p.locator('#quickParts').innerText(),/solder/i)
  assert.doesNotMatch(await p.locator('#quickParts').innerText(),/830-point breadboard|Jumper wire set/i)
  assert.match(await p.locator('#quickAssemblyDescription').innerText(),/not a custom PCB/i)
  assert.match(await p.locator('#quickCompatibility').innerText(),/not physically verified/i)
  await p.locator('#quickEdit').click();await p.locator('#quickAssembly').selectOption('breadboard');await p.locator('#quickQuote').click()
  assert.match(await p.locator('#quickParts').innerText(),/830-point breadboard/i)
  assert.doesNotMatch(await p.locator('#quickParts').innerText(),/universal.*perfboard/i)
  await p.locator('#quickEdit').click();await p.reload();assert.equal(await p.locator('#quickAssembly').inputValue(),'breadboard')
  await p.locator('#language').selectOption('es');assert.match(await p.locator('footer').innerText(),/Sin pedidos, pagos ni eliminaciones automatizados/)
  await p.locator('#language').selectOption('pt-BR');assert.match(await p.locator('footer').innerText(),/Nenhum pedido, pagamento ou remoção automatizados/)
  await p.locator('#quickAssembly').selectOption('pcb')
  await p.locator('#quickCustom summary').click();await p.locator('#quickCustomName').fill('Personal PCB BOM');await p.locator('#quickCustomBom').fill('type,value,qty\nR,10k,2');p.on('dialog',d=>d.accept());await p.locator('#quickCustomSave').click()
  assert.equal(await p.locator('#quickAssembly').inputValue(),'custom');assert.equal(await p.locator('#quickAssembly').isEnabled(),false);await p.locator('#quickQuote').click();assert.equal(await p.locator('#quickParts .quickPart').count(),1)
  assert.deepEqual(errors,[])
  const m=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await m.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href);await m.evaluate(()=>document.querySelector('#exit').hidden=false);assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 }finally{await browser.close()}
})

test('Read-but-unpriced product leads show actual links, quality evidence and compact manual quote fallback', {skip:!chrome},async()=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'diy-quality-ui-'));fs.mkdirSync(path.join(dir,'src'));fs.copyFileSync(path.resolve(__dirname,'../Dashboard.html'),path.join(dir,'Dashboard.html'))
 const stamp=new Date().toISOString(),id='123456789',quality={scope:'listing',source:'AliExpress visible product',observedAt:stamp,rating:4.8,reviewCount:250,soldCountLowerBound:2000,sellerRating:4.9};let status={state:'idle',phase:'idle',done:0,total:0,locale:{country:'BR'},metrics:{}},rows=[];
 const crawler={status:()=>status,catalog:()=>rows,cancel(){},resume(){return true},recordVariant(){},start:async()=>{rows=[{id,title:'100pcs resistor 10k 1/4W axial',name:'100pcs resistor 10k 1/4W axial',price:'R$ 3,00',priceCents:300,status:'read',quality,date:stamp,description:'Through-hole axial metal film; verify resistance.',selectedVariantImage:'https://a.alicdn.com/kf/variant.png',image:'https://a.alicdn.com/kf/test.png',offers:[]},{id:'123456790',title:'20pcs resistor 10k 1/4W axial',priceCents:220,status:'read',date:stamp,image:'https://a.alicdn.com/kf/other.png',offers:[]},{id:'876543219',title:'10k SMD resistor 1/8W',priceCents:100,status:'read',offers:[]}];status={state:'complete',phase:'idle',done:4,total:4,failed:0,progress:{completed:4,total:4,totalFinal:true,queries:{completed:1,total:1},products:{completed:3,total:3}},locale:{country:'BR',countryVerified:false,postal:'not_applied'},metrics:{startedAt:stamp}}}}
 const app=makeServer({root:dir,crawler});const url=await app.listen(),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:840}});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://a.alicdn.com/**',r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ak0AAAAASUVORK5CYII=','base64')}))
  await p.goto(url);await p.waitForFunction(()=>document.querySelector('#connection').textContent.includes('CONNECTED'));await p.locator('#expertToggle').click();await p.locator('#equipmentSelect').selectOption('Filtro');await p.evaluate(()=>{for(const i of document.querySelectorAll('#stock input')){i.value=i.dataset.part==='R10'?'0':'20';i.dispatchEvent(new Event('input'))}});await p.locator('#expertToggle').click();await p.locator('#quickQuote').click()
  const card=p.locator('#quickParts .quickPart').first();await card.locator('a[href*="/item/123456789.html"]').waitFor();
  assert.match(await p.locator('#quickTotal').innerText(),/Pending/);assert.match(await p.locator('#quickStatus').innerText(),/quote incomplete/i);assert.match(await card.innerText(),/4.8\/5.*250 reviews.*2,000\+ sold/);assert.match(await card.innerText(),/excluded from quote/);assert.equal(await card.locator('a[href*="/item/876543219.html"]').count(),0);await card.getByText('Compare listing evidence',{exact:true}).click();assert.match(await card.innerText(),/Through-hole axial metal film; verify resistance/);assert.match(await card.locator('.listingEvidence img').first().getAttribute('src'),/variant.png/);assert.match(await card.innerText(),/Selected variant photo/);assert.ok(await card.locator('a[href*="/item/123456790.html"]').count()>0);assert.match(await card.innerText(),/R\$\s*2,20/);await card.getByText('Compare listing evidence',{exact:true}).click();await p.screenshot({path:path.resolve(__dirname,'../dist/screens/quality-example.png'),fullPage:false})
  await card.getByRole('button',{name:'Review price'}).click();await p.locator('#quickOfferVariant').fill('10k resistor 1/4W axial 20pcs');await p.locator('#quickOfferQuantity').fill('20');await p.locator('#quickOfferPrice').fill('3.00');await p.locator('#quickOfferConfirm').check();await p.locator('#quickOfferSave').click();
  await p.waitForFunction(()=>document.getElementById('quickTotal').textContent.includes('3,00'));assert.match(await p.locator('#quickSubtotal').innerText(),/pending/i);assert.ok(await p.locator('#quickParts a[href*="/item/123456789.html"]').count()>0)
  assert.deepEqual(errors,[])
 }finally{await browser.close();app.close();fs.rmSync(dir,{recursive:true,force:true})}
})

test('Brazilian postal code masks eight digits; international text stays free and postal is never persisted', {skip:!chrome},async()=>{
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href)
  assert.equal(await p.locator('#quickPostal').getAttribute('inputmode'),'numeric')
  await p.locator('#quickPostal').fill('12345678');assert.equal(await p.locator('#quickPostal').inputValue(),'12345-678')
  await p.locator('#quickPostal').fill('12a3456789');assert.equal(await p.locator('#quickPostal').inputValue(),'12345-678')
  await p.locator('#quickCountry').selectOption('CA');assert.equal(await p.locator('#quickPostal').inputValue(),'');assert.equal(await p.locator('#quickPostal').getAttribute('inputmode'),'text')
  await p.locator('#quickPostal').fill('A1B 2C3');assert.equal(await p.locator('#quickPostal').inputValue(),'A1B 2C3')
  await p.locator('#quickCountry').selectOption('BR');await p.locator('#expertToggle').click();assert.equal(await p.locator('#cep').getAttribute('inputmode'),'numeric')
  await p.locator('#cep').fill('12345678');assert.equal(await p.locator('#cep').inputValue(),'12345-678');assert.equal(await p.locator('#cepUse').isChecked(),true)
  const persisted=await p.evaluate(()=>localStorage.getItem('diyexpress.v3')||'');assert.doesNotMatch(persisted,/12345678|12345-678|A1B 2C3/)
  await p.reload();assert.equal(await p.locator('#quickPostal').inputValue(),'')
 }finally{await browser.close()}
})

test('all 12 equipment presets in both assembly modes initiate search from the real local dashboard', {skip:!chrome}, async()=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'diy-all-presets-'));fs.mkdirSync(path.join(dir,'src'));fs.copyFileSync(path.resolve(__dirname,'../Dashboard.html'),path.join(dir,'Dashboard.html'))
 const O=require('./optimizer'),seen=[]
 const crawler={status:()=>({state:'complete',phase:'idle',done:0,total:0,progress:{completed:0,total:0,totalFinal:true},locale:{country:'BR'},metrics:{}}),catalog:()=>[],cancel(){},start:async opt=>{seen.push(opt)}}
 const app=makeServer({root:dir,crawler});const url=await app.listen(),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const p=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.waitForFunction(()=>document.querySelector('#connection').textContent.includes('CONNECTED'))
  for(const name of Object.keys(O.projects))for(const assembly of ['pcb','breadboard']){
   await p.locator('#quickEquipment').selectOption(name);await p.locator('#quickAssembly').selectOption(assembly)
   assert.ok(await p.locator('#quickEquipmentProfile').innerText(),name)
   assert.ok(await p.locator('#quickEquipmentProfile a').count(),name)
   await p.locator('#quickQuote').click()
   await p.waitForFunction(()=>!document.querySelector('#quickEdit').disabled)
   const count=Object.keys(O.needFor([name],'serial',{}, {},assembly)).length
   assert.equal(await p.locator('#quickParts .quickPart').count(),count,name)
   assert.match(await p.locator('#quickResultTitle').innerText(),/Brazil/)
   assert.equal(seen.at(-1).terms.length,count,name)
   assert.equal(seen.at(-1).country,'BR')
   await p.locator('#quickEdit').click()
  }
  assert.equal(seen.length,24);assert.deepEqual(errors,[])
 }finally{await browser.close();app.close();fs.rmSync(dir,{recursive:true,force:true})}
})

test('visual evidence dialog handles local image and output without treating decoded URLs as links',{skip:!chrome},async()=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'diy-visual-ui-'));fs.mkdirSync(path.join(dir,'src'));fs.copyFileSync(path.resolve(__dirname,'../Dashboard.html'),path.join(dir,'Dashboard.html'))
 const seen=[];const visualService={status:()=>({ocr:{ocr:{ready:true},barcode:{ready:true}},triage:{status:'ready'},busy:false}),isBusy:()=>false,analyse:async x=>{seen.push(x);return {source:'local-upload',physicalValidation:false,ocr:{status:'complete',extractedMarkings:[{text:'100nF',confidence:97}],barcodes:[{format:'QR_CODE',value:'https://example.com/unsafe'}]},triage:{status:'provisional',category:'capacitor',score:.8}}}}
 const crawler={status:()=>({state:'complete',phase:'idle',done:0,total:0,locale:{country:'BR'},metrics:{}}),catalog:()=>[],cancel(){},start:async()=>{}}
 const app=makeServer({root:dir,crawler,visualService});const url=await app.listen(),browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 try{const p=await browser.newPage();await p.goto(url);await p.waitForFunction(()=>document.querySelector('#connection').textContent.includes('CONNECTED'));await p.locator('#quickQuote').click();await p.waitForFunction(()=>!document.querySelector('#quickEdit').disabled)
  await p.getByRole('button',{name:'Inspect photo'}).first().click();await p.waitForFunction(()=>document.querySelector('#visualRun')&&!document.querySelector('#visualRun').disabled)
  await p.locator('#visualFile').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ak0AAAAASUVORK5CYII=','base64')});await p.locator('#visualTriage').check();await p.locator('#visualRun').click()
  await p.waitForFunction(()=>document.querySelector('#visualResult').textContent.includes('100nF'));assert.match(await p.locator('#visualResult').innerText(),/capacitor/);assert.equal(await p.locator('#visualResult a').count(),0);assert.equal(seen.length,1);assert.ok(seen[0].imageBase64);assert.equal(seen[0].listingId,undefined);assert.equal(seen[0].triage,true);await p.locator('#visualClose').click();await p.locator('#quickExportMenu summary').click();await p.locator('#quickInvenTree').click();await p.locator('#inventoryExportDialog').waitFor();const download=p.waitForEvent('download');await p.getByRole('button',{name:'Parts CSV'}).click();const f=await download;assert.match(f.suggestedFilename(),/InvenTree-parts.csv/);assert.match(fs.readFileSync(await f.path(),'utf8'),/part_ipn/);await p.locator('#inventoryExportClose').click()
 }finally{await browser.close();app.close();fs.rmSync(dir,{recursive:true,force:true})}
})

test('blocked checkpoint requires explicit confirmation of restored store access before HTTP resume',async()=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'diyexpress-block-confirm-'));fs.mkdirSync(path.join(dir,'src'))
 let attempts=0,permitted=false
 const crawler=createCrawler({file:path.join(dir,'src','progress.json'),render:false,delay:0,reader:async t=>{attempts++;if(!permitted)throw Object.assign(Error('BLOQUEADO'),{code:'unusual_traffic'});return {name:'Resistor',price:'R$ 2,00'}}})
 await crawler.start({ids:['87654321']});assert.equal(crawler.status().state,'blocked')
 const app=makeServer({root:dir,crawler});const url=await app.listen(),origin=new URL(url).origin
 try{
  const {token}=await (await fetch(url+'api/session')).json()
  const post=body=>fetch(url+'api/command',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-DIYexpress-Session':token},body:JSON.stringify(body)})
  for(const command of [{action:'resume'},{action:'start',term:'10k resistor'},{action:'retry'},{action:'refresh',ids:['87654321']}])assert.equal((await post(command)).status,409)
  assert.equal(attempts,1)
  permitted=true;assert.equal((await post({action:'resume',confirmAccessRestored:true})).status,200)
  for(let i=0;i<50&&crawler.status().state!=='complete';i++)await new Promise(r=>setTimeout(r,10))
  assert.equal(crawler.status().state,'complete');assert.equal(attempts,2)
 }finally{app.close();fs.rmSync(dir,{recursive:true,force:true})}
})

test('an uncounted board remains reviewable without a budget balance or cart action',{skip:!chrome},async()=>{
 const browser=await chromium.launch({executablePath:chrome,args:['--no-sandbox']})
 try{
  const page=await browser.newPage()
  await page.route(/^https?:/,r=>r.abort())
  await page.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../Dashboard.html')).href)
  await page.selectOption('#quickEquipment','Filtro')
  await page.selectOption('#quickAssembly','pcb')
  await page.fill('#quickBudget','100')
  await page.evaluate(()=>{
   const date='2026-01-01T00:00:00Z',title='Universal perfboard PCB 2.54mm',variant='7X9cm'
   const targetEvidence={status:'matched',signature:'board|70x90',selectedVariant:variant}
   rows=[{id:'12345678',title,name:title,status:'read',date,collectorRevision:3,targetEvidence,
    offers:[{variant,date,targetEvidence,variantEvidence:'selected',priceEvidence:'variant',source:'vitrine AliExpress',priceCents:550,currency:'BRL'}]}]
  })
  await page.click('#quickQuote')
  assert.match(await page.innerText('#quickSubtotal'),/Provisional subtotal/)
  assert.match(await page.innerText('#quickBudgetStatus'),/Remaining budget is unknown/)
  await page.evaluate(()=>{
   const q=directData()
   const preview={...q,lines:q.lines.filter(l=>l.choice),totalCents:q.subtotalCents}
   session='fixture'
   try{renderCartReview(preview)}finally{session=''}
  })
  assert.match(await page.textContent('#cartReview'),/Review pack quantities/)
  assert.equal(await page.locator('#cartAdd').count(),0)
  await page.getByRole('button',{name:'Review price',exact:true}).click()
  assert.equal(await page.inputValue('#quickOfferQuantity'),'')
  assert.equal(await page.inputValue('#quickOfferPrice'),'5.50')
  await page.click('#quickOfferCancel')
  const pdf=await page.pdf({format:'A4',printBackground:true})
  assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length,1)
  await page.emulateMedia({media:'print'})
  await page.waitForSelector('#quickParts .printLine')
  assert.equal(await page.locator('#quickParts .printLine').count(),7)
  assert.equal(await page.locator('#quickParts .printLine a[href$="/12345678.html"]').count(),1)
  await page.emulateMedia({media:'screen'})
  await page.waitForSelector('#quickParts .printLine',{state:'detached'})
 }finally{await browser.close()}
})

test('Drone grid failure exposes a redacted diagnostic, then reads only a manually chosen product on request',{skip:!chrome},async t=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'diy-grid-'))
 fs.mkdirSync(path.join(dir,'src'))
 const file=path.join(dir,'src','progress.json'),visited=[]
 const crawler=createCrawler({file,render:false,delay:0,reader:async(task,ctx)=>{
  if(task.id){
   visited.push(task.id)
   return {name:'B100K linear potentiometer with wires',price:'R$ 3,50'}
  }
  ctx.onNavigation('https://pt.aliexpress.com/w/wholesale-test.html?private=secretValue',200)
  ctx.onGrid({links:10,itemLinks:3,visibleLinks:3,noTitle:3,visibleCards:3,markup:'secretValue'},1)
  throw Object.assign(Error('Sem dados legíveis'),{emptyGrid:true})
 }})
 const host=makeServer({stateRoot:dir,crawler,quotesOnly:true}),url=await host.listen()
 const browser=await chromium.launch({executablePath:chrome})
 t.after(async()=>{host.close();await browser.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})})
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 await p.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort())
 await p.goto(url)
 await p.waitForFunction(()=>document.querySelector('#connection').textContent.includes('CONNECTED'))
 await p.selectOption('#language','pt-BR')
 await p.selectOption('#quickEquipment','Drone')
 await p.selectOption('#quickAssembly','pcb')
 await p.fill('#quickPostal','87654-321')
 await p.click('#quickQuote')
 await p.waitForSelector('#checkRelated')
 assert.match(await p.innerText('#quickReason'),/título/)
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 const download=p.waitForEvent('download')
 await p.click('#saveReaderReport')
 const json=fs.readFileSync(await (await download).path(),'utf8'),report=JSON.parse(json)
 assert.equal(report.readerRevision,3)
 assert.equal(report.search.reader.trace.queriesQueued,13)
 assert.equal(report.search.reader.trace.queries.length,2)
 assert.equal(report.search.reader.trace.queries[1].grid.noTitle,3)
 assert.equal(report.search.reader.trace.queries[1].http,200)
 assert.equal(report.search.reader.trace.queries[1].route,'results')
 assert.equal(report.search.reader.storage.verified,true)
 assert.equal(report.search.reader.storage.disk.failures,2)
 assert.equal(report.coverage.subtotalCents,null)
 assert.doesNotMatch(json,/secretValue|87654-?321|sessionToken|cookie/i)
 await p.click('#directLinkLabel')
 await p.fill('#directLink','https://aliexpress.com.example.org/item/100000001.html')
 await p.click('#checkDirect')
 assert.deepEqual(visited,[])
 await p.fill('#directLink','https://pt.aliexpress.com/item/100000001.html?ref=secretValue')
 await p.click('#checkDirect')
 await p.waitForSelector('#quickProgressBox[data-state=complete]')
 assert.deepEqual(visited,['100000001'])
 const restored=createCrawler({file,render:false})
 assert.equal(restored.diagnostics().source,'previous')
 assert.equal(restored.diagnostics().storage.verified,true)
 assert.equal(restored.diagnostics().trace.products[0].offers,1)
 assert.equal(restored.db.details['100000001'].priceCents,350)
 assert.doesNotMatch(fs.readFileSync(file,'utf8'),/secretValue|87654-?321/)
})
