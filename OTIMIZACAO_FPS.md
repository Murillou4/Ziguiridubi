# Otimização de FPS do Ziguiridubi

## O problema e a meta

Os prints que motivaram o trabalho mostravam **48 FPS no zoom máximo** e **34 FPS no zoom de jogo normal**. O zoom padrão é 1× e o máximo é 3×. Com a mesma janela, 1× mostra nove vezes mais área em coordenadas do mundo. Isso aumenta o número de elementos que podem entrar em tela. A carga também depende do DPR, da resolução física e do que está visível.

A meta é sustentar **120 Hz em PCs de entrada, Android intermediário e iPhone ProMotion nos modos em que o navegador efetivamente entrega 120 Hz**. O orçamento é **8,33 ms por quadro**. Nas combinações de aparelho e navegador que entregam 60 ou 90 Hz, a meta é sustentar a cadência medida. A implementação preserva arte, resolução, limite de DPR, densidade dos efeitos, iluminação e animações.

Os números históricos abaixo foram obtidos com a versão inicial do benchmark. O relógio simulado do Playwright também alterava a cadência de `requestAnimationFrame` na cena do jogo. A rodada de 04/12/2026 usa a cadência nativa do navegador.

## Diagnóstico que orientou a primeira rodada

O diagnóstico inicial usou o build de produção que estava no ar em `d0aa2eb`, Chromium headless, rasterização por software, 1440×900, DPR 1, mesma seed, mesma câmera, dia seco e personagem parado. Em duas passagens, o zoom 1× ficou em torno de **36 FPS**, contra **59 FPS** em 3×. Em outro teste controlado, omitir temporariamente só o passe `WorldRenderer.renderIslands` aproximou o zoom 1× do teto de **59 FPS** daquele ambiente. A simulação ficou em até **0,4 ms no p95**.

A ablação foi feita em memória no navegador para atribuir custo. Ela colocou o terreno no topo da investigação. O tempo do método JavaScript registra a submissão das operações de desenho. Rasterização, composição, sincronização com a tela e apresentação também afetam quanto tempo decorre entre dois quadros.

Na checagem deste checkpoint, o benchmark mediu a versão no ar e o build desta branch em sequência. Cada caso teve um segundo de aquecimento e quatro segundos de amostra. A sessão foi desktop 1440×900, DPR 1, dia seco, personagem parado e Chromium headless.

| Zoom | FPS publicado | FPS da branch | p95 entre quadros publicado | p95 entre quadros da branch |
| --- | ---: | ---: | ---: | ---: |
| 1× | 33,6 | 37,2 | 37 ms | 33 ms |
| 3× | 60,7 | 60,6 | 24 ms | 22 ms |

O ganho em 1× apareceu nessa amostra curta. O ambiente headless por software tem cadência perto de 60 Hz e os números variam entre execuções. A validação de desempenho segue aberta para os aparelhos reais da matriz.

## O que está na branch

### Terreno, nuvens e praça

- [Terreno vivo](src/rendering/world-terrain.ts). Guarda por ilha os detalhes decorativos que passam no teste de ocupação dos recursos. A chave considera a lista do mundo e compara posição e raio dos recursos. Isso cobre troca de mapa e respawn que move o mesmo objeto. Recursos exauridos continuam ocupando a mesma área para esse cálculo, seguindo a regra original. A seleção mantém a ordem original e a atualização do vento, da interação com o jogador e do ciclo de luz.
- [Geometria do relevo](src/rendering/world-landforms.ts). Reutiliza caminhos vetoriais de superfície, borda, falésia e facetas. O [desenho do mundo](src/rendering/WorldRenderer.ts) também reaproveita a geometria da praça e as quatro camadas de cada nuvem pela identidade da sua lista de volumes. Cor, opacidade, brisa, posição e ordem ainda são avaliadas no quadro. As ilhas bloqueadas continuam recebendo opacidade nas operações originais de pintura.
- Pedrinhas, manchas, partes fixas de cogumelos e detalhes decorativos reaproveitam os caminhos locais. As partes que se movem continuam calculadas com o relógio do jogo. O cache desta rodada é de geometria vetorial, que acompanha o zoom e a resolução do Canvas.

