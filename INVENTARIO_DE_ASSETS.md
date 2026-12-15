# Inventário de assets do Ziguiridubi

Levantamento iniciado na versão `a7c1431` e atualizado com a revisão visual e sonora local. Inclui os arquivos de mídia do projeto e os elementos visuais e sonoros implementados em código. As referências indicam onde encontrar cada asset ou seu desenho. Os totais do mapa são da configuração, e a exibição depende do progresso, do horário e do clima.

## Ilhas, fauna e coleta

| Ilha | Fauna ambiente e quantidade configurada | Recursos no mapa |
| --- | --- | --- |
| Clareira do Vale | 6 Borboletas do Prado e 4 Pássaros Canoros do Vale, durante o dia | 17 carvalhos e 9 rochas |
| Colina de Ferro | 3 Lebres da Colina e 2 Ouriços Ferrugem, de manhã e no fim da tarde | 11 veios de ferro, 5 rochas e 2 carvalhos |
| Doca dos Ventos | 4 Gaivotas dos Ventos e 2 Andorinhas da Brisa, durante o dia | 6 carvalhos e 4 rochas |
| Ilha de Cristal | 5 Mariposas de Cristal e 2 Corujas Etéreas, à noite | 11 cristais etéreos e 1 rocha |
| Fronteira Etérea | Sem fauna ambiente configurada | 8 veios de minério celeste, 8 tramas etéreas e 2 rochas |

São **5 ilhas, 8 espécies ambientes (28 indivíduos configurados) e 6 tipos de nó de coleta (84 posições configuradas)**. A fauna tem variantes de cor e animações de repouso, caminhada, salto ou voo conforme a espécie. Aves têm movimento de asas e algumas espécies procuram abrigo na chuva. Os vaga-lumes são um efeito ambiental.

Fontes [configuração de ilhas, fauna e recursos](src/config/world.ts), [desenho da fauna](src/rendering/world-fauna.ts), [aves](src/rendering/valley-birds.ts) e [movimento das aves](src/rendering/world-bird-motion.ts).

### Cenário

| Família | Elementos renderizados | Origem |
| --- | --- | --- |
| Ilhas flutuantes | Contornos irregulares, paredões facetados, relevos, caminhos e rosa dos ventos de pedra na praça | [Relevo](src/rendering/world-landforms.ts), [trilhas e praça](src/rendering/valley-ground.ts), [mundo](src/rendering/WorldRenderer.ts) |
| Solo e vegetação | Gramados, manchas de terreno, tufos de capim, flores, arbustos, juncos, cogumelos, pedrinhas, lascas de ardósia e cristais decorativos | [Terreno](src/rendering/world-terrain.ts) |
| Bordas e ambiente | Cipós, raízes, musgo, brotos, brilhos, pétalas ao vento, vaga-lumes e sombras de nuvens | [Terreno](src/rendering/world-terrain.ts) |
| Céu e clima | Céu com ciclo de iluminação, estrelas, quatro famílias de formas de nuvem, chuva, respingos, relâmpagos e descargas | [Céu e clima](src/rendering/WorldRenderer.ts), [geração de nuvens](src/gameplay/WorldSystem.ts), [luz e sombras](src/rendering/SceneLighting.ts) |

### Recursos, drops e ícones

| Nó de coleta | Item gerado | Arte do nó |
| --- | --- | --- |
| Carvalho do Vale | Madeira | Carvalhos grandes e pequenos, com variação de copa e frutos. Estado esgotado com toco |
| Rocha de Ardósia | Pedra | Rochas geradas a partir de uma semente, com estágios de dano |
| Veio de Ferro | Minério de Ferro | Afloramento com ferro exposto, reflexos e rachaduras progressivas |
| Cristal Etéreo | Cristal Etéreo | Depósito próprio, com cristais em uma base rochosa e brilhos animados |
| Veio de Minério Celeste | Minério Celeste | Afloramento turquesa de facetas longas, com lascas suspensas e reflexos |
| Trama Etérea | Fibra de Éter | Hastes flexíveis com casulos rosados que se soltam conforme a coleta avança |

