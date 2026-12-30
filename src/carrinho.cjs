'use strict'
const fs = require('node:fs')
const {createInterface} = require('node:readline/promises')
const {MAX_CENTS,parseBRL}=require('./optimizer.js')
const money = c => 'R$ ' + (c/100).toFixed(2).replace('.',',')
const cart = 'https://www.aliexpress.com/p/shoppingcart/index.html'
function validate({items,cap}) {
  if (!Number.isSafeInteger(cap) || cap<0 || cap>MAX_CENTS) throw Error('Teto inválido. Informe o orçamento em centavos dentro do limite técnico.')
  if (!Array.isArray(items) || !items.length || items.length>120) throw Error('Selecione entre 1 e 120 lotes pagos.')
  let sum=0
  for(const x of items){
    if(!x || typeof x.id!=='string' || !/^\d{7,20}$/.test(x.id) || typeof x.name!=='string' ||
        !x.name.trim() || /[\p{Cc}\p{Cf}]/u.test(x.name) || !Number.isSafeInteger(x.c) || x.c<1 || x.c>MAX_CENTS)
      throw Error('Lote inválido. Confira ID, nome da variante e preço de cada pacote no painel.')
    const packs=x.packs??1
    if(!Number.isSafeInteger(packs)||packs<1||packs>1000)throw Error('Quantidade de pacotes inválida.')
    if(x.c>Math.floor((cap-sum)/packs))throw Error('Subtotal acima do teto. Refaça a seleção no painel.')
    sum+=x.c*packs
  }
  if(sum>cap)throw Error('Subtotal acima do teto. Refaça a seleção no painel.')
  return {items,cap,sum}
}
function cents(v){
  try{return parseBRL(v)}catch{return 0}
}
function matches(url,id){
  const u=new URL(url)
  return u.protocol==='https:' && ['pt.aliexpress.com','www.aliexpress.com','aliexpress.com'].includes(u.host)
      && u.pathname==='/item/'+id+'.html'
}
async function add(page,x){
  if(!matches(page.url(),x.id))throw Error('Confira o anúncio e resolva o login ou a verificação.')
  if((x.packs??1)!==1)throw Error('Confirme pacotes repetidos manualmente; não serão adicionados automaticamente.')
  const button=page.getByRole('button',{name:/^\s*(?:adicionar (?:ao|no) carrinho|add to cart)\s*$/i})
  if(await button.count()!==1 || !await button.isVisible())throw Error('Não encontrei um botão único de adicionar ao carrinho.')
  const prices=await page.locator('[class*="price--current"]:visible,[class*="price-default--current"]:visible,[data-pl="product-price"] [class*="current"]:visible').allInnerTexts()
  const values=[...new Set(prices.map(s=>/^\s*R\$/i.test(s)?cents(s):0))]
  if(values.length!==1 || values[0]!==x.c)throw Error('Preço diferente do plano ou ilegível.')
  if(!matches(page.url(),x.id))throw Error('Anúncio mudou.')
  await button.click({timeout:3500})
}
async function main(){
  const file=process.argv[2]||'plano.json'
  if(!fs.existsSync(file))throw Error('Exporte plano.json no painel e arraste o JSON sobre INICIAR.cmd.')
  const {items,cap,sum}=validate(JSON.parse(fs.readFileSync(file,'utf8')))
  console.log('Lotes pagos • '+items.length+' | Subtotal • '+money(sum)+' | Teto entregue • '+money(cap))
  console.log('Apenas inclusão assistida. Sem compra, pagamento ou remoção. Use S para sair.')
  await require('./abrir.cjs')()
  const browser=await require('playwright-core').chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:12000})
  const rl=createInterface({input:process.stdin,output:process.stdout})
  const ask=async msg=>{
    const a=(await rl.question(msg+' ')).trim().toUpperCase()
    if(a==='S')throw Error('Sessão encerrada. O carrinho foi preservado.')
    return a
  }
  try {
    const ctx=browser.contexts()[0]
    const open=async url=>{
      const p=await ctx.newPage()
      p.setDefaultTimeout(4000)
      await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000}).catch(()=>console.log('Carregamento incompleto. Verifique a página no Chrome.'))
      await p.bringToFront()
      return p
    }
    const basket=await open(cart)
    console.log('Confira a conta, seu CEP e itens existentes. Ao retomar, pule lotes já incluídos.')
    if(await ask('Digite OK para revisar a lista.')!=='OK')return
    const result=[]
    for(const [i,x] of items.entries()){
      console.log('\n'+(i+1)+'/'+items.length+' • '+x.name+' • '+x.id+' • '+money(x.c))
      const p=await open('https://pt.aliexpress.com/item/'+x.id+'.html')
      console.log('Escolha exatamente a variante planejada no Chrome. Confira vendedor, conteúdo, quantidade planejada ('+(x.packs??1)+' pacote(s)) e preço. Aguarde a atualização.')
      const a=await ask('ADICIONAR autoriza um clique. EXISTE se já está no carrinho. Enter pula.')
      let status=a==='EXISTE'?'já presente segundo usuário':'pendente'
      if(a==='ADICIONAR'){
        try{
          await add(p,x)
          console.log('Clique enviado. Confirme se a loja aceitou.')
        }catch(e){
          console.log(e.message.split('\n')[0])
          console.log('Confira o carrinho antes de tentar manualmente. Não duplique o item. Se o preço mudou, revise a proposta.')
        }
        if(await ask('Digite OK se conferiu a inclusão no Chrome. Enter mantém pendente.')==='OK')status='inclusão informada'
      }
      result.push({...x,status})
    }
    const review=basket.isClosed()?await open(cart):basket
    if(review===basket)await review.goto(cart,{waitUntil:'domcontentloaded',timeout:30000}).catch(()=>console.log('Atualize o carrinho manualmente.'))
    await review.bringToFront()
    for(const x of result)console.log(x.status+' • '+x.name+' • '+money(x.c))
    console.log('Confira todos os lotes, variantes e quantidades. Selecione só os itens da proposta. Confira frete, tributos, cupons e seu CEP.')
    let total=null
    if(await ask('Digite COMPLETO se a seleção corresponde ao plano e o total entregue está visível. Enter se incerto.')==='COMPLETO'){
      do {try{total=parseBRL(await ask('Total final em reais (ex. 123,45) ou S para sair'))}catch(e){if(e.message.startsWith('Sessão encerrada'))throw e;total=null}}while(total===null)
    }
    const status=total===null?'Total pendente.':total>cap?'Acima do teto em '+money(total-cap)+'. Revise antes de comprar.':'Dentro do teto informado. Margem de '+money(cap-total)+'.'
    console.log(status+' Conferência manual. Nenhum pedido realizado.')
    const log='Revisao-'+Date.now()+'.json'
    fs.writeFileSync(log, JSON.stringify({itens:result,unidade:'centavos BRL',subtotal:sum,teto:cap,totalInformado:total,status},null,2))
    console.log('Registro local • '+log)
  }finally{rl.close();await browser.close()}
}
module.exports={validate,cents,matches,add}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
