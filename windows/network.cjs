'use strict'
// Only an explicitly requested, foreground Serve session. Never reconfigure
// another service or start Funnel, login, installation or firewall changes.
const {execFile, spawn}=require('node:child_process')
const {promisify}=require('node:util')
const fs=require('node:fs'),path=require('node:path')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const fail=code=>{throw Error(code)}
function tools(){
 const dirs=[process.env.ProgramW6432,process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean)
 const find=(roots,name)=>roots.filter(Boolean).map(d=>path.join(d,name)).find(p=>fs.existsSync(p))
 const chrome=find([...dirs,process.env.LOCALAPPDATA],'Google/Chrome/Application/chrome.exe')
 const edge=find(dirs,'Microsoft/Edge/Application/msedge.exe')
 return {browser:chrome||edge,label:chrome?'Chrome':edge?'Edge':'',tailscale:find(dirs,'Tailscale/tailscale.exe')}
}
function privateOrigin(status){
 const name=status?.Self?.DNSName?.replace(/\.$/,'').toLowerCase()
 if(status?.BackendState!=='Running'||!status?.Self?.Online||!name||
    name.length>253||!/^([a-z0-9][a-z0-9-]{0,62}\.){2,}ts\.net$/.test(name))fail('signIn')
 return 'https://'+name
}
function vacant(config){
 return config===null||typeof config==='object'&&!Array.isArray(config)&&
  Object.values(config).every(value=>value==null||typeof value==='object'&&!Object.keys(value).length)
}
async function read(file,args){
 try{
  const {stdout}=await promisify(execFile)(file,args,{windowsHide:true,timeout:5500,maxBuffer:4*1024*1024})
  return JSON.parse(stdout)
 }catch{fail('tailscaleStatus')}
}
async function inspect(file,run=read){
 if(!file)fail('install')
 const origin=privateOrigin(await run(file,['status','--json']))
 if(!vacant(await run(file,['serve','status','--json'])))fail('occupied')
 return origin
}
function serves(config,origin,target){
 const host=new URL(origin).hostname+':443'
 const proxies=[config,...Object.values(config?.Foreground||{})]
 return !proxies.some(c=>Object.values(c?.AllowFunnel||{}).some(Boolean))&&
  proxies.some(c=>c?.Web?.[host]?.Handlers?.['/']?.Proxy?.replace(/\/$/,'')===target)
}
// Only relay the official one-node Serve approval link to the local panel.
// Never forward arbitrary CLI output, login links or a public Funnel request.
function serveApproval(text){
 return text.match(/(?:^|\s)(https:\/\/login\.tailscale\.com\/f\/serve\?node=[A-Za-z0-9_-]{1,100})(?=\s|$)/)?.[1]
}
async function open(file,origin,port,onLost){
 // Recheck after binding the gateway to avoid claiming an occupied root.
 if(await inspect(file)!==origin)fail('tailscaleStatus')
 const target='http://127.0.0.1:'+port
 const child=spawn(file,['serve','--https=443',target],{windowsHide:true,stdio:['ignore','pipe','pipe']})
 let notice=''
 const capture=bytes=>{if(notice.length<8192)notice+=bytes.toString().slice(0,8192)}
 child.stdout.on('data',capture)
 child.stderr.on('data',capture)
 let ready=false,ended=false,closing=false
 function endedOnce(){
  if(ended)return
  ended=true
  if(ready&&!closing)onLost()
 }
 child.once('error',endedOnce)
 child.once('exit',endedOnce)
 const stop=()=>{closing=true;if(!ended)child.kill()}
 try{
  const deadline=Date.now()+12000
  while(!ended&&Date.now()<deadline){
   await wait(450)
   if(serveApproval(notice))break
   const config=await read(file,['serve','status','--json'])
   if(!ended&&serves(config,origin,target)){ready=true;return stop}
  }
  fail('https')
 }catch(e){
  stop()
  const authorization=serveApproval(notice)
  if(authorization)throw Object.assign(Error('https'),{authorization})
  throw e
 }
}
module.exports={tools,privateOrigin,vacant,serves,inspect,open,serveApproval}
