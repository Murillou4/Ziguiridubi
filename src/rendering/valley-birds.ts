import { drawFlightWing, flightPose, type BirdKind, type WingMotion } from './bird-flight.ts';
import { paint } from './illustration.ts';

export function paintValleyBird(ctx: CanvasRenderingContext2D, kind: Exclude<BirdKind, 'songbird'>, body: string, accent: string, time: number, phase: number, flying: boolean, moving: boolean, motion?: WingMotion): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = .8;
  ctx.strokeStyle = '#30393e';
  const art = (d: string, c: string, edge = true) => paint(ctx, d, c, edge);
  const owl = kind === 'owl';
  const crow = kind === 'crow';
  const gull = kind === 'gull';
  const upper = gull ? '#acbec3' : body;
  const tips = owl ? '#b8d6d7' : crow ? '#6a808c' : gull ? '#37444e' : '#7399a7';
  const pose = flying ? flightPose(kind, time, phase, motion) : undefined;
  if (pose) ctx.translate(0, pose.lift);
  function wing(far: boolean): void {
    if (pose) drawFlightWing(ctx, kind, pose, far, far ? accent : upper, tips);
  }
  if (flying) wing(true);
  else {
    const step = moving ? Math.sin(time * 17 + phase) * 2 : 0;
    ctx.strokeStyle = crow ? '#40444a' : '#977657';
    ctx.lineWidth = 1.25;
    for (const [hip, foot] of [[-2,-3 + step],[2,2 - step]]) {
      ctx.beginPath(); ctx.moveTo(hip,-4); ctx.lineTo(foot,-.6); ctx.lineTo(foot+2.2,0); ctx.stroke();
    }
    ctx.lineWidth = .8;
    ctx.strokeStyle = '#30393e';
  }
  if (!flying) ctx.rotate(.036*Math.sin(time*3.5+phase));
  if (owl) {
    art('M-5 -7 L-8 1 L-4 0 L-3 2 L0 -1 L2 0 L4 -7Z', body);
    art('M-8 -13 Q-7 -20 0 -19 Q8 -20 9 -13 Q9 -7 4 -3 Q1 1 -3 -2 Q-8 -5 -8 -13Z', body);
    if (flying) wing(false);
    art('M-6 -9L-3 -7 -1 -9 1 -7 5 -9 1 -4 -2 -4Z','#a6b5b6',false);
    ctx.rotate(.09 * Math.sin(time*1.8+phase));
    art('M-8 -17 L-10 -23 Q-5 -22 -3 -20 Q0 -21 3 -20 L9 -24 L8 -17 Q11 -12 6 -9 Q2 -6 0 -4 Q-2 -7 -6 -8 Q-11 -11 -8 -17Z', body);
    art('M0 -15 Q-5 -20 -8 -16 Q-9 -12 -5 -10 L0 -6 L5 -10 Q10 -14 7 -17 Q4 -19 0 -15Z', '#dbe7de');
    art('M-7 -16 L-1 -14 Q-2 -9 -5 -11 Q-7 -12 -7 -16Z M1 -14 L7 -17 Q8 -12 4 -11 Q1 -10 1 -14Z', '#eab15b');
    if (Math.sin(time*1.95+phase)>.993) art('M-7 -16L-1 -14 -3 -11 -6 -12ZM1 -14L7 -17 6 -12 3 -11Z','#715d54',false);
    else art('M-4 -15 Q-2 -16 -3 -12 Q-5 -11 -4 -15Z M4 -15 Q6 -16 5 -12 Q3 -11 4 -15Z', '#303542', false);
    art('M-1.5 -11 L1.5 -11 L0 -8Z','#746457');
  } else {
    if (kind === 'swift') {
      art('M-3 -6 Q-13 -7 -23 -13 L-14 -5 L-22 1 Q-12 -1 -4 -4Z', '#32475b');
      art('M-7 -5L-18 -11 -13 -5 -20 0Z','#577887',false);
      art('M-11 -5 Q-6 -9 1 -9 Q7 -14 11 -10 Q13 -7 9 -5 Q0 1 -11 -5Z', body);
      art('M-8 -4 Q-1 -5 3 -7 L8 -6 Q0 0 -8 -4Z', '#eee1c3', false);
      art('M5 -9 Q8 -8 11 -9 Q9 -5 5 -5Z','#be7655',false);
    } else if (gull) {
      art('M-6 -6 L-17 -8 L-14 -4 L-7 -3Z', '#edf0e2');
      art('M-12 -5 Q-8 -10 0 -8 Q4 -8 5 -12 Q7 -17 12 -15 Q16 -14 14 -10 Q14 -7 10 -6 Q2 2 -8 -3Z',body);
      art('M-9 -4 Q0 -5 5 -8 Q8 -10 12 -9 Q7 -3 1 -3 Q-5 -1 -9 -4Z','#fcf5df',false);
    } else {
      art('M-4 -7 L-19 -8 L-16 -4 L-12 -2 L-5 -3Z','#303845');
      art('M-11 -6 Q-9 -12 -2 -12 Q1 -12 2 -16 Q6 -22 12 -18 Q15 -16 13 -11 L11 -8 L10 -6 L8 -7 Q4 -2 -2 -3 Q-8 -2 -11 -6Z',body);
      art('M4 -17 Q7 -20 11 -17 L10 -15 Q7 -16 4 -15Z','#667387',false);
      art('M4 -10 L10 -12 L9 -8 L7 -9 L5 -6Z','#536174',false);
    }
    if (flying) wing(false);
    else art(crow ? 'M3 -12 Q-6 -15 -14 -7 L-9 -7 L-13 -5 Q-3 -4 3 -10Z' : 'M1 -8 Q-6 -11 -14 -6 L-10 -5 Q-3 -3 1 -8Z', upper);
    if (gull) {
      art('M-3 -4Q6 -5 10 -8Q7 -4 2 -3Z','#b6d3d0',false);
      art('M13 -13 Q19 -14 19 -11 L14 -10Z','#e7b857');
      art('M10 -13 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0','#30363a',false);
    } else if (crow) {
      art('M-1 -11L4 -10 9 -6 4 -7 0 -4Z M-13 -6L-7 -4 -12 -4Z','#788699',false);
      art('M12 -16 Q20 -17 21 -12 Q17 -14 12 -12Z','#515963');
      art('M8 -16 a1.25 1.25 0 1 0 2.5 0 a1.25 1.25 0 1 0 -2.5 0','#f1c27c',false);
    } else {
      art('M3 -11L8 -12 10 -11 6 -11 5 -9Z','#becdbf',false);
      art('M10 -10 L15 -9 L11 -8Z','#474442');
      art('M7 -10 a.85 .85 0 1 0 1.7 0 a.85 .85 0 1 0 -1.7 0','#252d36',false);
    }
  }
  ctx.restore();
}
