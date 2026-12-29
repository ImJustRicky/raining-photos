import * as THREE from "three";
import type { Photo } from "../server/store.ts";
import { makeBook, type Book } from "./book.ts";
import { hidden, photoOf } from "./hide.ts";
import type { Room } from "./room.ts";
import {
  BINDER,
  makeBinder,
  makeBoard,
  makeStuff,
  widthOf,
  type Album,
  type Binder,
} from "./shelf.ts";

const VIEW = 26;
const HALF = Math.tan(THREE.MathUtils.degToRad(VIEW / 2));
const ROW = 4.15;
/** So much of the wall can be seen at once, from top to bottom. */
const SEEN = 8.5;
const FAR = SEEN / 2 / HALF;
/** A shader holds 16 pictures; wood, room and lamps together stay below. */
const LAMPS = 10;
const BAR = 76;

function sort(photos: Photo[]) {
  const albums = new Map<string, Album>();
  for (const photo of [...photos].sort((a, b) => a.at - b.at)) {
    const key = photo.agent.toLowerCase();
    const album = albums.get(key) ?? {
      name: photo.agent,
      paper: photo.paper,
      photos: [],
    };
    album.photos.push(photo);
    albums.set(key, album);
  }
  // Without names, how many there are is what is left to say.
  if (hidden)
    for (const album of albums.values()) {
      const { length } = album.photos;
      album.name = `${length} ${length === 1 ? "photo" : "photos"}`;
    }
  // Who made something last stands first.
  return [...albums.values()].sort(
    (a, b) => b.photos.at(-1)!.at - a.photos.at(-1)!.at,
  );
}

/**
 * White that shows nothing but shadows. Three makes it fully dark where only
 * one lamp is hidden; here every lamp counts for its part, as with real light.
 */
function makeShade(opacity: number) {
  const shade = new THREE.ShadowMaterial({ color: "#3a2f22", opacity });
  shade.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <shadowmask_pars_fragment>",
      THREE.ShaderChunk.shadowmask_pars_fragment
        .replace("float shadow = 1.0;", "float shadow = 0.0;")
        .replaceAll("shadow *=", "shadow +=")
        .replace(
          "return shadow;",
          "return shadow / float(NUM_DIR_LIGHT_SHADOWS);",
        ),
    );
  };
  return shade;
}

