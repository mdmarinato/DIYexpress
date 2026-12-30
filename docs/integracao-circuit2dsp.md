# DIYexpress · Circuit2DSP

A integração converte uma **lista nominal de componentes** de um circuito do
[Circuit2DSP](https://github.com/mdmarinato/circuit-to-dsp) em peças de estoque,
lista de compra, buscas no DIYexpress e um projeto personalizado com custo
calculável. Ela não converte áudio em circuito, não executa SPICE, não
certifica conexões e não afirma que o circuito físico irá funcionar.

Compatibilidade conferida na release
[v0.10.1](https://github.com/mdmarinato/circuit-to-dsp/releases/tag/v0.10.1)
(sem copiar o runtime nem modificar o repositório de origem).

## Como usar

1. No Circuit2DSP, abra um projeto, use uma netlist existente, ou importe seu
   esquema e confira o reconhecimento dos componentes. Para projeto privado,
   prefira o [Studio local](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/docs/install.md#run-locally).
2. Use uma netlist textual verificada (`.cir`, `.netlist`, `.spice`, `.sp`,
   `.net`, `.txt`), um grafo reconhecido JSON baixado do Studio, ou a lista CSV/TXT
   do Parts planner. No DIYexpress, escolha a importação de circuito/estoque e
   revise tipo, valor, quantidade e identificação.
3. **Projeto**: a quantidade é a necessidade total nominal, não a quantidade
   disponível; cadastre como projeto e pesquise as faltas subtraindo o estoque
   existente. **Estoque**: use apenas uma lista das peças que realmente possui.
   Importar a mesma lista duas vezes como estoque pode dobrar os itens.
4. Confira sufixos, valores, tolerâncias, impactos de alimentação, potência,
   encapsulamento, contatos e extras (placas, jumpers, ferramentas, fonte,
   cabos, conectores). Valores sem confirmação continuam pendentes. Só cadastre
   preço após conferir oferta, variante e quantidade por pacote; nenhuma
   recomendação de busca representa oferta ou garantia de disponibilidade.
5. Se o projeto tiver entradas sem identificação física, corrija a origem
   ou complete uma BOM revisada em CSV antes de usar como projeto de custo.
   A importação parcial ajuda a pesquisar as peças conhecidas, mas **não**
   é classificada como projeto completo.

## Formatos aceitos

### CSV e TXT de estoque/BOM

Exatamente o cabeçalho opcional `type,value,qty` do
[guia de estoque](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/docs/stock.md).
Campos também podem ser separados por ponto e vírgula ou espaços. Quantidade
inteira de 1 a 999999 por valor acumulado. Exemplo:

```csv
type,value,qty
R,10k,2
C,0.1uF,1
R,4k7,1
IC,TL074,1
D,1N4148,2
```

O resistor 10 kΩ e o capacitor 100 nF se unem aos códigos da matriz
DIYexpress; 4,7 kΩ e TL074 recebem identificadores novos e estáveis para
serem pesquisados, orçados e reutilizados como valores iguais em outras
listas. O identificador de TL074 não substitui um sufixo de fabricação ou
encapsulamento específico; a variante continua sujeita à revisão.

Para listas DIYexpress, os tipos extras `BOARD,830pt`, `JUMP,set`,
`HOLDER,3AAA`, `CELL,AAA`, `JACK,P10-TS` também são aceitos; são convenções
locais, não tipos nativos de importação de estoque do Circuit2DSP.

### Netlist SPICE plana ou Markdown

Exemplo local inspirado nos exemplos RC oficiais:

```spice
.netlist
R1 in out 10k
C1 out 0 100nF
.end
```

Cada designador representa uma peça nominal. Para o filtro acima, a lista
contém um resistor de 10 kΩ e um capacitor de 100 nF. Fios e conectores
não aparecem na netlist e devem ser avaliados separadamente.

- R, C, L e VR com valores literais positivos, inclusive `4k7`, `4R7`,
  `2M2`, `0.1uF`, `10mH`, `1e3` e `1E-8`. Valores com expoente e
  sufixo simultâneos, fórmulas e parâmetros variáveis não são resolvidos.
- Em SPICE, `M` sem unidade significa **mili**, não mega; use `meg` ou
  `MΩ` para megaohms. Em CSV, o `M` isolado é considerado ambíguo. `104`
  como valor de capacitor sem unidade é literal SI (farads), **não** a
  marcação SMD automaticamente reconhecida de 100 nF.
- D, Q, J e M com modelo físico reconhecível pelo número da peça são
  preservados como candidatos nominais exatos, sem substituição de modelos.
  Modelos genéricos (DSI/DGE/DSCHOTTKY, chaves ideais), fontes matemáticas,
  op-amps sem número de modelo ou dispositivos virtuais permanecem pendentes.
- Markdown: um único bloco cercado `spice`, `netlist`, `cir`, `net`
  ou um bloco explícito `.netlist … .end`; diretrizes e linhas originais são
  reportadas. Não se aceitam múltiplos circuitos num mesmo arquivo.
- Diretivas de inclusão de arquivos, parâmetros, condicionais e subcircuitos
  são bloqueadas (não se leem arquivos externos nem se resolvem variantes).
  Exporte primeiro uma netlist plana. Diretivas de simulação como `.tran`
  e `.ac` não integram o custo: são ignoradas com aviso. Não é um importador
  SPICE geral ou validador de conectividade.

### Grafo reconhecido JSON

Aceita o grafo de conectividade versão 1 definido em
[`circuit2dsp/circuit_graph.py`](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/circuit2dsp/circuit_graph.py):
`version:1`, `components`, `nodes`; cada componente tem `id`, `kind`,
`pins`, `value` numérico em SI (passivos), `literal` e `origin`.
Também aceita o envelope `{graph: {...}}` do servidor oficial
[`app.py`](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/app.py).

A quantidade vem de instâncias únicas; valor numérico e literal são
comparados nos passivos para impedir uma conversão silenciosamente divergente.
O grafo de reconhecimento **provisório** de imagem não é aceito como uma
BOM revisada. Para fotos, KiCad XML, esquemas CAD ou PDF, use o reconhecimento
e revisão do Circuit2DSP primeiro, exporte um grafo reconhecido versão 1 ou
uma netlist plana, e só então importe aqui. Não há OCR ou leitura direta
desses formatos neste módulo.

## Exportar a lista de volta

O módulo retorna CSV normalizado `type,value,qty` compatível com os
tipos R/C/L/VR/IC/D do Parts planner. Ele preserva valores equivalentes
sem confundir mili com mega. Peças locais extras, Q/J/M e entradas não
resolvidas não são exportadas para um formato que o planejador oficial
não aceita; a lista de omitidos acompanha o resultado.

Em **Circuit library → Parts planner** do Circuit2DSP, importe o CSV
como estoque somente se representar peças que possui; caso contrário,
mantenha-o como lista de necessidade para compra.

## Testes e código

```sh
node --test src/circuit.test.cjs
```

Os testes verificam os exemplos reais da versão v0.10.1 e a estrutura do
grafo reconhecido, sem chamadas de rede no runtime:

- [loaded_rc.cir](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/examples/loaded_rc.cir):
  blob Git `f0633cb865a98b7719c13ef2a717e19369d50e44`; cinco instâncias,
  incluindo valores novos.
- [bridge_rc.cir](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/examples/bridge_rc.cir):
  blob `3971735121e41cd402c9ed0a737f532c162efdd1`; seis instâncias.
- [schmitt-oscillator.cir](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/fixtures/factory/schmitt-oscillator.cir):
  blob `5a64ffd11a6d6cbfaa76cd473d8824b029816d5c`; passivos extraídos,
  alimentação virtual/chave ficam pendentes.
- O formato de JSON foi testado com documento reproduzido da estrutura
  produzida por `circuit_graph.py` (blob `9297d247d9970b9d9a62df3fc489b660e810d07a`),
  não com uma sessão ou conversão real de imagem no Studio.

API local para integrações: `PatchCircuit.parse(text,{filename,name,format})`,
onde `format` pode ser automático, CSV, SPICE, Markdown ou graph. Retorna
`rows`, `parts`, `labels`, `suggestions`, `unresolved`, `warnings`,
`project`, `customProjects` e indicadores `completeNominal` e
`requiresReview`. `customProjects` só contém a BOM quando não há registros
pendentes; qualquer colisão com nome já utilizado deve ser tratada antes
de cadastrar. `PatchCircuit.exportReport(report)` entrega CSV e omitidos.
Entrada limitada a 500.000 caracteres e 10.000 linhas; sem execução de
comandos, carregamento de arquivos referenciados ou acesso externo.

### Referências e licença

- [Guia de importação v0.10.1](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/docs/import.md)
  e [guia de estoque v0.10.1](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/docs/stock.md).
- [Circuit2DSP: código upstream](https://github.com/mdmarinato/circuit-to-dsp/tree/v0.10.1)
  licenciado MIT. As pequenas entradas de teste upstream têm origem
  registrada neste documento; [licença preservada](licenses/Circuit2DSP.txt).
  O módulo JavaScript DIYexpress é independente e local.
