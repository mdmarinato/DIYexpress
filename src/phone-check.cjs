'use strict'
// A disposable workspace for testing the real desktop and paired gateway.
// Install an empty reader and no checkout capability, even on the desktop.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {makeServer}=require('./server.cjs')
const {createCrawler,renderDashboard}=require('./crawler.cjs')
const {parseOptions,startUnified}=require('./mobile-host.cjs')

function trialHost({launch=false}={}){
 const source=path.resolve(__dirname,'..')
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'DIYexpress-phone-'))
 const remove=()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3})
 try{
  fs.mkdirSync(path.join(root,'src'))
  fs.cpSync(path.join(source,'mobile-assets'),path.join(root,'mobile-assets'),{recursive:true})
  // A previous normal run may have embedded personal offers in Dashboard.html.
  const html=renderDashboard([])
  if(!html.includes('<body>')||!html.includes('id="phoneTrial"'))throw Error('Build the dashboard before testing.')
  fs.writeFileSync(path.join(root,'Dashboard.html'),html.replace('<body>','<body data-phone-test>'))
  const crawler=createCrawler({file:path.join(root,'src','progress.json'),render:false,delay:0,reader:async()=>[]})
  const checkout={active:()=>false,close:async()=>{},run:async()=>{throw Error('Checkout is disabled during phone tests.')}}
  const server=makeServer({crawler,root,launch,checkout,keepAlive:true})
  server.server.once('close',remove)
  return server
 }catch(e){remove();throw e}
}
async function main(args){
 const options=parseOptions(args,process.env)
 console.log('Phone test | Temporary workspace. Empty results are expected. No marketplace or checkout.')
 const session=await startUnified({...options,server:trialHost({launch:true})})
 process.once('SIGINT',session.stop)
 process.once('SIGTERM',session.stop)
 if(!(await session.ready).ok){
  session.stop()
  throw Error('The mobile gateway is unavailable. Check the native binary and port.')
 }
}
module.exports={main,trialHost}
