# DIYexpress

**[Download 2.0.0](https://github.com/mdmarinato/DIYexpress/releases/tag/v2.0.0)** · [ZIP Windows](https://github.com/mdmarinato/DIYexpress/releases/download/v2.0.0/DIYexpress-2.0.0.zip) · [SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v2.0.0/SHA256SUMS.txt)

[![Build and tests](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml)

**[Abrir painel offline](Painel.html)** · [Instalar e verificar](docs/install.md) · [Notas de versão](docs/release.md) · [Changelog](CHANGELOG.md)

Hub local de peças, kits e projetos de áudio DIY. Busque no AliExpress Brasil e compare carrinhos pelo número de experiências que liberam, entre R$ 0 e R$ 200.

![Interface da bancada](docs/screens/desktop.png)

## Primeiro som

1. Extraia o ZIP inteiro. Execute **INICIAR.cmd** no Windows (Node.js 20+ e Chrome para busca). Sem esses requisitos, o painel offline ainda abre.
2. Escolha Ritmo, Drone, FX, Bancada ou Trio, informe o estoque e o orçamento.
3. Pesquise faltas e confira ofertas. Kit, avulso, variante, pacote e entrega são tratados separadamente. Importe BOM CSV ou ofertas públicas JSON de outras ferramentas.
4. Compare propostas, revise os anúncios e confira o total entregue no AliExpress. Nenhum pedido é feito pelo aplicativo.

## Guias

| Tarefa | Guia |
| --- | --- |
| Projetos e listas de peças | [Propostas A–E](docs/Projetos.txt), [Circuitos](docs/Circuitos.txt) |
| Busca, BOM e fontes | [Pesquisa de sourcing](docs/pesquisa-sourcing.md), [Fontes técnicas](docs/referencias/FONTES.md) |
| Instalação, privacidade e testes | [Instalação](docs/install.md), [Notas de versão](docs/release.md) |
| Desenvolvimento | [AGENTS.md](AGENTS.md), [Changelog](CHANGELOG.md) |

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
