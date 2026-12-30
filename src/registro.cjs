'use strict'
// Compatibility helper for CLI extensions. Reports contain only controlled counters;
// raw page captures or text can contain personal/account information and are never saved.
const fs=require('node:fs'),path=require('node:path'),{ZipFile}=require('yazl'),{pipeline}=require('node:stream/promises')
class Registro{
 constructor(){
  this.dir=path.resolve('Resultado-'+Date.now())
  fs.mkdirSync(this.dir,{recursive:true,mode:0o700})
  this.stage='inicio'
  this.count=0
  this.txt('Indice.txt','Registro sem capturas de páginas, URLs, credenciais ou dados da conta.')
 }
 txt(name,t){
  if(!['Indice.txt','Relatorio.txt'].includes(name))throw Error('Arquivo de relatório inválido.')
  const value=String(t)
  // Disallow arbitrary page text: only controlled event names, counts and timestamps.
  if(!/^Registro sem capturas de páginas, URLs, credenciais ou dados da conta\.$/.test(value)&&!/^\d{1,5} (?:buscas acumuladas|produtos lidos|falhas|eventos)$/.test(value))return false
  fs.appendFileSync(path.join(this.dir,name),value+'\r\n')
  return true
 }
 async shot(){this.count++;return false}
 async zip(){
  this.txt('Relatorio.txt',this.count+' eventos')
  const z=new ZipFile(),dest=this.dir+'.zip'
  const done=pipeline(z.outputStream,fs.createWriteStream(dest,{mode:0o600}))
  for(const name of ['Indice.txt','Relatorio.txt']){const file=path.join(this.dir,name);if(fs.existsSync(file))z.addFile(file,name)}
  z.end();await done
  return dest
 }
}
module.exports=Registro
