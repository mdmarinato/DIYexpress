'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {chromium}=require('../src/node_modules/playwright-core')
const {controller,createPanel}=require('./start.cjs')
const {privateOrigin,inspect,serves,serveApproval}=require('./network.cjs')
const origin='https://pc.example.ts.net'
const status={Self:{Online:true,DNSName:'pc.example.ts.net.'},BackendState:'Running'}
test('private network rejects invalid names, signed-out users, occupied roots and public routing',async()=>{
 assert.equal(privateOrigin(status),origin)
 assert.equal(await inspect('test',async(_,args)=>args[0]==='status'?status:null),origin)
 for(const name of ['pc.ts.net.example.com','user@host.example.ts.net','http://pc.example.ts.net','pc.example.ts.net/path']){
  assert.throws(()=>privateOrigin({...status,Self:{Online:true,DNSName:name}}))
 }
 assert.throws(()=>privateOrigin({...status,BackendState:'Stopped'}))
 await assert.rejects(inspect('test',async(_,args)=>args[0]==='status'?status:{TCP:{443:{HTTPS:true}}}),/occupied/)
 const target='http://127.0.0.1:8787'
 const route={Web:{'pc.example.ts.net:443':{Handlers:{'/':{Proxy:target}}}}}
 assert.equal(serves({Foreground:{fixture:route}},origin,target),true)
 assert.equal(serves({...route,AllowFunnel:{'pc.example.ts.net:443':true}},origin,target),false)
 assert.equal(serves(route,origin,target+'8'),false)
})
test('no simultaneous actions or automatic public retry after a denial',async()=>{
 let count=0
 const app=controller({tools:{browser:process.env.CHROME_PATH||process.execPath},readOffers:async()=>{
  count++
  return [{status:'stopped',code:'blocked',listingCents:null}]
 }})
 try{
  const one=app.action('offers')
  await assert.rejects(app.action('offers'),/busy/)
  await one
  await assert.rejects(app.action('offers'),/denied/)
  assert.equal(count,1)
 }finally{app.close()}
})
test('launcher desktop, touch pairing by fragment, isolation, stop, and a controlled refusal',{skip:!process.env.CHROME_PATH},async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'DIYexpress-UI-'))
 let completeCheck
 const response=new Promise(resolve=>{completeCheck=resolve})
 const app=controller({data:tmp,localTest:true,tools:{browser:process.env.CHROME_PATH,label:'Chromium'},
  readOffers:async()=>response})
 const panel=createPanel(app)
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 t.after(async()=>{panel.close();await browser.close();fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})})
 const url=await panel.listen(),page=await browser.newPage({locale:'pt-BR'})
 const errors=[]
 page.on('pageerror',()=>errors.push('client error'))
 await page.goto(url)
 await page.waitForFunction(()=>document.getElementById('system').textContent.includes('Chromium'))
 for(const lang of ['en','es','pt']){
  await page.selectOption('#lang',lang)
  for(const width of [360,768,1280]){
   await page.setViewportSize({width,height:900})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
 }
 await page.click('#phones')
 await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('Instale'))
 assert.equal(app.session(),undefined)
 await page.click('#check summary')
 await page.click('[data-do=trial]:not([data-phones])')
 await page.waitForSelector('#desktop')
 const {origin:gateway,pair}=app.session()
 const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'pt-BR'})
 const requests=[]
 phone.on('request',request=>requests.push(request.url()))
 await phone.goto(gateway+'/pair#pair='+pair)
 assert.ok(await phone.inputValue('#code')===pair)
 assert.ok(!phone.url().includes(pair))
 assert.equal(await phone.evaluate(async()=> (await fetch('/api/status')).status),401)
 await phone.tap('#pair button')
 await phone.waitForSelector('#phoneTrial')
 assert.ok(!requests.some(url=>url.includes(pair)))
 await phone.tap('#exit')
 await phone.waitForSelector('#code')
 await page.click('[data-do=end]')
 await page.waitForSelector('#setup')
 if(!await page.locator('#check').evaluate(el=>el.open))await page.click('#check summary')
 await page.click('[data-do=offers]')
 await page.waitForSelector('#feedback')
 assert.match(await page.innerText('#feedback'),/90 segundos/)
 assert.equal(await page.isDisabled('#phones'),true)
 completeCheck([{id:'1234567',status:'stopped',code:'blocked',listingCents:null}])
 await page.waitForSelector('#results article')
 assert.equal(await page.isEnabled('#phones'),true)
 assert.equal(await page.isVisible('#feedback'),false)
 assert.match(await page.innerText('#results'),/Pendente/)
 assert.doesNotMatch(await page.innerText('#results'),/0,00/)
 assert.deepEqual(errors,[])
})

