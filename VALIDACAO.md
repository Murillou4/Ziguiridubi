# Validação do Ziguiridubi — 21/11/2026

Validação local do commit `a476fca` em Windows com Node.js `24.15.0` e Playwright `1.65.1`. O diretório de trabalho já tinha uma edição no checklist HTML.

## Verificações automatizadas

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | Passou. |
| `npm test` | 72 testes passaram em 19 arquivos. |
| `npm run build` | Passou. O Vite gerou `dist/`, incluindo o áudio de chuva. |
| `npm run test:e2e` | 1 passou, 10 falharam por timeout e 7 foram pulados pela configuração dos cenários. Essa execução começou junto com as demais verificações. |
| `npm run test:e2e -- --workers=1 --output=test-results/serial` | 10 passaram, 1 falhou e 7 foram pulados. Os 8 cenários executados no desktop passaram. |
| `npm run test:e2e -- --project=mobile-chromium -g 'exibe os controles touch' --workers=1 --repeat-each=3 --output=test-results/touch` | 3 de 3 passaram no Chromium com toque emulado. |

Relatórios locais do Playwright: [execução padrão](playwright-report/index.html), [execução com um worker](playwright-report/serial/index.html) e [repetições do cenário touch](playwright-report/touch/index.html).

## Rodada jogável

Joguei como visitante no Chromium desktop, usando o build de produção servido com `npm run preview`. Usei WASD para andar, clique e Espaço para golpear, derrubei uma árvore, quebrei uma pedra e recolhi os materiais. A chuva apareceu visualmente durante a rodada.

Abri a obra da Serraria Manual e depositei 4 das 6 madeiras. A obra ficou em 67%. Salvei pelo menu, recarreguei a página e retomei com 15 moedas, 5 pedras e a obra nos mesmos 67%, confirmados ao reabri-la com `E`.

## Antes de expandir

1. **Estabilizar o E2E de toque.** A execução com um worker falhou na linha 174 de `e2e/game-smoke.spec.ts`. O teste tenta ler `dashTimer > 0` após o toque. O temporizador fica positivo por apenas 180 ms e, na falha, já estava negativo, o que indica que o dash chegou a rodar. As três repetições isoladas passaram. Verificar o deslocamento ou o estado de recarga do HUD oferece uma janela de observação maior. O mesmo cenário lê o temporizador curto do golpe e merece o mesmo cuidado.
2. **Confirmar a suíte completa após ajustar a asserção.** A primeira execução teve timeouts de preparação de página, navegação e interação. Na execução isolada com um worker, esses timeouts desapareceram. A causa da diferença entre as execuções ficou em aberto.

A rodada cobriu o início da progressão de visitante até a obra parcial. Ficaram fora da validação jogável o login Google, a sincronização com o Firebase, o áudio ouvido em jogo, a progressão avançada e o toque em aparelho físico.

## M0-02 · Clima, fauna e sorteios

Auditoria local do mesmo commit. Os 72 testes unitários passaram novamente. O teste de navegador usou Chromium desktop com fuso `America/Sao_Paulo`, relógio controlado e pontes liberadas para inspecionar as quatro ilhas. O retorno à aba foi exercitado disparando o evento `visibilitychange`. As capturas foram verificadas no canvas.

