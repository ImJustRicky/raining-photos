import { quality } from "./quality.ts";
import { lightTapes } from "./tape.ts";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const HIGH = 9.4;
const NEAR = 5.6;

/** An endless white floor under one large soft lamp. */
export function makeRoom(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // Software WebGL can spend a whole second drawing eight shadow maps.
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const software =
    info &&
    /SwiftShader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const LAMPS = software ? 1 : 6;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#fff");
  const studio = new THREE.PMREMGenerator(renderer);
  scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.05;
  studio.dispose();
  lightTapes(scene.environment);

  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 60);
  camera.position.set(0, HIGH, NEAR);
  camera.lookAt(0, 0, 0.12);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: "#fff" }),
  );
  floor.receiveShadow = true;
  scene.add(floor);

  scene.add(new THREE.AmbientLight("#fbfcff", Math.PI * 0.36));
  // Several lamps close together draw one shadow that is sharp where a sheet
  // touches the floor and melts away when it is high up.
  const lamps = Array.from({ length: LAMPS }, (_, index) => {
    const lamp = new THREE.DirectionalLight(
      "#fffdf9",
      (Math.PI * 0.74) / LAMPS,
    );
    const turn = index * 2.4;
    const out = Math.sqrt((index + 0.5) / LAMPS) * 2.5;
    lamp.position.set(
      -3.6 + Math.cos(turn) * out,
      13,
      -3.2 + Math.sin(turn) * out,
    );
    lamp.castShadow = true;
    lamp.shadow.mapSize.setScalar(software ? 768 : 2048);
    lamp.shadow.radius = 6;
    lamp.shadow.intensity = 0.72;
    lamp.shadow.bias = -0.0004;
    lamp.shadow.normalBias = 0.003;
    lamp.shadow.camera.far = 60;
    scene.add(lamp);
    return lamp;
  });

  /** Where the camera will be once it stands still. The floor is measured by it. */
  const aim = camera.clone();
  let steps = 1;

  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  const level = new THREE.Plane(new THREE.Vector3(0, 1, 0));

  /** Where a spot on the screen, -1 to 1, lies at this height. */
  function at(x: number, y: number, height = 0, from = camera) {
    ray.setFromCamera(point.set(x, y), from);
    level.constant = -height;
    return ray.ray.intersectPlane(level, new THREE.Vector3());
  }

  /** Narrow windows step back, so that a few sheets always fit side by side. */
  const nearest = () => Math.max(1, 1.15 / (innerWidth / innerHeight));

  /** Steps back this many times as far as usual. */
  function stepBack(times: number) {
    steps = times;
    const back = nearest() * steps;
    aim.aspect = innerWidth / innerHeight;
    aim.position.set(0, HIGH * back, NEAR * back);
    aim.updateProjectionMatrix();
    aim.updateMatrixWorld();
    const side = Math.max(at(1, 1, 0, aim)!.x, 5) + 2;
    for (const { shadow } of lamps) {
      const eye = shadow.camera;
      eye.left = -side;
      eye.right = side;
      eye.top = 8 * back;
      eye.bottom = -8 * back;
      eye.updateProjectionMatrix();
    }
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    stepBack(steps);
  }

  /** Walks towards its place. Says whether it still moves. */
  function run(seconds: number) {
    const far = camera.position.distanceTo(aim.position);
    if (far < 0.002) return false;
    camera.position.lerp(aim.position, 1 - Math.exp(-4.5 * seconds));
    camera.updateMatrixWorld();
    return true;
  }

  resize();
  camera.position.copy(aim.position);
  camera.updateMatrixWorld();

  let active = 0;
  function draw(count = 0) {
    // Keep two soft shadows when a large pile needs hundreds of draws per light.
    const level = quality();
    const n = Math.min(
      LAMPS,
      level === "light" ? 1 : count > 34 ? 2 : level === "medium" ? 3 : 6,
    );
    if (n !== active) {
      active = n;
      lamps.forEach((lamp, i) => {
        lamp.visible = i < n;
        lamp.intensity = (Math.PI * 0.74) / n;
      });
    }
    renderer.render(scene, camera);
  }
  return {
    renderer,
    scene,
    camera,
    aim,
    at,
    resize,
    stepBack,
    run,
    draw,
  };
}

export type Room = ReturnType<typeof makeRoom>;
