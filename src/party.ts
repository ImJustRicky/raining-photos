const random = (from: number, to: number) => from + Math.random() * (to - from);
const TURN = Math.PI * 2;
/** The strongest papers. */
const COLORS = [
  "#e4472b",
  "#2a4fc4",
  "#3e9b57",
  "#f5b31b",
  "#6b2d5c",
  "#f47c20",
];
/** Flakes in a second on a screen of 1440 points. */
const THICK = 24;
const REST = 11;
const MELT = 2.5;

type Flake = {
  x: number;
  y: number;
  size: number;
  look: number;
  turn: number;
  spin: number;
  /** 1 is close to the eye, 0 is on the floor. */
  high: number;
  speed: number;
  sway: number;
  lies: number;
  /** Set once it is swept away. */
  gone: { x: number; y: number; left: number } | null;
};
type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  left: number;
  life: number;
  width: number;
  /** Where it belongs in the number of the year. */
  home: { x: number; y: number } | null;
};
type Rocket = { x: number; y: number; vy: number; to: number; color: string };

/** Snow is white and so is the floor, so flakes are cut from pale blue ice. */
function cutFlake(arms: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const pen = canvas.getContext("2d")!;
  pen.translate(48, 48);
  pen.lineCap = "round";
  const draw = (width: number, color: string) => {
    pen.lineWidth = width;
    pen.strokeStyle = color;
    for (let arm = 0; arm < 6; arm++) {
      pen.rotate(TURN / 6);
      pen.beginPath();
      pen.moveTo(0, 0);
      pen.lineTo(0, -40);
      for (let twig = 0; twig < arms; twig++) {
        const at = -16 - twig * (22 / arms);
        const long = 13 - twig * 3;
        pen.moveTo(-long * 0.8, at - long * 0.7);
        pen.lineTo(0, at);
        pen.lineTo(long * 0.8, at - long * 0.7);
      }
      pen.stroke();
    }
  };
  draw(9, "#86acd6");
  draw(4.5, "#f4faff");
  return canvas;
}
function cutBall() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const pen = canvas.getContext("2d")!;
  const shade = pen.createRadialGradient(40, 38, 4, 48, 48, 30);
  shade.addColorStop(0, "#fff");
  shade.addColorStop(0.55, "#e9f2fc");
  shade.addColorStop(0.9, "#a9c5e4");
  shade.addColorStop(1, "rgb(169 197 228 / 0%)");
  pen.fillStyle = shade;
  pen.fillRect(0, 0, 96, 96);
  return canvas;
}

function cutShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext("2d")!;
  const shade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, "rgb(49 65 92 / 60%)");
  shade.addColorStop(1, "rgb(49 65 92 / 0%)");
  pen.fillStyle = shade;
  pen.fillRect(0, 0, 64, 64);
  return canvas;
}

