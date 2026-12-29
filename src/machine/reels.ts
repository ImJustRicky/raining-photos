import { lengths } from "./path.ts";
import { size, SPEED } from "./size.ts";
import { clamp, H, N, rub } from "./slide.ts";

/*
 * The tape. It has a length that never changes: some of it is wound on the
 * left, some on the right, and the rest is on its way. Every reel is as thick
 * as what is on it, and turns as far as tape came off it.
 */

const { hub, tapeThick, full } = size.cassette;
/** Before and after the recording there is a piece of clear leader. */
export const LEADER = 45;
/** How far the tape gives when it is pulled, and what it stands. */
const GIVE = { stiff: 0.9 * N, calm: 450 };
/** What little weight moves along with the tape between the reels. */
const LIGHT = 2;
/** The pinch roller presses this hard, and rubber on tape holds so well. */
const NIP = { force: 2.6 * N, hold: 0.42, creep: 0.002 };
/** What the head and the felt behind the tape hold back. */
const FELT = 0.035 * N;

/** `rib` says which rib of the spindle is in which gap of the hub. */
export type Hub = { at: number; speed: number; rib: number };

export class Reels {
  /** Total length, from one end to the other. */
  readonly long: number;
  readonly thick: number;
  /** What is wound on each. Past the end it winds up the other way round. */
  left: number;
  right = 0;
  /** So much tape has gone past the capstan. */
  past = 0;
  speed = 0;
  /** The angle of each hub, against the clock, and its speed. */
  supply: Hub = { at: 0.3, speed: 0, rib: 0 };
  take: Hub = { at: 1.1, speed: 0, rib: 0 };
  /** The pull in the tape on both sides of the capstan. */
  pulls: [number, number] = [0, 0];

  private creep = 0;

  readonly seconds: number;

  constructor(
    seconds: number,
    /** Where it was wound to when it was last used, in seconds. */
    wound = 0,
    plate = 0,
  ) {
    this.seconds = seconds;
    const first = lengths(hub, hub, 0);
    this.long = seconds * SPEED + 2 * LEADER + first.before + first.after + 4;
    // A very long recording needs thinner tape, as in the long cassettes.
    this.thick = Math.min(
      tapeThick,
      (Math.PI * (full * full - hub * hub)) / this.long,
    );
    this.left = this.long;
    this.wind(wound, plate);
  }

  radius(wound: number) {
    return Math.sqrt(hub * hub + (Math.abs(wound) * this.thick) / Math.PI);
  }
  private zero() {
    return lengths(hub, hub, 0).after + 2 + LEADER;
  }
  /** Where in the recording the head is, in seconds. */
  get time() {
    return (this.past - this.zero()) / SPEED;
  }

  /** Puts it to another place at once, as if somebody had wound it there. */
  wind(seconds: number, plate = 0) {
    const from = [this.radius(this.left), this.radius(this.right)] as const;
    const wasRight = this.right;
    this.past = this.zero() + clamp(seconds, 0, this.seconds) * SPEED;
    this.speed = 0;
    this.pulls = [0, 0];
    // How much lies between the reels depends on how thick they are.
    for (let turn = 0; turn < 4; turn++) {
      const way = lengths(
        this.radius(this.left),
        this.radius(this.right),
        plate,
      );
      this.right = this.past - way.after;
      this.left = this.long - this.past - way.before;
    }
    const go = this.right - wasRight;
    this.supply.at += (2 * go) / (from[0] + this.radius(this.left));
    this.take.at += (2 * go) / (from[1] + this.radius(this.right));
    this.supply.speed = this.take.speed = 0;
  }

  /** What a full reel weighs when somebody turns it. */
  mass(wound: number) {
    const r = this.radius(wound);
    const grams = Math.PI * (r * r - hub * hub) * 3.8 * 0.0014;
    return 120 + (grams * (r * r + hub * hub)) / 2;
  }

  /**
   * `turnLeft` and `turnRight` is what the spindles do to the hubs. Returns
   * how hard the capstan has to work.
   */
  step(
    turnLeft: number,
    turnRight: number,
    skin: number,
    plate: number,
    nip: number,
    head: number,
  ) {
    const { supply, take } = this;
    const [ra, rb] = [this.radius(this.left), this.radius(this.right)];
    const way = lengths(ra, rb, plate);
    // At its end the tape is fixed to the hub, so it turns over there.
    const la = Math.tanh(this.left / 1.5);
    const lb = Math.tanh(this.right / 1.5);
    const before = way.before - (this.long - this.past - Math.abs(this.left));
    const after = way.after - (this.past - Math.abs(this.right));
    const fastA = this.speed - supply.speed * ra * la;
    const fastB = take.speed * rb * lb - this.speed;
    const pull = (over: number, fast: number) =>
      over <= 0 ? 0 : Math.max(0, GIVE.stiff * over + GIVE.calm * fast);
    const ta = pull(before, fastA);
    const tb = pull(after, fastB);
    this.pulls = [ta, tb];

    let load = 0;
    let force = tb - ta;
    // The felt only holds back what would move by itself.
    const felt = FELT * (0.3 + head);
    force += clamp((-this.speed * LIGHT) / H - force, -felt, felt);
    if (nip > 0) {
      const most = NIP.force * NIP.hold * nip;
      // It goes along with the capstan, a little less the harder that pulls.
      const lost = 1 - (NIP.creep * this.creep) / (NIP.force * NIP.hold);
      load = clamp(
        ((skin * lost - this.speed) * LIGHT) / H - force,
        -most,
        most,
      );
      this.creep += (load - this.creep) * H * 50;
      force += load;
    }
    this.speed += (force / LIGHT) * H;
    this.past += this.speed * H;

    const wheel = (
      it: { at: number; speed: number },
      mass: number,
      turn: number,
    ) => {
      it.speed += (turn / mass) * H;
      it.speed += (rub(it.speed, mass, 0.05 * N) / mass) * H;
      it.at += it.speed * H;
    };
    wheel(supply, this.mass(this.left), turnLeft + ta * ra * la);
    wheel(take, this.mass(this.right), turnRight - tb * rb * lb);
    this.left -= supply.speed * ra * H;
    this.right += take.speed * rb * H;
    return load * size.capstan.r;
  }

  /** What the tape measures if one unrolls it from what is seen of it. */
  measured(plate: number) {
    const area = (r: number) => (Math.PI * (r * r - hub * hub)) / this.thick;
    const [ra, rb] = [this.radius(this.left), this.radius(this.right)];
    const way = lengths(ra, rb, plate);
    return area(ra) + area(rb) + way.before + way.after;
  }
  /** Loose tape, which hangs in a bow. Less than nothing where it is tight. */
  slack(plate: number) {
    const way = lengths(this.radius(this.left), this.radius(this.right), plate);
    return [
      this.long - this.past - Math.abs(this.left) - way.before,
      this.past - Math.abs(this.right) - way.after,
    ] as const;
  }
}
