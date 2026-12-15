import { createCacheCanvas } from './canvas-cache.ts';
import { line, glint, oval, paint } from './illustration.ts';
import { BlueprintConfig } from '../config/buildings.ts';
import { drawDefenseMotion, drawDefenseStructure } from './defense-props.ts';

const TAU = Math.PI * 2;

const WOOD = { top: '#c69356', front: '#936139', side: '#63412b', trim: '#dfa968' };
const TIMBER_DARK = { top: '#9d6c3e', front: '#724926', side: '#4b2f18', trim: '#b7814e' };
const BRICK = { top: '#bbb09a', front: '#8f8171', side: '#6a6055', trim: '#cfc4ae' };
const METAL = { top: '#94adb0', front: '#607b7f', side: '#3f575c', trim: '#b7ced0' };
const BRASS = { top: '#e5be73', front: '#b6893e', side: '#7d5a24', trim: '#f5d796' };

type Material = {
  top: string;
  front: string;
  side: string;
  trim?: string;
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv * inv;
}

function ellipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function block(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  depth: number,
  material: Material
): void {
  ctx.fillStyle = material.front;
  ctx.fillRect(x, y, width, height);

  if (material.trim && height > 3) {
    ctx.fillStyle = material.trim;
    ctx.fillRect(x + 1, y, Math.max(0, width - 2), 1.4);
  }

  ctx.fillStyle = material.side;
  ctx.beginPath();
  ctx.moveTo(x + width, y);
  ctx.lineTo(x + width + depth, y - depth * 0.65);
  ctx.lineTo(x + width + depth, y + height - depth * 0.65);
  ctx.lineTo(x + width, y + height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = material.top;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + depth, y - depth * 0.65);
  ctx.lineTo(x + width + depth, y - depth * 0.65);
  ctx.lineTo(x + width, y);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.strokeStyle = '#412d26ad';
  ctx.lineWidth = 1;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.lineTo(x+depth,y-depth*.65);
  ctx.lineTo(x+width+depth,y-depth*.65);
  ctx.lineTo(x+width+depth,y+height-depth*.65);
  ctx.lineTo(x+width,y+height);
  ctx.lineTo(x,y+height);
  ctx.closePath();
  ctx.stroke();
  if (height > 4 && width > 8) {
    ctx.fillStyle = '#ffdd9f94';
    ctx.fillRect(x+2,y+2,1.5,1.5);
    ctx.fillRect(x+width-4,y+2,1.5,1.5);
  }
  ctx.restore();
}

function log(ctx: CanvasRenderingContext2D, x: number, y: number, angle = -0.25): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#755030';
  ctx.fillRect(0, -6, 26, 12);
  ellipse(ctx, 26, 0, 4, 6, '#755030');
  ctx.fillStyle = '#a87947';
  ctx.fillRect(0, -5, 24, 2);
  ctx.fillRect(5, 1, 20, 1);
  ellipse(ctx, 0, 0, 4.5, 6, '#d2a265');
  ellipse(ctx, 0, 0, 2, 3, '#ad7845');
  ctx.restore();
}

function plankStack(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  block(ctx, x, y, 22, 3.2, 7, WOOD);
  block(ctx, x + 1, y - 3.5, 20, 3.2, 6.5, WOOD);
}

/**
 * Desenha uma peça independente quando `progress` alcança `start`.
 * A peça surge suavemente de `start` até `end` e permanece visível após `end`.
 */
function placePart(
  ctx: CanvasRenderingContext2D,
  progress: number,
  start: number,
  end: number,
  draw: () => void
): void {
  if (progress <= start) return;
  const span = Math.max(0.0001, end - start);
  const amount = easeOutCubic((progress - start) / span);
  ctx.save();
  ctx.globalAlpha *= amount;
  ctx.translate(0, -10*(1-amount) + 1.2*Math.sin(amount*Math.PI));
  draw();
  ctx.restore();
}

