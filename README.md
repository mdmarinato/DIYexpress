# DIYexpress

**[Download 1.0.0](https://github.com/mdmarinato/DIYexpress/releases/tag/v1.0.0)** · [ZIP Windows](https://github.com/mdmarinato/DIYexpress/releases/download/v1.0.0/DIYexpress-1.0.0.zip) · [SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v1.0.0/SHA256SUMS.txt)

**[Abrir painel](Painel.html)** · [Projetos](docs/Projetos.txt) · [Circuitos](docs/Circuitos.txt) · [Versão 1.0.0](docs/release.md)

Encontre peças de áudio no AliExpress, compare kits por projeto e prepare um carrinho de até R$ 200.

## Primeiro som

1. Extraia a pasta inteira. Abra **Painel.html** e escolha **C · Ritmo**. Veja as peças para cinco montagens, uma por vez. O guia compara cinco configurações.
2. No Windows com Chrome e Node.js 20+, abra **INICIAR.cmd**. Escolha 2 para synth, 3 para equipamentos, 4 para tudo ou 5 para buscar por nome. O ZIP inclui as dependências. Atualize o painel após a pesquisa.
3. Em **Caçar peças**, abra o anúncio, confira a variante e use **+ Lote**. Registre o preço do pacote e os códigos da matriz. Um lote por linha, até 18. Inclua o que já tem com preço zero. Use EXTRA para equipamentos sem código.
4. Reserve verba para frete, impostos e acessórios. Clique em **Comparar combinações** e exporte a proposta escolhida. Para uma seleção livre, deixe apenas os lotes desejados e use **Exportar todos os lotes pagos**. Essa opção inclui EXTRA. O otimizador só considera peças da matriz.
5. Arraste **plano.json** sobre **INICIAR.cmd**. Verifique a conta, selecione a variante e a quantidade no Chrome e siga o terminal. Confira o total entregue para 36707-223 antes de decidir. O programa não fecha pedidos.

## Critérios

Cada proposta maximiza os projetos marcados para aquele subtotal e desempata por menor custo. O painel apresenta um exemplo por patamar. No modo simultâneo, cada circuito consome peças próprias. O modo remontagem compartilha as peças entre experiências. A média por peça útil depende da ordem dos lotes. Os preços vêm da sua conferência. O cálculo não antecipa descontos ou frete combinado.

Os 93 links iniciais vieram de pesquisas anteriores. Não garantem estoque, preço ou compatibilidade. Para digitar lotes à mão use o formato `ID variante | preço | R10=2 C10=1`. Em kits, conte só as quantidades de cada valor confirmado. Cada lote exportado deve corresponder a um anúncio. Para conjuntos separados, como suporte e pilhas, confira os componentes individualmente no carrinho manual.

## Retomar

Resolva login ou CAPTCHA na janela de pesquisa e pressione Enter no terminal. S e Enter guarda o progresso. Ao executar de novo, buscas já salvas são reaproveitadas. Para renovar preços, com o programa fechado renomeie `src/progresso.json`. A pesquisa usa um perfil Chrome local em C:\CodexChrome9333 e porta 9333. Feche esse perfil ao terminar.

Os relatórios, capturas e revisões ficam em src. Confira dados pessoais antes de compartilhar. Os lotes digitados ficam no armazenamento local do navegador quando disponível. Mantenha uma cópia do texto. Se retomar o carrinho, confira os itens anteriores para evitar duplicação.
