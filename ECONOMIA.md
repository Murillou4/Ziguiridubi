# Referência da economia · M0-03

Registrada em 21/11/2026 a partir do jogo no commit `a476fca`. Os valores usam os atributos base, sem especialização, com as liberações necessárias a cada cenário. O saldo inicial é de 15 moedas. Os cenários medem rendimento por nó, por janela de simulação ou por entrega. Eles não estimam a participação de cada atividade numa partida completa.

## Coleta e mineração manual

O Cristal Etéreo vende por **145 moedas por unidade**. Com Favor do Mercador nível 1 (+15%), a venda de uma unidade paga 167 moedas após o arredondamento. A venda de excedentes usa a reserva configurada, que começa em cinco unidades por material.

| Nó | Poder mínimo da ferramenta | Golpes sem crítico | Unidades coletadas | Moedas na venda |
| --- | ---: | ---: | ---: | ---: |
| Carvalho do Vale | 1 | 3 | 4 | 8 |
| Rocha de Ardósia | 1 | 4 | 5 | 15 |
| Veio de Ferro | 2 | 5 | 6 | 42 |
| Cristal Etéreo | 3 | 6 | 7 | 1.015 |

O cenário começa ao lado do nó e usa a ferramenta no poder mínimo. Cada golpe normal solta uma unidade e o último solta uma a mais. Um nó de cristal rende cerca de 24 vezes o valor de um veio de ferro. A comparação por nó deixa de fora o deslocamento, a espera pelo respawn e o custo das liberações.

## Produção automática

As máquinas processam materiais enquanto o jogador está perto. O upgrade de automação permite operar à distância. A tabela mede 10 segundos de simulação com uma máquina ativa por vez, insumos disponíveis, velocidade base e rendimento de uma unidade por ciclo. O valor agregado é a venda da produção menos a venda direta dos insumos consumidos.

| Máquina | Receita por unidade | Produção em 10 s | Venda da produção | Valor agregado |
| --- | --- | ---: | ---: | ---: |
| Serraria Manual | 2 madeiras → 1 tábua | 5 | 45 | +25 |
| Fornalha de Pedra | 2 minérios de ferro → 1 lingote | 4 | 96 | +40 |
| Oficina de Engrenagens | 2 lingotes + 2 tábuas → 1 engrenagem | 3 | 165 | −33 |

Por ciclo, a serraria agrega 5 moedas e a fornalha agrega 10. A engrenagem vende por 55 moedas e consome insumos que venderiam por 66, uma diferença de −11. Engrenagens também são insumos de contratos e expedições.

Com um drone de cada tipo, as pontes liberadas e um nó em posição fixa por tipo, foram entregues 11 unidades nos primeiros 15 segundos de simulação.

| Drone | Entrega ao armazém | Moedas após venda |
| --- | ---: | ---: |
| Madeira | 3 | 6 |
| Pedra | 4 | 12 |
| Ferro | 2 | 14 |
| Cristal | 2 | 290 |
| **Total** | **11** | **322** |

O cristal responde por 90% do valor vendido nesse cenário. O rendimento dos drones depende da distância ao armazém, da oferta de nós e da capacidade de carga. Drones e máquinas entregam materiais ao armazém. A receita da tabela entra no saldo na venda.

## Contratos

O prêmio em moedas compara a entrega com a venda direta dos mesmos materiais. Plantas Técnicas não têm preço de venda e são contabilizadas à parte.

| Contrato | Materiais | Venda direta | Pagamento | Diferença | Plantas |
| --- | --- | ---: | ---: | ---: | ---: |
| Carpintaria da Vila | 8 tábuas + 6 madeiras | 84 | 95 | +11 | 1 |
| Muralha do Jardim | 12 pedras + 6 tábuas | 90 | 110 | +20 | 1 |
| Ferreiro do Vale | 6 lingotes + 8 tábuas | 216 | 210 | −6 | 1 |
| Relojoeiro Celeste | 4 engrenagens + 6 lingotes | 364 | 360 | −4 | 2 |
| Frota a Vapor | 2 núcleos de vapor + 5 engrenagens | 465 | 540 | +75 | 2 |
| Observatório Astral | 3 cristais etéreos + 4 engrenagens | 655 | 720 | +65 | 3 |