function drawSawBlade(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, spin: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.78);
  ctx.rotate(spin);

  ctx.fillStyle = METAL.front;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const baseAngle = (i * TAU) / 10;
    const tipAngle = baseAngle + TAU / 20;
    const innerR = radius * 0.78;
    const outerR = radius * 1.15;
    const x1 = Math.cos(baseAngle) * innerR;
    const y1 = Math.sin(baseAngle) * innerR;
    const x2 = Math.cos(tipAngle) * outerR;
    const y2 = Math.sin(tipAngle) * outerR;
    const x3 = Math.cos(baseAngle + TAU / 10) * innerR;
    const y3 = Math.sin(baseAngle + TAU / 10) * innerR;
    if (i === 0) ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
  }
  ctx.closePath();
  ctx.fill();

  ellipse(ctx, 0, 0, radius * 0.78, radius * 0.78, METAL.top);
  ellipse(ctx, 0, 0, radius * 0.28, radius * 0.28, BRASS.front);
  ctx.restore();
}

function drawSawmill(ctx: CanvasRenderingContext2D, progress: number, time: number | null, built: boolean): void {
  // Peça 1: Base e cavalete inferior da serraria
  placePart(ctx, progress, 0.0, 0.22, () => {
    block(ctx, -20, 13, 50, 5, 13, WOOD);
    block(ctx, -15, 18, 5, 4, 3, TIMBER_DARK);
    block(ctx, 21, 18, 5, 4, 3, TIMBER_DARK);
  });

  // Peça 2: Suportes verticais e escoras diagonais
  placePart(ctx, progress, 0.22, 0.46, () => {
    block(ctx, 4, -10, 5, 23, 4, TIMBER_DARK);
    block(ctx, 24, -14, 5, 23, 4, TIMBER_DARK);
    ctx.strokeStyle = TIMBER_DARK.side;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(6.5, 12);
    ctx.lineTo(14, 2);
    ctx.moveTo(26.5, 8);
    ctx.lineTo(19, -2);
    ctx.stroke();
  });

  // Peça 3: Guia superior e disco de serra metálico
  placePart(ctx, progress, 0.46, 0.72, () => {
    block(ctx, 0, -14, 34, 5.5, 9, WOOD);
    line(ctx,'M5 -15V-33H27V-18','#4b332c',4);
    block(ctx,1,-36,30,4,4,WOOD);
    line(ctx,'M6 -29L14 -34M27 -28L21 -34','#a57448',2.5);
    if (time !== null) drawSawMotion(ctx, time, built);
  });

  // Peça 4: Pilha de toras e tábuas serradas
  placePart(ctx, progress, 0.72, 1.0, () => {
    log(ctx, -23, 4);
    log(ctx, -27, 10);
    log(ctx, -18, 16);
    if (time !== null) plankStack(ctx, built ? 6 + 2*Math.sin(time*3) : 6, 8);
  });
}

function drawFurnace(ctx: CanvasRenderingContext2D, progress: number, time: number | null, built: boolean): void {
  // Peça 1: Base de pedra/tijolo
  placePart(ctx, progress, 0.0, 0.2, () => {
    block(ctx, -23, 9, 38, 6, 13, BRICK);
  });

  // Peça 2: Pilares e câmara inferior com abertura de fornalha
  placePart(ctx, progress, 0.2, 0.42, () => {
    block(ctx, -18, 1, 11, 8, 12, BRICK);
    block(ctx, 4, 1, 11, 8, 12, BRICK);
    ellipse(ctx, -1.5, 6.5, 5.2, 3.2, '#2d241e');
    if (time === null) return;
    const emberPulse = built ? 0.75 + 0.25 * Math.sin(time * 6) : 0.35;
    ctx.save();
    ctx.globalAlpha *= emberPulse;
    ellipse(ctx, -1.5, 7.2, 3.6, 1.8, '#f97316');
    ctx.restore();
  });

  // Peça 3: Corpo superior e cinta de ferro
  placePart(ctx, progress, 0.42, 0.66, () => {
    block(ctx, -18, -7, 11, 8, 12, BRICK);
    block(ctx, 4, -7, 11, 8, 12, BRICK);
    block(ctx, -18, -14, 33, 7, 12, BRICK);
    ctx.fillStyle = METAL.front;
    ctx.fillRect(-18, -8.5, 33, 2);
    ctx.strokeStyle='#372e2c';ctx.lineWidth=1;
    paint(ctx,'M-10 9V0Q-1 -12 7 0V9Z','#4a302d');
    if (time !== null) drawFire(ctx, time, built);
  });

  // Peça 4: Fuste da chaminé
  placePart(ctx, progress, 0.66, 0.86, () => {
    block(ctx, -1, -37, 12, 19, 8, BRICK);
    ctx.fillStyle = METAL.front;
    ctx.fillRect(-1, -28, 12, 1.8);
  });

  // Peça 5: Coroa e duto da chaminé
  placePart(ctx, progress, 0.86, 1.0, () => {
    block(ctx, -4, -40, 18, 5, 9, BRICK);
    ellipse(ctx, 9, -43, 5, 1.8, '#3d3732');
    line(ctx,'M0 -31H9M5 -35V-31M6 -26V-21M-18 -11H15M-14 -14V-11M4 -11V-8','#534031',.92);
    if (time !== null) drawSmoke(ctx, time, built);
  });
}

