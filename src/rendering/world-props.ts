import { paint, line, oval, glint } from './illustration.ts';
import { drawIllustratedWarehouse, getWarehouseArt, type WarehouseArt } from './warehouse-art.ts';

export interface PropState {
  active?: number;
  time?: number;
}

export interface DrawOptions {
  scale?: number;
  shadow?: boolean;
}

function limitar01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function sombraDeContato(
  ctx: CanvasRenderingContext2D,
  cx: number,
  rx: number,
  ry: number,
  cy: number,
  alpha: number,
): void {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#2a1a0a';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawMarketShell(ctx: CanvasRenderingContext2D, active: number): void {
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#493527';
  paint(ctx, 'M-42 -8 H37 L52 -16 V-7 L37 1 H-42Z', '#887866');
  paint(ctx, 'M36 -8 L51 -16 V-60 L36 -52Z', '#937256');
  paint(ctx, 'M-39 -54 H37 V-8 H-39Z', '#c8a37b');

  ctx.strokeStyle = '#77563e';
  ctx.lineWidth = .85;
  paint(ctx, 'M-38 -46 H36 M-38 -39 H36 M-39 -15 H36 M39 -42 L50 -48 M39 -34 L50 -40 M39 -26 L50 -32 M39 -18 L50 -24', 'transparent');
  paint(ctx, 'M42 -38 L48 -41 V-28 L42 -25Z', '#513f31');
  paint(ctx, 'M43 -37 L47 -39 V-29 L43 -27Z', active > .5 ? '#ecc681' : '#777c68', false);
  paint(ctx, 'M45 -38 V-28 M42 -32 L48 -35', 'transparent');
  ctx.strokeStyle = '#655747';
  paint(ctx, 'M-40 -4 H37 L50 -11 M-28 -7 V-4 M-14 -4 V0 M2 -7 V-4 M17 -4 V0 M30 -7 V-4', 'transparent');

  ctx.strokeStyle = '#523627';
  ctx.lineWidth = 1.1;
  paint(ctx, 'M-39 -52 H-34 V-8 H-39Z M32 -52 H37 V-8 H32Z', '#8d5d3e');
  ctx.fillStyle = '#b9875a';
  ctx.fillRect(-38, -50, 1.5, 39);
  ctx.fillRect(33, -50, 1.5, 39);
}

function drawMarketRoof(ctx: CanvasRenderingContext2D): void {
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#59382e';
  paint(ctx, 'M24 -83 H36 L55 -60 L41 -52Z', '#7d483b');
  paint(ctx, 'M-29 -83 H25 L44 -55 H-49Z', '#ad654e');
  ctx.lineWidth = .9;
  ctx.strokeStyle = '#884b3b';
  paint(ctx, 'M-35 -75 H30 M-40 -68 H35 M-45 -61 H40 M-20 -81 L-23 -76 M-5 -81 L-6 -76 M11 -81 L12 -76 M-29 -74 L-32 -69 M-13 -74 L-15 -69 M3 -74 V-69 M19 -74 L21 -69 M-21 -67 L-24 -62 M-5 -67 L-6 -62 M11 -67 L12 -62 M26 -67 L29 -62 M-32 -60 L-35 -56 M-15 -60 L-17 -56 M1 -60 V-56 M17 -60 L18 -56 M32 -60 L35 -56', 'transparent');
  ctx.strokeStyle = '#d78c68';
  paint(ctx, 'M-28 -81 H23 M-37 -67 H33 M-42 -60 H38', 'transparent');
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = '#59382e';
  paint(ctx, 'M-49 -56 H44 L55 -61 L54 -57 L44 -51 H-48Z', '#8a4f3d');

  // Placa de madeira com uma balança gravada.
  ctx.lineWidth = 1;
  paint(ctx, 'M-14 -53 H11 L14 -50 V-41 H-17 V-50Z', '#6d4832');
  ctx.strokeStyle = '#ebc38b';
  paint(ctx, 'M-2 -50 V-44 M-6 -44 H2 M-10 -48 H6 M-10 -48 L-13 -44 H-7Z M6 -48 L3 -44 H9Z', 'transparent');
}