### Seleção do que desenhar

- [Recursos](src/rendering/ResourceRenderer.ts) são filtrados em uma passagem e separados em duas listas reutilizáveis. Os mesmos limites de tela e a profundidade do pé do jogador decidem o que fica à frente ou atrás. Cada lista mantém a ordem dos nós do mundo.
- O [renderizador](src/rendering/CanvasRenderer.ts) passa os limites visíveis aos desenhos de construções, drones e efeitos. Os limites incluem saliências como placas, sombras, rotor e o dirigível. A transição de obra e a direção do drone são atualizadas mesmo fora da tela. Os efeitos continuam avançando pelo mesmo relógio, incluindo o rastro das entregas ao armazém.

### Loop, retomada e interface

- O [GameLoop](src/core/GameLoop.ts) concentra o desenho visível no `requestAnimationFrame`. O ticker assume a simulação na aba oculta e o fallback quando não há rAF. O mesmo relógio monotônico contabiliza o tempo em ambas as situações. A retomada preserva a atualização visual e reinicia a janela do contador de FPS.
- O [HUD](src/ui/HUDView.ts) evita reescrever o aviso de tempestade se a informação exibida for a mesma. O [cartão de inspeção](src/ui/WorldInspectionCard.ts) reaproveita seus elementos e só refaz o conteúdo quando seus dados mudam. A simulação evita consultar a obra próxima para um cartão que está fechado.
- As mudanças conservam o formato dos saves, o passo de simulação e as regras de produção. O diagnóstico atual orienta a próxima etapa de iluminação, rasterização ou GPU de acordo com o que o perfil mostrar.

## Como retomar em casa

```bash
git fetch origin
git switch --track origin/codex/otimizacao-fps
npm install
npx playwright install chromium
npm run typecheck
npm test
npm run build
npm run preview
```

## Itens no chão · 15/12/2026

A versão `00cd559` desenhava os contornos de cada item e suas faíscas em todos os quadros. Agora os itens do mesmo tipo compartilham a ilustração. As folhas e reflexos usam 17 variações e as faíscas usam 33 tamanhos por categoria. Altura, sombra, rotação, atração e coleta continuam individuais. Em ampliações fortes, alguns contornos podem ficar mais suaves.

Na clareira inicial, o teste coloca oito grupos de recursos fora do alcance do ímã. O cenário misto inclui madeira, pedra, minério de ferro, cristal, minério celeste e fibra. Cada amostra em Full HD usou Chrome sem janela, Intel UHD 730, DPR 1, dois segundos de aquecimento e cinco de medição. As duas rodadas finais com itens e câmera parada deram a mesma média.

| Cena a 1× | FPS em `00cd559` | FPS após o ajuste | p95 antes | p95 depois (última rodada) |
| --- | ---: | ---: | ---: | ---: |
| Sem itens | 60,0 | 60,0 | 16,8 ms | 16,9 ms |
| 32 toras | 33,0 | 60,0 | 50,0 ms | 16,8 ms |
| 160 itens variados | 15,0 | 60,0 | 83,4 ms | 16,9 ms |

Durante o zoom contínuo entre 0,25× e 3×, as médias foram 59,8 FPS com as toras e 56,6 FPS com os 160 itens. O navegador manteve o contexto de desenho nos dois casos. A medição usa `requestAnimationFrame` em uma máquina com tela de 60 Hz.

```bash
node scripts/benchmark-fps.mjs --channel chrome --profiles fullhd --scenarios start-day,wood-drops,mixed-drops --zooms 1 --motions idle --seconds 5 --warmup 2 --profile
node scripts/benchmark-fps.mjs --channel chrome --profiles fullhd --scenarios wood-drops,mixed-drops --zooms 1 --motions zoom --seconds 5 --warmup 2
```

## Zoom contínuo e vegetação · 15/12/2026

O teste anterior de caminhada mantinha o zoom fixo. Ao girar a roda, a versão `29293a2` voltava a desenhar as curvas do cenário a cada mudança de escala. As folhas também trocavam de formato quando a câmera parava.

