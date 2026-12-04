# Ziguiridubi

Jogo de progressão ativa em Canvas 2D, com interface DOM, TypeScript e Vite.

## Requisitos

- Node.js 20.19+ ou 22.12+
- npm

## Desenvolvimento

```bash
npm install
npm run dev
```

O Vite inicia o jogo em `http://localhost:5173`.

## Beta e contas

O beta é servido pelo Firebase Hosting em [Ziguiridubi](https://ziguiridubi.web.app/). Visitantes salvam no navegador. Contas Google têm uma partida privada por conta, com cópia local para continuar quando a nuvem estiver indisponível.

Um save de visitante do `localhost` ou do [endereço anterior](https://oficina-do-vale-beta.web.app/) pode ser exportado em **Salvar** e importado usando o mesmo menu no beta. Depois, entre com Google e escolha **Levar minha partida local** se a conta estiver vazia. Quem já usava o Google pode abrir o endereço novo e entrar com a mesma conta.

Para rodar somente com save local, basta iniciar o Vite sem variáveis Firebase. Para testar contas localmente, configure `.env.local` a partir de `.env.example` com um projeto `demo-oficina-do-vale`, valores fictícios para a chave e o ID de app, e `VITE_FIREBASE_EMULATORS=true`. Rode `firebase emulators:start --only auth,firestore --project demo-oficina-do-vale` em outro terminal.

Para publicar, obtenha a configuração pública do aplicativo Web no console do Firebase e preencha `.env.production.local` a partir de `.env.example`. Use `ziguiridubi.web.app` como domínio de autenticação neste beta. Mantenha o login Google habilitado e autorize o domínio de publicação no Firebase Authentication. Rode `npm run build` e `firebase deploy --only auth,firestore:rules,firestore:indexes,hosting:game --project oficina-do-vale-beta`.

### Painel admin e jogadores online

Em **Salvar**, jogadores conectados podem copiar o próprio ID. Autorize a conta Google administradora criando, pelo console do Firestore, o documento `admins/<UID da conta administradora>` com o campo booleano `enabled` igual a `true`. Com essa conta conectada, abra **Painel admin** no jogo ou acesse `/admin.html`. Para revogar o acesso, desative o campo ou remova o documento.

O painel busca uma partida na nuvem pelo ID e permite ajustar recursos, editar o JSON completo ou restaurar um backup. Se o jogador salvar entre a consulta e a edição, busque a partida de novo antes de confirmar. Jogadores com uma sessão antiga podem baixar a cópia local e usar a versão atualizada da nuvem.

A lista de jogadores online no painel mostra nome e ID das contas Google que iniciaram a jornada e estiveram ativas nos últimos três minutos. Clique em uma conta para abrir seu save. A opção **Zerar progresso** substitui a partida por uma jornada inicial após confirmação e mantém as preferências de áudio.

O contador usa uma identidade anônima separada do save e inclui visitantes que iniciaram a jornada. Ele representa sessões de navegador ativas nos últimos três minutos e atualiza aproximadamente a cada minuto.

## Verificações

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

Com o preview rodando, compare builds com a mesma cena e configuração do Chromium. O benchmark grava os resultados em JSON na saída padrão.

```bash
node scripts/benchmark-fps.mjs --url http://127.0.0.1:4173/ --zooms 0.25,1,3 --seconds 10
node scripts/benchmark-fps.mjs --help
```

Para avaliar 120 Hz, rode com `--headed` em uma tela de 120 Hz, confirme a cadência de controle e compare os intervalos e quadros perdidos. Use `--profile` e `--trace-dir` em uma rodada de diagnóstico. Complete a validação móvel em aparelhos reais com Chrome e Safari.

O [relatório de otimização de FPS](OTIMIZACAO_FPS.md) detalha a implementação, as medições e a validação pendente.

## Estrutura

- `src/app`: composição e ciclo de vida da aplicação.
- `src/core`: game loop, relógio, eventos e utilitários.
- `src/domain`: estado, tipos e atributos derivados.
- `src/gameplay`: sistemas independentes de gameplay.
- `src/config`: definições de recursos, mundo e progressão.
- `src/rendering`: renderização Canvas 2D.
- `src/input`: teclado, mouse e controles touch.
- `src/audio`: música procedural e efeitos.
- `src/ui`: HUD, modais e interface DOM.
- `src/persistence`: salvamento, importação e migração de saves.

O ponto de entrada atual é `src/main.ts`, carregado por `index.html`.

## Arquivo legado

`oficina_do_vale.html` é mantido como referência da implementação original. O jogo modular não deve importar código desse arquivo.
