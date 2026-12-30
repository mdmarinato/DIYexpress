/* Single safe AliExpress search route used by the crawler and panel. */
;(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DIYSearchURL=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict'
 const root='https://pt.aliexpress.com'
 function slug(term){
  // Decimal technical values must remain intact; a slash encoded as %2F inside a route may be rejected by the store.
  const raw=String(term??'').normalize('NFKC').replace(/[µμ]/g,'u').replace(/[Ωω]/g,'ohm').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  const normalized=raw.replace(/\b(\d+)\s*[/⁄]\s*(\d+)\s*([wW])\b/g,(all,a,b,w)=>{
   const x=Number(a),y=Number(b),result=x/y
   return Number.isFinite(result)&&y>0?String(Math.round(result*1e6)/1e6)+w:all
  }).replace(/(?<!\d)\.|\.(?!\d)/g,' ').replace(/%/g,' percent ')
  return normalized.replace(/[^\p{L}\p{N}.]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,160).replace(/-+$/g,'')
 }
 function searchUrl(term){
  const path=slug(term)
  if(!path)throw Error('Digite uma busca válida.')
  return root+'/w/wholesale-'+encodeURIComponent(path)+'.html'
 }
 return Object.freeze({slug,searchUrl})
})