function drawGear(ctx: CanvasRenderingContext2D, angle: number): void {
  ctx.save();
  ctx.translate(9, -9);
  ctx.scale(1, 0.69);
  ctx.fillStyle = '#6d4e34';
  ctx.beginPath();
  ctx.arc(0, 2.5, 11, 0, TAU);
  ctx.fill();

  ctx.rotate(angle);
  ctx.strokeStyle = BRASS.front;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, TAU);
  ctx.stroke();

  ctx.fillStyle = BRASS.top;
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(-2, -13, 4, 4);
    ctx.rotate(TAU / 8);
  }
  ellipse(ctx, 0, 0, 2.5, 2.5, METAL.top);
  ctx.restore();
}

function drawGearWorkshop(
  ctx: CanvasRenderingContext2D,
  progress: number,
  time: number | null,
  built: boolean
): void {
  // Peça 1: Plataforma/base da oficina
  placePart(ctx, progress, 0.0, 0.25, () => {
    block(ctx, -28, 12, 43, 5, 14, WOOD);
  });

  // Peça 2: Corpo da bancada/oficina com prateleiras e suportes
  placePart(ctx, progress, 0.25, 0.54, () => {
    block(ctx, -23, -3, 33, 15, 12, WOOD);
    block(ctx, -25, -4, 4, 16, 3, TIMBER_DARK);
    block(ctx, 8, -4, 4, 16, 3, TIMBER_DARK);
    ctx.fillStyle = TIMBER_DARK.side;
    ctx.fillRect(-19, 4, 25, 1.5);
    ctx.fillRect(-19, 9, 25, 1.5);
  });

  // Peça 3: Engrenagem principal montada
  placePart(ctx, progress, 0.54, 0.8, () => {
    block(ctx,-21,-30,30,19,5,TIMBER_DARK);
    block(ctx,-24,-33,37,4,6,WOOD);
    line(ctx,'M-18 -25H5M-14 -24V-17M-8 -25V-19M-3 -24V-15','#eab76d',1.55);
    if (time !== null) drawGears(ctx, time, built);
  });

  // Peça 4: Bigorna / bloco metálico de acabamento
  placePart(ctx, progress, 0.8, 1.0, () => {
    block(ctx, 20, 9.5, 12, 5.5, 4.5, METAL);
    block(ctx, 18, 8.5, 5, 2.5, 4.5, METAL);
  });
}

function drawDroneFrame(ctx: CanvasRenderingContext2D, time: number, built: boolean): void {
  ctx.save();
  ctx.translate(-33, 7);
  ctx.strokeStyle = METAL.side;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(7, -15);
  ctx.lineTo(33, -5);
  ctx.moveTo(9, -5);
  ctx.lineTo(29, -16);
  ctx.stroke();

  const rotors: ReadonlyArray<[number, number]> = [
    [7, -15],
    [33, -5],
    [9, -5],
    [29, -16]
  ];
  for (let i = 0; i < rotors.length; i++) {
    const [rx, ry] = rotors[i];
    ellipse(ctx, rx, ry, 5, 2.8, METAL.top);
    if (built) {
      const span = 2.2 + 2.4 * Math.abs(Math.sin(time * 24 + i * 1.4));
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rx - span, ry - 1.5);
      ctx.lineTo(rx + span, ry + 1.5);
      ctx.stroke();
    }
  }
  ellipse(ctx, 20, -10, 6, 3.4, BRASS.front);
  ctx.restore();
}

