export interface JoystickState {
  active: boolean;
  id: number | null;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
}

const DEAD_ZONE = .12;

export class VirtualJoystick {
  public state: JoystickState = {
    active: false,
    id: null,
    startX: 0,
    startY: 0,
    dx: 0,
    dy: 0
  };

  private knobEl: HTMLElement | null = null;
  private radius = 1;

  init(zoneId: string, knobId: string, canMove: () => boolean): void {
    const zone = document.getElementById(zoneId);
    const knob = document.getElementById(knobId);
    if (!zone || !knob) return;
    this.knobEl = knob;

    zone.addEventListener('touchstart', (e) => {
      if (!canMove()) return;
      e.preventDefault();
      if (this.state.active || !e.changedTouches.length) return;
      const touch = e.changedTouches[0];
      const rect = zone.getBoundingClientRect();
      this.state.active = true;
      this.state.id = touch.identifier;
      this.state.startX = rect.left + rect.width / 2;
      this.state.startY = rect.top + rect.height / 2;
      this.radius = Math.max(1, (zone.clientWidth - knob.offsetWidth) / 2);
      this.move(touch);
    }, { passive: false });

    zone.addEventListener('touchmove', (e) => {
      if (!this.state.active) return;
      e.preventDefault();
      const touch = Array.from(e.changedTouches).find(item => item.identifier === this.state.id);
      if (touch) this.move(touch);
    }, { passive: false });

    const endJoy = (e: TouchEvent) => {
      if (Array.from(e.changedTouches).some(touch => touch.identifier === this.state.id)) this.reset();
    };

    zone.addEventListener('touchend', endJoy);
    zone.addEventListener('touchcancel', endJoy);
  }

  private move(touch: Touch): void {
    const dx = touch.clientX - this.state.startX;
    const dy = touch.clientY - this.state.startY;
    const distance = Math.hypot(dx, dy);
    const travel = Math.min(1, distance / this.radius);
    const strength = Math.max(0, (travel - DEAD_ZONE) / (1 - DEAD_ZONE));
    const unitX = dx / (distance || 1);
    const unitY = dy / (distance || 1);
    this.state.dx = unitX * strength;
    this.state.dy = unitY * strength;
    if (this.knobEl) {
      this.knobEl.style.transform = `translate(${unitX * travel * this.radius}px, ${unitY * travel * this.radius}px)`;
    }
  }

  reset(): void {
    this.state.active = false;
    this.state.id = null;
    this.state.dx = 0;
    this.state.dy = 0;
    if (this.knobEl) {
      this.knobEl.style.removeProperty('transform');
    }
  }
}
