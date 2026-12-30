const fs=require('fs'),path=require('path'),{ZipFile}=require('yazl'),{pipeline}=require('stream/promises')
class Registro{
 constructor(){
 this.dir=path.resolve('Resultado-'+Date.now())
 fs.mkdirSync(this.dir+'/prints',{recursive:true})
 this.stage='inicio'
 this.count=0
 this.txt('Indice.txt','Data UTC | cenário | etapa | arquivo | página')
 }
 txt(name,t){fs.appendFileSync(path.join(this.dir,name),t+'\r\n')}
 async shot(p,event){
 const stamp=new Date().toISOString()+' | '+this.stage+' | '+event+' | '
 try{
 const u=new URL(p.url())
 if(u.protocol!=='https:'||! /^(www\.|pt\.)?aliexpress\.com$/.test(u.hostname)||!/^\/(?:item\/\d+\.html|w\/[^/]+\.html|p\/shoppingcart\/index\.html)?$/.test(u.pathname)||await p.locator('input[type=password]:visible,iframe[src*="login" i]:visible,[class*="login-modal"]:visible,[class*="captcha"]:visible').count()){
 this.txt('Indice.txt',stamp+'omitida por privacidade');return
 }
 const url=u.origin+u.pathname
 const name='prints/'+String(++this.count).padStart(4,'0')+'-'+this.stage+'-'+event+'.jpg'
 const opts={type:'jpeg',quality:72,scale:'css',animations:'disabled',timeout:11000,mask:[p.locator('input:not([type=number]):visible,textarea:visible,[class*="address" i]:visible,[class*="account" i]:visible,[class*="user-info" i]:visible,[class*="profile" i]:visible,[class*="member-name" i]:visible,[class*="avatar" i]:visible')]}
 let buf,mode='inteira'
 try{buf=await p.screenshot({...opts,fullPage:true})}catch{mode='visível';buf=await p.screenshot(opts)}
 if(p.url()!==u.href){this.txt('Indice.txt',stamp+'navegação durante captura');return}
 fs.writeFileSync(path.join(this.dir,name),buf)
 this.txt('Indice.txt',stamp+name+' | '+url+' | '+mode)
 if(u.pathname.startsWith('/w/')){
 const cards=await p.locator('a[href*="/item/"]:visible').evaluateAll(as=>as.map(a=>[a.href.match(/\/item\/(\d+)\.html/)?.[1],a.innerText.replace(/\s+/g,' ').slice(0,450)]))
 for(const [id,t] of cards)if(id)this.txt('Anuncios.txt',name+' | https://pt.aliexpress.com/item/'+id+'.html | '+t)
 }
 }catch(e){this.txt('Indice.txt',stamp+'falha '+e.name)}
 }
 async zip(){
 const z=new ZipFile(),dest=this.dir+'.zip'
 const done=pipeline(z.outputStream,fs.createWriteStream(dest))
 for(const f of fs.readdirSync(this.dir,{recursive:true}))if(fs.lstatSync(path.join(this.dir,f)).isFile())z.addFile(path.join(this.dir,f),f.replaceAll('\\','/'),{compress:!f.endsWith('.jpg')})
 z.end();await done;console.log('ZIP salvo em '+dest)
 }
}
module.exports=Registro
