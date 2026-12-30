'use strict'
const readline=require('node:readline')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {collectDiagnostics,writeDiagnostics}=require('./optional-diagnostics.cjs')
const root=path.resolve(__dirname,'..')
const engines=[
 {id:'ocr',label:'OCR and barcode decoding (recommended first)',commands:[['npm','ci','--prefix','visual-tools','--ignore-scripts'],['node','visual-tools/prepare-assets.cjs']]},
 {id:'vision',label:'Local vision model (experimental, larger download and disk use)',commands:[['npm','ci','--prefix','vision-tools','--ignore-scripts'],['node','vision-tools/setup-model.cjs','--download-model'],['node','vision-tools/setup-model.cjs','--verify']]},
 {id:'mcp',label:'Official MCP SDK adapter',commands:[['npm','ci','--prefix','mcp-sdk','--omit=dev','--ignore-scripts']]}
]
function installEngine(id){
 const engine=engines.find(e=>e.id===id)
 if(!engine)return {ok:false,steps:[]}
 const steps=[]
 if(id==='vision'&&Number(process.versions.node.split('.')[0])<22)return {ok:false,steps,reason:'node22-required'}
 for(const [program,...args] of engine.commands){
  // Windows npm is a .cmd shim; all arguments below are fixed project commands,
  // never interpolated from menu input. Use an explicit working directory.
  const windowsNpm=program==='npm'&&process.platform==='win32'
  const exe=program==='node'?process.execPath:windowsNpm?(process.env.ComSpec||'cmd.exe'):'npm'
  const argv=windowsNpm?['/d','/s','/c','npm.cmd '+args.join(' ')]:args
  const result=spawnSync(exe,argv,{cwd:root,stdio:['ignore','inherit','inherit'],windowsHide:false})
  steps.push({step:steps.length+1,code:result.status})
  if(result.error||result.status!==0)return {ok:false,steps}
 }
 return {ok:true,steps}
}
async function runMenu({input=process.stdin,output=process.stdout,install=installEngine,getDiagnostics=collectDiagnostics,persist=writeDiagnostics}={}){
 const rl=readline.createInterface({input,output,terminal:!!(input.isTTY&&output.isTTY)})
 const iterator=rl[Symbol.asyncIterator]()
 const attempts=[]
 let report
 const refresh=()=>{report=getDiagnostics({attempts})}
 const state=id=>report?.engines.find(e=>e.id===id)?.status||'missing'
 const badges={ready:'[OK]',missing:'[MISSING]',incomplete:'[INCOMPLETE]',update:'[UPDATE]',unsupported:'[NODE UPDATE]'}
 const write=s=>output.write(s+'\n')
 write('==================================================')
 write(' DIYexpress | Optional local tools')
 write('==================================================')
 write('No paid API account required. The base dashboard works without these tools.')
 write('First-time setup downloads pinned dependencies and verified assets.')
 write('Checking installed tools...')
 refresh()
 try{
  for(;;){
   write('')
   for(const [i,e] of engines.entries())write((i+1)+'. '+e.label+' '+(badges[state(e.id)]||'[UNKNOWN]'))
   write('4. Install all remaining optional engines')
   write('D. Verify installed tools / export debug report')
   write('Q. Quit')
   if(input.isTTY&&!rl.closed){rl.setPrompt('Choose 1, 2, 3, 4, D or Q: ');rl.prompt()}
   else output.write('Choose 1, 2, 3, 4, D or Q: ')
   const line=await iterator.next()
   if(line.done)break
   const choice=line.value.trim().toUpperCase()
   if(choice==='Q')break
   if(choice==='D'){write('Verifying versions, assets and runtime imports...');refresh();try{persist(report);write('Saved: DIYexpress-optional-diagnostics.json')}catch{write('Could not save the debug report. Check folder permissions.')}continue}
   if(!/^[1-4]$/.test(choice)){write('Invalid choice. Please choose 1, 2, 3, 4, D or Q.');continue}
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
