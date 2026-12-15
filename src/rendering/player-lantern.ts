import { paint, oval } from './illustration.ts';
import type { ExplorerView } from './explorer-walk.ts';

const armImage = typeof Image === 'undefined' ? undefined : new Image();
if (armImage) {
  armImage.src = new URL('./assets/valley-explorer-lantern-arm.webp', import.meta.url).href;
}

const depthArmImage = typeof Image === 'undefined' ? undefined : new Image();
if (depthArmImage) {
  depthArmImage.src = new URL('./assets/valley-explorer-lantern-depth.webp', import.meta.url).href;
}

const ARM_SCALE = .073;
const SHOULDER = { x: 193, y: 54 };
const ARM_RAISE = .3;
const gripX = (25 - SHOULDER.x) * ARM_SCALE;
const gripY = (34 - SHOULDER.y) * ARM_SCALE;
const LANTERN_GRIP = {
  x: gripX * Math.cos(ARM_RAISE) - gripY * Math.sin(ARM_RAISE),
  y: gripX * Math.sin(ARM_RAISE) + gripY * Math.cos(ARM_RAISE)
};

const DEPTH_ARMS = {
  down: { sourceX: 2, width: 92, height: 97, shoulderX: 43, shoulderY: 24, gripX: 52, gripY: 82 },
  up: { sourceX: 104, width: 93, height: 113, shoulderX: 40, shoulderY: 93, gripX: 69, gripY: 27 }
} as const;

export interface PlayerLanternLight {
  x: number;
  y: number;
  intensity: number;
}

/** O arco fica preso à mão enquanto o corpo do lampião balança abaixo dela. */
function drawPlayerLantern(
  ctx: CanvasRenderingContext2D, x: number, y: number, sway: number, intensity: number
): PlayerLanternLight {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  oval(ctx,0,6.5,5.5*intensity,6.4*intensity,'#ffd2612d');
  ctx.lineJoin = 'round';
  ctx.lineWidth = .8;
  ctx.strokeStyle = '#573b26';
  paint(ctx, 'M-2 3 V1 Q-2 -2 0 -2 Q2 -2 2 1 V3', 'transparent');
  paint(ctx, 'M-2.7 3 L-3.4 8.6 Q0 10 3.4 8.6 L2.7 3Z', '#e69a49');
  paint(ctx, 'M-1.65 3.6 H1.65 L2 8.3 Q0 8.9 -2 8.3Z', '#ffda8c', false);
  ctx.save();
  ctx.translate(-sway*.74,8);
  ctx.scale(1,1+(intensity-.94)*2.1);
  ctx.translate(0,-8);
  paint(ctx, 'M0 4.4 Q2.1 6.1 1.2 7.7 Q.3 8.5 -.8 7.6 Q-1.4 6.6 0 4.4Z', '#fff5ca', false);
  ctx.restore();
  paint(ctx, 'M-3.2 3 L-2 1.7 H2 L3.2 3 V3.6 H-3.2Z', '#b98245');
  paint(ctx, 'M-3.5 8.6 Q0 9.4 3.5 8.6 L3.9 10 Q0 11 -3.9 10Z', '#a36a39');
  ctx.strokeStyle = '#e5af67';
  ctx.lineWidth = .55;
  paint(ctx, 'M-2.6 9.5 Q0 10.1 2.6 9.5', 'transparent');

  const matrix = ctx.getTransform();
  // A luz volta a este ponto depois que a camada da noite escurecer a cena.
  const light = {
    x: matrix.e + matrix.c * 6.5,
    y: matrix.f + matrix.d * 6.5,
    intensity
  };
  ctx.restore();
  return light;
}