/** A shelf with one album for each agent. */
export async function makeAlbums(
  canvas: HTMLCanvasElement,
  room: Room,
  pictureOf: (id: string) => Promise<ImageBitmap | null>,
  wake: () => void,
  changed: () => void,
) {
  const { renderer } = room;
  const stuff = await makeStuff();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#fff");
  scene.environment = room.scene.environment;
  scene.environmentIntensity = 0.2;
  const camera = new THREE.PerspectiveCamera(VIEW, 1, 0.5, 80);
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 300).translate(0, 0, -BINDER.deep - 0.2),
    // As white as the page, only the shadows are seen on it.
    makeShade(0.32),
  );
  wall.receiveShadow = true;
  scene.add(wall, new THREE.AmbientLight("#fbfcff", Math.PI * 0.15));
  const lamps = Array.from({ length: LAMPS }, (_, index) => {
    const lamp = new THREE.DirectionalLight(
      "#fffaf1",
      (Math.PI * 0.61) / LAMPS,
    );
    lamp.castShadow = true;
    lamp.shadow.mapSize.setScalar(1024);
    lamp.shadow.bias = -0.0005;
    lamp.shadow.normalBias = 0.012;
    lamp.shadow.camera.near = 1;
    lamp.shadow.camera.far = 70;
    lamp.userData["turn"] = index * 2.4;
    scene.add(lamp, lamp.target);
    return lamp;
  });
  /** Something pale between the shelf and the open album. */
  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 60),
    new THREE.MeshBasicMaterial({
      color: "#fff",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  camera.add(veil);
  scene.add(camera);
  veil.position.z = -13.4;

  /** The open album lies on something white, too. */
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), makeShade(0));
  const under = new THREE.Vector3(0, 0, -0.3);
  desk.receiveShadow = true;
  desk.visible = false;
  desk.quaternion.setFromEuler(new THREE.Euler(-0.1, 0, 0));
  scene.add(desk);

  let binders: (Binder & {
    home: THREE.Vector3;
    lean: number;
    out: number;
  })[] = [];
  let boards: THREE.Mesh[] = [];
  let rows = 1;
  let on = false;
  let scroll = 0;
  let wheel = 0;
  let over: Binder | null = null;
  let book: Book | null = null;
  let source: (typeof binders)[number] | null = null;
  let way = 0;
  let leaving = false;
  let lit = "";
  let close: {
    photo: Photo;
    at: THREE.Vector3;
    width: number;
    height: number;
  } | null = null;
  let large: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null =
    null;

  const eye = new THREE.Vector3();
  const pointer = new THREE.Vector2(2, 2);
  const ray = new THREE.Raycaster();

  /** One shelf hangs in the middle, two or more fill the wall. */
  const middle = () => (rows > 1 ? BINDER.height - ROW + 0.35 : 1.3);
  const lowest = () => Math.max(0, (rows - 2) * ROW);

  /** Light falls softly from the upper left, on the shelf or on the album. */
  function light(onBook: boolean) {
    const wide = SEEN * 0.5 * camera.aspect + 2;
    const at = onBook ? book!.group.position : new THREE.Vector3(0, eye.y, 0);
    const key = [
      onBook,
      at.x.toFixed(1),
      at.y.toFixed(1),
      wide.toFixed(1),
    ].join();
    if (key === lit) return;
    lit = key;
    for (const lamp of lamps) {
      const turn = lamp.userData["turn"] as number;
      const out = Math.sqrt((lamps.indexOf(lamp) + 0.5) / LAMPS) * 7;
      lamp.target.position.copy(at);
      lamp.position.set(
        at.x - 6 + Math.cos(turn) * out,
        at.y + 13 + Math.sin(turn) * out,
        at.z + 24,
      );
      const eyes = lamp.shadow.camera;
      eyes.left = onBook ? -4.6 : -wide;
      eyes.right = onBook ? 4.6 : wide;
      eyes.top = onBook ? 3 : SEEN * 0.75;
      eyes.bottom = onBook ? -3 : -SEEN * 0.75;
      eyes.updateProjectionMatrix();
      // Equally soft on a small and on a very wide screen.
      const across = onBook ? 1024 : Math.min(4096, Math.ceil(wide * 2 * 60));
      const down = onBook ? 768 : Math.ceil(SEEN * 1.5 * 60);
      if (lamp.shadow.mapSize.x !== across) {
        lamp.shadow.mapSize.set(across, down);
        lamp.shadow.map?.dispose();
        lamp.shadow.map = null;
      }
      lamp.shadow.radius = onBook ? 10 : 11;
    }
    renderer.shadowMap.needsUpdate = true;
  }

  function build(photos: Photo[]) {
    for (const { group, dispose } of binders) {
      scene.remove(group);
      dispose();
    }
    for (const board of boards) {
      scene.remove(board);
      board.geometry.dispose();
    }
    boards = [];
    const albums = sort(photos);
    // On a very wide screen a few albums get a shorter shelf.
    const needed = albums.reduce(
      (sum, { photos }) => sum + widthOf(photos.length),
      0,
    );
    const wide = Math.min(
      SEEN * camera.aspect * 0.9,
      Math.max(8, needed * 1.15 + 2),
    );
    let row = 0;
    let x = 0.24;
    const made = albums.map((album, index) => {
      const binder = makeBinder(album, stuff);
      if (x + binder.width > wide - 0.3) {
        row++;
        x = 0.24;
      }
      const home = new THREE.Vector3(
        x + binder.width / 2 - wide / 2,
        BINDER.height / 2 - row * ROW,
        -0.12 - ((index * 7) % 5) * 0.018,
      );
      x += binder.width + 0.012;
      scene.add(binder.group);
      return { ...binder, home, lean: 0, out: 0 };
    });
    // The last one has nobody to its right, and leans on its neighbour.
    const last = made.at(-1);
    if (last && made.at(-2)?.home.y === last.home.y && x < wide - 1) {
      last.lean = 0.1;
      last.home.x += (BINDER.height / 2) * Math.sin(last.lean) + 0.02;
      last.home.y +=
        (last.width / 2) * Math.sin(last.lean) -
        (BINDER.height / 2) * (1 - Math.cos(last.lean));
    }
    binders = made;
    rows = row + 1;
    for (let one = 0; one < rows; one++) {
      const board = makeBoard(wide, stuff);
      board.position.y = -one * ROW;
      scene.add(board);
      boards.push(board);
    }
    for (const binder of binders) place(binder);
    scroll = Math.min(scroll, lowest());
    lit = "";
  }

  function place({ group, home, lean, out }: (typeof binders)[number]) {
    group.position.copy(home);
    group.position.z += out * 0.34;
    group.rotation.z = lean;
  }

  let photos: Photo[] = [];
  async function load() {
    const all = (await (await fetch("/api/album")).json()) as Photo[];
    photos = all.filter((p) => !p.tape).map(photoOf);
    if (!book) build(photos);
    wake();
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    if (on && !book) build(photos);
    lit = "";
  }

  /** Far enough away to see all of this, above the bar. */
  function away(width: number, height: number) {
    const bar = BAR / innerHeight;
    return Math.max(
      height / (2 * HALF * (0.95 - bar)),
      width / (2 * HALF * camera.aspect * 0.94),
    );
  }

  function take(binder: (typeof binders)[number]) {
    const { album, width, group } = binder;
    source = binder;
    book = makeBook(album, width, stuff, pictureOf, wake);
    scene.add(book.group);
    group.visible = false;
    way = 0;
    leaving = false;
    over = null;
    changed();
    wake();
  }

  function putBack() {
    if (!book) return;
    look(null);
    leaving = true;
    book.open(false);
    wake();
  }

  function look(found: ReturnType<Book["find"]>) {
    if (large) {
      scene.remove(large);
      large.material.map?.dispose();
      large.material.dispose();
      large.geometry.dispose();
      large = null;
    }
    const { photo, width, height } = found?.spot ?? {};
    close =
      found && photo
        ? { photo, at: found.at, width: width!, height: height! }
        : null;
    changed();
    wake();
    if (!photo?.file || !found) return;
    void pictureOf(photo.id).then((picture) => {
      if (!picture || close?.photo !== photo || !book) return;
      const map = new THREE.Texture(picture);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 16;
      map.flipY = false;
      map.needsUpdate = true;
      const shape = new THREE.PlaneGeometry(width!, height!);
      const uv = shape.getAttribute("uv");
      for (let index = 0; index < uv.count; index++)
        uv.setY(index, 1 - uv.getY(index));
      large = new THREE.Mesh(
        shape,
        new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0 }),
      );
      large.position.copy(close.at);
      large.quaternion.copy(book.group.quaternion);
      large.translateZ(0.012);
      scene.add(large);
      wake();
    });
  }

  /** From album to album, for who uses the keys. */
  function choose(by: 1 | -1) {
    const now = binders.findIndex((binder) => binder === over);
    const next = binders[now < 0 ? 0 : now + by];
    if (!next) return;
    over = next;
    const row = Math.round((BINDER.height / 2 - next.home.y) / ROW);
    scroll = Math.min(lowest(), Math.max(scroll, (row - 1) * ROW));
    scroll = Math.min(scroll, row * ROW);
    wake();
  }

  /** From photo to photo, or from page to page. */
  function step(by: 1 | -1) {
    if (leaving) return;
    if (!book) return choose(by);
    if (!close) return book.turn(by);
    const all = book.album.photos;
    const next = all[all.findIndex(({ id }) => id === close!.photo.id) + by];
    if (!next) return;
    book.turnTo(next.id);
    following = next.id;
    wake();
  }
  let following = "";

  const stand = new THREE.Vector3();
  const facing = new THREE.Quaternion();
  const shelved = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    Math.PI / 2,
  );
  const tilted = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-0.1, 0, 0),
  );

  function run(seconds: number) {
    const near = (speed: number) => 1 - Math.exp(-speed * seconds);
    let moving = false;
    const aim = middle() - scroll;
    if (!close && !book) {
      const step = (aim - eye.y) * near(11);
      if (Math.abs(aim - eye.y) > 0.002) moving = true;
      eye.y += step;
    }
    let shadows = false;
    for (const binder of binders) {
      const wants = binder === over ? 1 : 0;
      if (Math.abs(wants - binder.out) < 0.002) continue;
      binder.out += (wants - binder.out) * near(12);
      place(binder);
      moving = shadows = true;
    }
    if (book && source) {
      const goal = leaving ? 0 : 1;
      const shut = book.opened() < 0.06;
      if (!leaving || shut) way += (goal - way) * near(leaving ? 7 : 5);
      if (Math.abs(goal - way) > 0.001) moving = true;
      else way = goal;
      if (!leaving && way > 0.72) book.open(true);
      const far = away(source.width + 6, 3.45);
      const bar = (BAR / innerHeight) * HALF * far;
      // Shut, it is only half as wide, so it is moved to the middle.
      const aside = (1 - book.opened()) * -(BINDER.deep / 2 + 0.2);
      stand.set(aside, eye.y + bar, FAR - far);
      const pulled = Math.min(1, way / 0.3);
      const turned = Math.max(0, (way - 0.18) / 0.82);
      book.group.position
        .copy(source.home)
        .add(new THREE.Vector3(0, 0, pulled * 3.1))
        .lerp(stand, turned * turned * (3 - 2 * turned));
      facing.copy(shelved).slerp(tilted, turned);
      const lean = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 0, 1),
        source.lean * (1 - pulled),
      );
      book.group.quaternion.copy(facing).premultiply(lean);
      // The hinge of the shut book stands where the binder stood.
      const shift = new THREE.Vector3(
        -source.width / 2,
        0,
        -source.width / 2,
      ).applyQuaternion(book.group.quaternion);
      book.group.position.addScaledVector(shift, 1 - turned);
      veil.material.opacity = Math.min(1, turned * 1.25);
      desk.visible = way > 0.72;
      desk.position.copy(stand).add(under);
      desk.material.opacity = 0.5 * Math.max(0, turned * 4 - 3);
      moving = book.run(seconds) || moving;
      shadows = true;
      if (following) {
        const found = book.find(following);
        if (found) {
          following = "";
          look(found);
        }
        moving = true;
      }
      if (leaving && way < 0.004) {
        scene.remove(book.group);
        book.dispose();
        book = null;
        source.group.visible = true;
        source = null;
        leaving = false;
        veil.material.opacity = 0;
        desk.visible = false;
        build(photos);
        changed();
        moving = true;
      }
    }
    if (large && large.material.opacity < 1) {
      large.material.opacity = Math.min(
        1,
        large.material.opacity + seconds * 5,
      );
      moving = true;
    }
    const goal = new THREE.Vector3(0, eye.y, FAR);
    if (close) {
      const far = away(close.width * 1.06, close.height * 1.06);
      goal.set(
        close.at.x,
        close.at.y - (BAR / innerHeight) * HALF * far,
        close.at.z + far,
      );
    }
    camera.position.lerp(goal, close || book ? near(7) : 1);
    if (camera.position.distanceTo(goal) > 0.004) moving = true;
    veil.position.z = -(camera.position.z - (FAR - 13.4));
    camera.updateMatrixWorld();
    light(!!book && way > 0.72);
    if (shadows) renderer.shadowMap.needsUpdate = true;
    return moving;
  }

  function point(event: PointerEvent) {
    pointer.set(
      (event.clientX / innerWidth) * 2 - 1,
      1 - (event.clientY / innerHeight) * 2,
    );
  }
  function binderUnder() {
    ray.setFromCamera(pointer, camera);
    const hit = binders
      .map((binder) => ({
        binder,
        far: ray.intersectObject(binder.group, true)[0]?.distance ?? Infinity,
      }))
      .sort((a, b) => a.far - b.far)[0];
    return hit && hit.far < Infinity ? hit.binder : null;
  }

  canvas.addEventListener("pointermove", (event) => {
    if (!on) return;
    point(event);
    if (book) {
      canvas.style.cursor = close
        ? "zoom-out"
        : book.under(pointer, camera)
          ? "zoom-in"
          : "";
      return;
    }
    const found = binderUnder();
    canvas.style.cursor = found ? "pointer" : "";
    if (found === over) return;
    over = found;
    wake();
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!on || event.button) return;
    point(event);
    if (!book) {
      const found = binderUnder();
      if (found) take(found);
      return;
    }
    if (close) return look(null);
    const found = book.under(pointer, camera);
    if (found) return look(found);
    // Beside a photo, the page itself is turned.
    ray.setFromCamera(pointer, camera);
    const [page] = ray.intersectObject(book.group, true);
    if (!page) putBack();
    else book.turn(pointer.x > 0 ? 1 : -1);
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      if (!on) return;
      event.preventDefault();
      const by = event.deltaY + event.deltaX;
      if (!book) {
        scroll = Math.min(lowest(), Math.max(0, scroll + by * 0.006));
        wake();
        return;
      }
      if (close || leaving) return;
      wheel += by;
      const pages = Math.trunc(wheel / 90);
      if (!pages) return;
      wheel -= pages * 90;
      book.turn(pages);
    },
    { passive: false },
  );

  return {
    isOn: () => on,
    reading: () => !!book && !leaving,
    photo: () => close?.photo ?? null,
    load,
    resize,
    run,
    step,
    draw: () => renderer.render(scene, camera),
    async show(yes: boolean) {
      if (yes) {
        camera.aspect = innerWidth / innerHeight;
        camera.updateProjectionMatrix();
        scroll = 0;
        await load();
        eye.y = middle();
        camera.position.set(0, eye.y, FAR);
      } else if (book) {
        look(null);
        scene.remove(book.group);
        book.dispose();
        book = null;
        if (source) source.group.visible = true;
        source = null;
        veil.material.opacity = 0;
        desk.visible = false;
      }
      on = yes;
      renderer.shadowMap.autoUpdate = !yes;
      renderer.shadowMap.needsUpdate = true;
      lit = "";
      canvas.style.cursor = "";
      changed();
      wake();
    },
    /** Takes the chosen album from the shelf. */
    enter() {
      const chosen = binders.find((binder) => binder === over);
      if (chosen && !book) take(chosen);
    },
    /** One thing back: the photo, then the album. Says whether there was one. */
    back() {
      if (close) look(null);
      else if (book && !leaving) putBack();
      else return false;
      return true;
    },
  };
}
export type Albums = Awaited<ReturnType<typeof makeAlbums>>;