Além dos 6 itens de coleta acima, o jogo tem arte para **Tábua, Lingote de Ferro, Engrenagem, Núcleo de Vapor, Aço Celeste, Fio de Éter, Relíquia Ancestral, Planta Técnica e Moedas**, totalizando **15 recursos com ícone**. O Aço Celeste tem duas faixas na face azulada e o Fio de Éter aparece em um carretel de madeira. Os ícones da interface são gerados pelo mesmo desenho usado para os itens soltos no chão.

Fontes [catálogo de itens](src/config/resources.ts), [renderizador de nós](src/rendering/ResourceRenderer.ts), [árvores](src/rendering/world-trees.ts), [rochas](src/rendering/world-rocks.ts), [ferro](src/rendering/world-iron-ore.ts), [cristais](src/rendering/world-ether.ts), [veios e materiais da Fronteira](src/rendering/frontier-art.ts), [drops](src/rendering/world-drops.ts) e [ícones](src/ui/resource-icon.ts).

## Construções, cabanas e objetos

| Grupo | Assets |
| --- | --- |
| Construções fixas | **Banca do Mercador**, com toldo, balcão, letreiro e barril. **Armazém**, com porta animada, suprimentos e arte clássica ou ilustrada. **Armazém do Cais**, com variação visual quando há carga |
| Produção e comércio | **Serraria Manual**, **Fornalha de Pedra**, **Oficina de Engrenagens**, **Entreposto do Vale**, **Fundição de Aço** e **Refinaria Etérea** |
| Transporte e automação | **Cais do Dirigível** e **Estação de Drones** |
| Defesa e progressão | **Lanterna de Cristal**, **Para-raios**, **Torre de Vapor**, **Posto de Reparo** e **Farol da Ascensão** |
| Pontes | **Ponte Leste** para a Colina de Ferro, **Ponte Norte** para a Doca dos Ventos, **Ponte Oeste** para a Ilha de Cristal e **Ponte da Fronteira Etérea**. Compartilham o desenho de tablado, cabos, estacas e acessos, adaptado ao eixo e ao vão |
| Locais de fim de jogo | **Observatório Ancestral**, **Jardim da Doca** e **Estação de Sinais**, com estágios visuais de recuperação ou evolução |
| Depósitos de exploração | **Enseada da Doca**, **Antigo Depósito de Ferro** e **Veio Luminoso**, com ferragens de latão e tampas turquesa, ferrugem e violeta, respectivamente |

São **17 projetos construíveis**, incluindo as quatro pontes, além das três construções fixas, dos três locais de fim de jogo e dos três depósitos de exploração. Os canteiros ganham peças conforme a obra avança. As bases concluídas variam entre madeira com ferragens, lajes, cascalho e pedestais circulares. Para as cabanas e estruturas cobertas, as referências principais são o Armazém, o Armazém do Cais, a Banca do Mercador, o Entreposto e o Posto de Reparo.

Fontes [projetos](src/config/buildings.ts), [banca e armazém](src/rendering/world-props.ts), [arte ilustrada do armazém](src/rendering/warehouse-art.ts), [canteiros e máquinas](src/rendering/world-construction.ts), [defesas e progressão](src/rendering/defense-props.ts), [pontes](src/rendering/BuildingRenderer.ts), [locais de fim de jogo](src/rendering/endgame-sites.ts) e [depósitos](src/rendering/drone-surveys.ts).

## Criaturas de combate

| Área | Criaturas | Variações e efeitos |
| --- | --- | --- |
| Clareira do Vale | **Corvo Sucateiro**, **Gremlin de Ferrugem**, **Saqueador de Ferrugem**, **Faísca de Tempestade** | Corvo com voo de fuga, Gremlin com animação de passada, Saqueador e Faísca acionados por eventos |
| Colina de Ferro | **Golem de Ardósia**, **Mini-golem**, **Coruja Etérea Corrompida** | Mini-golem com coroa de lascas, pulos curtos e punhos flutuantes. O Golem tem fragmentos, colapso e reconstrução. A Coruja Corrompida é noturna |
| Doca dos Ventos | **Guardião da Doca** | Chefe com desenho próprio |
| Ilha de Cristal | **Mariposa Corrompida**, **Matriarca de Cristal** | A Matriarca tem asas externas angulares e uma coroa de cristal sobre as asas internas articuladas |