test('only the official Tailscale Serve permission URL can be shown',()=>{
 const link='https://login.tailscale.com/f/serve?node=nExample1'
 assert.equal(serveApproval('Enable at:\n  '+link+'\n'),link)
 for(const bad of [link+'&next=evil',link.replace('serve','funnel'),link.replace('.com/','.com.example/'),link.replace('https:','http:')])
  assert.equal(serveApproval(bad),undefined)
})

test('one click reveals the QR, local quoting survives a lost route and supports reconnection',{skip:!process.env.CHROME_PATH},async t=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'DIYexpress-pair-'))
 const local='http://127.0.0.1:8787'
 let lost,closed=0,allowed=false
 const net={
  inspect:async()=>local,
  open:async(_file,origin,port,onLost)=>{
   assert.equal(origin,local);assert.equal(port,8787)
   if(!allowed)throw Object.assign(Error('https'),{authorization:'https://login.tailscale.com/f/serve?node=nExample1'})
   lost=onLost
   return ()=>{closed++}
  }
 }
 const app=controller({data,tools:{tailscale:'test',browser:process.env.CHROME_PATH,label:'Chrome'},net})
 const panel=createPanel(app),browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 t.after(async()=>{panel.close();await browser.close();fs.rmSync(data,{recursive:true,force:true,maxRetries:3})})
 const page=await browser.newPage({locale:'pt-BR',viewport:{width:1366,height:640}})
 await page.goto(await panel.listen())
 await page.click('#phones')
 await page.waitForSelector('#authorize')
 assert.equal(await page.getAttribute('#authorize','href'),'https://login.tailscale.com/f/serve?node=nExample1')
 assert.equal(await page.isVisible('#qr'),false)
 assert.ok(!app.session())
 allowed=true
 await page.click('#phones')
 await page.waitForFunction(()=>document.querySelector('#qr').naturalWidth>100)
 assert.equal(await page.isVisible('#qr'),true)
 for(const width of [360,768,1280]){
  await page.setViewportSize({width,height:800})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 const first=app.session(),initial=first.pair
 assert.ok(await page.innerText('#code')===initial)
 assert.ok(!JSON.stringify(app.state()).includes(initial))
 assert.ok(!(await page.url()).includes(initial))
 await page.click('#pair')
 assert.ok((await page.innerText('#code')).length===0)
 assert.equal(await page.getAttribute('#qr','src'),null)
 await page.click('#pair')
 await page.waitForSelector('#qr')
 assert.ok(await page.innerText('#code')===initial)
 const exit=new Promise(resolve=>first.child.once('exit',resolve))
 lost()
 await exit
 await page.reload()
 await page.waitForSelector('[data-do=connect]')
 assert.equal(closed,1)
 assert.equal(app.session().desktopUrl,first.desktopUrl)
 assert.equal((await fetch(first.desktopUrl)).status,200)
 await page.click('[data-do=connect]')
 await page.waitForSelector('#qr')
 assert.ok(app.session().pair!==initial)
 const done=new Promise(resolve=>app.session().child.once('exit',resolve))
 // Hold back the response to reproduce a slow local shutdown. The code
 // must disappear on the click, even before the controller can process it.
 let release
 const hold=new Promise(resolve=>{release=resolve})
 await page.route('**/control',async r=>{
  if(r.request().postDataJSON().action==='disconnect')await hold
  await r.continue()
 })
 try{
  await page.click('[data-do=disconnect]')
  assert.ok(await page.isHidden('#secret'))
  assert.ok((await page.innerText('#code')).length===0)
  assert.equal(await page.getAttribute('#qr','src'),null)
 }finally{release()}
 await done
 await page.waitForSelector('[data-do=connect]')
 assert.equal(closed,2)
 assert.equal(app.state().origin,null)
 assert.ok((await page.innerText('#code')).length===0)
 assert.equal((await fetch(first.desktopUrl)).status,200)
})

