import type { World } from "./world.ts";
import type { Told } from "./reader.ts";
import reader from "./reader.ts?worker&url";

/*
 * What can be heard of the machine. It only listens: to the tape at the head,
 * the motor, and to every part that knocks against another one. All sounds of
 * the machine are made here, there is no recording in it.
 */

/** Longer tapes are not read into memory, the browser streams them. */
const LONG = 11 * 60;
const SPEED = 47.625;

type Clang = {
  tones: [pitch: number, loud: number, seconds: number][];
  noise: number;
  dull: number;
};
/** What is hit, and how it rings. */
const CLANGS: Record<string, Clang> = {
  key: {
    tones: [
      [310, 0.5, 0.014],
      [1450, 0.2, 0.007],
    ],
    noise: 0.5,
    dull: 0.35,
  },
  latch: {
    tones: [
      [820, 0.4, 0.012],
      [2900, 0.35, 0.008],
      [5200, 0.12, 0.005],
    ],
    noise: 0.5,
    dull: 0.75,
  },
  lid: {
    tones: [
      [170, 0.9, 0.028],
      [520, 0.35, 0.016],
      [1900, 0.12, 0.01],
    ],
    noise: 0.5,
    dull: 0.25,
  },
  tape: {
    tones: [
      [640, 0.4, 0.016],
      [1250, 0.3, 0.012],
    ],
    noise: 0.6,
    dull: 0.4,
  },
  tick: {
    tones: [[3300, 0.3, 0.004]],
    noise: 0.35,
    dull: 0.8,
  },
  floor: {
    tones: [
      [95, 1, 0.05],
      [240, 0.4, 0.03],
    ],
    noise: 0.35,
    dull: 0.12,
  },
};
/** Which clang a knock is, how loud, and how hard a loud one hits. */
const KNOCKS: Record<string, [clang: string, loud: number, hard: number]> = {
  eject: ["key", 0.5, 220],
  rewind: ["key", 0.5, 220],
  play: ["key", 0.5, 220],
  forward: ["key", 0.5, 220],
  stop: ["key", 0.5, 220],
  latch: ["latch", 0.55, 60],
  free: ["latch", 0.4, 60],
  plate: ["lid", 0.35, 120],
  arm: ["tick", 0.35, 40],
  catch: ["tick", 0.5, 60],
  open: ["latch", 0.5, 60],
  shut: ["lid", 0.8, 80],
  lid: ["lid", 0.7, 6],
  rail: ["tape", 0.7, 300],
  tape: ["tape", 0.8, 500],
  plug: ["latch", 0.5, 120],
  volume: ["tick", 0.3, 8],
  reset: ["tick", 0.5, 60],
  screw: ["tick", 0.4, 10],
  cover: ["tape", 0.5, 200],
  tip: ["floor", 0.9, 3],
  tooth: ["tick", 0.25, 20],
  on: ["tick", 0.2, 20],
  off: ["tick", 0.2, 20],
  cup: ["tick", 0.2, 10],
  band: ["tick", 0.2, 6],
};

function ring(context: BaseAudioContext, { tones, noise, dull }: Clang) {
  const { sampleRate } = context;
  const buffer = context.createBuffer(1, sampleRate * 0.16, sampleRate);
  const to = buffer.getChannelData(0);
  let low = 0;
  for (let i = 0; i < to.length; i++) {
    const t = i / sampleRate;
    low += (Math.random() * 2 - 1 - low) * dull;
    let sum = low * noise * Math.exp(-t / 0.005);
    for (const [pitch, loud, long] of tones)
      sum += Math.sin(2 * Math.PI * pitch * t) * loud * Math.exp(-t / long);
    // Two parts never meet at exactly one moment.
    to[i] = sum * Math.min(1, t / 0.0006);
  }
  return buffer;
}

