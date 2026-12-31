'use strict'
const readline=require('node:readline')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const fs=require('node:fs')
const {collectDiagnostics,writeDiagnostics,assetCheck,packageState,runtimeProbe}=require('./optional-diagnostics.cjs')
const {ROOT,folders,layout,candidates,moduleHash,reuseModules,reuseModel}=require('./optional-store.cjs')
const engines=[
 {id:'ocr',label:'OCR and barcode decoding'},
 {id:'vision',label:'Local vision model'},
 {id:'mcp',label:'Official MCP SDK adapter'}
]
// Only constant arguments reach cmd.exe. User directories are passed as cwd.
function npm(cwd,action){
 const args=action==='audit'?['audit','--omit=dev','--audit-level=high']:['ci','--omit=dev','--ignore-scripts','--no-fund']
 const windows=process.platform==='win32'
 const exe=windows?(process.env.ComSpec||'cmd.exe'):'npm'
 const argv=windows?['/d','/s','/c','npm.cmd '+args.join(' ')]:args
 return spawnSync(exe,argv,{cwd,stdio:['ignore','inherit','inherit']}).status
}
function installEngine(id,{root=ROOT,runNpm=npm}={}){
 const steps=[]
 if(!Object.hasOwn(folders,id))return {ok:false,steps}
 if(id==='vision'&&Number(process.versions.node.split('.')[0])<22)return {ok:false,steps,reason:'node22-required'}
 const step=code=>{steps.push({step:steps.length+1,code});return code===0}
 let stage
 try{
  const store=layout(id,root),{dir,parent,recipe,sha256}=store
  const prior=candidates(store)
  fs.mkdirSync(parent,{recursive:true,mode:0o700})
  if(!fs.lstatSync(parent).isDirectory())throw Error('Unsafe tool directory')
  stage=fs.mkdtempSync(path.join(parent,'stage-'))
  for(const file of ['package.json','package-lock.json'])fs.copyFileSync(path.join(recipe,file),path.join(stage,file))
  const prepareRuntime=()=>{
   try{
    if(id==='ocr')require('../visual-tools/prepare-assets.cjs').prepare(stage)
    return packageState(root,folders[id],stage).status==='exact'&&runtimeProbe(stage,id)==='passed'
   }catch{return false}
  }
  const reused=prior.some(source=>{
   if(!reuseModules(source,recipe,stage))return false
   if(prepareRuntime())return true
   // A damaged legacy module must not trigger the same failure on retry.
   fs.rmSync(path.join(stage,'node_modules'),{recursive:true,force:true})
   return false
  })
  if(!reused&&(!step(runNpm(stage,'ci'))||!step(prepareRuntime()?0:1)))return {ok:false,steps}
  if(id==='vision'){
   // Interrupted downloads can provide valid pieces on a later attempt.
   const partial=fs.readdirSync(parent).filter(name=>/^partial-[a-zA-Z0-9]+$/.test(name)).map(name=>path.join(parent,name)).filter(dir=>fs.lstatSync(dir).isDirectory())
   reuseModel([...prior,...partial],stage,require('../vision-tools/model-manifest.json'))
   const result=spawnSync(process.execPath,[path.join(recipe,'setup-model.cjs'),'--stage','--download-model'],{cwd:stage,stdio:['ignore','inherit','inherit']})
   if(!step(result.status))return {ok:false,steps}
  }
  if(!step(assetCheck(root,id,stage)!=='missing-or-invalid'?0:1))return {ok:false,steps}
  const receipt={sha256,moduleSha256:moduleHash(stage),migrated:reused}
  fs.writeFileSync(path.join(stage,'receipt.json'),JSON.stringify(receipt),{flag:'wx',mode:0o600})
  let backup
  if(fs.existsSync(dir)){
   backup=dir+'-previous-'+require('node:crypto').randomUUID()
   fs.renameSync(dir,backup)
  }
  try{fs.renameSync(stage,dir)}catch(error){if(backup)fs.renameSync(backup,dir);throw error}
  stage=null
  return {ok:true,steps,reused}
 }catch{return {ok:false,steps}}
 finally{
  if(stage)try{
   const models=path.join(stage,'models')
   if(fs.existsSync(models)){
    const partial=fs.mkdtempSync(path.join(path.dirname(stage),'partial-'))
    fs.renameSync(models,path.join(partial,'models'))
   }
   fs.rmSync(stage,{recursive:true,force:true})
  }catch{}
 }
}
async function runMenu({input=process.stdin,output=process.stdout,install=installEngine,getDiagnostics=collectDiagnostics,persist=writeDiagnostics}={}){
 const rl=readline.createInterface({input,output,terminal:!!(input.isTTY&&output.isTTY)})
 const iterator=rl[Symbol.asyncIterator]()
 const attempts=[]
 let report
 const refresh=()=>{
  try{report=getDiagnostics({attempts})}
  catch{report={engines:[]};write('Verification failed. Check your installation folder, then choose D to retry.')}
 }
 const state=id=>report?.engines.find(e=>e.id===id)?.status||'missing'
 const badges={ready:'[OK]',missing:'[MISSING]',incomplete:'[INCOMPLETE]',update:'[UPDATE]',unsupported:'[NODE UPDATE]'}
 const write=s=>output.write(s+'\n')
 write('  ===========================================')
 write('    DIYexpress  |  Optional local tools')
 write('  ===========================================')
 write('    No paid API required. Base app works on its own.')
 write('    First setup downloads verified assets.')
 write('    Vision: larger model download.')
 write('    Checking installed tools...')
 refresh()
 try{
  for(;;){
   write('')
   for(const [i,e] of engines.entries())write('    '+(i+1)+'. '+e.label.padEnd(29)+' '+(badges[state(e.id)]||'[UNKNOWN]'))
   write('    4. Install or update remaining tools')
   write('    D. Verify tools / save debug report')
   write('    A. Audit pinned dependencies online (npm registry)')
   write('    Q. Quit')
   if(input.isTTY&&!rl.closed){rl.setPrompt('Choose 1, 2, 3, 4, A, D or Q: ');rl.prompt()}
   else output.write('Choose 1, 2, 3, 4, A, D or Q: ')
   const line=await iterator.next()
   if(line.done)break
   const choice=line.value.trim().toUpperCase()
   if(choice==='Q')break
   if(choice==='A'){
    for(const folder of Object.values(folders)){
     try{if(npm(path.join(ROOT,folder),'audit')!==0)write('Audit did not pass. Review warnings and registry access.')}
     catch{write('Audit unavailable. Check npm and registry access.')}
    }
    continue
   }
   if(choice==='D'){write('Verifying versions, assets and runtime imports...');refresh();try{persist(report);write('Saved: DIYexpress-optional-diagnostics.json')}catch{write('Could not save the debug report. Check folder permissions.')}continue}
   if(!/^[1-4]$/.test(choice)){write('Invalid choice. Please choose 1, 2, 3, 4, A, D or Q.');continue}
   const selected=choice==='4'?engines:[engines[Number(choice)-1]]
   for(const engine of selected){
    if(state(engine.id)==='ready'){write(engine.label+' - already verified.');continue}
    write('Installing: '+engine.label)
    let result=false
    try{result=await install(engine.id)}catch{}
    const ok=result===true||result?.ok===true
    attempts.push({id:engine.id,ok,steps:result?.steps||[]})
    refresh()
    if(ok&&state(engine.id)==='ready')write('Installation completed and verified: '+engine.label)
    else {write('Installation failed or verification incomplete: '+engine.label+'. You can retry from this menu. The base dashboard is unchanged.');if(result?.reason==='node22-required')write('The current local vision engine requires Node 22 or 24 LTS.');try{persist(report);write('Saved: DIYexpress-optional-diagnostics.json')}catch{}}
   }
   write('Choose another tool or Q to exit. Open start DIYexpress.cmd when ready.')
  }
 }finally{rl.close()}
 return 0
}
if(require.main===module)runMenu().then(code=>{process.exitCode=code}).catch(()=>{console.error('Optional tools menu failed.');process.exitCode=1})
module.exports={runMenu,installEngine}
