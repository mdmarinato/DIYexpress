# Fontes técnicas e escopo da verificação

Revisão de documentação em 2026-12-30. Os circuitos em `../Circuitos.txt` são propostas próprias simplificadas, não cópias de esquemas de terceiros. Os links abaixo permitem conferir limites e topologias; não certificam montagens.

| Fonte primária | Conferência e aplicação |
|---|---|
| [TI CD40106B, SCHS097F Rev. F (março de 2017)](https://www.ti.com/lit/ds/symlink/cd40106b.pdf) | Função inversora Schmitt, pinagem, alimentação 3–18 V; a 5 V/25 °C os limiares típicos são 2,9 V e 1,9 V, extremos positivos 2,2–3,6 V e negativos 0,9–2,8 V. Não são garantias numéricas para 4,5 V. |
| [TI CD4017B/CD4022B, Rev. C](https://www.ti.com/lit/ds/symlink/cd4017b.pdf) | Contador de dez saídas; reset ativo alto, clock no 14, inibição no 13, Q8 no 9. A ligação de Q8 ao reset permite sequência de oito passos, não nove. |
| [TI SCEA046, Understanding Schmitt Triggers](https://www.ti.com/document-viewer/lit/html/SCEA046) | Figura 3 ilustra a topologia RC de oscilador inversor com Schmitt. O exemplo de lógica de outra família explica o princípio, não autoriza intercâmbio de CIs. |
| [Music From Outer Space, Wacky Sound Generator, operação](https://musicfromouterspace.com/analogsynth_new/WSG2010/wsg_page2.html) e [esquema original](https://musicfromouterspace.com/analogsynth_new/WSG2010/schematicpg1_schem.pdf) | Exemplo real de síntese com osciladores de CD40106, mistura e modulação; a alimentação e os demais componentes desse projeto são diferentes da BOM DIYexpress. Não reproduzimos o esquema. |
| [Adafruit, Four Channel Audio Passive Stereo Mixer: Circuit Diagram](https://learn.adafruit.com/four-channel-audio-passive-stereo-mixer/circuit-diagram) | Precedente de somar áudio passivamente usando impedâncias de isolamento; o protótipo DIYexpress tem dois canais mono, não é o mesmo circuito nem sua BOM. |
| [Vishay 1N4148, documento 81857](https://www.vishay.com/docs/81857/1n4148.pdf) | Marcação do cátodo e característica I/V; a tensão direta depende de corrente e temperatura. Risco de margem de limiar nos gates por diodo. |
| [TI CD4093B](https://www.ti.com/lit/ds/symlink/cd4093b.pdf) | NAND Schmitt de 2 entradas; alternativa para gate habilitável, não substituição direta do CD40106. |
| [TI CD4066B](https://www.ti.com/lit/ds/symlink/cd4066b.pdf) | Chaves bilaterais; transmissão do sinal de áudio dentro dos trilhos e limitações de impedância em condução. |
| [Princeton Technology PT2399](https://www.princeton.com.tw/en-us/Products/Multi-Media-Audio/Echo-Processor/EP-PT2399), datasheet V1.9 | Processador de eco, alimentação nominal 5 V e faixa 4,5–5,5 V. As pilhas AAA descarregam abaixo desse limite; o circuito de aplicação usa alimentação de 5 V com desacoplamento. |
| [Diodes Inc. PAM8403, datasheet](https://www.diodes.com/datasheet/download/PAM8403.pdf) | O nível de potência indicado depende de tensão, carga e distorção. Saídas em ponte, não adequadas a ligação de fone ou terra. |
| [Analog Devices MAX9744](https://www.analog.com/en/products/max9744.html) | Amplificador classe D estéreo, alimentação e modo de controle digital. Confira documentação do módulo escolhido, nunca assuma a potência nominal em qualquer fonte. |
| [Microchip MCP4725, DS20002039E](https://ww1.microchip.com/downloads/aemDocuments/documents/MSLD/ProductDocuments/DataSheets/MCP4725-Data-Sheet-20002039E.pdf) | DAC de 12 bits, alimentação 2,7–5,5 V, referência na própria alimentação, limites de carga e desacoplamento. Não é saída para fone. |

## O que mudou no projeto 2.0

- BOM composta separa placa/jumpers e suporte/pilhas; pacotes podem fornecer vários componentes. Cabos, monitor/buffer, fontes de sinal e ferramentas devem ser declarados possuídos ou orçados.
- O tremolo conta um resistor de 10 kΩ adicional para limitar corrente de entrada.
- A sirene agora alterna dois osciladores por gates de diodo complementares; a versão anterior usava injeção resistiva que podia falhar em produzir duas alturas. A BOM acrescenta 2 diodos, 1 capacitor de 10 nF e 1 resistor de 100 kΩ em relação à experiência de sirene antiga.
- O gate, tremolo e sirene continuam experimentais e não devem ser tratados como circuitos de desempenho garantido. Requerem verificação da margem dos limiares com 4,5 V reais e da carga de áudio.

## Níveis de evidência

1. **BOM / software:** cobertura aritmética dos nove esquemas e das cinco metas de carrinho. Nenhuma medição física.
2. **Modelo matemático ideal:** execute `node docs/referencias/auditoria-audio.cjs` na raiz da cópia do projeto. Modelo RC com limiares típicos, lógica ideal, diodo aproximado e cálculo de divisores/filtros. Não contém modelo de fabricante, parasitas, variação térmica, fuga de eletrolítico, carga variável ou transientes reais. É uma conferência independente de plausibilidade e não uma simulação SPICE.
3. **Simulação SPICE:** não executada. Modelos específicos e carga real ainda precisam ser definidos.
4. **Bancada física:** não executada. Valide os nove circuitos em protoboard e depois o trio E simultâneo, seguindo o checklist em Circuitos.txt, antes de considerar o produto musical funcional.

Nenhuma extensão opcional é contada automaticamente entre os nove projetos. As referências de código Adafruit são opcionais e não carregadas pelo programa. Consulte seus arquivos de licença e identificação em cada diretório.
