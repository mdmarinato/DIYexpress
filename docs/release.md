# DIYexpress 1.0.0

- 48 categorias, buscas em dois idiomas e consulta livre.
- Cinco configurações, nove experimentos e comparação de até 18 lotes.
- Orçamento variável, reserva de entrega, estoque próprio e carrinho assistido.
- [Drivers opcionais da Adafruit](referencias/LEIA-ME.txt) com licenças MIT e origens registradas. Para uso em placas compatíveis, independentes da busca.

## Verificar

Na pasta src, execute `node teste.cjs` com CHROME_PATH apontando para o executável do Chrome ou Chromium. No Linux o padrão é /usr/bin/chromium. Para reconstruir dependências a partir do código, use `npm ci --ignore-scripts`. Para regenerar o painel, use `node ali.cjs --offline`.

Testes locais em Chromium com páginas simuladas cobrem catálogo, orçamento, exportação, detecção de verificação e leitura de resultados. Sem validação ao vivo da interface do AliExpress no Windows, sem preços finais certificados e sem ensaio físico dos circuitos.
