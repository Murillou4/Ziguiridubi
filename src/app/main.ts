import { createGame } from './createGame.ts';

declare global {
  interface Window {
    gameApp: ReturnType<typeof createGame>;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    const app = createGame('gameCanvas');
    app.init();
    window.gameApp = app;
  } catch (error) {
    document.getElementById('gameStartError')?.removeAttribute('hidden');
    console.error(error);
  }
});