function drawDroneStation(
  ctx: CanvasRenderingContext2D,
  progress: number,
  time: number | null,
  built: boolean
): void {
  // Peça 1: Plataforma de pouso
  placePart(ctx, progress, 0.0, 0.25, () => {
    block(ctx, -30, 12, 58, 5, 11, WOOD);
    ellipse(ctx, -1, 13.5, 14, 4.2, 'rgba(245, 215, 150, 0.28)');
  });

  // Peça 2: Suportes laterais e torre de controle
  placePart(ctx, progress, 0.25, 0.56, () => {
    block(ctx, -27, 2, 23, 10, 8, WOOD);
    block(ctx, 9, -1, 21, 13, 12, WOOD);
    block(ctx, 18, -14, 4, 13, 4, METAL);
  });

  // Peça 3: Módulo/bateria metálica da estação
  placePart(ctx, progress, 0.56, 0.78, () => {
    block(ctx, -24, -5, 18, 7, 7, METAL);
    ellipse(ctx, -15, -6.5, 3.5, 1.8, built ? '#7dd3fc' : METAL.trim);
  });

  // Peça 4: Estrutura e rotores do drone
  placePart(ctx, progress, 0.78, 1.0, () => {
    block(ctx,13,-25,17,14,5,METAL);
    block(ctx,10,-28,22,4,5,TIMBER_DARK);
    line(ctx,'M21 -29V-42','#524133',2);
    oval(ctx,21,-42,2.7,2.7,'#e6924c');
    if (time !== null) drawStationMotion(ctx, time, built);
  });
}

function drawDock(ctx: CanvasRenderingContext2D, progress: number, time: number | null): void {
  // Peças 1..3: Seções do píer de madeira em sequência
  for (let i = 0; i < 3; i++) {
    const start = i * 0.2;
    const end = (i + 1) * 0.2;
    placePart(ctx, progress, start, end, () => {
      block(ctx, -34 + i * 2, 14 - i * 5, 61, 5, 9, WOOD);
    });
  }

  // Peça 4: Pilares/suportes de amarração
  placePart(ctx, progress, 0.6, 0.85, () => {
    block(ctx, -25, -7, 7, 23, 4, TIMBER_DARK);
    block(ctx, 24, -12, 7, 23, 4, TIMBER_DARK);
  });

  // Peça 5: Cabeços metálicos de atracagem e cabo de guia
  placePart(ctx, progress, 0.85, 1.0, () => {
    block(ctx, -29, -10, 12, 4, 6, METAL);
    block(ctx, 20, -15, 12, 4, 6, METAL);
    if (time !== null) drawDockMotion(ctx, time);
  });
}

export function drawDockWarehouse(ctx: CanvasRenderingContext2D, x: number, y: number, stocked: boolean, time = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#453429';
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';
  ellipse(ctx, 2, 5, 28, 10, 'rgba(42,33,22,.29)');
  block(ctx, -22, 1, 41, 8, 7, TIMBER_DARK);
  block(ctx, -19, -19, 35, 22, 8, WOOD);
  paint(ctx, 'M-20-17-1-36 18-17 18 3-20 3Z', '#b38455');
  paint(ctx, 'M-24-17-2-39 10-44 32-23 17-15-2-34-19-15Z', '#658277');
  paint(ctx, 'M-2-39 10-44 32-23 17-15Z', '#507066');
  paint(ctx, 'M6-39 27-21M2-35 23-17M-17-21-3-34', 'transparent');
  paint(ctx, 'M-13 2v-18h23V2Z', '#554033');
  line(ctx,'M-14 -17H11M-16 -15V1M13 -15V1M-19 4H17M6 -30L19 -37M12 -25L24 -31','#493a32',1.2);
  if (stocked) {
    block(ctx, -11, -8, 9, 9, 3, WOOD);
    block(ctx, 0, -12, 8, 13, 3, TIMBER_DARK);
    ellipse(ctx, -1, -23, 2.7, 2.7, '#f5d796');
    line(ctx,'M-10 -7L-3 0 M-3 -7L-10 0M2 -11L7 -1','#ffd898',1);
    glint(ctx,-1,-23,2.8+1.7*Math.sin(time*3));
  } else {
    paint(ctx, 'M-13 2v-18h23V2ZM-2-16V2', '#8c623d');
    ctx.fillStyle = BRASS.top;
    ctx.fillRect(-5, -8, 5, 1.5);
  }
  ctx.restore();
}