export function makeSound(world: World) {
  const context = new AudioContext({ latencyHint: "interactive" });
  const gain = (value: number, to: AudioNode) => {
    const it = context.createGain();
    it.gain.value = value;
    it.connect(to);
    return it;
  };
  const filter = (
    type: BiquadFilterType,
    frequency: number,
    to: AudioNode,
    more: { q?: number; db?: number } = {},
  ) => {
    const it = context.createBiquadFilter();
    it.type = type;
    it.frequency.value = frequency;
    if (more.q) it.Q.value = more.q;
    if (more.db) it.gain.value = more.db;
    it.connect(to);
    return it;
  };
  // The headphones play it all, only a little rounder than it was recorded.
  const phones = gain(1, context.destination);
  const round = filter("highshelf", 9000, phones, { db: -5 });
  const warm = filter("peaking", 110, round, { q: 0.8, db: 2.5 });
  // The small speaker has no bass, no treble, and only one side.
  const speaker = gain(0, context.destination);
  const tin = filter("peaking", 1500, speaker, { q: 1.1, db: 6 });
  const top = filter("lowpass", 4600, tin, { q: 0.8 });
  const bottom = filter("highpass", 420, top, { q: 0.9 });
  const mono = gain(1, bottom);
  mono.channelCount = 1;
  mono.channelCountMode = "explicit";
  const volume = gain(0, warm);
  volume.connect(mono);
  // The works are heard as they are, whatever the volume.
  const works = gain(1, context.destination);
  const motor = filter("lowpass", 2600, works);

  const clangs = new Map(
    Object.entries(CLANGS).map(([name, it]) => [name, ring(context, it)]),
  );
  let head: AudioWorkletNode | null = null;
  let quiet = localStorage.getItem("machine") === "quiet";
  let over = false;
  const ready = context.audioWorklet
    .addModule(reader)
    .then(() => {
      if (over) return;
      head = new AudioWorkletNode(context, "reader", {
        numberOfInputs: 0,
        numberOfOutputs: 2,
        outputChannelCount: [2, 1],
      });
      head.connect(volume, 0);
      head.connect(motor, 1);
    })
    .catch(() => {});

  /** A long recording, which the browser itself reads from the disk. */
  let stream: { it: HTMLAudioElement; from: AudioNode; out: GainNode } | null =
    null;
  let now = "";
  function drop() {
    if (!stream) return;
    stream.it.pause();
    stream.it.removeAttribute("src");
    stream.it.load();
    stream.from.disconnect();
    stream.out.disconnect();
    stream = null;
  }

  /** Reads what is on a cassette. Says no if this browser cannot. */
  async function put(from: string | null, seconds: number) {
    now = from ?? "";
    drop();
    await ready;
    if (now !== (from ?? "")) return true;
    head?.port.postMessage(null);
    if (!from) return true;
    if (seconds > LONG || !head) {
      const it = new Audio(from);
      it.preload = "auto";
      it.preservesPitch = false;
      const out = gain(0, volume);
      const source = context.createMediaElementSource(it);
      source.connect(out);
      stream = { it, from: source, out };
      return true;
    }
    try {
      const bytes = await (await fetch(from)).arrayBuffer();
      const sound = await context.decodeAudioData(bytes);
      if (now !== from || over) return true;
      const sides = [0, 1].slice(0, sound.numberOfChannels).map((i) => {
        const all = sound.getChannelData(i);
        const side = new Int16Array(all.length);
        for (let k = 0; k < all.length; k++)
          side[k] = Math.max(-1, Math.min(1, all[k]!)) * 32767;
        return side;
      });
      head.port.postMessage(
        { sides, rate: sound.sampleRate },
        sides.map(({ buffer }) => buffer),
      );
      return true;
    } catch {
      return now !== from;
    }
  }

  function clang(what: string, hard: number) {
    const [name, loud, most] = KNOCKS[what] ?? ["tick", 0.2, 50];
    const it = context.createBufferSource();
    it.buffer = clangs.get(name)!;
    // No two knocks are the same.
    it.playbackRate.value = 0.93 + Math.random() * 0.14;
    const out = gain(0.16 * loud * Math.min(1, (hard / most) ** 0.7), works);
    it.connect(out);
    it.start();
    it.onended = () => out.disconnect();
  }

  /** Listens to the machine. Called after each time it went on. */
  function listen() {
    const { machine: m } = world;
    const knocks = m.knocks.splice(0);
    if (context.state !== "running") return;
    const soon = context.currentTime;
    if (!quiet)
      for (const { what, hard } of knocks.slice(0, 6)) clang(what, hard);
    const speed = (m.reels?.speed ?? 0) / SPEED;
    const side = !!m.reels && !m.facing.over;
    const told: Told = {
      at: m.time,
      speed,
      touch: m.touch,
      motor: m.drive.motor.speed / (2 * Math.PI),
      side: side && !stream,
      hiss: quiet ? 0 : 1,
    };
    head?.port.postMessage(told);
    volume.gain.setTargetAtTime(m.loud ** 2 * 1.3, soon, 0.02);
    phones.gain.setTargetAtTime(m.plugged ? 0.8 : 0, soon, 0.006);
    speaker.gain.setTargetAtTime(m.plugged ? 0 : 0.7, soon, 0.006);
    if (!stream) return;
    const { it, out } = stream;
    // It cannot go backwards, nor slower than this.
    const runs = side && speed > 0.1 && m.touch > 0.02;
    if (!runs) {
      if (!it.paused) it.pause();
    } else {
      it.playbackRate = Math.min(8, speed);
      const off = Math.abs(it.currentTime - m.time);
      if (off > Math.max(0.25, speed * 0.4)) it.currentTime = m.time;
      if (it.paused) void it.play().catch(() => {});
    }
    out.gain.setTargetAtTime(
      runs ? m.touch * Math.min(1, speed) * (speed > 2 ? 0.4 : 1) : 0,
      soon,
      0.01,
    );
  }

  return {
    put,
    listen,
    /** Browsers only let a page be heard after somebody touched it. */
    wake: () => void (context.state === "suspended" && context.resume()),
    get quiet() {
      return quiet;
    },
    hush(yes: boolean) {
      quiet = yes;
      localStorage.setItem("machine", yes ? "quiet" : "");
    },
    dispose() {
      over = true;
      drop();
      void context.close();
    },
  };
}
export type Sound = ReturnType<typeof makeSound>;
