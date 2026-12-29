import { BELT, PLAY, size, WIND } from "./size.ts";
import { clamp, H, N, rub } from "./slide.ts";

/*
 * From the battery to everything that turns. The motor has a coil, a magnet
 * and a small regulator; the belt is rubber and slips when too much is asked
 * of it; the clutch is felt; the winding gear has teeth that jump.
 */

/** Newton times millimetre. */
const NM = N;
export const CELL = { volts: 3, inside: 1.7 };
const MOTOR = {
  /** Volts for each radian a second, and so also torque for each ampere. */
  k: 0.0045,
  coil: 13,
  mass: 120,
  dry: 0.035 * NM,
  /** The regulator lets no more through while it starts, in amperes. */
  start: 0.07,
};
const RUBBER = { stiff: 0.9 * N, calm: 900, grip: 0.62 * N };
export const WHEEL = { mass: 4300, dry: 0.09 * NM, wet: 900 };
/** The motor turns this fast while a tape plays. */
export const PACE = (47.625 / size.capstan.r) * BELT;
/** Loads of the clutch in the take-up reel, which keeps the tape tight. */
export const CLUTCH = 3.4 * NM;
const PITCH = Math.PI * size.gears.module;
const TEETH = { stiff: 1.9 * N, calm: 900, play: 0.05 };

/** Where the lamp just begins to glow, in volts. */
export const DARK = 1.75;

export class Drive {
  volts = CELL.volts;
  amperes = 0;
  /** Angles in radians, speeds in radians a second. */
  motor = { at: 0, speed: 0 };
  wheel = { at: 0, speed: 0 };
  /** How much longer the pulling side of the belt is, and what it pulls. */
  stretch = 0;
  pull = 0;
  /** How far the belt itself has gone. */
  belt = 0;
  /** How often a tooth has jumped. */
  jumps = 0;
  on = false;
  private sum = 0;
  private tooth = NaN;

  /** `load` is what everything after the belt asks of the flywheel. */
  step(on: boolean, full: boolean, load: number) {
    const { motor, wheel } = this;
    this.on = on;
    const hum = MOTOR.k * motor.speed;
    let ask = 0;
    if (on) {
      const off = PACE - motor.speed;
      const most = hum + MOTOR.start * MOTOR.coil;
      ask = full ? 9 : clamp(hum + 0.012 * off + this.sum, 0, most);
      if (!full && ask < most)
        this.sum = clamp(this.sum + off * H * 0.05, 0, 2);
    } else this.sum = 0;
    // The battery gives in when much is taken from it.
    const most = (CELL.volts - hum) / (MOTOR.coil + CELL.inside);
    this.amperes = on
      ? clamp((ask - hum) / MOTOR.coil, 0, Math.max(0, most))
      : 0;
    this.volts = CELL.volts - this.amperes * CELL.inside - (on ? 0.02 : 0);

    // The pulley is not quite round, and the belt has a seam.
    const uneven = 1 + size.motor.wobble * Math.sin(motor.at);
    const seam = 1 + 0.0007 * Math.sin((this.belt / 208) * 2 * Math.PI);
    const small = (size.motor.pulley + size.belt.thick / 2) * uneven * seam;
    const large = size.flywheel.groove + size.belt.thick / 2;
    const run = motor.speed * small - wheel.speed * large;
    this.stretch += run * H;
    this.belt += wheel.speed * large * H;
    this.pull = RUBBER.stiff * this.stretch + RUBBER.calm * run;
    if (Math.abs(this.pull) > RUBBER.grip) {
      this.pull = clamp(this.pull, -RUBBER.grip, RUBBER.grip);
      this.stretch = this.pull / RUBBER.stiff;
    }
    const turn = this.amperes * MOTOR.k * 1000 * NM - this.pull * small;
    motor.speed += (turn / MOTOR.mass) * H;
    motor.speed += (rub(motor.speed, MOTOR.mass, MOTOR.dry) / MOTOR.mass) * H;
    motor.at += motor.speed * H;

    const push = this.pull * large - load;
    wheel.speed += (push / WHEEL.mass) * H;
    wheel.speed += (rub(wheel.speed, WHEEL.mass, WHEEL.dry) / WHEEL.mass) * H;
    wheel.speed /= 1 + (WHEEL.wet / WHEEL.mass) * H;
    wheel.at += wheel.speed * H;
  }

  /** The speed of the capstan's skin. It is hardly out of round. */
  skin() {
    const { r, wobble } = size.capstan;
    return this.wheel.speed * (r + wobble * Math.sin(this.wheel.at));
  }

  /**
   * What the clutch gives a reel that turns with this speed, while `other`
   * turns it as well: as much as it takes to go along, if it can.
   */
  clutch(reel: number, mass: number, other: number, press: number) {
    const slip = this.wheel.speed * PLAY - reel;
    const most = CLUTCH * press;
    return clamp((slip * mass) / H - other, -most, most);
  }

  /**
   * The push of the winding gear against another one. `gear` is how far that
   * one's teeth have gone, and `speed` how fast they go, both the way they
   * have to. Teeth that meet badly push each other into place.
   */
  teeth(gear: number, speed: number, deep: number) {
    if (deep <= 0) {
      this.tooth = NaN;
      return 0;
    }
    const r = size.gears.wind;
    const off = this.wheel.at * WIND * r - gear;
    const near = Math.round(off / PITCH);
    if (near !== this.tooth) {
      if (!Number.isNaN(this.tooth)) this.jumps++;
      this.tooth = near;
    }
    const left = off - near * PITCH;
    const past = Math.max(0, Math.abs(left) - TEETH.play) * Math.sign(left);
    if (!past) return 0;
    return (
      deep *
      (TEETH.stiff * past + TEETH.calm * (this.wheel.speed * WIND * r - speed))
    );
  }
}