const FOUNDATION_EDGE = [
  [-44, 4], [-33, -12], [-9, -17], [30, -16], [46, -3],
  [42, 16], [29, 27], [-27, 27], [-42, 18]
] as const;

function fillFoundation(ctx: CanvasRenderingContext2D, offset: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(FOUNDATION_EDGE[0][0], FOUNDATION_EDGE[0][1] + offset);
  for (let i = 1; i < FOUNDATION_EDGE.length; i++) {
    const [x, y] = FOUNDATION_EDGE[i];
    ctx.lineTo(x, y + offset);
  }
  ctx.closePath();
  ctx.fill();
}

function drawSiteFoundation(ctx: CanvasRenderingContext2D, id: string): void {
  ctx.save();
  ctx.lineWidth = 1.35;
  ctx.strokeStyle = '#503e32';
  ctx.lineJoin = 'round';
  if (id === 'airshipDock' || id === 'tradingPost' || id === 'sawmill') {
    // Raised timber apron, with strap irons at both ends.
    paint(ctx, 'M-42 0L-28 -15H32L43 1V17L32 25H-34L-42 17Z', '#795137');
    paint(ctx, 'M-42 0L-28 -15H32L43 1V11L32 19H-34L-42 12Z', '#b88452');
    line(ctx, 'M-35 -8H37M-41 0H42M-42 9H42M-18 -8V0M17 9V19M0 0V9', '#805235', 1.1);
    line(ctx, 'M-36 14L-33 17H31L37 13M-39 3H-22M21 6H34', '#e3b475', 1.4);
    paint(ctx, 'M-29 12H-24V25H-29Z M23 12H28V25H23Z', '#666059');
    oval(ctx, -26.5, 21, 1.2, 1.2, '#edcd94');
    oval(ctx, 25.5, 21, 1.2, 1.2, '#edcd94');
  } else if (id === 'crystalLantern' || id === 'lightningRod' || id === 'ascensionBeacon') {
    oval(ctx, 1, 8, 38, 15, '#554d4a');
    oval(ctx, 0, 4, 38, 15, '#958774');
    oval(ctx, 0, 4, 32, 12, '#c9ae78');
    oval(ctx, 0, 4, 30, 10, '#706c61');
    line(ctx, 'M-33 1L-38 0M-24 14L-27 18M25 14L28 18M32 1L38 0M0 19V23', '#5c5045', 1.35);
    glint(ctx, 0, 16, 3.9, id === 'ascensionBeacon' ? '#e6c8ff' : '#ffe598');
  } else if (id === 'furnace' || id === 'skyFoundry' || id === 'steamTower' || id === 'etherRefinery') {
    paint(ctx, 'M-39 2L-28 -12H26L40 -1V13L28 22H-29L-39 14Z', '#655751');
    paint(ctx, 'M-39 2L-28 -12H26L40 -1V8L28 17H-29L-39 9Z', '#9e9482');
    line(ctx, 'M-38 6H39M-30 17L-20 6M-8 17L-5 7M12 17L11 7M32 14L22 6M-25 17V22M2 17V22M21 17V22', '#69635e', 1.25);
    line(ctx, 'M-35 9L-28 15H26L36 9', '#d5b992', 1.45);
  } else {
    drawGravel(ctx);
  }
  ellipse(ctx, 4, 9, 31, 7, 'rgba(42, 33, 22, .24)');
  ctx.restore();
}

function drawGravel(ctx: CanvasRenderingContext2D): void {
  fillFoundation(ctx, 3, '#60543d');
  fillFoundation(ctx, 0, '#ab9062');
  line(ctx,'M-41 15L-26 24H28L39 16M-25 26L-23 20M-6 26L-6 22M18 26L17 21','#d5b376',1.45);
  ellipse(ctx, -36, 15, 4, 2.1, '#bba37a');
  ellipse(ctx, -29, 21, 3, 1.6, '#c7ad7f');
  ellipse(ctx, 30, 22, 4.5, 2, '#bba37a');
  ellipse(ctx, 39, 9, 3.5, 2.3, '#c7ad7f');
  ellipse(ctx, 4, 22, 3, 1.3, '#7e6a4c');
}