São **10 tipos de criatura de combate**, incluindo as criaturas de eventos e a invocação de Mini-golems. O combate também desenha avisos de área, rastros, alvos aéreos, projéteis, impactos, efeitos de dano e indicadores de saque.

Fontes [criaturas](src/config/combat.ts), [renderizador de inimigos](src/rendering/enemies.ts), [Golem e fragmentos](src/rendering/slate-golem.ts), [Gremlin](src/rendering/rust-creatures.ts), [Guardião](src/rendering/dock-guardian.ts) e [avisos e projéteis](src/rendering/enemy-telegraphs.ts).

## Personagem, ferramentas, veículos e efeitos

| Grupo | Assets | Origem |
| --- | --- | --- |
| Explorador | Variantes masculina e feminina. Cabelo penteado ou trança, chapéu de palha ou boné, colete ou jaqueta, variações de calça, botas e mochila, lenços, caneca e bússola. Arte por peças em Canvas e atlas para o visual ilustrado padrão | [Aparência](src/domain/PlayerAppearance.ts), [sprite e poses](src/rendering/player-sprite.ts) |
| Animações e ferramentas | Poses de frente, costas e perfil, caminhada, golpe e dash. Machado, picareta, braços da lanterna em camadas e luz da lanterna | [Personagem](src/rendering/PlayerRenderer.ts), [passadas pela distância percorrida](src/rendering/explorer-walk.ts), [lanterna](src/rendering/player-lantern.ts) |
| Drones | Quatro modelos funcionais de coleta, para madeira, pedra, ferro e cristal. Compartilham partes de corpo, rotor e braço, com variações por função. Incluem vapor, iluminação e carga visível. O explorador tem lente frontal, rotor e trajetória em arco | [Drones de coleta](src/rendering/DroneRenderer.ts), [drone explorador](src/rendering/drone-surveys.ts) |
| Dirigível | Uma arte compartilhada entre o mundo, o voo, a capa e o atalho de interface | [Arte](src/rendering/airship-art.ts), [trajetória](src/rendering/airship-flight.ts), [capa](scripts/capture-title-art.mjs) |
| Interação e efeitos | Alvo de movimento, alvo de ataque, barra de vida, anel de coleta no tempo certo, setas de objetivo, partículas, textos flutuantes, animação de transferência ao Armazém e indicadores de alcance das defesas | [Efeitos](src/rendering/EffectsRenderer.ts), [coleta](src/rendering/ResourceRenderer.ts), [áreas de defesa](src/rendering/defense-props.ts) |

## Interface, música e efeitos sonoros

| Grupo | Assets |
| --- | --- |
| Interface | Capas desktop e mobile, moldura de madeira, cursor de mundo e cursor de menu. Fontes Cormorant Garamond e Source Sans 3. SVGs embutidos no menu e HUD, incluindo bússola, conta, botões de navegação e indicadores |
| Atalhos do HUD | Bolsa de moedas, serrote, mapa, dirigível, retrato do drone e ferramentas |
| Tutorial no mundo | Passos, madeira, pedra, bolsa, construção, mouse, joystick e martelo |
| Áudio gravado | Aves e vento de dia, grilos à noite e chuva. As três gravações usam [transições no fim do loop](src/audio/ambient-loop.ts) na reprodução |
| Áudio sintetizado | Trilha lo-fi com textura de vinil, baixo, frase de quatro compassos e percussão mais leve à noite. Sons de golpe, impacto por material, combate, coleta, moedas, martelo de construção, buzina do dirigível, dash, melhoria e trovão |