test('packaged controller quits with the native writer still open and releases the desktop for relaunch',{timeout:30000},async()=>{
 const {spawn}=require('node:child_process'),{once}=require('node:events'),net=require('node:net')
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'DIYexpress-tray-'))
 try{
  for(const mode of ['tray','split','panel','desktop','eof']){
   const child=spawn(process.execPath,[path.join(__dirname,'start.cjs')],{
    env:{...process.env,LOCALAPPDATA:data},stdio:['pipe','pipe','inherit']})
   const exit=once(child,'exit')
   let socket,timer
   try{
    const [buffer]=await once(child.stdout,'data')
    const url=buffer.toString().trim().split(' ')[1],origin=new URL(url).origin
    const token=(await (await fetch(url)).text()).match(/name="session" content="([a-f0-9]{64})"/)[1]
    const post=(target,headers,action)=>fetch(target,{method:'POST',body:JSON.stringify({action}),
     headers:{...headers,'Content-Type':'application/json',Origin:new URL(target).origin}})
    const call=action=>post(url+'control',{'X-DIY-Launcher':token},action)
    const {desktop}=await (await call('trial')).json()
    assert.equal((await fetch(desktop+'api/status')).status,200)
    // An unfinished HTTP request must not keep the EXE alive after shutdown.
    if(mode==='panel'||mode==='desktop'){
     socket=net.connect(Number(new URL(mode==='panel'?origin:desktop).port),'127.0.0.1')
     socket.on('error',()=>{})
     await once(socket,'connect')
     socket.write('GET / HTTP/1.1\r\nHost: ')
    }
    if(mode==='desktop'){
     const session=await (await fetch(desktop+'api/session')).json()
     assert.equal((await post(desktop+'api/command',{'X-DIYexpress-Session':session.token},'exit')).status,200)
    }else if(mode==='panel')assert.equal((await (await call('quit')).json()).closed,true)
    else if(mode==='eof')child.stdin.end()
    else if(mode==='split'){
     child.stdin.write('st')
     await new Promise(r=>setTimeout(r,75))
     child.stdin.write('op\r\n')
    }else child.stdin.write('stop\r\n')
    const result=await Promise.race([exit,new Promise(r=>{timer=setTimeout(()=>r(null),3000)})])
    assert.deepEqual(result,[0,null],mode+' did not stop cleanly')
   }finally{
    clearTimeout(timer)
    socket?.destroy()
    if(child.exitCode===null&&child.signalCode===null)child.kill()
    await exit
   }
  }
 }finally{fs.rmSync(data,{recursive:true,force:true,maxRetries:3})}
})

