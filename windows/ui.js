'use strict'
const $=id=>document.getElementById(id)
const text={
 updates:['Portable updates','Atualizações do portátil','Actualizaciones del portátil'],
 updateHelp:['Download a newer portable from the official GitHub release and verify its SHA-256. Your current copy and saved data stay in place.',
  'Baixe o portátil mais recente do GitHub oficial e verifique o SHA-256. A versão atual e os dados salvos são mantidos.',
  'Descarga el portátil más reciente de GitHub y verifica su SHA-256. La copia actual y los datos guardados se conservan.'],
 automatic:['Check and download automatically on launch','Verificar e baixar automaticamente ao abrir','Buscar y descargar automáticamente al abrir'],
 download:['Check and download','Verificar e baixar','Buscar y descargar'],
 checking:['Checking GitHub…','Consultando o GitHub…','Consultando GitHub…'],
 current:['Already up to date.','Você já tem a versão mais recente.','Ya tienes la versión más reciente.'],
 ready:['Download verified. Quit, then open this file.','Download verificado. Clique em Sair e abra este arquivo.','Descarga verificada. Pulsa Salir y abre este archivo.'],
 failed:['Download or verification failed. This version is unchanged.','Falha no download ou na verificação. A versão atual foi mantida.','Error de descarga o verificación. La versión actual se conserva.'],
 reconnecting:['Reconnecting to the local panel…','Reconectando ao painel local…','Reconectando al panel local…'],
 title:['Quote your parts','Cote suas peças','Cotiza tus piezas'],
 sub:['Choose a circuit and destination on this PC. You decide when to search AliExpress. No purchases.','Escolha o circuito e o destino no PC. A busca no AliExpress só começa quando você pedir. Sem compras.','Elige el circuito y el destino en el PC. Tú decides cuándo buscar en AliExpress. Sin compras.'],
 phones:['Use your phone','Usar pelo celular','Usar el móvil'],
 network:['Connect your PC and phone to the same Tailscale network. The QR button starts private HTTPS access.','Conecte o PC e o celular à mesma rede Tailscale. O botão de QR ativa o acesso privado por HTTPS.','Conecta el PC y el móvil a la misma red Tailscale. El botón QR activa el acceso privado por HTTPS.'],
 install:['Install Tailscale on this PC and your phone. Sign in on both, then reopen DIYexpress.','Instale o Tailscale neste PC e no celular. Entre nos dois e reabra o DIYexpress.','Instala Tailscale en el PC y el móvil. Inicia sesión en ambos y vuelve a abrir DIYexpress.'],
 tests:['Tests and diagnostics','Testes e diagnóstico','Pruebas y diagnóstico'],
 trial:['Temporary test','Teste temporário','Prueba temporal'],
 trialText:['Try a temporary quote without opening the store. Prices stay pending.','Simule uma cotação sem acessar a loja. Os dados são temporários e os preços ficam pendentes.','Simula una cotización sin entrar en la tienda. Los datos son temporales y los precios quedan pendientes.'],
 quote:['Parts quote','Cotação de peças','Cotización de piezas'],
 quoteText:['Open the dashboard and select Find parts & quote. If the store asks for a CAPTCHA or postal code, finish in the store window, then return to the dashboard and select Resume.','Abra o painel e peça a cotação. Se o AliExpress pedir CAPTCHA ou CEP, conclua na janela da loja, volte ao painel da cotação e clique em Retomar.','Abre el panel y pide la cotización. Si AliExpress pide CAPTCHA o código postal, completa el paso en la tienda, vuelve al panel y pulsa Reanudar.'],
 offersText:['Check up to two sample listings without login or cart access. This does not quote your project.','Confira até dois anúncios de exemplo, sem login ou carrinho. Esse teste não usa as peças do seu projeto.','Consulta hasta dos anuncios de ejemplo sin iniciar sesión ni acceder al carrito. Esta prueba no cotiza tu proyecto.'],
 startTrial:['Test on PC','Testar no PC','Probar en PC'],
 startQuote:['Start on this PC →','Começar no PC →','Empezar en el PC →'],
 startMobile:['Generate QR code','Gerar QR Code','Generar código QR'],
 trialQR:['Test QR','Testar QR','Probar QR'],
 read:['Check samples','Ler exemplos','Leer ejemplos'],
 authorize:['Review Serve in Tailscale ↗','Revisar Serve no Tailscale ↗','Revisar Serve en Tailscale ↗'],
 disconnect:['Disconnect phones','Desconectar celulares','Desconectar móviles'],
 open:['Open dashboard ↗','Abrir painel ↗','Abrir panel ↗'],
 running:['Session running','Sessão em andamento','Sesión activa'],
 scan:['Scan the QR code on each phone and tap Connect. Edit from one device at a time.','Escaneie o QR Code em cada celular e toque em Conectar. Altere a cotação em um aparelho por vez.','Escanea el QR en cada móvil y pulsa Conectar. Edita desde un dispositivo a la vez.'],
 show:['Show QR code','Mostrar QR Code','Mostrar QR'],
 hide:['Hide code','Ocultar código','Ocultar código'],
 privacy:['Private session. Do not share the code or screenshots.','Sessão privada. Não compartilhe o código nem capturas da tela.','Sesión privada. No compartas el código ni capturas de pantalla.'],
 manual:['Manual pairing code','Código para digitar manualmente','Código para introducir manualmente'],
 end:['Back to start','Voltar ao início','Volver al inicio'],
 licenses:['Licenses','Licenças','Licencias'],
 quit:['Quit','Sair','Salir'],
 footer:['Quit stops DIYexpress and disconnects phones. Open the EXE again to return to this panel.','Sair fecha o DIYexpress e desconecta os celulares. Abra o EXE de novo para voltar a este painel.','Salir cierra DIYexpress y desconecta los móviles. Abre el EXE de nuevo para volver al panel.'],
 offline:['Panel disconnected. Reopen the EXE to continue.','Painel desconectado. Abra o EXE para continuar.','Panel desconectado. Abre el EXE para continuar.'],
 closed:['Session closed. You can close this tab.','Sessão encerrada. Pode fechar esta aba.','Sesión terminada. Puedes cerrar esta pestaña.'],
 working:['Preparing the dashboard…','Preparando o painel…','Preparando el panel…'],
 linking:['Checking Tailscale and private HTTPS for your QR code…','Verificando o Tailscale e o HTTPS privado para gerar o QR Code…','Comprobando Tailscale y el HTTPS privado para generar el QR…'],
 reading:['Checking sample listings. This can take up to 90 seconds.','Lendo anúncios de exemplo. Isso pode levar até 90 segundos.','Leyendo anuncios de ejemplo. Puede tardar hasta 90 segundos.'],
 timeout:['The check timed out. No automatic retry.','O teste excedeu o tempo limite. Sem nova tentativa automática.','La prueba agotó el tiempo. Sin reintento automático.'],
 closing:['Closing access…','Encerrando o acesso…','Cerrando el acceso…'],
 busy:['An action is in progress.','Há uma ação em andamento.','Hay una acción en curso.'],
 signIn:['Open Tailscale and sign in on this PC.','Abra o Tailscale e entre na sua conta neste PC.','Abre Tailscale e inicia sesión en este PC.'],
 tailscaleStatus:['Check Tailscale and update the client.','Confira a conexão e a versão do Tailscale.','Comprueba la conexión y la versión de Tailscale.'],
 occupied:['Existing Serve settings were preserved. Use PC only.','Já existe uma configuração do Serve. Ela foi preservada. Desative o acesso móvel para usar só o PC.','Se ha conservado la configuración de Serve existente. Usa solo el PC.'],
 https:['Check HTTPS and Serve permissions in Tailscale. Never enable Funnel.','QR indisponível. Autorize o Serve e o HTTPS no Tailscale e clique em Gerar QR Code novamente. Mantenha o Funnel desligado.','Comprueba los permisos de HTTPS y Serve en Tailscale. No actives Funnel.'],
 gateway:['The private connection stopped. Check Tailscale and port 8787.','A conexão privada parou. Confira o Tailscale e a porta 8787.','La conexión privada se detuvo. Comprueba Tailscale y el puerto 8787.'],
 occupiedPort:['Close any other DIYexpress session before starting.','Feche a outra sessão do DIYexpress antes de iniciar.','Cierra la otra sesión de DIYexpress antes de empezar.'],
 browser:['Install Chrome or Edge to check real offers.','Instale o Chrome ou o Edge para consultar ofertas reais.','Instala Chrome o Edge para consultar ofertas reales.'],
 unavailable:['Could not complete the action. Reopen DIYexpress and check the connection.','Não foi possível concluir a ação. Reabra o DIYexpress e confira a conexão.','No se pudo realizar la acción. Vuelve a abrir DIYexpress y comprueba la conexión.'],
 denied:['Check incomplete. Stop if access is denied. No further requests will be made.','Leitura incompleta. Em caso de bloqueio, pare. Não haverá novas tentativas automáticas.','Lectura incompleta. Detente si hay un bloqueo. No habrá reintentos automáticos.'],
 pending:['Pending','Pendente','Pendiente'],
 listing:['Listing','Anúncio','Anuncio'],
 pack:['Pack','Pacote','Paquete'],
 total:['Delivered total','Total entregue','Total con entrega']
}
const locales=['en','pt','es']
let lang=Math.max(0,locales.indexOf(navigator.language.split('-')[0]))
let missed=0,state,waiting=false,hideTimer,quitting=false,ended=false
const t=k=>(text[k]||text.unavailable)[lang]
function note(k,authorization){
 $('feedback').hidden=!k;$('feedback').textContent=k?t(k):''
 $('links').hidden=!['signIn','tailscaleStatus','https','install'].includes(k)
 $('authorize').hidden=true;$('authorize').removeAttribute('href')
 if(k==='https'&&authorization){
  $('authorize').href=authorization
  $('authorize').hidden=false
 }
 if(k)$('feedback').scrollIntoView({block:'nearest'})
}
async function request(action,phones=false){
 const response=await fetch('/control',{method:'POST',headers:{'Content-Type':'application/json','X-DIY-Launcher':document.querySelector('meta[name=session]').content},body:JSON.stringify({action,phones})})
 const data=await response.json()
 if(!response.ok)throw Object.assign(Error(data.error||'unavailable'),{authorization:data.authorization})
 return data
}
function hide(){
 clearTimeout(hideTimer)
 $('secret').hidden=true;$('code').textContent='';$('qr').removeAttribute('src')
 $('pair').textContent=t('show')
}
function render(){
 const s=state
 if(!s)return
 const u=s.updates||{}
 $('updatePref').checked=!!u.automatic
 $('updateStatus').textContent=u.state&&u.state!=='idle'?t(u.state):''
 $('updatePath').textContent=u.ready||''
 if(u.ready||u.state==='failed')$('updates').open=true
 const live=!!s.mode
 $('system').textContent='Windows x64   ·   Node.js 22   ·   '+(s.browser||'—')
 $('setup').hidden=live
 $('session').hidden=!live
 if(live){
  $('desktop').href=s.desktop
  $('hint').textContent=t(s.mode+'Text')
  $('mode').textContent=t(s.mode)
  $('pairing').hidden=!s.origin
  $('local').hidden=!!s.origin
  if(!s.origin)hide()
  $('origin').textContent=s.origin||''
  $('pair').textContent=t($('secret').hidden?'show':'hide')
 }else hide()
 const box=$('results')
 box.hidden=live||!s.report
 box.replaceChildren()
 if(!box.hidden){
  const money=v=>Number.isSafeInteger(v)?(v/100).toLocaleString(['en-US','pt-BR','es-ES'][lang],{style:'currency',currency:'BRL'}):t('pending')
  for(const row of s.report){
   const article=document.createElement('article'),title=document.createElement('strong'),p=document.createElement('p')
   title.textContent=t('listing')+' '+row.id+'   ·   '+money(row.listingCents)
   p.textContent=t('pack')+' '+money(row.packCents)+'   ·   '+t('total')+' '+money(row.deliveredCents)
   if(row.status!=='observed')p.textContent+='   ·   '+t('denied')+(row.code?' ('+row.code+')':'')
   article.append(title,p);box.append(article)
  }
 }
}
function translate(){
 document.documentElement.lang=$('lang').value=locales[lang]
 document.querySelectorAll('[data-t]').forEach(e=>e.textContent=t(e.dataset.t))
 render()
}
function finish(message){
 ended=true
 clearInterval(poll)
 hide()
 const main=document.querySelector('main')
 main.setAttribute('role','status')
 main.textContent=t(message)
 document.querySelector('header').hidden=true
}
async function run(action,phones=false){
 if(ended||quitting||waiting&&action!=='quit')return
 if(action==='quit')quitting=true
 if(action==='pair'&&!$('secret').hidden){hide();return}
 const closing=['end','quit','disconnect'].includes(action)
 if(closing)hide()
 waiting=true
 document.querySelectorAll('button,input').forEach(e=>e.disabled=quitting||e.dataset.do!=='quit')
 const linking=phones||action==='connect'||action==='pair'
 if(action!=='status')note(closing?'closing':linking?'linking':action==='offers'?'reading':'working')
 try{
  const result=await request(action,phones)
  if(ended||quitting&&action!=='quit')return
  if(result.closed)return finish('closed')
  if(action!=='pair')state=result
  render()
  if(linking&&!document.hidden){
   // Never include credentials in status polls. Only reveal after an explicit click.
   const secret=action==='pair'?result:await request('pair')
   if(ended||quitting)return
   if(!document.hidden){
    hide()
    $('qr').src=secret.image;$('code').textContent=secret.code;$('secret').hidden=false
    $('pair').textContent=t('hide')
    hideTimer=setTimeout(hide,60000)
    $('qr').scrollIntoView({block:'nearest'})
   }
  }
  if(action!=='status'||result.lastError||missed)note(result.lastError)
  missed=0
  if(action==='offers')$('results').scrollIntoView({block:'nearest'})
 }catch(e){
  if(ended||quitting&&action!=='quit')return
  // Losing a single status response must not discard the PC session.
  // Retry status only. Never replay a command or reveal the QR on recovery.
  if(action==='status'&&e instanceof TypeError){
   hide()
   if(++missed>=4)return finish('offline')
   note('reconnecting')
   return
  }
  if(action==='status')hide()
  note(e.message,e.authorization)
 }finally{
  if(action==='quit')quitting=false
  if(!quitting&&!ended){
   waiting=false
   document.querySelectorAll('button,input').forEach(e=>e.disabled=missed>0&&e.dataset.do!=='quit')
  }
 }
}
$('updatePref').onchange=()=>run($('updatePref').checked?'enableUpdates':'disableUpdates')
$('lang').onchange=()=>{lang=locales.indexOf($('lang').value);translate()}
document.querySelectorAll('[data-do]').forEach(button=>button.onclick=()=>run(button.dataset.do,button.hasAttribute('data-phones')))
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&$('secret'))hide()
 else if(!document.hidden&&state)run('status')
})
translate()
const poll=setInterval(()=>{if(!document.hidden&&(state||missed))run('status')},4500)
run('status')
