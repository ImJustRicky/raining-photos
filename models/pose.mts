// node models/pose.mts : writes how everything lies, for Blender's pictures.
import { writeFileSync } from "node:fs";
import { World } from "../src/machine/world.ts";

const world = new World();
const { phones, cups, cord } = world;
const turned = ({ x, y, z }: { x: number; y: number; z: number }) =>
  [x, -z, y].map((n) => +n.toFixed(3));
const plug = world.plugAt();
writeFileSync(
  new URL("pose.json", import.meta.url),
  JSON.stringify({
    phones: {
      at: turned(phones.at),
      turn: phones.turn,
      cups: cups.map((it) => it.at),
    },
    plug: turned(plug.at.addScaledVector(plug.along, -17)),
    cord: cord.lines.map((list) => list.map((i) => turned(cord.points[i]!))),
  }) + "\n",
);
