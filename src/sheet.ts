import * as THREE from "three";
import type { Photo } from "../server/store.ts";
import { paperOf } from "./papers.ts";
import type { Layout } from "./print.ts";

export const THICK = 0.012;

/** Fine fibres, so that card looks like card when the light grazes it. */
const grain = (() => {
  let seed = 4511;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#808080";
  pen.fillRect(0, 0, size, size);
  for (let turn = 0; turn < 9000; turn++) {
    const angle = random() * Math.PI;
    const long = 1 + random() * 4;
    const x = random() * size;
    const y = random() * size;
    pen.strokeStyle = `rgba(${random() < 0.5 ? "0,0,0" : "255,255,255"},.09)`;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + Math.cos(angle) * long, y + Math.sin(angle) * long);
    pen.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
})();

const BEND = /* glsl */ `
  float across = position.x / half_.x;
  float along = position.z / half_.y;
  transformed.y += bend.x * across * across + bend.y * along * along
    + bend.z * across * along;
`;

/** A thin box that is drawn in two goes, the card and its front, not in six. */
function shapeOf(width: number, height: number) {
  const box = new THREE.BoxGeometry(width, THICK, height, 18, 1, 14);
  const all = [...box.index!.array];
  const top = box.groups[2]!;
  const face = all.splice(top.start, top.count);
  box.setIndex([...all, ...face]);
  box.clearGroups();
  box.addGroup(0, all.length, 0);
  box.addGroup(all.length, face.length, 1);
  return box;
}

export type Look = ReturnType<typeof makeSheet>;

export function makeSheet(
  photo: Photo,
  layout: Layout,
  front: HTMLCanvasElement,
) {
  const { width, height, picture } = layout;
  const shared = {
    bend: { value: new THREE.Vector3() },
    half_: { value: new THREE.Vector2(width / 2, height / 2) },
    /** The glossy part, as left, bottom, right, top. */
    gloss: {
      value: picture
        ? new THREE.Vector4(
            picture.x / width,
            1 - (picture.y + picture.height) / height,
            (picture.x + picture.width) / width,
            1 - picture.y / height,
          )
        : new THREE.Vector4(2, 2, 2, 2),
    },
    /** 1 shows the picture exactly as it is, without light and shadow. */
    clear: { value: 0 },
  };

  const bends = (material: THREE.Material, face: boolean) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec3 bend;\nuniform vec2 half_;",
        )
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n${BEND}`)
        .replace(
          "#include <beginnormal_vertex>",
          /* glsl */ `#include <beginnormal_vertex>
          objectNormal = normalize(objectNormal - sign(objectNormal.y) * vec3(
            (2. * bend.x * position.x / half_.x + bend.z * position.z / half_.y) / half_.x,
            0.,
            (2. * bend.y * position.z / half_.y + bend.z * position.x / half_.x) / half_.y
          ) * abs(objectNormal.y));`,
        );
      if (!face) return;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec4 gloss;\nuniform float clear;",
        )
        .replace(
          "#include <roughnessmap_fragment>",
          /* glsl */ `#include <roughnessmap_fragment>
          vec2 inside = step(gloss.xy, vMapUv) * step(vMapUv, gloss.zw);
          float photo = inside.x * inside.y;
          roughnessFactor = mix(roughnessFactor, .42, photo);`,
        )
        .replace(
          "#include <opaque_fragment>",
          /* glsl */ `outgoingLight = mix(outgoingLight, diffuseColor.rgb / .847, clear);
          #include <opaque_fragment>`,
        );
    };
    material.customProgramCacheKey = () => `sheet-${face}`;
    return material;
  };

  const paper = bends(
    new THREE.MeshStandardMaterial({
      color: paperOf(photo.paper),
      roughness: 0.93,
      bumpMap: grain,
      bumpScale: 0.4,
      transparent: true,
    }),
    false,
  ) as THREE.MeshStandardMaterial;
  paper.color.multiplyScalar(0.847);

  const map = textureOf(front);
  const face = bends(
    new THREE.MeshStandardMaterial({
      map,
      color: "#ededed",
      roughness: 0.93,
      transparent: true,
    }),
    true,
  ) as THREE.MeshStandardMaterial;

  const mesh = new THREE.Mesh(shapeOf(width, height), [paper, face]);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.customDepthMaterial = bends(
    new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }),
    false,
  );

  return {
    mesh,
    spin() {},
    bend: shared.bend.value,
    set clear(value: number) {
      shared.clear.value = value;
    },
    set opacity(value: number) {
      paper.opacity = face.opacity = value;
    },
    /** Held close, it is in front of everything on its way there too. */
    set above(yes: boolean) {
      mesh.renderOrder = yes ? 1 : 0;
      paper.depthTest = face.depthTest = !yes;
    },
    show(canvas: HTMLCanvasElement | null) {
      if (face.map !== map) face.map?.dispose();
      face.map = canvas ? textureOf(canvas) : map;
    },
    dispose() {
      if (face.map !== map) face.map?.dispose();
      map.dispose();
      paper.dispose();
      face.dispose();
      mesh.geometry.dispose();
    },
  };
}

function textureOf(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
