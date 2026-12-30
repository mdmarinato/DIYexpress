const rl=require('node:readline').createInterface({input:process.stdin,output:process.stdout})
rl.question('Which audio part or equipment? ',q=>{
 rl.close()
 const term=q.replace(/[^\p{L}\p{N} .-]/gu,' ').trim().slice(0,100)
 if(term)process.exitCode=require('child_process').spawnSync(process.execPath,['crawler.cjs','--term',term],{stdio:'inherit'}).status??1
})
