/*
 * Country format subset adapted from validator.js (MIT), Chris O'Hara and
 * contributors, revision 9ff342479591ca5a43cb30000195bcf55c1bbed9:
 * https://github.com/validatorjs/validator.js/blob/9ff342479591ca5a43cb30000195bcf55c1bbed9/src/lib/isPostalCode.js
 * Original copyright and permission notice: docs/licenses/validator.js.txt.
 * Local adaptations: limited supported subset, optional separator
 * canonicalization, bounded generic fallback, shared browser/Node API.
 * Syntax validation only; this does not establish address existence.
 */
;(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DIYPostalFormat=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict'
 const fourDigit=/^\d{4}$/,fiveDigit=/^\d{5}$/
 const patterns=Object.freeze({
  AT:fourDigit,AU:fourDigit,BE:fourDigit,BR:/^\d{5}-?\d{3}$/,
  CA:/^[ABCEGHJKLMNPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][\s\-]?\d[ABCEGHJ-NPRSTV-Z]\d$/i,
  CH:fourDigit,DE:fiveDigit,DK:fourDigit,FI:fiveDigit,
  JP:/^\d{3}\-\d{4}$/,MX:fiveDigit,NZ:fourDigit,PL:/^\d{2}\-\d{3}$/,
  US:/^\d{5}(-\d{4})?$/,
 })
 const hasFormat=country=>Object.hasOwn(patterns,country)
 function normalize(country,value){
  if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9 -]{0,10}[A-Za-z0-9]$/.test(value.trim()))throw Error('Invalid postal code.')
  let text=value.trim().toUpperCase()
  if(country==='US'&&/^\d{5} \d{4}$/.test(text))text=text.replace(' ','-')
  if(country==='JP'&&/^\d{7}$/.test(text))text=text.slice(0,3)+'-'+text.slice(3)
  if(country==='PL'&&/^\d{5}$/.test(text))text=text.slice(0,2)+'-'+text.slice(2)
  if(hasFormat(country)&&!patterns[country].test(text))throw Error('Invalid postal code for the selected country.')
  if(country==='BR')return text.replace('-','')
  if(country==='CA'){const compact=text.replace(/[ -]/g,'');return compact.slice(0,3)+' '+compact.slice(3)}
  return text
 }
 return Object.freeze({hasFormat,normalize})
})