function drawTradingPost(ctx: CanvasRenderingContext2D, progress: number): void {
  ctx.lineWidth = 1.35;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#493528';

  placePart(ctx, progress, .08, .35, () => {
    paint(ctx, 'M-27 7 18 9 32 0 29 8 18 15-27 13Z', '#786957');
    paint(ctx, 'M-27 7-14-3 31-2 32 0 18 9Z', '#a89876');
    paint(ctx, 'M-23 11-10 12M-2 12l12 1m9-2 10-6', 'transparent');
    paint(ctx, 'M10 4 28-8V-36L10-25Z', '#75543a');
    paint(ctx, 'M15-24v24m5-27v24m4-27v23', 'transparent');
    paint(ctx, 'M-24-28H13V7H-24Z', '#99724f');
    paint(ctx, 'M-20-26H9V-10H-20Z', '#574237');
    paint(ctx, 'M-17-14h8v4h-8zm13-3h8v7h-8z', '#b9935f');
    paint(ctx, 'M-25-27h5V6h-5zm34 0h5V7H9z', '#684733');
    paint(ctx, 'M-25-27h2V6h-2zm34 0h2V6H9z', '#bc9062', false);
    paint(ctx, 'M-24-5H14M-24 0H14', 'transparent');
    paint(ctx, 'M-25-11H12l4 3H-28Z', '#d4a26d');
    paint(ctx, 'M-28-8h44v4h-44z', '#aa7047');
  });

  placePart(ctx, progress, .39, .75, () => {
    paint(ctx, 'M-30-28-13-52 6-63 32-38 15-26Z', '#466764');
    paint(ctx, 'M-13-52 6-63 32-38 15-26Z', '#789089');
    paint(ctx, 'M-5-44 13-54M2-38l17-10m-9 18 17-11m-24-10 6 6m-3-18 9 9', 'transparent');
    paint(ctx, 'M-28-28-13-50 13-26Z', '#8c613f');
    paint(ctx, 'M-23-32l10-14 18 17z', '#c09260');
    paint(ctx, 'M-15-37h6v6h-6z', '#6c4e38');
    paint(ctx, 'M-32-27-14-54-10-52 17-27 13-23-13-47-28-24Z', '#527571');
    paint(ctx, 'M-29-27-13-51 15-26 14-25-13-49-28-26Z', '#92a395', false);
    paint(ctx, 'M-25-25H11v5h-36z', '#6b4933');
    paint(ctx, 'M-11-25h13v8h-13z', '#ba985c');
    paint(ctx, 'M-8-22h7m-3-2 3 2-3 2', 'transparent');
  });

  placePart(ctx, progress, .72, .96, () => {
    paint(ctx, 'M14 2 20-3h12v11l-6 5H14Z', '#8f623d');
    paint(ctx, 'M14 2 20-3h12l-6 5Z', '#c99e64');
    paint(ctx, 'M14 2h12v11H14z', '#ac784c');
    paint(ctx, 'M16 4l8 7m0-7-8 7', 'transparent');
    paint(ctx, 'M-22-23v7m-4 1 2-3h5l2 3-1 6h-7z', '#e9b66e');
    paint(ctx, 'M-24-15h4v4h-4z', '#f8dd9b', false);
  });
}

const SIGN_SCALE = 4;
const SIGN_FONT = 'bold 9px Georgia, serif';
const siteSigns = new Map<string, { image: HTMLCanvasElement; x: number; y: number }>();

function drawSiteSign(ctx: CanvasRenderingContext2D, name: string): void {
  let sign = siteSigns.get(name);
  if (!sign) {
    const image = createCacheCanvas(() => siteSigns.delete(name));
    const paint = image.getContext('2d')!;
    paint.font = SIGN_FONT;
    const split = name.lastIndexOf(' ');
    const lines = paint.measureText(name).width > 64 && split > 0
      ? [name.slice(0, split), name.slice(split + 1)]
      : [name];
    const width = Math.max(44, Math.ceil(Math.max(...lines.map(line => paint.measureText(line).width))) + 16);
    const top = -11 - 10 * lines.length;
    const x = -width / 2 - 2;
    const y = top - 2;

    image.width = (width + 4) * SIGN_SCALE;
    image.height = (21 - y) * SIGN_SCALE;
    paint.setTransform(SIGN_SCALE, 0, 0, SIGN_SCALE, -x * SIGN_SCALE, -y * SIGN_SCALE);
    paintSiteSign(paint, lines, width, top);
    sign = { image, x, y };
    siteSigns.set(name, sign);
  }

  // A placa e as letras se movem juntas com a mesma interpolação.
  ctx.drawImage(sign.image, sign.x, sign.y, sign.image.width / SIGN_SCALE, sign.image.height / SIGN_SCALE);
}

