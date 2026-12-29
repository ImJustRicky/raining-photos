/*
 * Reads the tape as a head does. It is told how fast the tape runs past it,
 * and that is all: starting, stopping and winding bend the pitch by
 * themselves. This runs in the sound card's own thread.
 */

declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, it: unknown): void;

export type Told = {
  /** Where the head is, in seconds, and how fast the tape runs, 1 to play. */
  at: number;
  speed: number;
  /** How firmly the head touches, 0 to 1. */
  touch: number;
  /** Turns of the motor in a second. */
  motor: number;
  /** Whether the tape has a recording on this side. */
  side: boolean;
  hiss: number;
};
export type Recording = { sides: Int16Array[]; rate: number };

class Reader extends AudioWorkletProcessor {
  private sides: Int16Array[] = [];
  private rate = 44100;
  private told: Told = {
    at: 0,
    speed: 0,
    touch: 0,
    motor: 0,
    side: true,
    hiss: 0,
  };
  private at = 0;
  private speed = 0;
  private touch = 0;
  private gain = 0;
  private hum = 0;
  private turn = 0;
  private low = [0, 0];
  private seed = 1;

  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<Told | Recording | null>) => {
      if (!data) this.sides = [];
      else if ("sides" in data) {
        this.sides = data.sides;
        this.rate = data.rate;
      } else {
        // Small differences are made up on the way, large ones at once.
        if (Math.abs(data.at - this.at) > 0.2) this.at = data.at;
        this.told = data;
      }
    };
  }

  private noise() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 2147483648 - 1;
  }

  process(_: unknown, [tape, motor]: [Float32Array[], Float32Array[]]) {
    const { told, sides, rate } = this;
    const long = sides[0]?.length ?? 0;
    const count = tape[0]!.length;
    // It runs a hair faster or slower until it is where the machine is.
    const late = told.at - this.at;
    const goal =
      told.speed +
      (Math.abs(told.speed) > 0.02
        ? Math.max(-0.02, Math.min(0.02, late * 0.6))
        : 0);
    for (let i = 0; i < count; i++) {
      this.speed += (goal - this.speed) * 0.0016;
      this.touch += (told.touch - this.touch) * 0.002;
      this.at += this.speed / sampleRate;
      const fast = Math.abs(this.speed);
      // A coil only hears what changes: slow tape is quiet as well as low.
      const loud = this.touch * Math.min(1, fast * 1.15) * (fast > 2 ? 0.4 : 1);
      this.gain += ((told.side ? loud : 0) - this.gain) * 0.01;
      const at = this.at * rate;
      const first = Math.floor(at);
      const part = at - first;
      // Many samples pass at once when it is wound. The gap takes their mean.
      const wide = Math.max(
        1,
        Math.min(6, Math.round((fast * rate) / sampleRate)),
      );
      for (let c = 0; c < 2; c++) {
        const side = sides[c] ?? sides[0];
        let sum = 0;
        if (side && first >= 0 && first + wide + 1 < long && this.gain > 1e-4) {
          for (let k = 0; k < wide; k++) {
            const a = side[first + k]!;
            sum += a + (side[first + k + 1]! - a) * part;
          }
          sum /= wide * 32768;
        }
        // The dull rustle of the tape itself.
        const rustle = this.noise();
        this.low[c]! += (rustle - this.low[c]!) * 0.55;
        const hiss =
          (rustle - this.low[c]! * 0.6) *
          0.0036 *
          told.hiss *
          this.touch *
          Math.min(1, fast);
        tape[c]![i] = sum * this.gain + hiss;
      }
      this.hum += (told.motor - this.hum) * 0.0008;
      this.turn = (this.turn + this.hum / sampleRate) % 1;
      const round = this.turn * 2 * Math.PI;
      const part_ = Math.min(1, this.hum / 40);
      motor[0]![i] =
        told.hiss *
        part_ *
        (Math.sin(round) * 0.0022 +
          Math.sin(round * 3 + 0.4) * 0.0013 +
          Math.sin(round * 9 + 1) * 0.0005 +
          this.noise() * 0.0007);
    }
    return true;
  }
}
registerProcessor("reader", Reader);