A câmera agora reutiliza as mesmas imagens do solo, das plantas, das copas, dos minérios, das construções e dos drones durante o zoom. O atlas guarda cada planta a 3 pixels por unidade de mundo e mantém a raiz fixa durante o balanço. Na visão geral, a composição das ilhas acompanha o vento a 12 Hz. De perto, as plantas se movem a cada quadro. Se o navegador perder o contexto de um canvas auxiliar, o jogo refaz a imagem descartada no próximo uso.

O novo modo `--motions zoom` envia um evento de roda por quadro, inverte o sentido nos limites e registra a faixa percorrida em `zoomRange`. Cada amostra em Full HD usou dois segundos de aquecimento e seis segundos de medição no mesmo PC com a Intel UHD 730, Chrome sem janela, DPR 1 e tela de 60 Hz.

| Cena | FPS em `29293a2` | FPS após o ajuste | p95 após o ajuste |
| --- | ---: | ---: | ---: |
| Início de dia | 11,8 | 60,0 | 16,8 ms |
| Noite com 12 drones | 8,6 | 48,8 | 33,4 ms |
| Tempestade com 12 drones | Sem medição | 47,0 | 33,4 ms |

Os números medem intervalos de `requestAnimationFrame` durante o gesto. A apresentação a 120 Hz continua sem validação física.

```bash
node scripts/benchmark-fps.mjs --channel chrome --profiles fullhd --scenarios start-day,advanced-night,advanced-storm --motions zoom --zooms 1 --warmup 2 --seconds 6
```

Se a branch local já existir, use `git switch codex/otimizacao-fps` e atualize a partir do remoto.

Com o preview rodando, execute em outro terminal. O benchmark usa um visitante isolado e grava JSON na saída padrão.

```bash
# Comparação rápida do centro inicial em zoom padrão e máximo
node scripts/benchmark-fps.mjs --url http://127.0.0.1:4173/ --zooms 1,3 --seconds 4 --profile

# Cena móvel mais pesada, com chuva, zoom e movimento
node scripts/benchmark-fps.mjs --url http://127.0.0.1:4173/ --profiles compact --dprs 2 --scenarios advanced-storm --zooms 0.25,1,3 --motions move --seconds 10

# Diagnóstico de um cenário e capturas determinísticas em 0, 60 e 120 ticks
node scripts/benchmark-fps.mjs --url http://127.0.0.1:4173/ --scenarios advanced-night --zooms 1 --profile --trace-dir test-results/fps-trace --snapshot-dir test-results/fps-snapshots

node scripts/benchmark-fps.mjs --help
```

Para comparar com a base original, execute o mesmo script contra um build do commit `d0aa2eb`. O JSON registra seed, cenário, DPR, resolução física do Canvas, módulos carregados, dados do renderizador, taxa de controle, fps, p50/p95/p99, estimativa de quadros perdidos e tempos das etapas quando `--profile` está ativo. Compare antes e depois na mesma máquina, usando uma rodada sem instrumentação para a cadência e uma com trace para atribuir o custo.

## Validação e próximos passos

- **Verificações desta entrega.** O TypeScript e os **168 testes unitários** passaram. A checagem gráfica isolada da primeira rodada de cache do terreno comparou sete casos em Chromium, com zero pixels diferentes. Incluiu zoom aberto, DPR 1/2, transparência, luz e mudanças de posição e raio no mesmo nó.
- **Próxima medição.** Repetir a matriz em hardware com GPU ativa, no PC onde houve a queda, em um Android intermediário de 120 Hz e em um iPhone ProMotion. Usar zoom 0,25×, 1× e 3×, início e fim de jogo, câmera em movimento, noite com lanterna, tempestade, combate e drones. Conferir uma tela de 60 Hz em paralelo e medir 15 minutos no cenário móvel mais pesado para capturar aquecimento.
- **Critério para fechar a meta.** Exigir pelo menos 99% dos quadros previstos pela cadência medida, em três rodadas de 60 segundos por cenário. A 120 Hz, usar p95 de até 5 ms de trabalho da aplicação na thread principal e verificar a apresentação efetiva pelo trace. Conferir as sequências visuais com seed e relógio iguais, além de entrada e saída do campo de visão, respawn, saves e retomada de aba.
- **Se ainda faltar desempenho.** Usar o trace para decidir o próximo gargalo. Se a máscara da lanterna pesar, testar limitar o trabalho à área iluminada preservando composição e alinhamento. Se a rasterização do terreno continuar dominante, medir um protótipo WebGL2 só para essa camada. Integrar a aceleração apenas depois de medir composição e verificar paridade visual. Considerar índice espacial de colisão e sombras se os tempos de simulação justificarem.
- **Publicação.** Esta entrega é um checkpoint de Git. A etapa seguinte de publicação é testar o build candidato em um canal de prévia do Firebase. Promover o build validado para a versão principal depois que a matriz física passar.