function drawMarketCounter(ctx: CanvasRenderingContext2D, active: number): void {
  ctx.strokeStyle = '#4b3326';
  ctx.lineWidth = 1.2;
  paint(ctx, 'M-33 -38 H31 V-19 H-33Z', active > .5 ? '#976744' : '#634732');

  ctx.strokeStyle = '#503626';
  ctx.lineWidth = .9;
  paint(ctx, 'M-30 -31 H28 V-29 H-30Z', '#a06d45');
  paint(ctx, 'M-25 -34 V-38 H-21 V-34 L-19 -33 V-31 H-27 V-33Z', '#9ba287');
  paint(ctx, 'M-16 -36 H-11 L-10 -31 H-17Z', '#c49a65');
  paint(ctx, 'M9 -37 H15 V-31 H9Z M19 -35 H25 V-31 H19Z', '#b98453');

  paint(ctx, 'M-29 -22 Q-34 -26 -28 -28 Q-25 -31 -22 -27 Q-18 -29 -16 -24 L-17 -21Z', '#bf794c');
  paint(ctx, 'M-31 -24 H-16 L-18 -19 H-29Z', '#c99759');
  paint(ctx, 'M10 -21 Q7 -23 10 -25 L10 -27 H15 V-25 Q18 -23 15 -21Z', '#cc9c6e');
  paint(ctx, 'M19 -22 V-25 Q19 -28 22 -28 H24 Q27 -28 27 -25 V-22Z', '#69867c');

  ctx.lineWidth = 1.2;
  paint(ctx, 'M-34 -18 H31 V-8 H-34Z', '#986942');
  ctx.lineWidth = .8;
  paint(ctx, 'M-23 -17 V-8 M-11 -17 V-8 M1 -17 V-8 M13 -17 V-8 M24 -17 V-8', 'transparent');
  ctx.lineWidth = 1.25;
  paint(ctx, 'M-36 -21 H33 L35 -18 V-15 H-37 V-18Z', '#bd8b58');
  ctx.strokeStyle = '#e2b47e';
  paint(ctx, 'M-34 -18 H32', 'transparent');
}

function drawMarketAwning(ctx: CanvasRenderingContext2D): void {
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#744932';
  paint(ctx, 'M-37 -42 H35 L40 -34 V-30 Q36 -26 31 -30 Q27 -26 22 -30 Q17 -26 12 -30 Q7 -26 2 -30 Q-3 -26 -8 -30 Q-13 -26 -18 -30 Q-23 -26 -28 -30 Q-33 -26 -38 -30 Q-43 -27 -47 -31 V-34Z', '#d8ac72');
  paint(ctx, 'M-28 -42 H-17 L-18 -30 Q-23 -26 -28 -30Z M-8 -42 H3 L2 -30 Q-3 -26 -8 -30Z M12 -42 H23 L22 -30 Q17 -26 12 -30Z M32 -42 H35 L40 -34 V-30 Q36 -26 31 -30Z', '#a65f48', false);
  ctx.strokeStyle = '#e9c795';
  ctx.lineWidth = .9;
  paint(ctx, 'M-39 -39 H33', 'transparent');
}

function drawMarketBarrel(ctx: CanvasRenderingContext2D): void {
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#5a3c28';
  paint(ctx, 'M-49 -17 Q-43 -20 -37 -17 Q-34 -11 -37 -5 Q-43 -2 -49 -5 Q-51 -11 -49 -17Z', '#9e7045');
  paint(ctx, 'M-49 -17 Q-43 -20 -37 -17 Q-43 -14 -49 -17Z', '#d0a371');
  ctx.strokeStyle = '#5e6459';
  paint(ctx, 'M-49 -14 Q-43 -11 -36 -14 M-50 -8 Q-43 -5 -36 -8', 'transparent');
}

export function drawMerchantStall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  state: PropState,
  opts?: DrawOptions,
): void {
  const scale = Math.max(.01, opts?.scale ?? 1);
  const active = limitar01(state.active ?? 0);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (opts?.shadow ?? true) {
    sombraDeContato(ctx, 3, 55, 12, -1, .19);
    sombraDeContato(ctx, 2, 43, 6, -2, .27);
  }

  drawMarketShell(ctx, active);
  drawMarketRoof(ctx);
  drawMarketCounter(ctx, active);
  drawMarketAwning(ctx);
  drawMarketBarrel(ctx);
  paint(ctx,'M-45 -34H39L38 -31H-44Z','#62362347',false);
  line(ctx,'M-38 -67H-31M-18 -75H-7M5 -60H15M17 -68H29','#ffbc82',1);
  for (let i=0; i<4; i++) {
    oval(ctx,-28+i*3,-24-(i%2)*2,2.2,2.2,i%2?'#e69838':'#c34e32');
    oval(ctx,-29+i*3,-25-(i%2)*2,.61,.56,'#ffe291');
  }
  paint(ctx,'M-37 -11L-33 -17 -30 -14 -27 -16 -26 -10Z','#53754d',false);
  line(ctx,'M-33 -13L-34 -19M-32 -13L-30 -19','#99ab5b',1.5);
  ctx.restore();
}

/* ------------------------------------------------------------
 * ARMAZÉM & UPGRADES
 * ------------------------------------------------------------ */

export const WAREHOUSE_DOOR_OFFSET_Y = -17;