test('Windows Quit stays usable during a check and ignores the late response',{skip:!process.env.CHROME_PATH},async t=>{
 let started=false,aborted=false
 const app=controller({tools:{browser:process.env.CHROME_PATH,label:'Chromium'},readOffers:signal=>new Promise((resolve,reject)=>{
  started=true
  signal.addEventListener('abort',()=>{aborted=true;reject(Error('cancelled'))},{once:true})
 })})
 const panel=createPanel(app),browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 t.after(async()=>{panel.close();await browser.close()})
 const errors=[],page=await browser.newPage({locale:'pt-BR'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(await panel.listen())
 await page.click('#check summary')
 await page.click('[data-do=offers]')
 await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('90 segundos'))
 assert.ok(await page.isEnabled('[data-do=quit]'))
 assert.ok(started)
 await page.click('[data-do=quit]')
 await page.waitForFunction(()=>document.querySelector('main').textContent.includes('Pode fechar esta aba'))
 assert.ok(aborted)
 assert.ok(app.state().closed)
 assert.deepEqual(errors,[])
})

test('Exit in the PC dashboard shuts the launcher down, including paired access',{skip:!process.env.CHROME_PATH},async t=>{
 const app=controller({localTest:true,tools:{browser:process.env.CHROME_PATH,label:'Chromium'}})
 const panel=createPanel(app),browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 t.after(async()=>{panel.close();await browser.close()})
 const url=await panel.listen()
 await app.action('trial')
 const {desktopUrl,child}=app.session()
 const exited=new Promise(resolve=>child.once('exit',resolve))
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(desktopUrl)
 await page.click('#exit',{timeout:5000})
 await page.waitForSelector('main [role=status]',{timeout:5000})
 await exited
 assert.equal(app.state().closed,true)
 assert.equal(app.session(),undefined)
 await assert.rejects(fetch(url))
 assert.deepEqual(errors,[])
})

test('portable updates require consent, both hashes, an official asset and a new revision; old data and files survive',async t=>{
 const {createUpdates,candidate}=require('./updates.cjs')
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'diy-update-'))
 t.after(()=>fs.rmSync(data,{recursive:true,force:true}))
 const controller=new AbortController()
 t.after(()=>controller.abort())
 const content='MZ controlled fixture'
 const asset=(name,body)=>({name,size:Buffer.byteLength(body),state:'uploaded',digest:'sha256:'+require('node:crypto').createHash('sha256').update(body).digest('hex'),browser_download_url:'https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/'+name})
 const exe=asset('DIYexpress-4.0.2-R7-Portable-x64.exe',content)
 const line=exe.digest.slice(7)+'  '+exe.name+'\r\n'
 const sum=asset('Portable-R7-SHA256.txt',line)
 const release={draft:false,prerelease:false,tag_name:'v4.0.2',assets:[exe,sum]}
 let requests=0,mode='bad'
 const request=async(url,opts)=>{
  requests++
  assert.equal(opts.redirect,'manual')
  if(url.startsWith('https://api.github.com/'))return new Response(JSON.stringify(release))
  if(url===sum.browser_download_url)return new Response(line)
  assert.equal(url,exe.browser_download_url)
  if(mode==='origin')return new Response(null,{status:302,headers:{location:'https://example.invalid/test.exe'}})
  return new Response(mode==='bad'?content.toUpperCase():content)
 }
 const updates=createUpdates(data,controller.signal,request)
 assert.equal(requests,0)
 for(const r of [{draft:true},{prerelease:true},{assets:[exe,exe,sum]},{assets:[{...exe,browser_download_url:'https://example.invalid/a'},sum]}])assert.throws(()=>candidate({...release,...r}))
 assert.equal(candidate({...release,assets:[{...exe,name:exe.name.replace('R7','R5')}]}),null)
 fs.writeFileSync(path.join(data,'original'),'unchanged')
 for(mode of ['bad','origin']){
  await updates.check()
  assert.equal(updates.status().state,'failed')
  assert.ok(!fs.existsSync(path.join(data,'Updates',exe.name)))
 }
 mode='ok'
 updates.configure(true)
 const wait=async x=>{for(let n=0;n<30&&x.status().state==='checking';n++)await new Promise(r=>setTimeout(r,10))}
 await wait(updates)
 assert.equal(updates.status().state,'ready')
 const file=updates.status().ready
 assert.equal(fs.readFileSync(file,'utf8'),content)
 const second=createUpdates(data,controller.signal,request)
 await wait(second)
 assert.equal(second.status().ready,file)
 second.configure(false)
 fs.writeFileSync(file,'existing download')
 await second.check()
 assert.equal(second.status().state,'failed')
 assert.equal(fs.readFileSync(file,'utf8'),'existing download')
 assert.equal(fs.readFileSync(path.join(data,'original'),'utf8'),'unchanged')
 assert.equal(createUpdates(data,controller.signal,request).status().automatic,false)
})

test('one dropped panel poll hides the QR and recovers without reopening a session or repeating any action',{skip:!process.env.CHROME_PATH},async t=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'DIYexpress-reconnect-'))
 const app=controller({data,localTest:true,tools:{browser:process.env.CHROME_PATH,label:'Chromium'}})
 const panel=createPanel(app),browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 t.after(async()=>{panel.close();await browser.close();fs.rmSync(data,{recursive:true,force:true,maxRetries:3})})
 const page=await browser.newPage({locale:'pt-BR'})
 let fail=false,actions=[]
 await page.route('**/control',r=>{
  actions.push(r.request().postDataJSON().action)
  if(fail){fail=false;return r.abort()}
  return r.continue()
 })
 await page.goto(await panel.listen())
 await page.waitForFunction(()=>!!state&&!waiting)
 await page.evaluate(()=>{
  document.querySelector('#secret').hidden=false
  document.querySelector('#code').textContent='private'
 })
 fail=true
 await page.evaluate(()=>run('status'))
 assert.ok(await page.isHidden('#secret'))
 assert.ok(await page.isVisible('#setup'))
 await page.evaluate(()=>run('status'))
 assert.equal(await page.isVisible('#feedback'),false)
 assert.equal(await page.textContent('#code'),'')
 assert.ok(actions.every(x=>x==='status'))
})
