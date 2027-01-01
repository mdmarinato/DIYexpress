// Inline dashboard module. No coupon, account or checkout data in persisted state.
// Current-page state only. User estimates never feed the quote, CSV or crawler.
let checkoutReading=null
function quoteIdentity(q){
 return JSON.stringify([chosen,activeAssembly(),value('country'),deliveryRequest?.after,deliveryRequest?.runId,deliveryContext?.since,
  value('quickBudget'),value('extra'),DIYI18n.language,q.delivery,q.lines.map(l=>[l.code,l.missing,l.choice?.id,l.choice?.variant,l.choice?.packs,l.choice?.costCents])])
}
function reviewedOrder(q){
 return session&&!expert&&!remoteSession&&checkoutReading?.key===quoteIdentity(q)?checkoutReading.summary:null
}
function renderDelivery(q){
 const box=$('quoteDelivery'),d=q.delivery,tr=quoteText
 box.hidden=!d.lines
 if(box.hidden)return
 const key=quoteIdentity(q),s=reviewedOrder(q)
 if(key===box.quoteKey&&box.reading===s)return
 // Keep local scenarios while the shopper checks the same basket.
 const sameQuote=key===box.quoteKey
 const draft=sameQuote?new Map([...box.querySelectorAll('input')].map(input=>[input.id,input.value])):null
 const keepOpen=sameQuote&&box.querySelector('details')?.open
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
  if(Number.isSafeInteger(d.shippingCents)&&Number.isSafeInteger(s.shipping)){
   const delta=s.shipping-d.shippingCents
   const comparison=el('small',tr('Shipping vs. quotes','Frete em relação à cotação','Envío frente a la cotización')+
    ' · '+(delta<0?'−':delta>0?'+':'')+cash(Math.abs(delta)))
   comparison.id='cartShippingDelta'
   read.append(comparison)
  }
  if(Number.isSafeInteger(s.remaining))read.append(el('small',(s.remaining<0?tr('Over budget','Acima do teto','Exceso'):tr('Remaining','Sobra','Saldo'))+' · '+cash(Math.abs(s.remaining))))
  box.append(read)
 }
 box.append(el('small',tr('Counts show parts with values. Check combined shipping and taxes at checkout.','Contagem de peças com valor disponível. Confira o frete combinado e os impostos no checkout.','Recuento de piezas con importe. Comprueba el envío combinado y los impuestos al pagar.')))
 const details=el('details'),fields=el('div',undefined,'feeGrid'),out=el('output')
 details.append(el('summary',tr('Simulate checkout locally','Simular checkout localmente','Simular pedido localmente')))
 details.append(el('small',tr('Enter amounts for the whole order in BRL. Blank fields use the estimates above. No store access.','Informe valores do pedido inteiro em reais. Campos em branco usam as estimativas acima. Sem acessar a loja.','Introduce importes del pedido completo en BRL. Los campos vacíos usan las estimaciones anteriores. Sin acceder a la tienda.')))
 const input=(label,id,fallback)=>{
  const wrap=el('label',label),i=el('input')
  i.id=id;i.type='text';i.inputMode='decimal';i.autocomplete='off';i.placeholder=cash(fallback);i.maxLength=14
  if(draft?.has(id))i.value=draft.get(id)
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
 details.open=!!keepOpen;details.append(fields,out)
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
 const parts=cart.lines.filter(l=>l.missing)
 const items=parts.map(({choice:x})=>x&&!x.requiresPackReview&&({id:String(x.id),variant:x.variant,packs:x.packs,price:x.priceCents}))
 const usable=x=>x&&/^\d{7,20}$/.test(x.id)&&typeof x.variant==='string'&&x.variant.trim()&&x.variant.length<=120&&!/[\p{Cc}\p{Cf}]/u.test(x.variant)&&Number.isSafeInteger(x.packs)&&x.packs>0&&x.packs<=1000&&Number.isSafeInteger(x.price)&&x.price>0&&x.price*x.packs<=O.MAX_CENTS
 const complete=items.length&&items.length<=120&&items.every(usable)&&items.reduce((sum,x)=>sum+x.packs*x.price,0)<=O.MAX_CENTS
 const identity=quoteIdentity(q)
 const key=JSON.stringify([identity,items])
 if(box.cartKey===key)return
 const prior=box.querySelector('textarea')?.value||''
 checkoutReading=null
 box.cartKey=key;box.refreshPlan=null
 box.replaceChildren(el('summary',tr('Cart, coupons & final budget','Carrinho, cupons e orçamento final','Carrito, cupones y presupuesto final')))
 const note=text=>box.append(el('p',text))
 const output=el('output')
 output.id='cartStatus'
 output.setAttribute('aria-live','polite')
 const group=()=>{const g=el('div',undefined,'actions');box.append(g);return g}
 const button=(g,id,text,fn)=>{
  const b=el('button',text);b.id=id;b.type='button';b.onclick=fn;g.append(b);return b
 }
 const pending=tr('Pending','Pendente','Pendiente')
 const cash=n=>Number.isSafeInteger(n)?money(n):pending
 const msg={
  plan:tr('Check the exact offers and pack quantities before opening a session.','Confira as ofertas exatas e os pacotes antes de abrir a sessão.','Comprueba las ofertas y cantidades antes de iniciar la sesión.'),
  unstable:tr('The amounts changed. Wait for a stable review and read again.','Os valores mudaram. Aguarde a atualização do pedido e leia novamente.','Los importes cambiaron. Espera a que el pedido se estabilice y vuelve a leer.'),
  basket:tr('A visible checkout item differs from the plan. Check products, variants and pack counts.','Um item do checkout difere do plano. Confira produtos, variantes e pacotes.','Un artículo del pedido difiere del plan. Revisa productos, variantes y paquetes.'),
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
 const checked=new Set(),attempted=new Set()
 let selectedPage=-1,updatePlan=()=>{}
 list.setAttribute('aria-label',tr('Planned packs','Pacotes planejados','Paquetes previstos'))
 async function run(action){
  if(box.busy||box.cartKey!==key||quoteIdentity(q)!==identity)return
  if(action==='test'){try{if(!DIYCouponRules.parseCodes(codes.value).length)throw Error()}catch{output.textContent=msg.codes;return}}
  const index=list.selectedIndex
  if(action==='add'&&(cart!==q||index!==selectedPage||checked.has(index)||attempted.has(index)||items[index]?.packs!==1))return
  const confirmText=action==='add'?tr('Is this pack missing from your real cart? Add it once?','Este pacote está faltando no carrinho real? Adicionar uma vez?','¿Falta este paquete en tu carrito real? ¿Añadirlo una vez?')+' '+list.selectedOptions[0]?.textContent:
    tr('Have you checked the exact items, quantities and destination in Chrome? No purchase will be submitted.','Conferiu os itens, as quantidades e o destino no Chrome? Nenhum pedido será enviado.','¿Verificaste artículos, cantidades y destino en Chrome? No se enviará el pedido.')
  if(['add','review','read','test'].includes(action)&&!confirm(confirmText))return
  box.busy=true
  selectedPage=-1
  updatePlan()
  checkoutReading=null;renderDelivery(q)
  output.textContent=msg.busy
  try{
   const response=await api('checkout',{action,index,expected:items[index],confirmed:true,cap:budget,extra,items:action==='close'?undefined:items,text:action==='test'?codes.value:undefined})
   const {state,current:s,attempts=[]}=response
   if(box.cartKey!==key||quoteIdentity(q)!==identity||remoteSession)return
   if(state==='select')selectedPage=index
   if(['login','closed','changed','basket','mismatch'].includes(state))checked.clear()
   if(['login','closed'].includes(state))attempted.clear()
   if(action==='add'&&(response.dispatched===true||state==='sent'))attempted.add(index)
   const lines=[]
   if(s){
    if(state==='mismatch')lines.push(msg.mismatch)
    if(state==='summary'&&s.budget!=='pending'&&Number.isSafeInteger(s.cost)&&q.pricedTypes===q.missingTypes&&s.subtotal===q.merchandiseSubtotalCents){
     checkoutReading={key:identity,summary:s}
     renderDelivery(q)
    }
    const rowKeys=['subtotal','shipping','tax','discount','total']
    const labels=tr('Subtotal|Shipping|Tax|Discount|Checkout total','Subtotal|Frete|Impostos|Desconto|Total no checkout','Subtotal|Envío|Impuestos|Descuento|Total del pedido').split('|')
    rowKeys.forEach((k,i)=>lines.push(labels[i]+' · '+cash(s[k])))
    if(s.budget==='pending'&&state==='summary'){
     const missing=['subtotal','shipping','tax','total'].filter(k=>!Number.isSafeInteger(s[k]))
     lines.push(missing.length?pending+' · '+missing.map(k=>labels[rowKeys.indexOf(k)]).join(', '):
      tr('Check that the visible charges add up to the total.','Confira se a soma das cobranças corresponde ao total.','Comprueba si los cargos suman el total.'))
    }
    if(extra)lines.push(tr('Extras','Extras','Extras')+' · '+cash(extra))
    lines.push(msg[s.budget]+' · '+cash(s.cost)+(budget==null?'':' / '+cash(budget)))
   }else lines.push(msg[state]||msg.pending)
   for(const a of attempts)lines.push(a.code+' · '+(msg[a.status]||pending)+' · '+cash(a.summary?.total))
   // Keep the history, but rank only comparable, reconciled orders.
   const comparable=a=>s&&s.budget!=='pending'&&['subtotal','shipping','tax'].every(k=>Number.isSafeInteger(s[k])&&s[k]===a.summary?.[k])
   const best=attempts.filter(a=>a.status==='applied'&&comparable(a)&&Number.isSafeInteger(a.summary?.total)).sort((a,b)=>a.summary.total-b.summary.total)[0]
   if(best)lines.push(tr('Lowest observed with a coupon. Check which code is active','Menor valor observado com cupom. Confira o código ativo','Menor total observado con cupón. Verifica el código activo')+' · '+best.code+' · '+cash(best.summary.total))
   output.textContent=lines.join('\n')
  }catch(e){
   if(action==='add')attempted.add(index)
   output.textContent=e.message||msg.pending
  }finally{box.busy=false;box.refreshPlan?.()}
 }
 note(tr('1. Sign in yourself. No order or payment is submitted.','1. Faça login manualmente. Nenhum pedido ou pagamento será enviado.','1. Inicia sesión manualmente. No se enviará ningún pedido ni pago.'))
 note(tr('“Confirm addition” changes your real AliExpress cart. Select the exact variant in Chrome first. Review the order and address before reading the total.','“Confirmar inclusão” altera seu carrinho real do AliExpress. Selecione antes a variante exata no Chrome. Confira o pedido e o endereço antes de ler o total.','“Confirmar adición” modifica el carrito real de AliExpress. Elige primero la variante exacta en Chrome. Comprueba el pedido y la dirección antes de leer el total.'))
 if(cart!==q)note(tr('Pre-discount estimate exceeds the cap. Review only.','Estimativa antes do cupom acima do teto. Apenas revisão.','La estimación sin cupón supera el límite. Solo revisión.'))
 if(cart.packReviewTypes)note(tr('Review pack quantities on each marked part before opening the cart.','Confira a quantidade de cada pacote marcado antes de abrir o carrinho.','Revisa las cantidades de cada paquete marcado antes de abrir el carrito.'))
 if(complete){
  const first=group()
  button(first,'cartOpen',tr('Open & sign in','Abrir e entrar','Abrir e iniciar sesión'),()=>run('open'))
  const status=el('p'),hint=el('small')
  status.id='cartPlanStatus';status.setAttribute('aria-live','polite')
  list.id='cartPlan'
  const names=items.map((x,i)=>DIYI18n.t(parts[i].label)+' · '+x.packs+' × '+x.variant+' · '+cash(x.price*x.packs)+' · '+x.id)
  for(const name of names)list.append(el('option',name))
  box.append(status,list,hint)
  const edits=group()
  button(edits,'cartItem',tr('Open item','Abrir item','Abrir artículo'),()=>run('item'))
  const add=button(edits,'cartAdd',tr('Confirm addition','Confirmar inclusão','Confirmar adición'),()=>run('add'))
  const mark=button(edits,'cartChecked','',()=>{
   const i=list.selectedIndex
   if(checked.has(i))checked.delete(i)
   else checked.add(i)
   updatePlan()
  })
  const next=button(edits,'cartNext',tr('Next unchecked item','Próxima pendência','Siguiente artículo pendiente'),()=>{
   for(let offset=1;offset<items.length;offset++){
    const i=(list.selectedIndex+offset)%items.length
    if(!checked.has(i)){list.selectedIndex=i;updatePlan();break}
   }
  })
  updatePlan=()=>{
   const i=list.selectedIndex
   list.disabled=box.busy===true
   for(const [j,name] of names.entries())list.options[j].textContent=(checked.has(j)?'✓ ':'')+name
   status.textContent=tr('Checked by you','Conferidos por você','Verificados por ti')+' · '+checked.size+' / '+items.length+
    ' · '+tr('Items','Mercadorias','Mercancía')+' '+cash(cart.merchandiseSubtotalCents)
   mark.textContent=checked.has(i)?tr('Mark pending','Marcar pendente','Marcar pendiente'):tr('I checked this in my cart','Conferi no carrinho','Verifiqué en mi carrito')
   mark.setAttribute('aria-pressed',String(checked.has(i)))
   next.disabled=box.busy===true||items.every((_,j)=>j===i||checked.has(j))
   mark.disabled=box.busy===true
   add.disabled=cart!==q||box.busy===true||i!==selectedPage||checked.has(i)||attempted.has(i)||items[i].packs!==1
   hint.textContent=attempted.has(i)?tr('Addition attempted. Check the cart before continuing.','Inclusão solicitada. Confira o carrinho antes de seguir.','Adición solicitada. Revisa el carrito antes de continuar.'):
    items[i].packs!==1?tr('Check multiple packs manually in Chrome.','Confira vários pacotes manualmente no Chrome.','Comprueba varios paquetes manualmente en Chrome.'):
    tr('Open the item first. Mark it checked only after verifying it in Chrome.','Abra o item primeiro. Marque como conferido somente após verificar no Chrome.','Abre el artículo primero. Márcalo tras verificarlo en Chrome.')
  }
  list.onchange=updatePlan
  box.refreshPlan=updatePlan
  updatePlan()
  const review=group()
  button(review,'cartShow',tr('View cart','Ver carrinho','Ver carrito'),()=>run('cart'))
  button(review,'cartReviewOrder',tr('Review order','Revisar pedido','Revisar pedido'),()=>run('review'))
  button(review,'cartRead',tr('Read final total','Ler total final','Leer total final'),()=>run('read'))
 }else{
  note(tr('Complete the quote with exact listings to open the cart.','Complete a cotação com anúncios exatos para abrir o carrinho.','Completa la cotización con anuncios exactos para abrir el carrito.'))
  const pendingParts=parts.filter((_,i)=>!usable(items[i])).map(l=>DIYI18n.t(l.label))
  if(pendingParts.length)note(pending+' · '+pendingParts.join(', '))
 }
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
 }
 button(last,'cartClose',tr('Close session','Fechar sessão','Cerrar sesión'),()=>run('close'))
 box.append(output)
}