## Continuação no PC · 04/12/2026

A branch recebeu a versão de `main` em `255a99e`, incluindo o cache de rasterização do chão e das copas, a máscara de luz limitada à área da lanterna e as atualizações de combate. O vento da grama reaproveita as fases fixas de cada tufo e os cogumelos reaproveitam seus contornos. A resolução e os efeitos seguem nas configurações originais. O loop usa `requestAnimationFrame` durante o jogo visível e limita o tempo de recuperação da simulação por quadro.

O benchmark com cadência nativa manteve a hora civil fixa, usou a mesma seed e estimou os quadros perdidos sobre a duração total da amostra. O PC tinha i3-10100F, GTX 1050 Ti e tela de 75 Hz. Cada cenário rodou no Chrome com aceleração ativa, dois segundos de aquecimento e oito de medição. A referência da página de controle ficou em 75,2 Hz.

| Cenário | Zoom | Branch original (`fe05c34`) | Build integrado |
| --- | ---: | ---: | ---: |
| Início de dia, desktop | 1× | 74,9 FPS | 75,0 FPS |
| Início de dia, desktop | 0,25× | 74,9 FPS | 75,0 FPS |
| Noite avançada, desktop | 1× | 74,6 FPS | 74,8 FPS |
| Noite avançada, desktop | 0,25× | 74,6 FPS | 75,0 FPS |
| Tempestade com movimento, viewport emulada, DPR 2 | 1× | 74,9 FPS | 74,0 FPS |
| Tempestade com movimento, viewport emulada, DPR 2 | 0,25× | 75,0 FPS | 75,0 FPS |

O p95 dos intervalos entre callbacks ficou entre 13,4 e 13,5 ms. A amostra curta da tempestade em zoom 1× teve um intervalo de 93,3 ms. Ao repetir esse cenário por 60 segundos, o build integrado registrou **74,95 FPS**, p95 de 13,4 ms e perda estimada de 0,31%, sem erros da página. As amostras descrevem a cadência de callbacks na tela de 75 Hz. A meta de 120 FPS em apresentação efetiva segue aberta na matriz física, incluindo Android e iPhone.

No Chromium headless com rasterização por software, o zoom 0,25× foi de **44,1 para 50,0 FPS** de dia e de **27,5 para 37,1 FPS** à noite. O p95 noturno caiu de 50,0 para 33,4 ms. São amostras de sete segundos na mesma máquina, úteis para comparar a carga de renderização por software.

Em um diagnóstico noturno separado, a cena registrou **37,3 FPS**. Omitir apenas o terreno durante a amostra elevou a marca a **53,9 FPS**. Omitir todo o desenho do Canvas chegou aos **60,0 FPS** de referência. Os dois cortes foram temporários e serviram para atribuir o custo no perfil por software.

O build e os 187 testes unitários passaram. Os testes de navegador selecionados tiveram 14 aprovações e dois casos exclusivos do perfil complementar. Na comparação do último ajuste de terreno, quatro das seis capturas foram idênticas. Nas duas restantes, as diferenças ficaram na área ocupada por uma borboleta em movimento.

## Capacidade de desenho sem limite de quadros

O modo `--uncapped` mede o intervalo entre retornos do renderizador Canvas, com o limitador de quadros do Chromium desativado. A referência é **120 FPS** e **8,33 ms por quadro**. A média mede a capacidade de desenho e o p95 mostra a regularidade. O trace de composição é uma medição separada.

