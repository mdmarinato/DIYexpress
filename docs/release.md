# DIYexpress 2.0.0

## O que mudou

Painel visual em três etapas, catálogo ilustrado, ofertas com preços em centavos, estoque por componente, CSV de BOM, crawler incremental e carrinhos com alternativas verificáveis. Nove circuitos revisados e cinco propostas preservadas.

## Instalar e verificar

[Instruções](install.md). A distribuição Windows é um ZIP com as dependências de execução e licenças. Extraia inteiro e execute INICIAR.cmd; sem Node.js e Chrome, abra Painel.html para trabalho offline. Confira SHA256SUMS.txt da mesma versão.

## Evidências e limites

- Base 1.0.0: teste original concluído em Chromium 158 (Linux), incluindo fluxo simulado de catálogo e orçamento.
- Versão 2.0.0: 41 testes automatizados aprovados, zero falhas e zero ignorados, em Node 24 no Linux, navegador Chromium 158, incluindo páginas simuladas de pesquisa/carrinho, interface desktop e móvel.
- 15 conferências analíticas automatizadas das propostas e circuitos (modelo ideal). Não são ensaios físicos, nem SPICE.
- npm ci --ignore-scripts conferido com dependências fixadas no lockfile.
- Windows nativo, consulta ao vivo da loja e checkout real: não executados neste ambiente. Fotos reais aparecem apenas quando coletadas da oferta; históricos mostram ilustrações identificadas.
- Repositório e releases publicados; os ZIPs foram baixados novamente e seus hashes conferidos. O primeiro CI remoto não iniciou os jobs devido à cobrança/limite; consulte o histórico de Actions.

Os preços exibidos são históricos, de oferta lida ou informados pelo usuário; nenhuma oferta é automaticamente aprovada. A confirmação de frete, tributos e desconto aplicado pertence à seleção final. Nenhuma compra foi realizada.

A organização e as verificações de estrutura, links e segredos seguem o padrão de mdmarinato-template, com checks específicos de produto e empacotamento inspirados no Freeforge e Circuit2DSP. O proprietário autorizou visibilidade pública. Não publicar dados locais nem credenciais.