| Tarefa | Critérios verificados |
| --- | --- |
| #14 · Dia/noite e fauna | O jogo abriu no amanhecer pelo horário local. Foram conferidos 06h30, 12h, 17h45, 23h59 e 00h01, com céu contínuo na meia-noite e terreno, caminhos e recursos legíveis nos zooms 0,52× e 1,35×. A configuração de horários mostrou borboletas e pássaros na Clareira, gaivotas e andorinhas na Doca, lebres e ouriços na Colina e mariposas e corujas na Ilha de Cristal à noite. Os testes unitários confirmam a transição gradual de presença nas bordas dos horários. |
| #16 · Chuva e reações da fauna | Os testes unitários percorreram episódios com picos de garoa, chuva moderada e chuva forte. No navegador, a tempestade controlada passou por 0 → 1 → 2 → 3 → 2 → 1 → 0, com gotas, respingos e redução da luminosidade. Animais buscaram abrigo, os expostos correram ou voaram ao relâmpago e a volta foi escalonada. O primeiro trovão seguiu o relâmpago em cerca de 2,35 s de simulação. A Web Audio API decodificou o MP3 de 8,25 s e iniciou o loop de chuva e a fonte do trovão. A mixagem e o volume percebido em alto-falantes ficaram fora do teste. |
| #17 · Posição e respawn dos recursos | Foram verificados 100 mapas distintos, com 6.600 posições iniciais e 6.600 respawns. O sorteio inicial manteve as quantidades por ilha e combinou pontos isolados com pares. Em ambos os sorteios, os nós ficaram dentro da área caminhável, com margem de aproximação, entradas e acessos livres e sem aglomerados de três nós. Cada respawn preservou tipo e ilha e moveu o nó pelo menos 72 unidades. Um nó usou a tentativa adicional de 250 ms prevista quando a primeira busca termina sem posição válida. |

### Sistemas a ampliar

| Sistema existente | Ampliação prevista |
| --- | --- |
| `GameClock` e `RainCycle` | O relógio local fornece período, paleta e iluminação. A chuva tem RNG injetável e avança pela simulação. M5-01 e M5-02 partem do nível 3 para adicionar ameaças, ligar frequência e intensidade à progressão e dar avisos no HUD. |
| `CanvasRenderer`, `WorldRenderer`, `world-terrain` e `WeatherAudio` | M5 reaproveita iluminação, chuva, relâmpagos, som e reações de abrigo. A configuração de espécies e horários em `config/world.ts` pode receber a fauna das novas ilhas de M6. M4 usa a direção de arte da fauna para os inimigos, que terão comportamento e colisão próprios. |
| `WorldSystem` e `config/world.ts` | M0-04 injeta RNG no sorteio de recursos, hoje feito com `Math.random`. M6 amplia a configuração de recursos por ilha e usa a seed reproduzível na Ascensão. O gerador pode reaproveitar as regras de área caminhável, exclusão de acessos, distância mínima e respawn. |

## M0-06 · Fechamento da base para expansão

