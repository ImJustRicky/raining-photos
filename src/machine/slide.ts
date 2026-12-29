/*
 * Units everywhere in here: millimetres, grams and seconds. So a force is
 * counted in millionths of a newton, and a torque in those times millimetres.
 */
export const N = 1e6;
export const GRAVITY = 9810;
/** The simulation takes this many steps in a second, on every computer. */
export const RATE = 2000;
export const H = 1 / RATE;

export const clamp = (n: number, low: number, high: number) =>
  Math.min(Math.max(n, low), high);

/** Friction: against the movement, and never more than would stop it. */
export const rub = (speed: number, mass: number, most: number) =>
  clamp((-speed * mass) / H, -most, most);

/** Something holds on to a part and pulls it to a place, but not with all might. */
export type Grip = { to: number; force: number; pushes?: boolean };

/** What can be heard. The simulation says it, the sound only listens. */
export type Knock = { at: number; what: string; hard: number };

type Rules = {
  mass: number;
  low: number;
  high: number;
  /** Dry friction, and friction that grows with speed. */
  dry: number;
  wet: number;
  /** How much of its speed it keeps when it bounces off a stop. */
  bounce?: number;
  /** How hard a hand is that holds it. */
  stiff?: number;
};

/** One part that can move one way: along a line, or round an axle. */
export class Slide {
  at: number;
  speed = 0;
  force = 0;
  hand: Grip | null = null;
  low: number;
  high: number;
  /** It lay against a stop already, so it does not knock again. */
  private rests = true;
  readonly name: string;
  readonly rules: Rules;
  constructor(name: string, rules: Rules, at = rules.low) {
    this.name = name;
    this.rules = rules;
    this.at = at;
    this.low = rules.low;
    this.high = rules.high;
  }

  step(knock: (what: string, hard: number) => void) {
    const { mass, dry, wet, bounce = 0.2, stiff = 0.3 } = this.rules;
    let force = this.force;
    this.force = 0;
    if (this.hand) {
      // Stiff enough to lead it, soft enough to stay calm at this step.
      const k = (mass / (H * H)) * stiff;
      const c = 2 * Math.sqrt(k * mass);
      const { to, force: most, pushes } = this.hand;
      force += clamp(
        k * (to - this.at) - c * this.speed,
        pushes ? 0 : -most,
        most,
      );
    }
    this.speed += (force / mass) * H;
    this.speed += (rub(this.speed, mass, dry) / mass) * H;
    this.speed /= 1 + (wet / mass) * H;
    this.at += this.speed * H;
    const stop =
      this.at < this.low ? this.low : this.at > this.high ? this.high : NaN;
    if (Number.isNaN(stop)) {
      if (this.at > this.low + 0.05 && this.at < this.high - 0.05)
        this.rests = false;
      return;
    }
    const hard = Math.abs(this.speed);
    if (!this.rests && hard > (mass > 1000 ? 0.3 : 12)) knock(this.name, hard);
    this.rests = true;
    this.at = stop;
    this.speed *= -bounce;
    if (Math.abs(this.speed) < 0.5) this.speed = 0;
  }
}
