# DIYexpress

**[Baixar 3.0.0](https://github.com/mdmarinato/DIYexpress/releases/tag/v3.0.0)** · [ZIP Windows](https://github.com/mdmarinato/DIYexpress/releases/download/v3.0.0/DIYexpress-3.0.0.zip) · [SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v3.0.0/SHA256SUMS.txt)

[![Compilação e testes](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml)

**[Abrir painel offline](Painel.html)** · [Instalar e verificar](docs/install.md) · [Notas de versão](docs/release.md) · [Histórico de versões](CHANGELOG.md)

Central local de compras para projetos eletrônicos. Monte kits, conte componentes, compare vendedores e conecte circuitos do Circuit2DSP ao AliExpress Brasil. Orçamento livre em reais a partir de R$ 0, com limite técnico de R$ 10 bilhões em centavos inteiros.

![Interface da bancada](docs/screens/desktop.png)

## Primeiro som

1. Extraia o ZIP inteiro. Execute **INICIAR.cmd** no Windows (Node.js 20+ e Chrome para busca). Sem esses requisitos, o painel offline ainda abre.
2. Escolha uma montagem pronta ou importe seu circuito/BOM do Circuit2DSP. Informe quantidades em estoque, orçamento e, opcionalmente, CEP.
3. Garimpe faltas, conte a composição de cada kit e confira as ofertas. Kit, avulso, variante, pacote e entrega são tratados separadamente. Importe BOM CSV ou ofertas públicas JSON de outras ferramentas.
4. Compare propostas e vendedores, revise os anúncios e confira os totais entregues no AliExpress. Nenhum pedido é feito pelo aplicativo.

## Guias

| Tarefa | Guia |
| --- | --- |
| Projetos e listas de peças | [Propostas A–E](docs/Projetos.txt), [Circuitos](docs/Circuitos.txt) |
| Busca, BOM e fontes | [Pesquisa de fornecedores](docs/pesquisa-sourcing.md), [Fontes técnicas](docs/referencias/FONTES.md) |
| Integração com Circuit2DSP | [Importar circuito e lista de materiais](docs/integracao-circuit2dsp.md) |
| Instalação, privacidade e testes | [Instalação](docs/install.md), [Notas de versão](docs/release.md) |
| Desenvolvimento | [AGENTS.md](AGENTS.md), [Histórico de versões](CHANGELOG.md) |

## Desenvolvimento

```sh
cd src
npm ci --ignore-scripts
npm run build
npm test
```

Defina `CHROME_PATH` para executar os testes de navegador; sem Chrome, os testes não são apresentados como aprovados. Os anúncios históricos não garantem disponibilidade ou preço. A cotação final é manual.

## Créditos

Por [mdmarinato](https://github.com/mdmarinato). Dependências de execução: Playwright Core (Apache-2.0), yazl e buffer-crc32 (MIT). Referências opcionais Adafruit permanecem sob suas licenças; não são carregadas no aplicativo. [Fontes e atribuições](docs/referencias/LEIA-ME.txt).