Frota a Vapor e Observatório Astral entram no sorteio a partir da fase 4. Ferreiro e Relojoeiro pagam menos moedas que a venda direta, com uma e duas Plantas Técnicas, respectivamente.

Os cenários deixam de fora os custos de construção e melhorias. As expedições do dirigível também ficam fora das comparações acima. Elas são outra fonte de renda, com pagamentos base de 160, 480 e 1.350 moedas e recompensas em materiais.

Execute a referência com `npm test -- tests/gameplay/EconomyBalance.test.ts`.

## M2-01 · Produção e receita de drones de cristal

Simulação de 21/11/2026 com os sistemas atuais de mundo, drones e venda. Para cada combinação de frota e perfil, rodei as mesmas 24 seeds de mundo (1 a 24), da primeira decolagem até 30 minutos, em passos de 50 ms. Cada cenário começou com a Ponte Oeste e a Estação de Drones prontas e com o estoque de cristais zerado. Os drones partiram de seus pontos iniciais e trabalharam nos nós gerados da Ilha de Cristal, com respawn ativo. A receita é bruta, calculada numa venda única no fim da janela, com os cristais já entregues. Cada venda foi executada numa cópia do estado para medir o saldo sem interromper a simulação. A carga em trânsito é medida separadamente pelo script.

| Perfil | Velocidade e carga | Preço e bônus |
| --- | --- | --- |
| Base | Velocidade base e 2 cristais por carga. | 145 moedas por cristal. |
| Engenheiro | Engenheiro de Automação, Coração Celeste e Navegação de Drones. Velocidade base do drone ×2,2 e carga de 6, com +20% no retorno. | Carta de Crédito do Vale nível 4. Multiplicador ×1,60 e 232 moedas por cristal. |
| Artesão | Artesão Mestre, Coração Celeste e Navegação de Drones. Velocidade base do drone ×1,5 e carga de 4, com +20% no retorno. | Carta de Crédito do Vale nível 4 e bônus do Artesão. Multiplicador ×1,95, com arredondamento no total do lote. |

### Cristais entregues e venda direta

Cada célula mostra a média de **cristais / moedas**, com moedas arredondadas para exibição. São cinco cortes da mesma sessão por seed. Os valores do perfil base usam o preço de 145 moedas confirmado na M0-03.

| Perfil | Drones | 15 s | 1 min | 5 min | 15 min | 30 min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Base | 1 | 2,0 / 290 | 9,2 / 1.329 | 45,8 / 6.646 | 135,1 / 19.587 | 266,5 / 38.643 |
| Base | 2 | 4,0 / 580 | 14,8 / 2.139 | 70,3 / 10.198 | 206,3 / 29.918 | 406,4 / 58.930 |
| Base | 3 | 6,0 / 870 | 24,3 / 3.528 | 130,4 / 18.910 | 383,2 / 55.559 | 759,7 / 110.152 |
| Engenheiro | 1 | 11,3 / 2.610 | 46,0 / 10.672 | 232,3 / 53.882 | 696,3 / 161.530 | 1.387,8 / 321.958 |
| Engenheiro | 2 | 12,0 / 2.784 | 54,3 / 12.586 | 273,8 / 63.510 | 821,0 / 190.472 | 1.637,3 / 379.842 |
| Engenheiro | 3 | 12,0 / 2.784 | 58,0 / 13.456 | 293,5 / 68.092 | 878,5 / 203.812 | 1.751,3 / 406.290 |
| Artesão | 1 | 4,0 / 1.131 | 20,5 / 5.797 | 100,2 / 28.322 | 295,3 / 83.482 | 584,8 / 165.338 |
| Artesão | 2 | 6,0 / 1.697 | 36,8 / 10.415 | 192,5 / 54.430 | 576,0 / 162.864 | 1.147,3 / 324.385 |
| Artesão | 3 | 6,0 / 1.697 | 40,8 / 11.522 | 206,3 / 58.317 | 613,3 / 173.397 | 1.219,3 / 344.743 |

