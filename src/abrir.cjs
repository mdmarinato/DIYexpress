'use strict'
const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path'),os=require('node:os')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function online(endpoint){
 try{return !!(await (await fetch(endpoint+'/json/version',{signal:AbortSignal.timeout(1000),redirect:'error'})).json()).webSocketDebuggerUrl}catch{return false}
}
function findChrome(executable){
 const windows=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).map(d=>path.join(d,'Google','Chrome','Application','chrome.exe'))
 const candidates=executable?[executable]:[process.env.CHROME_PATH,...windows,'/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
 const exe=candidates.find(f=>f&&fs.existsSync(f))
 if(!exe)throw Error('Chrome não encontrado. Instale o Google Chrome e tente novamente. O painel offline permanece disponível.')
 return exe
}
async function start({managed=false,executable,headless=false}={}){
 const legacy='http://127.0.0.1:9333'
 if(!managed&&await online(legacy))return {endpoint:legacy,close:async()=>{}}
 const exe=findChrome(executable)
 const profile=managed?fs.mkdtempSync(path.join(os.tmpdir(),'diyexpress-chrome-')):path.join(process.env.LOCALAPPDATA||os.tmpdir(),'DIYexpress','Chrome')
 const args=['--user-data-dir='+profile,'--remote-debugging-address=127.0.0.1','--remote-debugging-port='+(managed?'0':'9333'),'--no-first-run','--no-default-browser-check','--lang=pt-BR',...(headless?['--headless=new',...(process.platform==='linux'?['--no-sandbox']:[])]:[]),'about:blank']
 const child=cp.spawn(exe,args,{detached:!managed,stdio:'ignore',windowsHide:false})
 let spawnError,exited=false
 child.once('error',e=>{spawnError=e;exited=true})
 child.once('exit',()=>{exited=true})
 if(!managed)child.unref()
 let cleaned=false
 const close=async()=>{
  if(cleaned)return
  cleaned=true
  if(!exited){
   child.kill()
   for(let i=0;i<20&&!exited;i++)await sleep(100)
   if(!exited)child.kill('SIGKILL')
  }
  if(managed){
   for(let i=0;i<12;i++)try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:2});break}catch(e){if(i===11)throw e;await sleep(150)}
  }
 }
 try{
  let endpoint=legacy
  for(let i=0;i<80;i++){
   if(spawnError||exited)throw Error('Não foi possível abrir o Chrome. Feche as janelas de pesquisa e tente novamente.')
   if(managed){
    try{const port=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0]);if(Number.isInteger(port)&&port>0&&port<65536)endpoint='http://127.0.0.1:'+port;else throw Error('porta ausente')}
    catch{await sleep(250);continue}
   }
   if(await online(endpoint))return {endpoint,profile,close}
   await sleep(250)
  }
  throw Error('Chrome não respondeu. O painel offline permanece disponível.')
 }catch(e){if(managed)await close().catch(()=>{});throw e}
}
module.exports=start