export function drawRaisedLanternArm(
  ctx: CanvasRenderingContext2D, x: number, y: number, view: ExplorerView, sway: number,
  intensity: number, verticalScale: number, sleeve?: string
): PlayerLanternLight {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 1 / verticalScale);
  ctx.rotate(sway*(view==='right' ? .35 : .21));
  if (view !== 'right') {
    const pose = DEPTH_ARMS[view];
    const gx = (pose.gripX - pose.shoulderX) * ARM_SCALE;
    const gy = (pose.gripY - pose.shoulderY) * ARM_SCALE;
    const light = drawPlayerLantern(ctx, gx, gy, sway, intensity);
    if (!sleeve && depthArmImage?.complete && depthArmImage.naturalWidth) {
      ctx.drawImage(depthArmImage, pose.sourceX, 2, pose.width, pose.height,
        -pose.shoulderX * ARM_SCALE, -pose.shoulderY * ARM_SCALE, pose.width * ARM_SCALE, pose.height * ARM_SCALE);
    } else {
      drawDepthArmFallback(ctx, view, gx, gy, sleeve ?? '#dfc5a0');
    }
    ctx.restore();
    return light;
  }

  ctx.scale(-1, 1);
  const light = drawPlayerLantern(ctx, LANTERN_GRIP.x, LANTERN_GRIP.y, sway, intensity);
  // Levanta o braço inteiro sobre o ombro. A alça gira separadamente na mão.
  ctx.rotate(ARM_RAISE);
  if (!sleeve && armImage?.complete && armImage.naturalWidth) {
    ctx.drawImage(armImage, -SHOULDER.x * ARM_SCALE, -SHOULDER.y * ARM_SCALE,
      armImage.naturalWidth * ARM_SCALE, armImage.naturalHeight * ARM_SCALE);
  } else {
    // As outras roupas usam a mesma pose e mantêm o tecido da variante.
    ctx.strokeStyle = '#503b2e';
    ctx.lineJoin = 'round';
    ctx.lineWidth = .8;
    paint(ctx, 'M-.3 -2 Q2.4 -2.1 2.1 .4 Q2 2.4 -.3 2 L-6.3 1 L-6.2 -2.4 L-2 -1.9Z',
      sleeve ?? '#dfc5a0');
    paint(ctx, 'M-6.4 -2.5 Q-7.3 -2.8 -7.5 -1.8 L-7.8 .2 Q-7.5 1.2 -6.3 1Z', '#e6ccaa');
    paint(ctx, 'M-10.5 -2.8 L-7.4 -2.2 -7.8 .3 -10.9 -.2Z', '#dbab86');
    paint(ctx, 'M-14 -2.3 Q-14 -4.1 -12.3 -4 L-10.7 -3.3 Q-9.7 -3.2 -10 -1.6 Q-10.1 .2 -11.4 .1 L-13 -.2 Q-14.2 -.5 -14 -2.3Z', '#8e5c31');
    ctx.strokeStyle = '#b48052';
    ctx.lineWidth = .6;
    paint(ctx, 'M-13.4 -2.8 Q-12.7 -3.4 -11.6 -2.8', 'transparent');
  }
  ctx.restore();
  return light;
}

function drawDepthArmFallback(
  ctx: CanvasRenderingContext2D, view: 'down' | 'up', gx: number, gy: number, sleeve: string
): void {
  ctx.strokeStyle = '#503b2e';
  ctx.lineWidth = .8;
  if (view === 'down') {
    paint(ctx, 'M-2.6 .8 Q-2.8 -2.7 0 -2.7 Q2.5 -2.6 2.7 .5 L2.8 3.3 Q0 4.7 -2.5 3.2Z', sleeve);
  } else {
    paint(ctx, 'M-2.1 .2 Q-1.8 -1.8 .5 -3.4 L1.4 -4.8 3.7 -3.5 2.9 -.3 Q2.2 2.5 -.5 2.5 Q-2.4 2.4 -2.1 .2Z', sleeve);
  }
  ctx.translate(gx, gy);
  paint(ctx, 'M-2.2 -.5 Q-2.2 -2.4 -.5 -2.5 H.8 Q2.1 -2.4 2.3 -.6 L2 .8 Q.9 2.1 -1.1 1.4 Q-2.3 1.1 -2.2 -.5Z', '#8e5c31');
}
