import { DEFENSE_RADIUS } from '../config/defense.ts';
import type { GameState } from '../domain/types.ts';
import { defenseCenter } from '../gameplay/defense-areas.ts';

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

export function drawDefenseStructure(ctx: CanvasRenderingContext2D, id: string, progress: number): void {
  if (progress < 0.28) return;
  const scale = Math.min(1, (progress - 0.2) / 0.7);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#382c23';

  const metal = (x: number, y: number, w: number, h: number, color: string): void => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 3);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  };

  metal(-19, -9, 38, 16, '#8c755d');
  if (id === 'crystalLantern') {
    metal(-5, -47, 10, 41, '#8b6548');
    ctx.beginPath();
    ctx.moveTo(0, -66);
    ctx.lineTo(12, -52);
    ctx.lineTo(8, -34);
    ctx.lineTo(-8, -34);
    ctx.lineTo(-12, -52);
    ctx.closePath();
    ctx.fillStyle = '#f5ce87';
    ctx.fill();
    ctx.stroke();
    metal(-3, -55, 6, 14, '#fff0b0');
  } else if (id === 'lightningRod') {
    metal(-4, -66, 8, 58, '#ab8763');
    metal(-10, -69, 20, 7, '#c4ad83');
    metal(-11, -53, 22, 7, '#87b1ae');
    metal(-11, -43, 22, 7, '#87b1ae');
    metal(-3, -80, 6, 14, '#f5d297');
  } else if (id === 'steamTower') {
    metal(-14, -40, 28, 35, '#75918c');
    metal(-17, -47, 34, 20, '#b28256');
    metal(3, -46, 31, 9, '#acac96');
    metal(24, -49, 9, 14, '#79827b');
    metal(-11, -65, 8, 20, '#967554');
    metal(-12, -65, 10, 5, '#d4b584');
  } else if (['skyFoundry', 'etherRefinery', 'ascensionBeacon'].includes(id)) {
    const crystal = id === 'skyFoundry' ? '#9be1d6' : '#e2afe6';
    metal(-22, -32, 44, 26, '#607a80');
    metal(-24, -41, 48, 13, '#a88d77');
    metal(-8, id === 'ascensionBeacon' ? -76 : -53, 16, id === 'ascensionBeacon' ? 50 : 25, crystal);
    metal(-19, -22, 10, 11, '#d7b579');
    metal(9, -22, 10, 11, '#d7b579');
  } else if (id === 'repairPost') {
    metal(-20, -30, 40, 28, '#738b7d');
    metal(-24, -39, 48, 12, '#b78a58');
    metal(-4, -25, 8, 20, '#bed5a3');
    metal(-11, -19, 22, 8, '#bed5a3');
  }
  ctx.restore();
}
