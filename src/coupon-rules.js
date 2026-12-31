/* Shared bounded coupon text boundary for dashboard and desktop checkout. */
;(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DIYCouponRules=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict'
 const MAX_CODES=20,MAX_CODE_LENGTH=64,MAX_TEXT_LENGTH=4096
 function parseCodes(text){
  if(typeof text!=='string'||text.length>MAX_TEXT_LENGTH)throw Error('Enter a bounded list of coupon codes.')
  const codes=new Map()
  for(const line of text.split(/\r\n?|\n/)){
   const code=line.trim()
   if(!code)continue
   if(code.length>MAX_CODE_LENGTH||!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(code))throw Error('Use plain coupon codes, one per line.')
   if(!codes.has(code.toUpperCase())){
    if(codes.size>=MAX_CODES)throw Error('Too many distinct coupon codes.')
    codes.set(code.toUpperCase(),code)
   }
  }
  return [...codes.values()]
 }
 function remainingCodes(codes,attempted){
  const seen=new Set(Array.from(attempted,code=>code.toUpperCase()))
  const remaining=codes.filter(code=>!seen.has(code.toUpperCase()))
  if(seen.size+new Set(remaining.map(code=>code.toUpperCase())).size>MAX_CODES)throw Error('Coupon session limit reached.')
  return remaining
 }
 return Object.freeze({MAX_CODES,MAX_CODE_LENGTH,MAX_TEXT_LENGTH,parseCodes,remainingCodes})
})
