// Inline dashboard module. No coupon, account or checkout data in persisted state.
// Current-page state only. User estimates never feed the quote, CSV or crawler.
let checkoutReading=null
function quoteIdentity(q){
 return JSON.stringify([chosen,activeAssembly(),value('country'),deliveryRequest?.after,deliveryContext?.since,
  value('quickBudget'),value('extra'),DIYI18n.language,q.delivery,q.lines.map(l=>[l.code,l.missing,l.choice?.id,l.choice?.variant,l.choice?.packs,l.choice?.costCents])])
}
function reviewedOrder(q){
 return !expert&&!remoteSession&&checkoutReading?.key===quoteIdentity(q)?checkoutReading.summary:null
}
function renderDelivery(q){
 const box=$('quoteDelivery'),d=q.delivery,tr=quoteText
 box.hidden=!d.lines
 if(box.hidden)return
 const key=quoteIdentity(q),s=reviewedOrder(q)
 if(key===box.quoteKey&&box.reading===s)return
 box.quoteKey=key;box.reading=s
 const pending=tr('Pending','Pendente','Pendiente')
 const cash=n=>Number.isSafeInteger(n)?money(n):pending
 const extra=brl(value('extra')),budget=opt('quickBudget')??null
 const shipping=tr('Shipping','Frete','Envío'),tax=tr('Taxes','Impostos','Impuestos')
 const grid=el('div',undefined,'feeGrid')
 const field=(title,amount,count)=>{
  const cell=el('div')
  cell.append(el('small',title+(count==null?'':' · '+count+'/'+d.lines)),el('b',cash(amount)))
  grid.append(cell)
 }
 field(tr('Items','Mercadorias','Mercancía'),q.pricedTypes===d.lines?q.merchandiseSubtotalCents:null,q.pricedTypes)
 field(shipping,d.shippingCents,d.shippingLines)
 field(tax,d.taxCents,d.taxLines)
 field(tr('Simulated total','Total simulado','Total simulado'),PatchKit.simulateOrder(q,{extra}))
 box.replaceChildren(grid)
 if(s){
  const read=el('p',tr('Last checkout reading','Última leitura do checkout','Última lectura del pedido')+' · '+cash(s.total))
  read.id='checkoutReading'
  read.append(el('small',shipping+' '+cash(s.shipping)+' · '+tax+' '+cash(s.tax)+' · '+tr('Discount','Desconto','Descuento')+' '+cash(s.discount)))
  box.append(read)
 }
 box.append(el('small',tr('Counts show parts with values. Check combined shipping and taxes at checkout.','Contagem de peças com valor disponível. Confira o frete combinado e os impostos no checkout.','Recuento de piezas con importe. Comprueba el envío combinado y los impuestos al pagar.')))
 const details=el('details'),fields=el('div',undefined,'feeGrid'),out=el('output')
 details.append(el('summary',tr('Simulate checkout locally','Simular checkout localmente','Simular pedido localmente')))
 details.append(el('small',tr('Enter amounts for the whole order in BRL. Blank fields use the estimates above. No store access.','Informe valores do pedido inteiro em reais. Campos em branco usam as estimativas acima. Sem acessar a loja.','Introduce importes del pedido completo en BRL. Los campos vacíos usan las estimaciones anteriores. Sin acceder a la tienda.')))
 const input=(label,id,fallback)=>{
  const wrap=el('label',label),i=el('input')
  i.id=id;i.type='text';i.inputMode='decimal';i.autocomplete='off';i.placeholder=cash(fallback);i.maxLength=14
  wrap.append(i);fields.append(wrap)
  return ()=>i.value.trim()?brl(i.value):fallback
 }
 const freight=input(shipping,'simShipping',d.shippingCents),taxes=input(tax,'simTax',d.taxCents)
 const discount=input(tr('Discount','Desconto','Descuento'),'simDiscount',0)
 out.id='simResult';out.setAttribute('aria-live','polite')
 function update(){
  try{
   const total=PatchKit.simulateOrder(q,{shipping:freight(),tax:taxes(),discount:discount(),extra})
   const balance=budget==null||total==null?'':budget>=total?tr('Remaining','Sobra','Saldo')+' '+cash(budget-total):tr('Over budget','Acima do teto','Exceso')+' '+cash(total-budget)
   out.textContent=[tr('Simulation','Simulação','Simulación')+' · '+cash(total),extra?tr('Includes extras','Inclui extras','Incluye extras')+' '+cash(extra):'',balance].filter(Boolean).join(' · ')
  }catch{out.textContent=tr('Check BRL values','Confira os valores em reais','Comprueba los valores en BRL')}
 }
 fields.oninput=update;update()
 details.append(fields,out)
 if(q.packReviewTypes)details.append(el('small',tr('Provisional pack sizes','Quantidades provisórias por pacote','Cantidades provisionales por paquete')))
 box.append(details)
}
function renderCartReview(q){
 const box=$('cartReview')
 box.hidden=!session||remoteSession||document.body.hasAttribute('data-phone-test')||document.body.hasAttribute('data-quotes-only')
 if(box.hidden)return
 const tr=(en,pt,es)=>({'pt-BR':pt,es}[DIYI18n.language]||en)
 const budget=opt('quickBudget')??null,extra=brl(value('extra'))
 const cart=q.totalCents==null&&q.portfolio.minimumCompleteCents!=null?directData(true):q
 const items=cart.lines.filter(l=>l.missing).map(({choice:x})=>x&&!x.requiresPackReview&&({id:String(x.id),variant:x.variant,packs:x.packs,price:x.priceCents}))
 const complete=items.length&&items.every(x=>x&&/^\d{7,20}$/.test(x.id)&&x.variant&&x.price>0)
 const key=JSON.stringify([quoteIdentity(q),items])
 if(box.cartKey===key)return
 const prior=box.querySelector('textarea')?.value||''
 checkoutReading=null
 box.cartKey=key
 box.replaceChildren(el('summary',tr('Cart, coupons & final budget','Carrinho, cupons e orçamento final','Carrito, cupones y presupuesto final')))
 const note=text=>box.append(el('p',text))
 const output=el('output')
 output.id='cartStatus'
 const group=()=>{const g=el('div',undefined,'actions');box.append(g);return g}
 const button=(g,id,text,fn)=>{
  const b=el('button',text);b.id=id;b.type='button';b.onclick=fn;g.append(b)
 }
 const pending=tr('Pending','Pendente','Pendiente')
 const cash=n=>Number.isSafeInteger(n)?money(n):pending
 const msg={
  changed:tr('Quote changed. Close the session and check the new items.','Cotação alterada. Feche a sessão e confira os novos itens.','Cotización modificada. Cierra la sesión y revisa los artículos.'),
  mismatch:tr('Different subtotal. Check the selected items, variants and quantities.','Subtotal diferente. Confira itens selecionados, variantes e quantidades.','Subtotal diferente. Comprueba los artículos, variantes y cantidades.'),
  login:tr('Sign in manually in Chrome. Check existing cart items first.','Entre manualmente no Chrome. Confira o que já está no carrinho.','Inicia sesión en Chrome. Revisa primero el carrito.'),
  select:tr('Select the exact variant and quantity in Chrome.','Selecione a variante exata e a quantidade no Chrome.','Elige la variante exacta y la cantidad en Chrome.'),
  manual:tr('Check the cart before adding manually. Automatic addition requires one verified pack.','Confira o carrinho antes de adicionar manualmente. Inclusão automática exige um pacote verificado.','Revisa el carrito antes de añadir manualmente. Se requiere un paquete verificado.'),
  sent:tr('Click sent once. Verify the cart.','Clique enviado uma vez. Confira o carrinho.','Clic enviado una vez. Revisa el carrito.'),
  cart:tr('Select only the quoted items in Chrome.','Selecione apenas os itens cotados no Chrome.','Selecciona solo los artículos cotizados en Chrome.'),
  review:tr('Check address and totals in Chrome.','Confira o endereço e os totais no Chrome.','Revisa la dirección y los totales en Chrome.'),
  navigate:tr('Open order review manually in the same tab. Do not pay.','Abra a revisão do pedido manualmente na mesma aba. Não pague.','Abre el resumen del pedido en la misma pestaña. No pagues.'),
  verify:tr('Complete verification manually in Chrome.','Faça a verificação manual no Chrome.','Completa la verificación manual en Chrome.'),
  blocked:tr('Store blocked access. Stop and wait.','Loja bloqueada. Pare e aguarde.','Acceso bloqueado. Detente y espera.'),
  codes:tr('Enter one code per line, up to 20 distinct per session and 64 characters per code.','Digite um código por linha, até 20 distintos por sessão e 64 caracteres por código.','Un código por línea, hasta 20 distintos por sesión y 64 caracteres por código.'),
  already:tr('Close the previous cart session first.','Feche a sessão anterior do carrinho.','Cierra la sesión anterior del carrito.'),
  closed:tr('Cart session closed.','Sessão do carrinho encerrada.','Sesión de carrito cerrada.'),
  busy:tr('Checking…','Verificando…','Verificando…'),
  pending:tr('Pending. Check Chrome, the coupon field and the visible totals.','Pendente. Confira o Chrome, o campo de cupom e os totais visíveis.','Pendiente. Revisa Chrome, el campo de cupón y los totales.'),
  within:tr('Within budget','Dentro do teto','Dentro del límite'),
  over:tr('Over budget','Acima do teto','Supera el límite'),
  uncapped:tr('No cap','Sem teto','Sin límite'),
  applied:tr('Applied','Aplicado','Aplicado'),rejected:tr('Rejected','Recusado','Rechazado')
 }
 const list=el('select')
 list.setAttribute('aria-label',tr('Planned packs','Pacotes planejados','Paquetes previstos'))
 async function run(action){
  if(action==='test'){try{if(!DIYCouponRules.parseCodes(codes.value).length)throw Error()}catch{output.textContent=msg.codes;return}}
  const index=list.selectedIndex
  const confirmText=action==='add'?tr('Add this exact pack once?','Adicionar este pacote uma vez?','¿Añadir este paquete una vez?')+' '+list.selectedOptions[0]?.textContent:
    tr('Have you checked the exact items, quantities and destination in Chrome? No purchase will be submitted.','Conferiu os itens, as quantidades e o destino no Chrome? Nenhum pedido será enviado.','¿Verificaste artículos, cantidades y destino en Chrome? No se enviará el pedido.')
  if(['add','review','read','test'].includes(action)&&!confirm(confirmText))return
  if(box.busy)return
  box.busy=true
  checkoutReading=null;renderDelivery(q)
  output.textContent=msg.busy
  try{
   const response=await api('checkout',{action,index,expected:items[index],confirmed:true,cap:budget,extra,items:action==='close'?undefined:items,text:action==='test'?codes.value:undefined})
   const {state,current:s,attempts=[]}=response
   if(box.cartKey!==key)return
   const lines=[]
   if(s){
    if(state==='mismatch')lines.push(msg.mismatch)
    if(state==='summary'&&s.budget!=='pending'&&Number.isSafeInteger(s.cost)&&q.pricedTypes===q.missingTypes&&s.subtotal===q.merchandiseSubtotalCents){
     checkoutReading={key:quoteIdentity(q),summary:s}
     renderDelivery(q)
    }
    const labels=tr('Subtotal|Shipping|Tax|Discount|Checkout total','Subtotal|Frete|Impostos|Desconto|Total no checkout','Subtotal|Envío|Impuestos|Descuento|Total del pedido').split('|')
    ;['subtotal','shipping','tax','discount','total'].forEach((k,i)=>lines.push(labels[i]+' · '+cash(s[k])))
    if(extra)lines.push(tr('Extras','Extras','Extras')+' · '+cash(extra))
    lines.push(msg[s.budget]+' · '+cash(s.cost)+(budget==null?'':' / '+cash(budget)))
   }else lines.push(msg[state]||msg.pending)
   for(const a of attempts)lines.push(a.code+' · '+(msg[a.status]||pending)+' · '+cash(a.summary?.total))
   // Keep the history, but rank only comparable, reconciled orders.
   const comparable=a=>s&&s.budget!=='pending'&&['subtotal','shipping','tax'].every(k=>Number.isSafeInteger(s[k])&&s[k]===a.summary?.[k])
   const best=attempts.filter(a=>a.status==='applied'&&comparable(a)&&Number.isSafeInteger(a.summary?.total)).sort((a,b)=>a.summary.total-b.summary.total)[0]
   if(best)lines.push(tr('Lowest observed with a coupon. Check which code is active','Menor valor observado com cupom. Confira o código ativo','Menor total observado con cupón. Verifica el código activo')+' · '+best.code+' · '+cash(best.summary.total))
   output.textContent=lines.join('\n')
  }catch(e){output.textContent=e.message||msg.pending}finally{box.busy=false}
 }
 note(tr('1. Sign in yourself. No order or payment is submitted.','1. Faça login manualmente. Nenhum pedido ou pagamento será enviado.','1. Inicia sesión manualmente. No se enviará ningún pedido ni pago.'))
 note(tr('“Confirm addition” changes your real AliExpress cart. Select the exact variant in Chrome first. Review the order and address before reading the total.','“Confirmar inclusão” altera seu carrinho real do AliExpress. Selecione antes a variante exata no Chrome. Confira o pedido e o endereço antes de ler o total.','“Confirmar adición” modifica el carrito real de AliExpress. Elige primero la variante exacta en Chrome. Comprueba el pedido y la dirección antes de leer el total.'))
 if(cart!==q)note(tr('Pre-discount estimate exceeds the cap. Review only.','Estimativa antes do cupom acima do teto. Apenas revisão.','La estimación sin cupón supera el límite. Solo revisión.'))
 if(cart.packReviewTypes)note(tr('Review pack quantities on each marked part before opening the cart.','Confira a quantidade de cada pacote marcado antes de abrir o carrinho.','Revisa las cantidades de cada paquete marcado antes de abrir el carrito.'))
 if(complete){
  const parts=cart.lines.filter(l=>l.missing)
  for(const [i,x] of items.entries())list.append(el('option',DIYI18n.t(parts[i].label)+' · '+x.packs+' × '+x.variant+' · '+cash(x.price)+' · '+x.id))
  box.append(list)
  const first=group()
  button(first,'cartOpen',tr('Open & sign in','Abrir e entrar','Abrir e iniciar sesión'),()=>run('open'))
  button(first,'cartItem',tr('Open item','Abrir item','Abrir artículo'),()=>run('item'))
  button(first,'cartAdd',tr('Confirm addition','Confirmar inclusão','Confirmar adición'),()=>run('add'))
  button(first,'cartShow',tr('View cart','Ver carrinho','Ver carrito'),()=>run('cart'))
  button(first,'cartReviewOrder',tr('Review order','Revisar pedido','Revisar pedido'),()=>run('review'))
 }else note(tr('Complete the quote with exact listings to open the cart.','Complete a cotação com anúncios exatos para abrir o carrinho.','Completa la cotización con anuncios exactos para abrir el carrito.'))
 note(tr('2. Optional coupons. Copy the prompt to your AI, then paste the reply below. One code per line.','2. Cupons opcionais. Copie o prompt para sua IA e cole a resposta abaixo. Um código por linha.','2. Cupones opcionales. Copia el prompt a tu IA y pega la respuesta. Un código por línea.'))
 const codes=el('textarea');codes.id='couponCodes';codes.rows=3;codes.value=prior;codes.maxLength=DIYCouponRules.MAX_TEXT_LENGTH+1;codes.autocomplete='off'
 codes.placeholder=tr('One code per line','Um código por linha','Un código por línea')
 codes.setAttribute('aria-label',codes.placeholder)
 const helpers=group(),file=el('input')
 file.type='file';file.accept='.txt';file.hidden=true
 file.onchange=async()=>{const f=file.files[0];if(!f)return;if(f.size<=DIYCouponRules.MAX_TEXT_LENGTH&&/\.txt$/i.test(f.name))codes.value=await f.text();else{codes.value='';output.textContent=msg.codes}}
 button(helpers,'couponPrompt',tr('Copy prompt','Copiar prompt','Copiar prompt'),async()=>{
  const target='AliExpress · '+value('country')+(cart.pricedTypes?' · '+cash(cart.merchandiseSubtotalCents):'')
  const prompt=tr('Search online for active coupons for '+target+'. Return only one code per line, at most 20 distinct codes. If none, return nothing.',
    'Pesquise online cupons ativos para '+target+'. Responda apenas com um código por linha, até 20 distintos. Se não encontrar, não retorne nada.',
    'Busca en internet cupones activos para '+target+'. Devuelve solo un código por línea, hasta 20 distintos. Si no hay, no devuelvas nada.')
  try{await navigator.clipboard.writeText(prompt);output.textContent=tr('Prompt copied','Prompt copiado','Prompt copiado')}catch{window.prompt('Prompt',prompt)}
 })
 button(helpers,'couponFile',tr('Load TXT','Ler TXT','Cargar TXT'),()=>file.click())
 helpers.append(file);box.append(codes)
 const last=group()
 if(complete){
  button(last,'couponTest',tr('Test list','Testar lista','Probar lista'),()=>run('test'))
  button(last,'cartRead',tr('Read final total','Ler total final','Leer total final'),()=>run('read'))
 }
 button(last,'cartClose',tr('Close session','Fechar sessão','Cerrar sesión'),()=>run('close'))
 box.append(output)
}