function drawWarehouseShell(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#4c3528';
  ctx.lineWidth = 1.4;

  // Fundação de pedra e parede lateral em perspectiva.
  paint(ctx, 'M-42 -8 L36 -8 52 -17 52 -8 37 1 -42 1Z', '#887866');
  paint(ctx, 'M36 -8 L51 -17 51 -48 36 -40Z', '#976b48');
  paint(ctx, 'M-39 -8 V-40 L-3 -76 36 -42 V-8Z', '#d4a56d');
  paint(ctx, 'M-38 -16 H35 V-8 H-38Z', '#a77b55', false);

  ctx.strokeStyle = '#aa7b52';
  ctx.lineWidth = .75;
  paint(ctx, 'M-36 -33 H35 M-36 -25 H35 M-36 -17 H35 M-31 -46 H28 M-23 -54 H20 M-14 -62 H11', 'transparent');
  ctx.strokeStyle = '#754d38';
  paint(ctx, 'M38 -35 L49 -42 M38 -27 L49 -34 M38 -19 L49 -26', 'transparent');
  ctx.strokeStyle = '#675948';
  paint(ctx, 'M-41 -4 H36 L51 -13 M-31 -8 V-4 M-18 -4 V0 M-4 -8 V-4 M13 -4 V0 M29 -8 V-4', 'transparent');

  // Vigas nas quinas, com uma face iluminada.
  ctx.strokeStyle = '#533726';
  ctx.lineWidth = 1.1;
  paint(ctx, 'M-40 -41 H-35 V-7 H-40Z M32 -42 H37 V-7 H32Z', '#805334');
  ctx.fillStyle = '#b78353';
  ctx.fillRect(-39, -39, 1.5, 30);
  ctx.fillRect(33, -39, 1.5, 30);
}

function drawWarehouseRoof(ctx: CanvasRenderingContext2D): void {
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#293d38';
  paint(ctx, 'M-3 -77 L11 -86 55 -50 40 -39Z', '#4d7970');

  // Fiadas desencontradas de telhas na água visível do telhado.
  ctx.strokeStyle = '#34544d';
  ctx.lineWidth = .95;
  paint(ctx, 'M5 -70 L19 -79 M14 -62 L28 -71 M24 -54 L38 -63 M33 -46 L47 -56 M12 -74 L21 -67 M18 -75 L23 -71 M21 -66 L30 -58 M27 -67 L33 -62 M31 -58 L40 -51 M38 -59 L44 -54 M41 -51 L48 -45', 'transparent');
  ctx.strokeStyle = '#77a092';
  paint(ctx, 'M8 -69 L17 -75 M16 -61 L24 -66 M27 -54 L35 -59 M35 -46 L44 -52', 'transparent');

  ctx.strokeStyle = '#293d38';
  ctx.lineWidth = 1.5;
  paint(ctx, 'M-48 -37 L-5 -79 0 -79 43 -40 39 -36 -3 -72 -43 -35Z', '#345951');
  paint(ctx, 'M-5 -79 L10 -86 14 -83 0 -75Z', '#71998a');
  ctx.strokeStyle = '#83aa9a';
  ctx.lineWidth = 1.2;
  paint(ctx, 'M-45 -38 L-4 -77 M3 -74 L40 -41', 'transparent');

  // Placa com pictograma de caixote.
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#513823';
  paint(ctx, 'M-9 -60 H9 L11 -57 V-48 H-11 V-57Z', '#765132');
  ctx.strokeStyle = '#f3cb87';
  paint(ctx, 'M-5 -56 H5 V-51 H-5Z M-5 -56 L5 -51 M5 -56 L-5 -51', 'transparent');
}

function drawWarehouseDoor(ctx: CanvasRenderingContext2D, opening: number): void {
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = '#4a3123';
  paint(ctx, 'M-19 -6 V-33 Q-19 -40 -12 -40 H12 Q19 -40 19 -33 V-6Z', '#775032');

  ctx.save();
  ctx.beginPath();
  ctx.rect(-16, -34, 32, 28);
  ctx.clip();
  ctx.fillStyle = '#35251c';
  ctx.fillRect(-16, -34, 32, 28);
  if (opening > 0) {
    ctx.fillStyle = '#845331';
    ctx.fillRect(-16, -32, 32, 24);
    ctx.fillStyle = '#d49c5b';
    ctx.fillRect(-16, -19, 32, 2);
    ctx.fillRect(-16, -9, 32, 3);
    ctx.fillStyle = '#bc8550';
    ctx.fillRect(-12, -27, 8, 8);
    ctx.fillRect(1, -25, 11, 6);
    ctx.fillStyle = '#e5ae67';
    ctx.fillRect(-12, -27, 8, 1.5);
    ctx.fillRect(1, -25, 11, 1.5);
  }

  for (let side = -1; side <= 1; side += 2) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.translate(opening * 15, 0);
    ctx.strokeStyle = '#593923';
    ctx.lineWidth = 1;
    paint(ctx, 'M0 -34 H16 V-6 H0Z', '#9b643b');
    paint(ctx, 'M5 -33 V-6 M11 -33 V-6', 'transparent');
    paint(ctx, 'M0 -31 H16 V-28 H0Z M0 -11 H16 V-8 H0Z M2 -28 L5 -28 15 -11 12 -11Z', '#bb874e');
    ctx.fillStyle = '#e5bc72';
    ctx.fillRect(2, -22, 1.6, 5);
    ctx.restore();
  }
  ctx.restore();

  ctx.strokeStyle = '#513823';
  ctx.lineWidth = 1;
  paint(ctx, 'M-23 -10 H23 L27 -5 H-27Z', '#b7a088');
  paint(ctx, 'M-27 -5 H27 V-2 H-27Z', '#85705d');
}