Validação da árvore de trabalho em 21/11/2026, incluindo a referência de [economia](ECONOMIA.md) da M0-03 e a seed da M0-04. Os [critérios de fechamento e sistemas a reaproveitar por lote](ARCHITECTURE.md#12-critérios-de-fechamento-dos-lotes-de-expansão) cobrem M1 a M7.

| Cenário | Resultado |
| --- | --- |
| Jornada curta | O Chromium executou controles, obras, estoque e restauração da construção parcial. O cenário avançado partiu de uma conta visitante na fase 4 com materiais preparados. A Cidadela informou que exigia fase 5, a conclusão da Ponte Oeste abriu a rota e o retorno foi avisado após 86 segundos simulados. Ao recarregar, o banner manteve o botão de resgate. Um único resgate creditou 1 Relíquia Ancestral e 1.350 moedas, avançou para a fase 6 e persistiu esse estado. |
| Automação em 15 minutos simulados | O cenário E2E produziu um lote exato de 3 tábuas e verificou pausa, retomada e continuidade das entregas dos lenhadores. O balanço de madeira fechou com a produção e as entregas. A carga em trânsito entrou uma vez no save local e no código exportado. A recarga restaurou os materiais no armazém, recriou os drones com carga vazia e manteve visível o aviso de retorno da Vila das Nuvens. |
| Todos os tipos de drone | No build de produção, uma segunda simulação usou seed 42, as pontes liberadas, três drones por tipo e especialização Engenheiro de Automação. Os 12 drones entregaram nas duas metades da sessão. Foram entregues 1.101 madeiras, 1.232 pedras, 640 minérios de ferro e 654 cristais. As 3.627 unidades bateram com o estoque e o contador de coleta, com outras 11 unidades em trânsito incluídas apenas no snapshot da partida ativa. |
| Saves e recuperação | A suíte cobriu saves sem seed, sementes válidas e inválidas, exportação/importação, recarga e o gateway simulado da nuvem com checkpoint offline, conflito de versões e repetição de escrita após perda da resposta. O retorno do dirigível agora solicita um checkpoint, e o estado da expedição é limpo antes de persistir a recompensa e o avanço de fase. |
| Feedback | A interface mostrou o bloqueio da rota, avisos de decolagem e retorno e resgate no HUD. O teste unitário verificou os dois eventos de buzina, um na partida e outro no retorno. A direção visual da Clareira foi conferida em captura do Chromium. A auditoria anterior cobriu chuva, trovão, fauna e legibilidade das ilhas. |

A sessão longa avançou pelo loop real do jogo em passos de simulação no navegador. Os cenários avançados usaram estoques e construções preparados. Login Google, Firebase real, áudio ouvido em alto-falantes, aparelho móvel físico e 15 minutos em tempo de parede ficaram fora desta rodada. Nós e drops continuam sendo estado de execução. O save com seed recria a distribuição inicial e o snapshot conserva materiais que já chegaram ao inventário ou foram recolhidos pelo drone.

**Verificações automatizadas.** Typecheck, build e os 99 testes unitários passaram. O [E2E serial](playwright-report/m006-final/index.html) teve 12 cenários aprovados e 9 pulados pela configuração. O único cenário que falhou esperava 9 pedras enquanto o drone do próprio teste continuava coletando. A preparação passou a pausar novas coletas e permitir só a entrega da carga em curso. O cenário corrigido [passou em execução isolada](playwright-report/m006-upgrades/index.html). Também foram substituídas as asserções de temporizadores curtos de golpe e dash por efeitos observáveis após a ação.

## M1-01 · Progressão de Relíquias Ancestrais

A Cidadela Celeste mantém o custo de 6 engrenagens e 3 cristais etéreos, a duração base de 85 segundos e o pagamento base de 1.350 moedas e 1 Relíquia Ancestral. O Coração Celeste é forjado uma vez na bancada, em **Melhorias → Especiais**, por 1 relíquia, 4 cristais etéreos e 900 moedas. Depois da forja, duas melhorias de nível único passam a aceitar relíquias.

| Melhoria | Custo | Efeito |
| --- | --- | --- |
| Velame Ancestral | 1 Relíquia Ancestral + 2 engrenagens | Aumenta em 20% a velocidade das próximas expedições. A Cidadela passa de 85 para 71 segundos sem especialização. |
| Bússola de Âmbar | 1 Relíquia Ancestral + 2 cristais etéreos | Aumenta em 20% as moedas do resgate. A Cidadela passa de 1.350 para 1.620 moedas sem especialização. |

Os bônus acumulam com a especialização Magnata Aéreo. A duração de expedições já iniciadas é preservada. Os dois níveis ficam no mapa de melhorias do save. Saves anteriores recebem níveis zero para as novas melhorias e mantêm o nível existente do Coração.

Typecheck, build e os 101 testes unitários passaram. No [build de produção executado em Chromium desktop](playwright-report/m101/index.html), um cenário jogou quatro expedições com tempo acelerado e materiais iniciais preparados. Validou o desbloqueio da primeira relíquia, as compras pela interface, o HUD, o save recarregado e o resgate com os dois bônus. Os dois cenários de regressão de expedição e automação da M0-06 também passaram nesse build.

## M1-02 · Árvore lendária

O Coração Celeste abre dois ramos em **Melhorias → Lendárias**. Cada marco permanente exige o nível 1 da melhoria do próprio ramo.

| Melhoria | Custo por nível | Resultado |
| --- | --- | --- |
| Maestria de Coleta | Nv. 1 · 1 relíquia + 2 cristais. Nv. 2 · 1 relíquia + 4 cristais. Nv. 3 · 2 relíquias + 6 cristais. | +1, +2 ou +3 materiais ao esgotar um nó pela coleta do jogador. O bônus soma ao rendimento do Coração Celeste e não entra nas entregas dos drones. |
| Engenharia Ancestral | Nv. 1 · 1 relíquia + 2 engrenagens. Nv. 2 · 1 relíquia + 4 engrenagens. Nv. 3 · 2 relíquias + 6 engrenagens. | +15%, +30% ou +45% sobre a velocidade de refino das três máquinas. As receitas, lotes e pausas seguem as regras existentes. |
| Expansão Celeste | 1 relíquia + 5 cristais + 1 Núcleo de Vapor. | Marco de compra única para o acesso da região de M6. |
| Núcleo de Automação | 1 relíquia + 2 engrenagens + 2 Núcleos de Vapor. | Marco de compra única para os módulos de drones de M3. |

Os quatro níveis são gravados em `GameState.upgrades`. Os saves anteriores recebem nível zero para as novas entradas. Os marcos já podem ser adquiridos e persistem para uso pelos sistemas de M3 e M6.

Typecheck, build e os 104 testes unitários passaram. Os testes unitários conferiram rendimento nos três níveis, um ciclo real de refino, o limite de lote, os pré-requisitos e a compatibilidade de saves. No [build de produção](playwright-report/m102-tree/index.html), o fluxo da bancada passou em Chromium desktop e mobile emulado com materiais e fase preparados. A simulação foi pausada no cenário de interface para isolar compras e recarga depois que a primeira rodada de desktop atingiu o timeout. A [regressão da M1-01](playwright-report/m102/index.html) também passou.

## M1-03 · Pesquisas com Plantas Técnicas

Os upgrades existentes consomem **7 Plantas Técnicas** ao todo. Lente de Precisão Crítica consome 3, Polias & Transmissão consome 1 e Refino Sem Desperdício consome 3. Os contratos continuam pagando 1 a 3 plantas por entrega. A aba **Melhorias → Pesquisas** usa o mesmo saldo e grava avanços no mapa `GameState.research`, independente de `GameState.upgrades`.

| Pesquisa | Plantas | Pré-requisitos | Efeito |
| --- | ---: | --- | --- |
| Reaproveitamento de Materiais | 2 | Oficina de Engrenagens | Cada ciclo da oficina custa 1 tábua e 2 lingotes. |
| Navegação de Drones | 3 | Reaproveitamento e Estação de Drones | Retorno ao armazém 20% mais rápido. |
| Cartografia Celeste | 3 | Reaproveitamento e Cais do Dirigível | O Arquipélago de Cristal custa 3 engrenagens e 8 lingotes. |

Cada pesquisa é paga uma vez. Saves antigos começam com as pesquisas pendentes e conservam seu saldo de plantas. O sistema de pesquisa cuida da compra e da persistência. Máquina, drone e dirigível aplicam os efeitos nos seus próprios sistemas.

Typecheck, build e os 108 testes unitários passaram. No [build de produção](playwright-report/m103/index.html), o Chromium desktop e mobile emulado entregou três contratos preparados, ganhou oito plantas, comprou as pesquisas e recarregou a partida. Depois da recarga, o dirigível partiu com três engrenagens e a oficina produziu uma com uma única tábua. O teste unitário mediu o retorno dos drones e conferiu a entrega da carga. A regressão da árvore lendária também passou nos dois perfis.

## M1-04 · Três objetivos após a fase 6

O menu **Projetos → Objetivos do Vale** mostra as etapas e recompensas. Para avançar, forje o Coração Celeste e abra a ponte da ilha correspondente. A seta da etapa rastreada aponta para a ponte, o local, o Mercador ou o Cais. O jogador pode interagir no local pelo contexto de teclado, toque ou clique no marco.

| Objetivo | Atividades | Recompensas adicionais |
| --- | --- | --- |
| Observatório Ancestral · Ilha de Cristal | Reparar a base com pedra e lingotes e montar a lente com cristais e engrenagens. | 150 moedas pela base. Mais 250 moedas e 2 Plantas Técnicas pela lente. |
| Jardim da Doca · Doca dos Ventos | Preparar os canteiros com madeira e pedra e entregar dois contratos ao Mercador. | 70 moedas na preparação, 120 no primeiro contrato e 220 moedas + 2 Plantas Técnicas no segundo. |
| Estação de Sinais · Colina de Ferro | Inspecionar a estação, resgatar uma expedição do Arquipélago de Cristal e voltar com 2 Plantas Técnicas e 2 Núcleos de Vapor. | 1 Planta Técnica na inspeção, 180 moedas + 1 Núcleo de Vapor no resgate e 250 moedas na instalação. O farol dá +10% de velocidade às próximas expedições. |

Os três locais mudam de aparência conforme as etapas avançam. O mapa de nós mantém a geração anterior, com os locais instalados nas áreas já reservadas nas saídas das pontes. O save registra o avanço e o objetivo rastreado. Contratos e expedições creditam a etapa antes de gravar o mesmo checkpoint da ação, junto com as recompensas habituais.

Typecheck, build e 111 testes unitários passaram. Os [dois E2E do build final](playwright-report/m104-final/index.html) completaram as oito etapas no Chromium desktop e mobile emulado, recarregaram no meio da restauração e conferiram o saldo após nova recarga. O desktop atravessou a Ponte Oeste pelo teclado e o mobile usou o botão Interagir. Os cenários partiram da fase 6 com materiais preparados, usaram posições próximas aos outros dois locais e aceleraram a expedição. As capturas registraram os três locais concluídos. O [cenário anterior do Coração Celeste](playwright-report/m104/index.html) também passou.

## M1-05 · Ciclo integrado de endgame

O [cenário integrado](e2e/endgame-objectives.spec.ts) começa na fase 5 com obras, materiais e níveis iniciais de melhorias preparados. A partida começa sem o Coração Celeste e sem relíquias. As ações de partida, resgate, forja, compras, contratos e avanços são feitas pelos controles e menus do jogo.

| Ponto da jornada | O que o cenário confere |
| --- | --- |
| Cidadela e Coração | A primeira Cidadela leva 85 segundos simulados, rende 1 relíquia e abre a fase 6. Os três objetivos aguardam o Coração Celeste. A forja gasta a primeira relíquia e abre suas etapas. |
| Relíquia seguinte | A segunda Cidadela financia o Velame Ancestral. A viagem seguinte ao Arquipélago de Cristal leva 46 segundos, em vez de 55. |
| Plantas Técnicas | A bancada consome as 7 plantas originais na Lente de Precisão Crítica, Polias & Transmissão e Refino Sem Desperdício. Os contratos e objetivos entregam outras 10. O cenário gasta 8 nas três pesquisas e 2 no farol. |
| Objetivos e recarga | O cenário atravessa a Ponte Oeste no desktop, recarrega durante a restauração do observatório, entrega os contratos do jardim e resgata o transmissor na expedição. Após uma segunda recarga, os três objetivos aparecem concluídos e suas ações pagas já não estão disponíveis. |

Os usos de relíquias e plantas verificados são compras únicas ou níveis com limite. Na configuração atual, as melhorias especiais e lendárias aceitam 12 relíquias após o Coração. As pesquisas e a instalação do farol consomem 10 plantas além das 7 dos upgrades originais. O excedente após essas compras permanece no armazém.

Typecheck, build e os 111 testes unitários passaram. Os [dois E2E no build de produção](playwright-report/m105/index.html) passaram em Chromium desktop e mobile emulado, com tempo de expedição acelerado e aproximações aos locais preparadas. O save final manteve a fase 6, o Coração, o Velame, as três pesquisas, as oito etapas concluídas e a velocidade de expedição combinada de 1,32×. O saldo conferido foi de 3.535 moedas, zero relíquias, zero plantas e zero núcleos, de acordo com os materiais e compras do cenário.

## M3-01 a M3-04 · Automação modular

**Melhorias → Drones** abre a estação construída. A fabricação e a evolução ficam disponíveis com o Núcleo de Automação e a pesquisa Navegação de Drones. Madeira, pedra, ferro e cristal continuam com até três drones cada, adquiridos em **Automação**. Os módulos são fabricados uma vez por categoria e a instalação, retirada e troca são gratuitas. A configuração vale para todos os drones daquele tipo.

| Módulo | Fabricação por categoria | Efeito |
| --- | --- | --- |
| Carga | 3 engrenagens + 4 lingotes | +2 unidades de capacidade. Em carga completa ou coleta distribuída, busca outro nó para completar a carga quando o anterior se esgota. |
| Velocidade | 4 engrenagens + 1 Núcleo de Vapor | +20% na velocidade de voo e de coleta. |
| Ímã | 3 engrenagens + 3 cristais etéreos | Recolhe drops da categoria até 58 unidades de distância, respeitando o limite da próxima entrega. Aumenta a velocidade de retorno em 15%. |

A capacidade do Engenheiro de Automação com o Coração Celeste continua em 6. Com Carga passa a 8. Com Velocidade, a velocidade de voo e de coleta passa de 2,2× para 2,64× a base. O Ímã multiplica o retorno e acumula com Navegação de Drones. A carga em voo segue até o armazém se o jogador retirar Carga ou selecionar uma entrega menor.

| Tecnologia | Custo de evolução da estação | Funções |
| --- | --- | --- |
| Mk I | Inicial | 1 encaixe por categoria. |
| Mk II | 8 engrenagens + 2 Núcleos de Vapor + 2 Plantas Técnicas | 2 encaixes, Entrega rápida com metade da capacidade arredondada para cima e opção de construir o Explorador. |
| Mk III | 14 engrenagens + 4 Núcleos de Vapor + 5 cristais etéreos + 3 Plantas Técnicas | 3 encaixes, Coleta distribuída que prioriza nós livres e levantamento do setor de cristal. |

O Drone Explorador custa 6 engrenagens, 6 lingotes e 2 Plantas Técnicas. Os levantamentos dos setores da Doca, Colina de Ferro e Ilha de Cristal exigem as respectivas pontes e duram 24, 30 e 36 segundos. A descoberta marca no mundo um depósito de resgate único. Os levantamentos usam a estação e continuam com as farms em pausa. Em saves antigos, as compras de drones permanecem com suas quantidades e a estação começa em Mk I. Módulos, modos e missões são gravados no mesmo save. Com a pesquisa Táticas de Defesa, cada categoria pode escolher Sentinela ou Reparador no Mk II e Escudo no Mk III. O Sentinela afasta o Gremlin, o Reparador reativa máquinas e drones, e o Escudo bloqueia sabotagem e reduz pela metade o dano recebido pelo jogador nas proximidades.

Typecheck, build e 117 testes unitários passaram. Os [dois testes jogáveis no build de produção](playwright-report/m3-final/index.html) passaram em Chromium desktop e mobile emulado. O cenário começa na fase 6 com pontes, estação e materiais preparados. O teste acelera o tempo de voo e posiciona o jogador perto do depósito. Ele compra um drone pelo jogo, verifica sua entrega, fabrica e troca módulos, evolui a estação e recarrega durante a missão do Explorador. Após o resgate do depósito de cristal, novas tentativas de interação e recarga mantêm o crédito único de 4 cristais etéreos e 1 relíquia.

Em teste unitário, os 12 drones entregaram nas duas metades de uma simulação de 15 minutos de jogo, com conferência do saldo. Outro teste verifica a troca durante o transporte. A simulação de renda da M2-01 produziu o mesmo resultado para as 24 seeds e os nove cenários de frota sem módulos.

## M4-01 a M4-07 · Combate e bestiário

O golpe usa o arco e o alcance das ferramentas. Um clique direto direciona o golpe à criatura. O golpe livre também pode alcançar nós de coleta. O círculo no chão indica a área do próximo ataque e o dash concede invulnerabilidade durante a esquiva. Táticas de Defesa aumenta o dano contra criaturas de 18 para 26. Medicina de Campo recupera a vida ao ser pesquisada e eleva o limite para 130.

| Encontro | Região e comportamento |
| --- | --- |
| Corvo Sucateiro | Clareira. Procura um item no chão, leva uma unidade e foge. Um golpe libera o item. |
| Gremlin de Ferrugem | Nas imediações de máquinas e drones. Persegue, prepara o ataque e pode desativar equipamentos por sete segundos. Foge quando atingido. |
| Golem de Ardósia | Mini-elite da Colina de Ferro. Ataque amplo com preparação mais longa. |
| Mariposa Corrompida | Ilha de Cristal. Aproximação rápida com preparação curta. |
| Coruja Etérea Corrompida | Colina de Ferro à noite. Aproximação rápida com dano maior. |
| Guardião da Doca | Doca dos Ventos após derrotar o Golem. Acelera os ataques quando chega à metade da vida. |
| Matriarca de Cristal | Ilha de Cristal após derrotar o Guardião. Acelera os ataques quando chega à metade da vida. |

A vida parcial é gravada ao sofrer dano. No desmaio, cai um quarto da mochila arredondado para cima, com limite de cinco itens. Os itens caídos persistem no local no save. O personagem volta ao armazém com a vida cheia. O estoque e a progressão são preservados.

O Mercador mantém três ofertas. Após uma entrega, pode ocupar uma vaga com caça. Entregar uma caça registra um ponto de reputação e abre ofertas regionais conforme as pontes liberadas. O objetivo só conta derrotas da espécie indicada ocorridas desde a oferta. A recompensa em moedas acumula com os bônus do Mercador.

Os testes de jogo usam pontes, materiais e posições iniciais preparados, relógio simulado para a Coruja e avanço acelerado da simulação entre ações. Os golpes e o dash passam pelos controles do jogo. A simulação unitária cobre o retorno do drone desativado com a carga intacta, a atuação de Sentinela, Reparador e Escudo, e o saldo sem duplicação.

O build e os 122 testes unitários passaram. Os [oito cenários do lote](playwright-report/m4-verificado/index.html) passaram em Chromium desktop e mobile emulado no build de produção. A rodada E2E completa foi interrompida após falhas de inicialização e de expectativa sobre o rótulo do visitante. Os [dois cenários de construção](playwright-report/m4-construcao/index.html) passaram em uma rodada separada com save local e o loop pausado antes de iniciar a cena.

## M5-01 a M5-07 · Tempestades e defesa

A previsão de chuva forte alimenta o aviso de 10 segundos no HUD. Tempestades podem ocorrer durante o dia. Fases 2–3, 4–5 e 6 em diante usam ameaça 1, 2 e 3, com até 1, 2 ou 3 Faíscas e descargas por evento. A defesa dura até 18, 22 ou 28 segundos dentro do pico da chuva, com intervalo mínimo de 120 segundos salvo entre eventos concluídos. O número de drones não altera essa escala.

A Lanterna afasta Faíscas e o Para-raios desvia descargas em áreas independentes. A Torre de Vapor consome apenas o estoque carregado pelo jogador. Sentinela intercepta ameaças próximas e Escudo reduz dano e tempo de parada. A desativação é temporária e a carga dos drones segue para entrega. O desgaste fica no save e a produção retoma mesmo com integridade baixa. Na Estação de Drones, a restauração completa custa dois lingotes e uma engrenagem. Após Manutenção de Campo, Posto de Reparo ou Drone Reparador recuperam integridade na presença do jogador. O contrato exige que a estrutura indicada termine um novo evento sem sofrer desativação.

O [teste da defesa sem manutenção](playwright-report/m5-defesa/index.html) passou nos dois perfis antes da implementação do desgaste. Depois, o [ciclo completo](playwright-report/m5-ciclo/index.html) passou no Chromium desktop e mobile emulado, com pico real do RainCycle calculado por RNG controlado. O build e 126 testes unitários passaram. Os seis cenários de regressão de drones e combate também passaram. Os cenários de navegador usaram materiais e posições iniciais preparados.

## M6-01 a M6-06 · Fronteira e Ascensão

Com Coração Celeste, Para-raios e uma defesa registrada, o Vale passa da fase 6 à fase 7. Invasões podem ocorrer sem chuva e usam o mesmo aviso, perímetro e proteções das ameaças climáticas. Na fase 7, Expansão Celeste libera a ponte além da Colina de Ferro. A construção abre a Fronteira Etérea e a fase 8.

Os nós da Fronteira fornecem Minério Celeste e Fibra de Éter. Fundição e Refinaria produzem Aço Celeste e Fio de Éter para projetos, contratos e a Feira da Fronteira. O Farol abre a fase 9 e a confirmação voluntária da Ascensão. A próxima jornada deriva a seed da anterior, começa na fase 1 com uma relíquia e três plantas e preserva até três melhorias permanentes selecionadas. Invasões ganham reforços graduais em ciclos posteriores.

O [cenário de progressão](playwright-report/m6-ascensao/index.html) passou em Chromium desktop e mobile emulado. Usou o primeiro registro de defesa e materiais preparados, testou a invasão, construiu a ponte, colheu os dois recursos, produziu os dois materiais finais, acendeu o Farol e recarregou a primeira Ascensão. A seed, os nós e a seleção de melhorias foram preservados. A regressão de pesquisas passou nos mesmos perfis.

## M7-01 a M7-04 · Expedições e fechamento da expansão

Cada rota tem opção segura e alternativa com risco. A alternativa demora 15% a mais, mostra a chance de falha e pode trazer cargas raras. O encontro ocorre no meio da viagem, com uma frente de tempestade ou um bando de Roc das Correntes. O sorteio fica no save desde a partida. O Explorador reduz a chance de falha em 16 pontos percentuais e fica reservado até o resgate. Cada Ascensão eleva o risco em dois pontos, até dez pontos adicionais. Em caso de falha, o dirigível retorna com metade de cada insumo da carga inicial, arredondada para baixo. A falha não altera o ciclo nem registra uma viagem bem-sucedida para contratos.

O build final e os 131 testes unitários passaram. A [rodada E2E completa](playwright-report/m7-expansao/index.html) teve 34 casos aprovados e 10 pulados conforme o perfil de navegador. Após vincular a formação dos invasores à seed e ao ciclo, os [oito cenários de revalidação](playwright-report/expansao-revalidacao/index.html) passaram em Chromium desktop e mobile emulado. O roteiro cobre rotas segura e de risco, perda parcial, escolta e retomada. A recarga usou saves locais no navegador. Exportação e importação JSON e por código foram verificadas em teste. A sincronização foi verificada com um serviço de nuvem simulado.


## Desempenho de combate e navegação · 30/11/2026

O script [measure-game-performance.mjs](scripts/measure-game-performance.mjs) mede o loop real em Chromium. As cenas usam encontros, clima e progressão preparados. Os golpes, o desmaio e a produção ocorrem pelo loop do jogo durante a coleta. Com o servidor local aberto, execute `node scripts/measure-game-performance.mjs`. Use `PERF_URL` para outro endereço ou `PERF_PROFILE` para isolar um perfil. O JSON informa GPU, resolução interna, p50, p95, p99 e o maior intervalo após um golpe.

A reprodução inicial do dano em Chromium com renderização por software registrou 283 ms perto de um golpe. No reteste do build final com a GTX 1050 Ti, o combate noturno teve estes resultados em três rodadas.

| Perfil | p95 de quadro | Maior intervalo após dano comum |
| --- | --- | --- |
| Chromium desktop | 13,4–13,5 ms | 13,6 ms |
| Chromium móvel emulado | 13,4 ms | 13,5 ms |
| Chromium desktop com CPU limitada em 4× | 26,8–40,0 ms | 66,8 ms |

Ataques em área e projéteis também registraram dano nos três perfis. A automação em CPU limitada ficou em cerca de 40 ms no p95. No primeiro desmaio, houve picos isolados de 226,5 ms em desktop e 146,7 ms com CPU limitada na rodada de renderização. Um teste isolado com o CSS compilado ainda registrou 213,4 ms no primeiro desmaio. A medição exploratória no WebKit móvel emulado processou toque, dano e gravação local com p95 entre 100 e 117 ms nas duas medições. Notebook de GPU integrada e celular físico ficaram fora da validação.

O build, os 185 testes unitários e 35 cenários de navegador passaram. A regressão de navegador inclui reação a dano no loop real, salvamento ao sair e produção em segundo plano com retomada do desenho. As capturas compararam o filtro de dano original com a composição no sprite e verificaram a luz da lanterna na borda da área iluminada.
