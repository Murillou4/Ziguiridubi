import { DEFENSE_RADIUS } from '../config/defense.ts';
import type { GameState } from '../domain/types.ts';
import { defenseCenter } from '../gameplay/defense-areas.ts';
import { paint } from './illustration.ts';

export function renderDefenseAreas(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const [id, color] of [['crystalLantern', '#ffcf85'], ['lightningRod', '#a2dce7'], ['repairPost', '#b1d7ae']] as const) {
    if (!state.builds[id]?.built) continue;
    const { x, y } = defenseCenter(id);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, DEFENSE_RADIUS[id], 0, Math.PI * 2);
    ctx.fillStyle = color + '12';
    ctx.fill();
    ctx.strokeStyle = color + '78';
    ctx.lineWidth = 1;
    ctx.setLineDash(id === 'lightningRod' ? [4, 5] : []);
    ctx.stroke();
    ctx.restore();
  }
}

function drawStoneFooting(ctx: CanvasRenderingContext2D): void {
  paint(ctx, 'M-18 1H15l8-5v8l-8 5h-33Z', '#766c5b');
  paint(ctx, 'M-18 1l8-5h33l-8 5Z', '#b6a481');
  paint(ctx, 'M-17 2h31v2h-31Z', '#a69373', false);
  paint(ctx, 'M-9 5v4M3 2v3m5 1v3m8-3 6-4', 'transparent');
}

function drawCrystalLantern(ctx: CanvasRenderingContext2D): void {
  drawStoneFooting(ctx);
  paint(ctx, 'M-13 3h26L9-6H-8Z', '#9f906f');
  paint(ctx, 'M-7-3h15L5-18H-4Z', '#666451');
  paint(ctx, 'M-4-16h9v-25h-9Z', '#976243');
  paint(ctx, 'M-2-17h2v-23h-2Z', '#d7ad74', false);
  paint(ctx, 'M-7-22h15v5H-7zm0-16H8v4H-7Z', '#b98a54');
  paint(ctx, 'M-16-56-11-40-6-35H7l6-5 5-16-7-9H-9Z', '#805c3c');
  paint(ctx, 'M-12-56-8-43-4-39H5l5-4 4-13-5-6H-8Z', '#503f34');
  paint(ctx, 'M0-61 9-51 5-42H-4l-5-9Z', '#e5a851');
  paint(ctx, 'M0-61 3-51 0-43-5-50Z', '#fff0b1', false);
  paint(ctx, 'M3-51h6L5-42H0Z', '#d68b3f', false);
  paint(ctx, 'M-18-56-11-66-4-69v-4h9v4l7 3 7 10-4 2-6-7H-9l-6 7Z', '#a67242');
  paint(ctx, 'M-12-65-4-69h9l8 4-4 2H-8Z', '#d9af73', false);
  paint(ctx, 'M-16-54-11-40-6-36h13l6-4 5-14M-8-56-6-47m15-9-2 9', 'transparent');
  paint(ctx, 'M-7-38H8v4H-7Z', '#d5a461');
}

function drawLightningRod(ctx: CanvasRenderingContext2D): void {
  drawStoneFooting(ctx);
  paint(ctx, 'M-12 3h28V-6l-6-4H-7l-5 4Z', '#5f7775');
  paint(ctx, 'M-12-6h28l-6-4H-7Z', '#8faaa1');
  paint(ctx, 'M-5-8h10l-2-54h-6Z', '#805d43');
  paint(ctx, 'M-2-11h2l1-51h-2Z', '#d7a368', false);
  paint(ctx, 'M-4-29h7L17-22v16l-4 2v-16Z', '#a47249');
  paint(ctx, 'M-18-2v-9l6-3 4 3v8l-4 3Z', '#695447');
  paint(ctx, 'M-16-11l4 1 2 5-3 2-3-2Z', '#a4774d');
  paint(ctx, 'M-7-42q-5 0-5-3t5-3H8q5 0 5 3t-5 3Zm0-9q-5 0-5-3t5-3H8q5 0 5 3t-5 3Z', '#8daaa2');
  paint(ctx, 'M-9-46H9v1H-9Zm0-9H9v1H-9Z', '#d2dacf', false);
  paint(ctx, 'M-5-58h10v-6L3-70H-3l-2 6Z', '#587d79');
  paint(ctx, 'M-3-67v-7l-9-4-4-6 3-2 5 6 5 1v-12l3-4 3 4v12l6-2 4-6 3 2-4 7-9 5v6Z', '#b48252');
  paint(ctx, 'M0-91v16m-13-8 5 5m21-5-5 5', 'transparent');
  paint(ctx, 'M-8-6h4v4h-4Zm17 0h4v4H9Z', '#d1ac74', false);
}

