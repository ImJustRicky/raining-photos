import all from "./sizes.json" with { type: "json" };

/** Every measure of the player and the cassette, in millimetres. */
export const size = all;

type Spot = { x: number; y: number };
const { capstan, cassette, gears: g } = all;

export const DEGREE = Math.PI / 180;
/** Compact cassettes run at this speed, in millimetres a second. */
export const SPEED = 47.625;
export const SPINDLES = {
  supply: { x: -cassette.spacing / 2, y: cassette.y + cassette.axis },
  take: { x: cassette.spacing / 2, y: cassette.y + cassette.axis },
};

/** The spot that far from both. `side` picks one of the two. */
function reach(a: Spot, far: number, b: Spot, near: number, side: number) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const d = Math.hypot(dx, dy);
  const along = (far * far - near * near + d * d) / (2 * d);
  const off = side * Math.sqrt(Math.max(0, far * far - along * along));
  return {
    x: a.x + (dx * along - dy * off) / d,
    y: a.y + (dy * along + dx * off) / d,
  };
}

const flywheel: Spot = capstan;
const swing = g.windPinion + g.wind;
/** Towards the transfer gear, which stands on the way to the other spindle. */
const back = reach(
  flywheel,
  swing,
  SPINDLES.supply,
  g.transfer * 2 + g.wind + g.reel,
  1,
);
/** Where the axles of all gears are. The winding gear swings between two. */
export const AXLES = {
  flywheel,
  idler: reach(
    flywheel,
    g.pinion + g.idlerBig,
    SPINDLES.take,
    g.idlerSmall + g.take,
    -1,
  ),
  forward: reach(flywheel, swing, SPINDLES.take, g.wind + g.reel, 1),
  back,
  transfer: reach(
    back,
    g.wind + g.transfer,
    SPINDLES.supply,
    g.transfer + g.reel,
    1,
  ),
};
/** The angle of the swinging arm, seen from the capstan. */
export const armAt = (spot: Spot) =>
  Math.atan2(spot.y - flywheel.y, spot.x - flywheel.x);

/** Turns of the clutch for each turn of the flywheel, while it plays. */
export const PLAY = ((g.pinion / g.idlerBig) * g.idlerSmall) / g.take;
/** Turns of the winding gear for each turn of the flywheel. */
export const WIND = g.windPinion / g.wind;
/** The motor turns so many times for one turn of the flywheel. */
export const BELT =
  (all.flywheel.groove + all.belt.thick / 2) /
  (all.motor.pulley + all.belt.thick / 2);
