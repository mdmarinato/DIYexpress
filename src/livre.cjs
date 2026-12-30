const rl=require('node:readline').createInterface({input:process.stdin,output:process.stdout})
rl.question('Qual peça ou equipamento de áudio? ',q=>{
 rl.close()
 const term=q.replace(/[^\p{L}\p{N} .-]/gu,' ').trim().slice(0,100)
 if(term)process.exitCode=require('child_process').spawnSync(process.execPath,['ali.cjs','--termo',term],{stdio:'inherit'}).status??1
})