function drawSteamTower(ctx: CanvasRenderingContext2D): void {
  drawStoneFooting(ctx);
  paint(ctx, 'M-20-4h37l6-7v10l-6 7h-37Z', '#596b65');
  paint(ctx, 'M-20-4l6-7h37l-6 7Z', '#8b9b89');
  paint(ctx, 'M-15-9v-23q0-13 13-13h7q14 0 14 12v24Q4 0-15-9Z', '#8b5b42');
  paint(ctx, 'M-11-13v-20q0-9 8-10h6v34Q-5-10-11-13Z', '#bb8556', false);
  paint(ctx, 'M-16-27q18 7 36 0v5q-18 7-36 0Zm0 12q18 7 36 0v5q-18 7-36 0Z', '#aab0a0');
  paint(ctx, 'M-16-36h-6v-10l4-4h6v5h-5v10Zm-6-9h-3v-5h9v5Z', '#9e724d');
  paint(ctx, 'M1-37a7 7 0 1 1 0 14 7 7 0 1 1 0-14Z', '#653f31');
  paint(ctx, 'M1-35a5 5 0 1 1 0 10 5 5 0 1 1 0-10Z', '#e3c38c');
  paint(ctx, 'M1-30l3-3', 'transparent');
  paint(ctx, 'M-9-40v-9l8-7h10l7 6 1 8-5 5H-5Z', '#58766f');
  paint(ctx, 'M-7-48l6-6h10l6 5-7 2Z', '#8fa49a');
  paint(ctx, 'M7-49l20-9 7 4-3 8-20 8-6-4Z', '#a07450');
  paint(ctx, 'M15-48l11-5 3 3-11 5Z', '#d4aa70', false);
  paint(ctx, 'M25-57l7-3 6 4-3 9-6 3-5-4Z', '#84978d');
  paint(ctx, 'M31-54l5-2-3 8-4 2Z', '#414f48');
  paint(ctx, 'M-12-4h5v3h-5Zm20-1h5v3H8Z', '#d3a769', false);
}

function drawRepairPost(ctx: CanvasRenderingContext2D): void {
  paint(ctx, 'M-22 2h40l6-6v7l-6 6h-40Z', '#75543a');
  paint(ctx, 'M-22 2l6-6h40l-6 6Z', '#ad8457');
  paint(ctx, 'M-19 4h35M-11 4v5m15-5v5', 'transparent');
  paint(ctx, 'M11-25h9v25l-8 3Zm-29-3h5V4h-5Z', '#75573b');
  paint(ctx, 'M-20-16h38v7h-38Z', '#c9965d');
  paint(ctx, 'M-20-16l5-5h37l-4 5Z', '#e0b47b');
  paint(ctx, 'M-16-9h4V4h-4Zm28 0h4V4h-4Z', '#704e35');
  paint(ctx, 'M-12-7h23v9h-23Z', '#8b6545');
  paint(ctx, 'M-8-4h15', 'transparent');
  paint(ctx, 'M-17-22v-23m34 23v-30', 'transparent');
  paint(ctx, 'M-24-36l9-13 32-4 9 12-8 8Z', '#6b7651');
  paint(ctx, 'M-24-36l9-13 32-4-8 14Z', '#929b67');
  paint(ctx, 'M-13-49l-8 11 5 1 8-13Zm15-2-8 12 6 1 8-14Z', '#b8b480', false);
  paint(ctx, 'M-24-36l42-5 8 0-8 8-8 1-3-3-6 4-7 1-3-3-5 4-8 1Z', '#75845b');
  paint(ctx, 'M-8-34h15v12H-8Z', '#aa8654');
  paint(ctx, 'M-2-32h3v3h4v3H1v3h-3v-3h-4v-3h4Z', '#e6d6a0', false);
  paint(ctx, 'M2-24h12v8H2Z M5-24v-3h6v3', '#a36245');
  paint(ctx, 'M7-20h3v2H7Z', '#e3bd7e', false);
  paint(ctx, 'M-16-17l-3-2 3-3 5 2 4-2 2 2-5 4Z', '#a9b4aa');
}

const defenseArt: Partial<Record<string, (ctx: CanvasRenderingContext2D) => void>> = {
  crystalLantern: drawCrystalLantern,
  lightningRod: drawLightningRod,
  steamTower: drawSteamTower,
  repairPost: drawRepairPost
};

function drawFrontierStructure(ctx: CanvasRenderingContext2D, id: string): void {
  const metal = (x: number, y: number, w: number, h: number, color: string): void => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 3);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  };

  metal(-19, -9, 38, 16, '#8c755d');
  if (['skyFoundry', 'etherRefinery', 'ascensionBeacon'].includes(id)) {
    const crystal = id === 'skyFoundry' ? '#9be1d6' : '#e2afe6';
    metal(-22, -32, 44, 26, '#607a80');
    metal(-24, -41, 48, 13, '#a88d77');
    metal(-8, id === 'ascensionBeacon' ? -76 : -53, 16, id === 'ascensionBeacon' ? 50 : 25, crystal);
    metal(-19, -22, 10, 11, '#d7b579');
    metal(9, -22, 10, 11, '#d7b579');
  }
}

export function drawDefenseStructure(ctx: CanvasRenderingContext2D, id: string, progress: number): void {
  if (progress < 0.28) return;
  const scale = Math.min(1, (progress - 0.2) / 0.7);
  ctx.save();
  ctx.scale(scale, scale);
  const draw = defenseArt[id];
  if (draw) {
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = '#49372c';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    draw(ctx);
  } else {
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#382c23';
    drawFrontierStructure(ctx, id);
  }
  ctx.restore();
}