Fontes [HTML do jogo](index.html), [arte dos atalhos](src/ui/dock-art.ts), [ícones do tutorial](src/rendering/tutorial-icons.ts), [música](src/audio/LofiMusic.ts), [efeitos sonoros](src/audio/SoundEffects.ts), [chuva e trovão](src/audio/WeatherAudio.ts) e [créditos das gravações](src/audio/assets/CREDITS.md).

## Arquivos de mídia

Há **18 arquivos** no projeto, sendo 9 WebP, 4 PNG, 3 MP3 e 2 WOFF2. Destes, 16 têm referência no jogo, um pertence ao checklist e um ficou sem referência localizada no código atual.

| Arquivo | Uso identificado |
| --- | --- |
| [title-valley.webp](src/ui/assets/title-valley.webp) | Capa desktop |
| [title-valley-mobile.webp](src/ui/assets/title-valley-mobile.webp) | Capa mobile |
| [title-airship.webp](src/ui/assets/title-airship.webp) | Dirigível em camada transparente nas duas capas, com flutuação opcional |
| [valley-title.webp](src/ui/assets/valley-title.webp) | Sem referência localizada no código atual |
| [cursor-menu.png](src/ui/assets/cursor-menu.png) | Cursor de menu |
| [cursor-world.png](src/ui/assets/cursor-world.png) | Cursor do mundo |
| [timber-frame.png](src/ui/assets/timber-frame.png) | Textura da moldura de madeira |
| [cormorant-garamond-bold.woff2](src/ui/assets/cormorant-garamond-bold.woff2) | Fonte do menu inicial. [Licença](public/licenses/cormorant-garamond.txt) |
| [source-sans-3-latin.woff2](src/ui/assets/source-sans-3-latin.woff2) | Fonte da interface. [Licença](public/licenses/source-sans-3.txt) |
| [valley-explorer.webp](src/rendering/assets/valley-explorer.webp) | Atlas do explorador ilustrado |
| [valley-explorer-walk.webp](src/rendering/assets/valley-explorer-walk.webp) | Atlas de caminhada |
| [valley-explorer-lantern-arm.webp](src/rendering/assets/valley-explorer-lantern-arm.webp) | Braço ilustrado da lanterna em perfil |
| [valley-explorer-lantern-depth.webp](src/rendering/assets/valley-explorer-lantern-depth.webp) | Braço ilustrado da lanterna nas poses de frente e costas |
| [valley-warehouse-illustrated.webp](src/rendering/assets/valley-warehouse-illustrated.webp) | Arte opcional do Armazém, com corpo e folha de porta separados no atlas |
| [vale-dia.mp3](src/audio/assets/vale-dia.mp3) | Ambiente diurno, CC0 |
| [vale-noite.mp3](src/audio/assets/vale-noite.mp3) | Ambiente noturno, CC0 |
| [rain-loop.mp3](src/audio/assets/rain-loop.mp3) | Loop de chuva, domínio público |
| [tarefa-13-indicador-de-ataque.png](checklist-assets/tarefa-13-indicador-de-ataque.png) | Captura de referência do checklist de polimento |

## Revisão visual local

Com o servidor de desenvolvimento aberto, ajuste a porta dos comandos abaixo para a porta do Vite. As capturas usam um navegador isolado. Os quadros de detalhe vêm das mesmas funções de desenho usadas no jogo, com poses e estados de progresso preparados para inspeção.

```powershell
node scripts/review-assets.mjs http://127.0.0.1:5173/ test-results/arte 1
node scripts/capture-polish.mjs http://127.0.0.1:5173/ test-results/cenas
```

O último argumento de [review-assets](scripts/review-assets.mjs) define quantos quadros gerar a 30 quadros por segundo. As folhas estáticas saem uma vez. A captura das cenas inclui a abertura, a interface, as cinco ilhas e a praça em horários diferentes.

As capas e a camada do dirigível são geradas por [capture-title-art](scripts/capture-title-art.mjs). Os dois cursores e a moldura são gerados por [capture-interface-art](scripts/capture-interface-art.mjs). Esses dois scripts regravam as mídias da interface. Os atlas originais do personagem e do armazém continuam como base para as poses, os braços e as portas animadas.