function paintSiteSign(ctx: CanvasRenderingContext2D, lines: string[], width: number, top: number): void {
  ctx.font = SIGN_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const left = -width / 2;
  const right = width / 2;
  const bottom = -2;
  const post = width / 5;

  ellipse(ctx, -post + 2, 16, 6, 2.5, 'rgba(48, 32, 19, .36)');
  ellipse(ctx, post + 2, 16, 6, 2.5, 'rgba(48, 32, 19, .36)');
  block(ctx, -post, -6, 4, 22, 2, TIMBER_DARK);
  block(ctx, post, -6, 4, 22, 2, TIMBER_DARK);

  ctx.fillStyle = WOOD.front;
  ctx.strokeStyle = TIMBER_DARK.side;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(left + 3, top);
  ctx.lineTo(right - 3, top);
  ctx.lineTo(right, top + 3);
  ctx.lineTo(right, bottom - 3);
  ctx.lineTo(right - 3, bottom);
  ctx.lineTo(left + 3, bottom);
  ctx.lineTo(left, bottom - 3);
  ctx.lineTo(left, top + 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = WOOD.trim;
  ctx.fillRect(left + 4, top + 1.5, width - 8, 1.5);
  ctx.fillStyle = TIMBER_DARK.front;
  ctx.fillRect(left + 4, bottom - 3, width - 8, 1);
  ctx.fillRect(left + 2, top + 5, 5, 1);
  ctx.fillRect(right - 8, bottom - 5, 6, 1);
  const pinY = (top + bottom) / 2;
  ellipse(ctx, left + 4, pinY, 1.5, 1.5, BRASS.top);
  ellipse(ctx, right - 4, pinY, 1.5, 1.5, BRASS.top);

  ctx.fillStyle = TIMBER_DARK.side;
  lines.forEach((line, index) => ctx.fillText(line, 0, top + 10 + 10 * index));
  ctx.fillStyle = '#fff0cb';
  lines.forEach((line, index) => ctx.fillText(line, 0, top + 9 + 10 * index));
}

export interface ConstructionDrawOptions {
  baseOnly?: boolean;
  time?: number;
  built?: boolean;
}

export function drawConstructionSite(
  ctx: CanvasRenderingContext2D,
  bp: BlueprintConfig,
  progress: number,
  options: ConstructionDrawOptions = {}
): void {
  const time = options.baseOnly ? null : options.time ?? 0;
  const built = options.built ?? progress >= 1;

  ctx.save();
  ctx.translate(bp.x + bp.w / 2, bp.y + bp.h / 2);

  drawSiteFoundation(ctx, built ? bp.id : '');

  switch (bp.id) {
    case 'sawmill':
      drawSawmill(ctx, progress, time, built);
      break;
    case 'furnace':
      drawFurnace(ctx, progress, time, built);
      break;
    case 'gearWorkshop':
      drawGearWorkshop(ctx, progress, time, built);
      break;
    case 'droneStation':
      drawDroneStation(ctx, progress, time, built);
      break;
    case 'airshipDock':
      drawDock(ctx, progress, time);
      break;
    case 'tradingPost':
      drawTradingPost(ctx, progress);
      if (time !== null && built) drawTradingFlag(ctx, time);
      break;
    default:
      drawDefenseStructure(ctx, bp.id, progress, time);
  }

  if (!built) drawSiteSign(ctx, bp.name);

  ctx.restore();
}

function drawSawMotion(ctx: CanvasRenderingContext2D, time: number, built: boolean): void {
  const spin = built ? time * 3.1 + .32*Math.sin(time*3) : 0;
  drawSawBlade(ctx, 17, -18, 10, spin);
  if(built) for(let i=0;i<4;i++) {
    const f = (time*1.7+i*.25)%1;
    oval(ctx,7-14*f,-12-6*Math.sin(f*Math.PI)+15*f,1,.64,'#ffda8a',spin+i);
  }
}

function drawFire(ctx: CanvasRenderingContext2D, time: number, built: boolean): void {
  ctx.save();ctx.translate(-1,8);ctx.scale(1,built ? 1+.13*Math.sin(time*9)+.1*Math.cos(time*14):.5);
  paint(ctx,'M-7 0Q-8 -5 -4 -9L-3 -5 1 -13 3 -6 6 -8 6 0Z','#e56932',false);
  paint(ctx,'M-4 0L0 -7 1 -3 3 -5 4 0Z','#ffe487',false);
  ctx.restore();
}

function drawSmoke(ctx: CanvasRenderingContext2D, time: number, built: boolean): void {
  if (built) for (let i=0;i<4;i++) {
    const u = (time*.54+i*.25)%1;
    ctx.save();ctx.globalAlpha *= .56*Math.sin(Math.PI*u);
    oval(ctx,9+u*11+Math.sin(u*7)*3,-43-u*31,3+u*6,2.2+u*5,'#ebddc7');
    ctx.restore();
  }
}

function drawGears(ctx: CanvasRenderingContext2D, time: number, built: boolean): void {
  ctx.save();ctx.translate(-12,-11);ctx.scale(.7,.7);
  drawGear(ctx,built ? -time*1.57 : 0);
  ctx.restore();
  drawGear(ctx, built ? time * 1.1 : 0);
}

function drawStationMotion(ctx: CanvasRenderingContext2D, time: number, built: boolean): void {
  glint(ctx,21,-42,2+2*Math.sin(time*4));
  for(let i=0;i<3;i++) oval(ctx,17+i*4,-18,1.6,2,Math.sin(time*3-i)>.2?'#99ecd2':'#394756');
  ctx.save();
  ctx.translate(0,built ? -3+Math.sin(time*3)*2 : 0);
  drawDroneFrame(ctx, time, built);
  ctx.restore();
}

function drawDockMotion(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.strokeStyle = BRASS.front;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-23, -8);
  ctx.quadraticCurveTo(0, -2+Math.sin(time*2), 26, -13);
  ctx.stroke();
  line(ctx,'M-24 -10V-27 M-25 9H-16M23 5H32M-25 6H-16M23 8H32','#ffe0a2',1.5);
  ctx.save();ctx.translate(-24,-27);ctx.rotate(Math.sin(time*3)*.15);
  paint(ctx,'M0 0L-14 -3 -10 2 -15 5 0 6Z','#af5033',false);
  ctx.restore();
}