/** Snow and fireworks over the page. Nothing is drawn once they are over. */
export function makeParty(
  floor: HTMLCanvasElement,
  /** On the shelf snow falls past, on the floor it stays for a while. */
  shelf: () => boolean,
  /** Nobody wants snow on what they are reading. */
  reading: () => boolean,
) {
  const canvas = document.createElement("canvas");
  canvas.ariaHidden = "true";
  canvas.style.cssText = "position:fixed;inset:0;pointer-events:none";
  floor.after(canvas);
  const pen = canvas.getContext("2d")!;
  const looks = [cutFlake(1), cutFlake(2), cutFlake(3), cutBall()];
  const shadow = cutShadow();

  let flakes: Flake[] = [];
  let sparks: Spark[] = [];
  let rockets: Rocket[] = [];
  let queue: { at: number; run: () => void }[] = [];
  let clock = 0;
  let snowing = 0;
  let owed = 0;
  let last = 0;
  let frame = 0;

  function resize() {
    // A very wide screen is not worth four times the work.
    const most = Math.sqrt(5e6 / (innerWidth * innerHeight));
    const sharp = Math.min(devicePixelRatio, 2, Math.max(1, most));
    canvas.width = innerWidth * sharp;
    canvas.height = innerHeight * sharp;
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  }
  addEventListener("resize", resize);
  resize();

  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  function sweep(flake: Flake, x: number, y: number) {
    flake.gone ??= { x, y, left: 0.9 };
  }

  function snow(seconds: number) {
    const past = shelf();
    const hush = reading();
    if (snowing > 0) {
      snowing -= seconds;
      owed += hush ? 0 : seconds * THICK * (innerWidth / 1440);
      for (; owed >= 1; owed--)
        flakes.push({
          x: random(-0.02, 1.02) * innerWidth,
          y: random(0, 1) * innerHeight,
          size: random(9, 25) * (Math.random() < 0.12 ? 1.7 : 1),
          look: Math.floor(random(0, looks.length)),
          turn: random(0, TURN),
          spin: random(-1.4, 1.4),
          high: 1,
          speed: random(0.17, 0.3),
          sway: random(0, TURN),
          lies: 0,
          gone: null,
        });
    }
    flakes = flakes.filter((flake) => {
      if (hush) sweep(flake, 0, 60);
      const { gone } = flake;
      if (gone) {
        gone.left -= seconds;
        flake.x += gone.x * seconds;
        flake.y += gone.y * seconds;
        flake.turn += 5 * seconds;
      } else if (flake.high > 0) {
        flake.high = Math.max(0, flake.high - flake.speed * seconds);
        flake.turn += flake.spin * seconds;
        if (past && !flake.high) return false;
      } else flake.lies += seconds;
      const melt = Math.min(1, (REST + MELT - flake.lies) / MELT);
      const { high, size } = flake;
      const seen =
        Math.min(1, (1 - high) * 7) *
        melt *
        Math.min(1, (gone?.left ?? 1) / 0.6);
      if (seen <= 0) return !gone && flake.lies < REST;
      const sway = Math.sin(clock * 1.3 + flake.sway) * 26 * high;
      const x = past
        ? flake.x + sway
        : flake.x + (flake.x - innerWidth / 2) * high * 0.5 + sway;
      const y = past
        ? (1 - high) * (innerHeight + 80) - 40
        : flake.y + (flake.y - innerHeight * 0.7) * high * 0.6 - high * 90;
      const wide = size * (past ? 1.3 : (1 + high * 1.5) * (0.6 + 0.4 * melt));
      if (!past && !gone) {
        const dark = wide * (0.9 + high * 1.1);
        pen.globalAlpha = seen * (0.5 - high * 0.36);
        pen.drawImage(
          shadow,
          flake.x + 2 + high * 70 - dark / 2,
          flake.y + 3 + high * 90 - dark / 2,
          dark,
          dark,
        );
      }
      pen.globalAlpha = seen;
      pen.translate(x, y);
      pen.rotate(flake.turn);
      pen.drawImage(looks[flake.look]!, -wide / 2, -wide / 2, wide, wide);
      pen.rotate(-flake.turn);
      pen.translate(-x, -y);
      return true;
    });
    pen.globalAlpha = 1;
  }

  const color = () => COLORS[Math.floor(random(0, COLORS.length))]!;

  function burst(x: number, y: number, first: string = color()) {
    const second = color();
    const hard = random(520, 860) * Math.min(1.3, innerHeight / 900);
    for (let index = 0; index < 130; index++) {
      const way = random(0, TURN);
      const fast = hard * (index % 3 ? random(0.85, 1) : random(0.2, 0.7));
      const life = random(1.1, 2);
      sparks.push({
        x,
        y,
        vx: Math.cos(way) * fast,
        vy: Math.sin(way) * fast,
        color: index % 3 ? first : second,
        left: life,
        life,
        width: random(3.5, 7),
        home: null,
      });
    }
  }

  const launch = () => {
    const x = random(0.12, 0.88) * innerWidth;
    const to = random(0.14, 0.5) * innerHeight;
    const vy = -Math.sqrt(2 * 520 * (innerHeight - to));
    rockets.push({ x, y: innerHeight, vy, to, color: color() });
  };

  /** The sparks of one large burst find their place in the new year. */
  function write(year: number) {
    const paper = document.createElement("canvas");
    const wide = (paper.width = 220);
    const high = (paper.height = 90);
    const ink = paper.getContext("2d")!;
    ink.font = '900 88px "Schibsted Grotesk Variable", sans-serif';
    ink.textAlign = "center";
    ink.textBaseline = "middle";
    ink.fillText(String(year), wide / 2, high / 2 + 4, wide - 6);
    const { data } = ink.getImageData(0, 0, wide, high);
    const scale = Math.min(
      (innerWidth * 0.8) / wide,
      (innerHeight * 0.62) / high,
    );
    const colors = COLORS.slice(0, 3).concat(COLORS[5]!);
    for (let y = 1; y < high; y += 3)
      for (let x = 1; x < wide; x += 3) {
        if (data[(y * wide + x) * 4 + 3]! < 128) continue;
        const way = random(0, TURN);
        const fast = random(200, 900);
        const life = random(5.2, 6.2);
        sparks.push({
          x: innerWidth / 2,
          y: innerHeight * 0.42,
          vx: Math.cos(way) * fast,
          vy: Math.sin(way) * fast,
          color: colors[Math.floor((x / wide) * 4)]!,
          left: life,
          life,
          width: scale * 2.9,
          home: {
            x: innerWidth / 2 + (x - wide / 2) * scale,
            y: innerHeight * 0.42 + (y - high / 2) * scale,
          },
        });
      }
  }

  function fire(seconds: number) {
    queue = queue.filter(({ at, run }) => {
      if (at > clock) return true;
      run();
      return false;
    });
    pen.lineCap = "round";
    rockets = rockets.filter((rocket) => {
      rocket.y += rocket.vy * seconds;
      rocket.vy += 520 * seconds;
      if (rocket.y <= rocket.to || rocket.vy > -40) {
        burst(rocket.x, rocket.y, rocket.color);
        return false;
      }
      pen.strokeStyle = rocket.color;
      pen.lineWidth = 4;
      pen.beginPath();
      pen.moveTo(rocket.x, rocket.y);
      pen.lineTo(rocket.x, rocket.y - rocket.vy * 0.06);
      pen.stroke();
      return true;
    });
    sparks = sparks.filter((spark) => {
      spark.left -= seconds;
      if (spark.left <= 0) return false;
      const { home } = spark;
      const age = spark.life - spark.left;
      const holds = home && age > 0.45 && spark.left > 1.4;
      if (holds) {
        spark.vx += (home.x - spark.x) * 60 * seconds;
        spark.vy += (home.y - spark.y) * 60 * seconds;
      } else spark.vy += (home && age < 0.45 ? 0 : 330) * seconds;
      const slow = Math.exp(-(holds ? 11 : home ? 1 : 2.1) * seconds);
      spark.vx *= slow;
      spark.vy *= slow;
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
      return true;
    });
    // A white edge under all of them, so that they show on any photo.
    for (const edge of [5, 0])
      for (const spark of sparks) {
        pen.globalAlpha = Math.min(1, spark.left / 0.6);
        pen.strokeStyle = edge ? "#fff" : spark.color;
        pen.lineWidth = spark.width + (spark.home ? edge * 2 : edge);
        pen.beginPath();
        pen.moveTo(spark.x, spark.y);
        pen.lineTo(
          spark.x - spark.vx * 0.045 + 0.01,
          spark.y - spark.vy * 0.045,
        );
        pen.stroke();
      }
    pen.globalAlpha = 1;
  }

  function tick(now: number) {
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += seconds;
    pen.clearRect(0, 0, innerWidth, innerHeight);
    snow(seconds);
    fire(seconds);
    const busy =
      snowing > 0 ||
      flakes.length + sparks.length + rockets.length + queue.length > 0;
    frame = busy ? requestAnimationFrame(tick) : 0;
  }

  // The mouse sweeps the snow aside.
  addEventListener(
    "pointermove",
    ({ clientX, clientY, movementX, movementY }) => {
      if (!flakes.length || shelf()) return;
      for (const flake of flakes)
        if (
          !flake.high &&
          Math.hypot(flake.x - clientX, flake.y - clientY) < 34
        )
          sweep(
            flake,
            movementX * 14 + (flake.x - clientX) * 5,
            movementY * 14 + (flake.y - clientY) * 5,
          );
    },
  );

  return {
    snow(long: number) {
      snowing = Math.max(snowing, long);
      wake();
    },
    rocket() {
      launch();
      wake();
    },
    /** Many rockets, and the number of the year. */
    show(year: number) {
      if (queue.length) return;
      snowing = 0;
      for (const flake of flakes)
        sweep(flake, random(-300, 300), random(-300, 300));
      for (let index = 0; index < 22; index++)
        queue.push({ at: clock + index * 0.3 + random(0, 0.25), run: launch });
      queue.push({ at: clock + 2, run: () => write(year) });
      wake();
    },
    /** Tossed photos throw their snow off. */
    shake() {
      for (const flake of flakes)
        if (!flake.high) sweep(flake, random(-420, 420), random(-420, 420));
    },
  };
}
