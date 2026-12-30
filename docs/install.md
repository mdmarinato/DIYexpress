# Instalar e verificar

## Windows

- Extraia todos os arquivos para uma pasta, inclusive `src/node_modules`.
- Abra `INICIAR.cmd`. Node.js 20+ e Chrome são necessários para o crawler, mas o painel offline funciona sem eles.
- O servidor abre em uma porta aleatória de 127.0.0.1. Clique em **Sair** para encerrá-lo; a ausência de atividade também encerra a sessão. A pesquisa abre um perfil Chrome temporário. Resolva uma eventual verificação na própria janela e clique Retomar.
- Nenhuma senha, cookie, token, endereço ou CEP é incluído nos relatórios. O CEP digitado é apenas um lembrete da sessão e não é transmitido. Estado de ofertas e estoque fica em `src/estado-local.json`, progresso em `src/progresso.json`. Faça backup local se desejar. Não compartilhe esses arquivos.
- Abra Painel.html diretamente quando quiser trabalhar sem servidor. O estoque do modo offline fica no armazenamento local do navegador quando disponível; exporte CSV para guardar.
- Para revisão assistida, o aplicativo fornece os links por variante e quantidade e solicita o total final. Não altera a loja automaticamente. O CLI legado permanece em `src/carrinho.cjs`; não repete cliques para lotes múltiplos.

## Verificar e empacotar

Com Node.js 20+ e Python 3:

```sh
cd src
npm ci --ignore-scripts
npm run build
npm test
cd ..
python scripts/package.py dist
```

Para teste real em Chromium, defina CHROME_PATH com seu caminho absoluto. Em Windows use PowerShell:
```powershell
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
cd src
npm test
```

O manifesto SHA-256 confirma os bytes do ZIP, não a compatibilidade física ou o preço. Nenhuma pesquisa real de conta ou checkout foi necessária para os testes automatizados. Caso o Chrome não possa iniciar, use o painel offline e confira os anúncios manualmente. Reinstale dependências com `npm ci --ignore-scripts` se a pasta estiver incompleta.
