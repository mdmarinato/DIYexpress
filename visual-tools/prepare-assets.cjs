'use strict'
// Copy only pinned npm language files to a local-only directory. No network.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const manifest=require('./assets-manifest.json')
const root=__dirname
function verify(file,asset){
 const stat=fs.lstatSync(file)
 if(!stat.isFile()||stat.size!==asset.bytes)throw Error('Optional asset size/type mismatch.')
 const sha=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
 if(sha!==asset.sha256)throw Error('Optional asset checksum mismatch.')
}
function prepare(){
 for(const a of manifest.assets)verify(path.join(root,a.source),a)
 fs.mkdirSync(path.join(root,'assets'),{recursive:true})
 for(const a of manifest.assets)if(a.target){
  const src=path.join(root,a.source),dest=path.join(root,a.target)
  fs.copyFileSync(src,dest);verify(dest,a)
 }
 return {prepared:true,assets:manifest.assets.length}
}
module.exports={prepare,verify}
if(require.main===module){try{console.log(JSON.stringify(prepare()))}catch(e){console.error('Visual assets unavailable. Install the optional package with npm ci first.');process.exitCode=1}}