function drawTradingFlag(ctx: CanvasRenderingContext2D, time: number): void {
  glint(ctx, -19, -16, 3.1 + Math.sin(time * 3));
  ctx.translate(18, -45);
  ctx.rotate(.12 * Math.cos(time * 2.6));
  paint(ctx, 'M0 0L9 5 20 2 16 6 19 10 9 12 0 6Z', '#c7593d', false);
  line(ctx, 'M2 4L10 8 15 6', '#ffd18d', 1.3);
}

// As partes em movimento ficam sobre a base pronta. Durante a obra, placePart
// ainda aplica a posição e a opacidade de cada etapa ao conjunto completo.
export function drawConstructionMotion(ctx: CanvasRenderingContext2D, bp: BlueprintConfig, time: number): void {
  ctx.save();
  ctx.translate(bp.x + bp.w / 2, bp.y + bp.h / 2);
  switch (bp.id) {
    case 'sawmill':
      drawSawMotion(ctx, time, true);
      plankStack(ctx, 6 + 2 * Math.sin(time * 3), 8);
      break;
    case 'furnace':
      drawFire(ctx, time, true);
      drawSmoke(ctx, time, true);
      break;
    case 'gearWorkshop':
      drawGears(ctx, time, true);
      break;
    case 'droneStation':
      drawStationMotion(ctx, time, true);
      break;
    case 'airshipDock':
      drawDockMotion(ctx, time);
      break;
    case 'tradingPost':
      drawTradingFlag(ctx, time);
      break;
    default:
      drawDefenseMotion(ctx, bp.id, time);
  }
  ctx.restore();
}
