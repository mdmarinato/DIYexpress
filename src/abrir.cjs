const fs=require('fs'),cp=require('child_process'),path=require('path')
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function online(){
 try{return !!(await (await fetch('http://127.0.0.1:9333/json/version',{signal:AbortSignal.timeout(1300)})).json()).webSocketDebuggerUrl}catch{return false}
}
async function start(){
 if(!await online()){
 const exe=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).map(d=>path.join(d,'Google','Chrome','Application','chrome.exe')).find(f=>fs.existsSync(f))
 if(!exe)throw Error('Chrome não encontrado. Instale o Google Chrome para Windows.')
 console.log('[--------------------] 0% Abrindo Chrome no perfil C:\\CodexChrome9333')
 const child=cp.spawn(exe,['--user-data-dir=C:\\CodexChrome9333','--remote-debugging-address=127.0.0.1','--remote-debugging-port=9333','--no-first-run','--no-default-browser-check','about:blank'],{detached:true,stdio:'ignore'})
 child.unref()
 for(let i=0;i<35&&!await online();i++)await delay(800)
 if(!await online())throw Error('Chrome não respondeu na porta 9333. Feche as janelas do perfil CodexChrome9333 e tente novamente.')
 }
}
module.exports=start