### Frequência de entrega e venda de excedentes

Para medir lotes curtos, usei as 29 janelas de um minuto após o primeiro minuto de cada seed. Pelo menos 90% dos 696 minutos de cada combinação entregaram até o volume indicado no P90. A faixa de 30 minutos é o menor e o maior estoque entre as 24 seeds. A última coluna usa uma venda de excedentes no fim de 30 minutos com a reserva padrão de 5 cristais.

| Perfil | Drones | Cristais/min · média | P90 por minuto | Pico por minuto | Faixa de cristais em 30 min | Moedas por excedentes em 30 min · média |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Base | 1 | 8,9 | 10 | 12 | 256–274 | 37.918 |
| Base | 2 | 13,5 | 16 | 18 | 394–422 | 58.205 |
| Base | 3 | 25,4 | 30 | 30 | 738–786 | 109.427 |
| Engenheiro | 1 | 46,3 | 48 | 54 | 1.344–1.416 | 320.798 |
| Engenheiro | 2 | 54,6 | 60 | 72 | 1.602–1.668 | 378.682 |
| Engenheiro | 3 | 58,4 | 60 | 96 | 1.722–1.824 | 405.130 |
| Artesão | 1 | 19,5 | 22 | 24 | 574–600 | 163.924 |
| Artesão | 2 | 38,3 | 42 | 42 | 1.128–1.164 | 322.971 |
| Artesão | 3 | 40,6 | 42 | 48 | 1.200–1.254 | 343.329 |

- Com a reserva padrão, nos primeiros 15 segundos o perfil base vendeu zero excedentes com 1 ou 2 drones e 1 cristal por 145 moedas com 3 drones.
- O terceiro drone elevou a produção de 30 minutos em **87% no perfil base**, **7% no Engenheiro** e **6% no Artesão**, em relação à frota de dois. A comparação usa o mesmo conjunto de mapas em todas as frotas.
- Para ensaiar a demanda da M2-02, a frota de três drones entregou até 30 cristais num minuto no perfil base e até 96 no Engenheiro. No Engenheiro com três drones, o P90 em 5 minutos foi de 300 cristais, e o estoque máximo em 30 minutos foi de 1.824. Esses volumes permitem testar vendas sucessivas e liquidações acumuladas em escalas diferentes.

Os cenários representam tempo de simulação com a partida aberta e coleta exclusiva pela frota de cristal. A receita é bruta e os custos de aquisição e liberações ficam fora dos totais.

Reproduza os cenários com `node scripts/simulate-crystal-income.mjs`. O script retorna as médias, medianas, P90 e extremos de entregas, carga em trânsito, vendas diretas e vendas de excedentes. Duas execuções produziram o mesmo resultado. Os 111 testes unitários passaram, incluindo a referência econômica da M0-03.

## M2-02 a M2-06 · Demanda e reputação

O preço de cada recurso depende do volume recente vendido. Para cristal, os primeiros dez itens mantêm o preço cheio e os sessenta seguintes descem até 35% do valor base. O valor do lote soma as faixas percorridas. A pressão é independente por recurso, fica no save e se recupera em até 150 segundos simulados. A cotação do Mercador e a cobrança usam a mesma regra.

Nos 24 mapas da simulação, a venda ao fim de 30 minutos rendeu em média 17.232, 24.510 e 42.636 moedas com 1, 2 e 3 drones básicos. Com Engenheiro, o mesmo recorte rendeu 118.778, 139.017 e 147.401 moedas. O preço inicial de 145 e o piso arredondado de 51 foram testados com vendas sucessivas e recarga. O [relatório do mercado](playwright-report/m2-validado/index.html) confirma a cotação, o pagamento, a recuperação e a primeira prospecção nos dois perfis de navegador.

Toda entrega dá reputação. Parceiro abre prospecções e Entreposto. Provedor abre contratos de expedição e descontos nas pesquisas sinalizadas. Comendador abre a rota da Liga. O quadro mantém três ofertas, com até dois objetivos especiais.
