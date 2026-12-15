export type BirdKind = 'gull' | 'swift' | 'owl' | 'crow' | 'songbird';

export interface WingMotion {
  beat: number;
  effort: number;
  bank: number;
}

const flight = {
  gull:     { span: 27, chord: 5, rate: 2.1, glide: .45, group: 1.3 },
  swift:    { span: 25, chord: 4, rate: 4.5, glide: .18, group: 2.1 },
  owl:      { span: 24, chord: 8, rate: 1.8, glide: .30, group: 1.4 },
  crow:     { span: 24, chord: 7, rate: 2.8, glide: -.85, group: 1.2 },
  songbird: { span: 15, chord: 5, rate: 5.4, glide: .04, group: 3.0 }
};

export function birdWingRate(kind: BirdKind): number {
  return flight[kind].rate;
}

export function flightPose(kind: BirdKind, time: number, phase: number, motion?: WingMotion) {
  const { rate, glide, group } = flight[kind];
  const effort = motion?.effort ?? Math.max(0, Math.min(1, (Math.sin(time * group + phase) - glide) * 2.7));
  const blend = effort * effort * (3 - 2 * effort);
  const beat = motion?.beat ?? time * rate * 2 * Math.PI + phase + .32 * Math.sin(time * 2.4 + phase);
  // A quicker power stroke, then a slower recovery with the outer feathers drawn in.
  const angle = beat + .29 * Math.sin(beat);
  const featherLag = kind === 'gull' || kind === 'owl' ? .68 : .93;
  return {
    arm: Math.sin(angle) * blend,
    hand: Math.sin(angle - featherLag) * blend + .065 * Math.sin(time * 3.6 + phase) * (1-blend),
    fold: (.5 + .5 * Math.cos(angle - .45)) * blend,
    bank: motion?.bank ?? 0,
    lift: .85 * Math.cos(angle) * blend
  };
}

export function drawFlightWing(ctx: CanvasRenderingContext2D, kind: BirdKind, pose: ReturnType<typeof flightPose>, far: boolean, plumage: string, marking: string): void {
  const {span, chord} = flight[kind];
  const {arm, hand, fold} = pose;
  ctx.save();
  ctx.translate(-1, kind === 'owl' ? -11 : -6);
  // Frontal owl spreads laterally. Profile birds show the opposite wing beyond the back.
  if (far) ctx.scale(kind === 'owl' ? -1 : .58, 1);
  const bank = pose.bank * (far ? -.22 : .22);
  const wristX = -span * (.42 - .10 * fold);
  const wristY = -span * (.15 + .51 * arm + bank) - (far && kind !== 'owl' ? 3 : 0);
  const tipX = wristX - span * (.57 - .22 * fold);
  const tipY = wristY - span * (.05 + .46 * hand + bank * .6);
  const width = chord * (1 - .46 * fold);
  ctx.fillStyle = plumage;
  ctx.beginPath();
  ctx.moveTo(2,-1);
  ctx.quadraticCurveTo(wristX * .55, wristY - width * .64, wristX, wristY);
  ctx.quadraticCurveTo(wristX - span * .18, wristY + (tipY - wristY) * .23, tipX, tipY);
  if (kind === 'owl' || kind === 'crow') {
    for (let feather = 1; feather <= 3; feather++) {
      const t = feather / 4;
      const x = tipX + (wristX - tipX) * t;
      const y = tipY + (wristY - tipY) * t + width * (.35 + t);
      ctx.quadraticCurveTo(x - 2, y + 1, x, y);
      ctx.lineTo(x + 1, y - 1.3);
    }
  }
  ctx.quadraticCurveTo(wristX, wristY + width * 1.7, wristX * .54, wristY * .46 + width);
  ctx.quadraticCurveTo(-1,width,2,1);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = marking;
  ctx.beginPath();
  ctx.moveTo(tipX,tipY);
  ctx.lineTo(tipX + (wristX-tipX)*.64, tipY + (wristY-tipY)*.64 + .6);
  ctx.lineTo(tipX + (wristX-tipX)*.46, tipY + (wristY-tipY)*.46 + width*.36);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0,1);
  ctx.quadraticCurveTo(wristX*.7, wristY - width*.22,wristX,wristY+.55);
  ctx.quadraticCurveTo(wristX*.73,wristY+width,wristX*.4,wristY*.38+width*.6);
  ctx.fillStyle = far ? '#31244140' : '#fff6d846';
  ctx.fill();
  if (!far) {
    ctx.lineWidth = .64;
    ctx.strokeStyle = '#2b334970';
    ctx.beginPath();
    for (let i=1;i<=3;i++) {
      const t = i/5;
      const x = tipX + (wristX-tipX)*t, y = tipY + (wristY-tipY)*t;
      ctx.moveTo(x,y+width*.46*t);
      ctx.lineTo(x+(wristX-x)*.48, y+(wristY-y)*.48+width*.5);
    }
    ctx.stroke();
  }
  ctx.restore();
}