function drawWarehouseSupplies(ctx: CanvasRenderingContext2D, opening: number): void {
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#59412b';
  paint(ctx, 'M-35 -5 V-20 L-29 -24 -18 -22 V-8 L-22 -4Z', '#956237');
  paint(ctx, 'M-35 -20 L-29 -24 -18 -22 -23 -18Z', '#d6a067');
  paint(ctx, 'M-35 -20 L-23 -18 V-4 L-35 -5Z', '#b9834b');
  paint(ctx, 'M-35 -18 L-23 -6 M-23 -16 L-35 -7', 'transparent');

  paint(ctx, 'M36 -6 C33 -8 34 -13 38 -17 L37 -20 44 -20 43 -17 C48 -14 49 -8 46 -6 Q41 -3 36 -6Z', '#c59960');
  ctx.strokeStyle = '#e3b879';
  paint(ctx, 'M38 -9 Q36 -12 39 -15', 'transparent');
  ctx.strokeStyle = '#59412b';
  paint(ctx, 'M38 -17 H44', 'transparent');

  ctx.strokeStyle = '#533c28';
  paint(ctx, 'M23 -35 V-38 H29 V-35 M22 -32 L24 -35 H28 L30 -32 V-25 H22Z', '#674b36');
  ctx.fillStyle = opening > .1 ? '#ffe6a3' : '#e8b66c';
  ctx.fillRect(24, -31, 4, 4);
}

/** Desenha o armazém com as portas abrindo durante a entrega. */
export function drawWarehouse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  state: PropState,
  opts?: DrawOptions & { art?: WarehouseArt },
): void {
  const scale = Math.max(.01, opts?.scale ?? 1);
  const amount = limitar01(state.active ?? 0);
  const opening = amount*amount*(3-2*amount);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (opts?.shadow ?? true) {
    sombraDeContato(ctx, 3, 55, 12, -1, .19);
    sombraDeContato(ctx, 2, 43, 6, -2, .27);
  }

  const art = opts?.art ?? getWarehouseArt();
  if (art === 'classic' || !drawIllustratedWarehouse(ctx, opening)) {
    drawWarehouseShell(ctx);
    drawWarehouseRoof(ctx);
    drawWarehouseDoor(ctx, opening);
    drawWarehouseSupplies(ctx, opening);
    line(ctx,'M-30 -41L-4 -65 25 -40M-20 -43H22 M-13 -51L-8 -42M12 -51L8 -42','#805233',1.5);
    line(ctx,'M6 -73L13 -77M15 -65L23 -70M24 -57L36 -63M36 -48L43 -52','#a4c7a6',1.1);
    paint(ctx,'M-32 -23L-33 -30 -26 -28 -24 -24 -20 -29 -18 -23Z','#678247',false);
  }
  ctx.restore();
}

// Animated parts stay outside the cached shell.
export function drawShopDetails(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, market: boolean, art = getWarehouseArt()): void {
  ctx.save();
  ctx.translate(x,y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (market) {
    ctx.translate(26,-80);
    line(ctx,'M0 1V-18','#4f3731',2.1);
    ctx.rotate(.1*Math.cos(time*3));
    ctx.translate(0,-17);
    ctx.strokeStyle='#68352d';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(1,0);
    const wave = 2*Math.sin(time*4.3);
    ctx.quadraticCurveTo(10,-3,22,wave);
    ctx.lineTo(17,wave+4);ctx.lineTo(22,wave+8);ctx.quadraticCurveTo(11,5,1,9);ctx.closePath();
    ctx.fillStyle='#ce5840';ctx.fill();ctx.stroke();
    glint(ctx,7,3.7,3.7);
  } else {
    const illustrated = art === 'illustrated';
    ctx.translate(illustrated?23:26,illustrated?-24:-28);
    const flicker = .88 + .08*Math.sin(time*4.8)+.04*Math.sin(time*8.1);
    oval(ctx,0,0,11*flicker,11*flicker,'#ffb74b31');
    glint(ctx,0,0,4.4*flicker);
  }
  ctx.restore();
}
