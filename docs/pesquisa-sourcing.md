# Pesquisa de fornecedores (DIYexpress 2.0 e 3.0)

Revisão das fontes oficiais GitHub em 30/12/2026. Os links abaixo fixam a revisão consultada. Esta comparação usa documentação e metadados do repositório, **não** mede taxa de sucesso em scraping real. Apenas pequenos helpers MIT atribuídos foram portados; nenhuma API foi chamada, nenhum token foi solicitado e nenhuma extensão foi instalada.

| Referência e revisão | Licença observada | Decisão para DIYexpress |
|---|---|---|
| [Electronic Parts Finder MCP](https://github.com/controlguy-ys/electronic-parts-finder-mcp/tree/bd7cf9505856d60710009671357ae0c086b9ed99) (o endereço `googoles` resolve para `controlguy-ys`) | [MIT](https://github.com/controlguy-ys/electronic-parts-finder-mcp/blob/bd7cf9505856d60710009671357ae0c086b9ed99/LICENSE) | Boa referência para normalização de códigos, deduplicação, cache e checklist de compatibilidade. Suas buscas reais usam APIs de distribuidores com credenciais; não instalar. Helpers de normalização e ranking foram portados para o módulo local; BOM usa correspondência nominal conservadora e registra itens não reconhecidos. |
| [MilivoltNet-Components-Tool](https://github.com/milivoltnet/MilivoltNet-Components-Tool/tree/13ca2a9570c4a397865f275d14363c49dc8d8dd9) | Não foi localizado arquivo de licença nos caminhos comuns. | O README anuncia busca e cálculo de BOM CSV em serviço web. Adotar somente a ideia de intercâmbio CSV, com implementação própria offline; não copiar código, preços ou chamar serviço. |
| [InsanelyCheapElectronics](https://github.com/0xjmux/InsanelyCheapElectronics/tree/c95ef313abd42bae32ae7c2925a25bd659b0e98e) | Não foi localizado arquivo de licença nos caminhos comuns. | Catálogo histórico arquivado em USD/EUR com links afiliados. Útil como ideia de categorias, não como preço ou oferta atual. Nenhum link afiliado ou catálogo copiado. |
| [Omkar Cloud AliExpress Scraper](https://github.com/omkarcloud/aliexpress-scraper/tree/dbffd132907a66a63b649bb22147e317872f47ad) | Não foi localizado arquivo de licença nos caminhos comuns. | O README descreve serviço externo de pesquisa, SKU, imagens e frete, com quota. Não integrar: dependência de conta/serviço externo e limites incompatíveis com a promessa local sem credenciais. Usar apenas a separação conceitual entre produto, variante, entrega e estoque. |
| [bivex/aliexpress-product-search](https://github.com/bivex/aliexpress-product-search/tree/72b60a189de41d57a582158451bd262d56112db6) | README declara MIT; arquivo LICENSE não localizado nos caminhos comuns. | Usa Open Platform, chave, segredo e OAuth. Não instalar. A extração local de IDs e a separação de pesquisa por país/moeda são ideias úteis, sem integração autenticada. |
| [AliSearcher](https://github.com/Yegorich555/AliSearcher/tree/08587c07906461799abfa46c36ef803e55f10b45) | [MIT](https://github.com/Yegorich555/AliSearcher/blob/08587c07906461799abfa46c36ef803e55f10b45/LICENSE.md) | Extensão antiga de Chrome baseada em React 16/Webpack 4, sem garantia de funcionar na loja atual. Valor conceitual: comparar preço por peça útil e quantidade do lote. O otimizador próprio faz isso; o parser de quantidade por título e a divisão de custo por quantidade foram adaptados nativamente em sourcing.js, sem extensão. |
| [Intelligent Electronic Component Search](https://github.com/MarvinTechLab/IntelligentElectronicComponentSearch/tree/b1aa6ee43c4c17847fb9987a30a453f74c1dbd04) | [MIT](https://github.com/MarvinTechLab/IntelligentElectronicComponentSearch/blob/b1aa6ee43c4c17847fb9987a30a453f74c1dbd04/LICENSE) | Compara distribuidores e exporta compras recomendadas. APIs exigem tokens e dependências Python. Adotar somente BOM, recomendações de compra e cobertura de estoque por quantidade; implementação local própria. |

Também foram examinados os tópicos [aliexpress](https://github.com/topics/aliexpress) e [aliexpress-scraping-api](https://github.com/topics/aliexpress-scraping-api). Neste último, a referência encontrada foi justamente Omkar Cloud. O primeiro inclui [sudheer-ranga/aliexpress-product-scraper](https://github.com/sudheer-ranga/aliexpress-product-scraper/tree/0325666f2dfb256f1c47644c7d55b11b9c9850ce) ([MIT](https://github.com/sudheer-ranga/aliexpress-product-scraper/blob/0325666f2dfb256f1c47644c7d55b11b9c9850ce/LICENSE)), mas a versão documentada exige Node 24, carrega Puppeteer e depende de técnicas de ocultação contra bot detection. Incompatível com Node 20+ e com a política de pausa para CAPTCHA. Não adotar.

## Integração concreta: BOM local e Circuit2DSP

O código independente `src/bom.js` implementa o formato de [Parts planner do Circuit2DSP](https://github.com/mdmarinato/circuit-to-dsp/blob/492ff027741891aa1c2c967a2754c5c285f768ad/docs/stock.md) (repositório [MIT](https://github.com/mdmarinato/circuit-to-dsp/blob/492ff027741891aa1c2c967a2754c5c285f768ad/LICENSE)). Exemplo:

```csv
type,value,qty
R,10k,3
C,0.1uF,2
IC,CD40106BE,1
VR,100k,1
D,1N4148,2
```

- Importa CSV/TXT com vírgula, ponto e vírgula ou espaços e cabeçalho opcional, consolidando equivalências nominais (10 kΩ = 10000 Ω; 0.1uF = 100nF).
- Mantém componentes ainda não suportados em uma lista explícita; nunca presume equivalência de sufixos de CIs. Requer revisão humana de cada valor e quantidade antes de considerar estoque.
- Exporta componentes elétricos compatíveis com a descrição do Circuit2DSP; acessórios físicos sem tipo elétrico compatível aparecem como omitidos. O modo de intercâmbio completo DIYexpress inclui os acessórios conhecidos, sem prometer interpretação desses tipos pelo Circuit2DSP.
- O CSV não transporta preços, CEP, dados de conta nem fotos. Não valida o estado das peças: polaridade, potência, tensão, encapsulamento, fios e pinagem continuam a exigir conferência.
- Sem dependência npm adicional, sem serviço externo e sem chamada de rede.

Validação reproduzível: `node --test src/bom.test.cjs` a partir da raiz do projeto.

## Integração concreta: normalização e ranking nativos

`src/sourcing.js` transplanta o helper de normalização de MPN e parte da lógica de seleção de palavras de [Parts Finder MCP, ranking.ts](https://github.com/controlguy-ys/electronic-parts-finder-mcp/blob/bd7cf9505856d60710009671357ae0c086b9ed99/src/search/ranking.ts) e adapta a extração de lotes e cálculo unitário de [AliSearcher, product.ts](https://github.com/Yegorich555/AliSearcher/blob/08587c07906461799abfa46c36ef803e55f10b45/src/entities/product.ts). Licenças completas preservadas em [Parts Finder](licenses/parts-finder-mcp.txt) e [AliSearcher](licenses/AliSearcher.txt).

A implementação acrescenta português, valores nominais equivalentes, identificação conservadora de sufixos, indicação explícita de intervalos de quantidade e ranking de componentes que faltam. O preço por peça útil é calculado somente com quantidades estruturadas previamente conferidas, e não com a contagem suposta no título. Não usa preços ausentes como zero nem converte a quantidade apontada no anúncio em estoque aprovado. As variantes permanecem separadas. A API local retorna evidências e um checklist de confirmação em vez de uma alegação automática de compatibilidade. Nenhuma dependência, credencial ou rede.

Validação reproduzível: `node --test src/sourcing.test.cjs`.

## Hub de importação de ofertas

`src/providers.js` importa dados públicos exportados de outra ferramenta em array JSON, ou nos campos `products`, `items`, `results` e `data.products`. Exemplo de contrato local (dados fictícios):

```json
{"products":[{"product_id":"12345678","title":"Kit CD40106BE DIP14","variant":"5 pcs","currency":"BRL","price_cents":1200}]}
```

Mantém variantes distintas, descarta dados não utilizados e rejeita URLs externas, preços com moeda incerta e imagens não autorizadas. Não há chamada automática às APIs dos projetos estudados; os dados importados são candidatos não conferidos, nunca estoque ou lote comprado. O módulo permite trabalhar com resultados de exportações sem exigir uma nova conta ou acesso pago.

## Evolução 3.0

A bancada agora consolida quantidades de kit e histórico por variante, permite orçamento configurável e conferência por vendedor. As observações de preços de vitrine e totais entregues não são misturadas. A integração local de Circuit2DSP está em [Importar circuito e lista de materiais](integracao-circuit2dsp.md). Nenhuma nova API paga foi adicionada.
