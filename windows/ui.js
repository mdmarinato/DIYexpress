'use strict'
const $=id=>document.getElementById(id)
const text={
 title:['Quote parts on Windows','Cote peças pelo Windows','Cotiza piezas en Windows'],
 sub:['Choose a workspace. Cart and payment actions are disabled.','Escolha como começar. Carrinho e pagamento estão bloqueados.','Elige cómo empezar. El carrito y el pago están desactivados.'],
 device:['Where to use it','Onde usar','Dónde usarlo'],
 phones:['Connect iPhone and Android','Conectar iPhone e Android','Conectar iPhone y Android'],
 local:['Only on this PC. Turn on phone access to pair both devices through your private network.','Somente neste PC. Ative a opção acima para parear os dois celulares pela sua rede privada.','Solo en este PC. Activa el acceso móvil para vincular ambos teléfonos por tu red privada.'],
 network:['Sign into the same private Tailscale network on all devices. Starting a session enables temporary private HTTPS access.','Entre na mesma rede privada do Tailscale nos três aparelhos. Ao iniciar a sessão, o programa ativa o acesso HTTPS privado temporário.','Usa la misma red privada de Tailscale en los tres dispositivos. Al iniciar la sesión se activa el acceso HTTPS privado temporal.'],
 install:['Install Tailscale on this PC and both phones. Sign in on all three, then restart DIYexpress.','Instale o Tailscale no PC e nos dois celulares. Entre na mesma conta nos três e reabra o DIYexpress.','Instala Tailscale en el PC y los dos móviles. Inicia sesión en los tres y vuelve a abrir DIYexpress.'],
 trial:['Connection test','Teste de conexão','Prueba de conexión'],
 trialText:['Try a quote in a temporary workspace. No store access. Prices stay pending.','Faça uma cotação de teste sem acessar a loja. Os dados são temporários e os valores ficam pendentes.','Prueba una cotización sin acceder a la tienda. Los datos son temporales y los precios quedan pendientes.'],
 quote:['Real quote','Cotação real','Cotización real'],
 quoteText:['Choose a circuit and a destination. Search AliExpress only when you press the quote button.','Escolha o circuito e o destino. A busca no AliExpress só começa quando você pedir a cotação no painel.','Elige un circuito y un destino. La búsqueda en AliExpress comienza cuando pides la cotización en el panel.'],
 offers:['Check public offers','Verificar ofertas públicas','Verificar ofertas públicas'],
 offersText:['Read up to two listings on this PC without signing in. No cart access.','Lê até dois anúncios no PC, sem login e sem acesso ao carrinho.','Lee hasta dos anuncios en el PC sin iniciar sesión ni acceder al carrito.'],
 startTrial:['Start test','Iniciar teste','Iniciar prueba'],
 startQuote:['Prepare quote','Preparar cotação','Preparar cotización'],
 read:['Read offers','Ler ofertas','Leer ofertas'],
 open:['Open dashboard ↗','Abrir painel ↗','Abrir panel ↗'],
 running:['Session running','Sessão em andamento','Sesión activa'],
 scan:['Scan the QR code on each phone and tap Connect. Edit from one device at a time.','Escaneie o QR Code em cada celular e toque em Conectar. Altere a cotação em um aparelho por vez.','Escanea el QR en cada móvil y pulsa Conectar. Edita desde un dispositivo a la vez.'],
 show:['Show QR code','Mostrar QR Code','Mostrar QR'],
 hide:['Hide code','Ocultar código','Ocultar código'],
 privacy:['Private session. Do not share the code or screenshots.','Sessão privada. Não compartilhe o código nem capturas da tela.','Sesión privada. No compartas el código ni capturas de pantalla.'],
 manual:['Manual pairing code','Código para digitar manualmente','Código para introducir manualmente'],
 end:['End session','Encerrar sessão','Cerrar sesión'],
 quit:['Quit','Sair','Salir'],
 footer:['Reopen from the Windows tray.','Reabra pelo ícone na bandeja do Windows.','Vuelve a abrir desde la bandeja de Windows.'],
 closed:['Session closed. You can close this tab.','Sessão encerrada. Pode fechar esta aba.','Sesión terminada. Puedes cerrar esta pestaña.'],
 working:['Please wait…','Aguarde…','Espera…'],
 signIn:['Open Tailscale and sign in on this PC.','Abra o Tailscale e entre na sua conta neste PC.','Abre Tailscale e inicia sesión en este PC.'],
 tailscaleStatus:['Check Tailscale and update the client.','Confira a conexão e a versão do Tailscale.','Comprueba la conexión y la versión de Tailscale.'],
 occupied:['Existing Serve settings were preserved. Use PC only.','Já existe uma configuração do Serve. Ela foi preservada. Desative o acesso móvel para usar só o PC.','Se ha conservado la configuración de Serve existente. Usa solo el PC.'],
 https:['Check HTTPS and Serve permissions in Tailscale. Never enable Funnel.','Confira as permissões de HTTPS e Serve no Tailscale. Não ative o Funnel.','Comprueba los permisos de HTTPS y Serve en Tailscale. No actives Funnel.'],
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
let state,waiting=false,hideTimer
const t=k=>(text[k]||text.unavailable)[lang]
function note(k){$('feedback').hidden=!k;$('feedback').textContent=k?t(k):''}
async function request(action){
 const response=await fetch('/control',{method:'POST',headers:{'Content-Type':'application/json','X-DIY-Launcher':document.querySelector('meta[name=session]').content},body:JSON.stringify({action,phones:$('phones').checked})})
 const data=await response.json()
 if(!response.ok)throw Error(data.error||'unavailable')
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
 const live=!!s.mode
 $('system').textContent='Windows x64   ·   Node.js 22   ·   '+(s.browser||'—')
 $('setup').hidden=$('check').hidden=live
 $('session').hidden=!live
 $('links').hidden=!$('phones').checked
 $('details').textContent=t(!$('phones').checked?'local':s.installed?'network':'install')
 if(live){
  $('desktop').href=s.desktop
  $('hint').textContent=t(s.mode+'Text')
  $('mode').textContent=t(s.mode)
  $('pairing').hidden=!s.origin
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
async function run(action){
 if(waiting)return
 if(action==='pair'&&!$('secret').hidden){hide();return}
 waiting=true
 document.querySelectorAll('button,input').forEach(e=>e.disabled=true)
 if(action!=='status')note('working')
 try{
  const result=await request(action)
  if(result.closed){document.querySelector('main').textContent=t('closed');document.querySelector('header').hidden=true;clearInterval(poll);return}
  if(action==='pair'){
   $('qr').src=result.image;$('code').textContent=result.code;$('secret').hidden=false
   hideTimer=setTimeout(hide,60000)
  }else state=result
  if(action!=='status'||result.lastError)note(result.lastError)
  render()
 }catch(e){note(e.message)}
 finally{
  waiting=false
  document.querySelectorAll('button,input').forEach(e=>e.disabled=false)
 }
}
$('lang').onchange=()=>{lang=locales.indexOf($('lang').value);translate()}
$('phones').onchange=()=>{note();render()}
document.querySelectorAll('[data-do]').forEach(button=>button.onclick=()=>run(button.dataset.do))
document.addEventListener('visibilitychange',()=>{if(document.hidden)hide()})
translate()
const poll=setInterval(()=>{if(!document.hidden&&state?.mode)run('status')},4500)
run('status')