```bash
node scripts/benchmark-fps.mjs --uncapped --headed --channel chrome --scenarios advanced-night --zooms 0.25 --seconds 8 --warmup 2 --runs 3
```

O terreno reaproveita o desenho de ornamentos estáticos em um cache com limite de pixels, usando a escala do quadro. A ordem de pintura, a transparência das ilhas e a ocupação dos recursos continuam valendo. Grama, juncos e flores continuam animados. Quando cabe uma camada só, terreno e ornamentos estáticos são pintados juntos. O zoom que excede o limite do cache usa os caminhos vetoriais. O recorte da vegetação é dispensado quando seus limites completos de animação cabem na ilha com margem para a suavização de bordas. Essa verificação é feita por superfície e reaproveitada quando recursos reaparecem.

Na GTX 1050 Ti, a noite avançada em zoom 0,25× saiu de **101–104 para 123–130 FPS** de desenho nas amostras comparáveis. O p95 final ficou em **13,5–13,7 ms**, acima do orçamento de 8,33 ms. Na rasterização por software, a mesma cena chegou a **35 FPS** na rodada final.

## Intel UHD 730 em Full HD · 15/12/2026

No i5-12400T com Intel UHD 730, o build local foi comparado ao commit `2d433c6` com a mesma seed, DPR 1, personagem em movimento e zoom 1×. O Chrome 158 rodou em modo headless, sem áudio, com rasterização e composição aceleradas. A tela estava em 60 Hz. Cada cena teve 2 s de aquecimento e 4 s de medição em 1920×1080.

| Cena | FPS antes | FPS depois | p95 entre quadros depois |
| --- | ---: | ---: | ---: |
| Início de dia | Amostra inválida | 60,0 | 16,8 ms |
| Noite com 12 drones | 17,3 | 57,0 | 33,1 ms |
| Tempestade com 12 drones | 16,8 | 55,8 | 33,3 ms |

O Canvas perdeu o contexto na amostra diurna da base. O script agora sinaliza a perda e ignora retornos sem desenho enquanto a superfície está suspensa. As três amostras do build otimizado terminaram sem perda de contexto. A tabela mede a cadência de `requestAnimationFrame`. Uma tela de 60 Hz não permite verificar a apresentação de 120 quadros distintos por segundo.

Com o mesmo percurso à noite em Full HD, o zoom 0,25× atingiu 56,0 FPS e o zoom 3× atingiu 49,3 FPS. A tempestade na janela compacta emulada de 390×667 com DPR 2 atingiu 57,8 FPS no zoom 1×. Todas essas medições usaram o mesmo PC. A validação em celulares físicos continua pendente.

Com `--uncapped` no mesmo percurso em Full HD a 1×, as médias de retornos do Canvas foram 92,6 por segundo no início, 56,0 à noite e 46,0 na tempestade. Houve intervalos longos entre grupos de retornos, com p95 de 63,0 a 74,2 ms. O modo altera o agendamento do Chromium e a apresentação na tela precisa de uma medição separada. O teste não confirmou a meta de 120 FPS.

O terreno usa uma margem ao redor da câmera para reaproveitar o recorte durante a caminhada. A escala de desenho determina a estratégia. Até 1,2 pixel físico por unidade do mundo, parte do movimento da vegetação usa sprites e a paisagem é atualizada 8 ou 12 vezes por segundo. As pontes estáveis em escala até 1,5 atualizam o balanço em 6 a 12 Hz. Isso pode suavizar detalhes pequenos e mudar o movimento do cenário. A câmera, o personagem, a simulação, os efeitos de coleta e as peças móveis das máquinas continuam acompanhando os quadros do jogo. Em zoom alto, o cache guarda a porção visível do solo e mantém a vegetação vetorial.

Para repetir, sirva um build de produção em 127.0.0.1 na porta 4173 e use o mesmo script nas duas versões.

```bash
node scripts/benchmark-fps.mjs --channel chrome --profiles fullhd --scenarios start-day,advanced-night,advanced-storm --motions move --zooms 1 --warmup 2 --seconds 4
```
