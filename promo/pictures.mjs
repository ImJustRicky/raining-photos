/** Draws the made-up pictures for the demo. Nothing in them is a real product. */
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const font = "font-family:'Avenir Next','Helvetica Neue',sans-serif";
const serif = "font-family:'Iowan Old Style',Georgia,serif";

const vase = (x, color, path) =>
  `<g transform="translate(${x} 0)"><ellipse cx="90" cy="408" rx="96" ry="13" fill="#0003" filter="url(#b)"/><path d="${path}" fill="${color}"/><path d="${path}" fill="url(#s)"/></g>`;

const line = (values, height, step) =>
  values.map((v, i) => `${i ? "L" : "M"}${i * step} ${height - v}`).join("");

const wave = (n, base, swing, seed) =>
  Array.from(
    { length: n },
    (_, i) =>
      base +
      swing * Math.sin(i * 0.42 + seed) +
      swing * 0.45 * Math.sin(i * 1.13 + seed * 3) +
      i * 1.6,
  );

const phone = (inside, background) =>
  `<div style="width:300px;height:620px;border-radius:46px;background:${background};box-shadow:0 0 0 9px #14161a,0 40px 70px -20px #0007;padding:54px 26px;box-sizing:border-box;overflow:hidden;position:relative">${inside}</div>`;

const PICTURES = [
  {
    picture: "ceramics.jpg",
    agent: "Juniper",
    job: "Shop website",
    message:
      "The front page is up. The vases are drawn, no stock photos needed.",
    size: [1500, 1000],
    html: `<body style="margin:0;background:#dfe5dc;${serif};color:#23302a">
      <header style="display:flex;justify-content:space-between;padding:38px 60px;font-size:22px"><b style="font-size:28px">Low Tide Pottery</b><span>Vases &nbsp;&nbsp; Bowls &nbsp;&nbsp; The studio</span></header>
      <h1 style="font-size:112px;line-height:.95;font-weight:500;margin:26px 60px;letter-spacing:-3px;width:900px">Made slowly, by the sea</h1>
      <svg viewBox="0 0 1500 460" style="position:absolute;left:0;bottom:0;width:1500px"><defs><filter id="b"><feGaussianBlur stdDeviation="9"/></filter><linearGradient id="s"><stop stop-color="#fff" stop-opacity=".34"/><stop offset=".38" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".36"/></linearGradient></defs>
      <rect y="372" width="1500" height="90" fill="#b98f6a"/><rect y="372" width="1500" height="9" fill="#d6ae87"/>
      ${vase(130, "#3f6f73", "M62 60h56c0 60 62 90 62 190 0 90-40 158-90 158S0 340 0 250C0 150 62 120 62 60z")}
      ${vase(420, "#e9e2d2", "M20 230h180c0 100-32 178-110 178S20 330 20 230z")}
      ${vase(720, "#c8563b", "M70 8h40v150c50 26 72 70 72 124 0 80-42 126-92 126S-2 362-2 282c0-54 22-98 72-124z")}
      ${vase(1010, "#23302a", "M40 180h100c36 40 46 80 46 122 0 66-42 106-96 106S-6 368-6 302c0-42 10-82 46-122z")}
      ${vase(1270, "#d9a441", "M50 110h80l30 298H20z")}</svg></body>`,
  },
  {
    picture: "energy.jpg",
    agent: "Otis",
    job: "Energy report",
    message:
      "Power use of the last 30 days. The heating is the thick orange one.",
    size: [1500, 940],
    html: `<body style="margin:0;background:#fbfbf8;${font};color:#1c2230;padding:56px 64px;box-sizing:border-box">
      <h1 style="font-size:46px;margin:0">Heating uses more than everything else together</h1><p style="font-size:24px;margin:10px 0 34px;color:#5a6272">Kilowatt hours a day, all twelve buildings</p>
      <svg viewBox="0 0 1372 640" width="1372">${[0, 1, 2, 3, 4].map((i) => `<line x1="0" x2="1230" y1="${600 - i * 130}" y2="${600 - i * 130}" stroke="#d9dce2"/><text x="0" y="${592 - i * 130}" font-size="19" fill="#7b8292">${i * 100}</text>`).join("")}
      ${[
        ["#e8702a", 330, 60, 1, 9, "Heating"],
        ["#2563a8", 170, 28, 2.6, 5, "Kitchens"],
        ["#3d9970", 96, 16, 4, 5, "Lights"],
        ["#a3559d", 40, 11, 5.2, 5, "Lifts"],
      ]
        .map(([c, b, s, seed, w, name]) => {
          const v = wave(30, b, s, seed);
          return `<path d="${line(v, 600, 42.4)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/><text x="1246" y="${607 - v.at(-1)}" font-size="24" font-weight="700" fill="${c}">${name}</text>`;
        })
        .join("")}</svg></body>`,
  },
  {
    picture: "weather.jpg",
    agent: "Wren",
    job: "Weather app",
    message: "Sun, rain and night. The sky is the whole screen now.",
    size: [1300, 900],
    html: `<body style="margin:0;height:900px;background:#e9edf4;${font};display:flex;gap:64px;align-items:center;justify-content:center">
      ${phone(`<div style="font-size:24px;font-weight:600">Lisbon</div><div style="font-size:128px;font-weight:200;letter-spacing:-8px;margin-top:6px">27°</div><div style="font-size:22px">Sunny until eight</div><div style="position:absolute;width:290px;height:290px;border-radius:50%;background:#ffd34d;box-shadow:0 0 90px 30px #ffd34d;right:-70px;bottom:-40px"></div>`, "linear-gradient(#58b4ff,#bfe6ff 70%,#ffe9b0)")}
      ${phone(`<div style="color:#fff"><div style="font-size:24px;font-weight:600">Bergen</div><div style="font-size:128px;font-weight:200;letter-spacing:-8px;margin-top:6px">9°</div><div style="font-size:22px">Rain, a lot of it</div></div>${Array.from({ length: 70 }, (_, i) => `<i style="position:absolute;width:2px;height:${18 + (i % 5) * 7}px;background:#ffffff80;left:${(i * 47) % 300}px;top:${290 + ((i * 83) % 320)}px;transform:rotate(12deg)"></i>`).join("")}`, "linear-gradient(#33485e,#6d8aa3)")}
      ${phone(`<div style="color:#fff"><div style="font-size:24px;font-weight:600">Nairobi</div><div style="font-size:128px;font-weight:200;letter-spacing:-8px;margin-top:6px">16°</div><div style="font-size:22px">Clear all night</div></div>${Array.from({ length: 60 }, (_, i) => `<i style="position:absolute;width:${1 + (i % 3)}px;height:${1 + (i % 3)}px;border-radius:9px;background:#fff;left:${(i * 61) % 300}px;top:${270 + ((i * 97) % 340)}px"></i>`).join("")}<div style="position:absolute;width:110px;height:110px;border-radius:50%;box-shadow:inset -30px -8px 0 #f6efd8;right:44px;bottom:84px"></div>`, "linear-gradient(#0a1030,#2b2b66)")}</body>`,
  },
  {
    picture: "poster.jpg",
    agent: "Mabel",
    job: "Festival poster",
    message: "Third try. The big circles are the drum, seen from above.",
    size: [900, 1200],
    html: `<body style="margin:0;height:1200px;background:#ff5a36;overflow:hidden;position:relative;${font};color:#1b1038">
      ${[620, 490, 360, 230, 100].map((r, i) => `<div style="position:absolute;width:${r * 2}px;height:${r * 2}px;border-radius:50%;left:${560 - r}px;top:${430 - r}px;background:${["#ffc531", "#ff5a36", "#f8e9d2", "#1b1038", "#ffc531"][i]}"></div>`).join("")}
      <div style="position:absolute;left:46px;bottom:44px;font-weight:900;font-size:176px;line-height:.82;letter-spacing:-9px">Loud<br/>Garden</div>
      <div style="position:absolute;left:46px;top:44px;font-size:28px;font-weight:700;line-height:1.3">Drums until dark<br/>12 to 14 June</div></body>`,
  },
  {
    picture: "still-life.jpg",
    agent: "Pico",
    job: "3D scene",
    message:
      "First light on the scene. Glass and stone work, the table is next.",
    size: [1400, 933],
    still: true,
  },
  {
    picture: "route.jpg",
    agent: "Atlas",
    job: "Bike map",
    message:
      "The new route avoids both big roads and is only 4 minutes longer.",
    size: [1400, 900],
    html: `<body style="margin:0;background:#eef1e6;${font}"><svg viewBox="0 0 1400 900" width="1400">
      <path d="M-20 640C240 560 320 760 560 690S900 480 1420 560V920H-20z" fill="#a9d3ea"/><path d="M120 90h330l60 190-150 150-260-60z" fill="#c5dfae"/><path d="M960 80h300l70 240-240 60z" fill="#c5dfae"/>
      ${Array.from({ length: 13 }, (_, i) => `<path d="M${i * 118 - 40} -20L${i * 118 + 70} 640" stroke="#fff" stroke-width="13"/>`).join("")}${Array.from({ length: 6 }, (_, i) => `<path d="M-20 ${70 + i * 104}L1420 ${20 + i * 104}" stroke="#fff" stroke-width="13"/>`).join("")}
      <path d="M-20 330L1420 250M700 -20L790 900" stroke="#f3c75d" stroke-width="26"/>
      <path d="M150 560C230 470 300 480 380 455S520 300 640 420 830 540 900 420 1010 190 1200 150" fill="none" stroke="#fff" stroke-width="26" stroke-linecap="round"/><path d="M150 560C230 470 300 480 380 455S520 300 640 420 830 540 900 420 1010 190 1200 150" fill="none" stroke="#d6246e" stroke-width="14" stroke-linecap="round"/>
      <circle cx="150" cy="560" r="21" fill="#fff" stroke="#d6246e" stroke-width="11"/><circle cx="1200" cy="150" r="21" fill="#d6246e" stroke="#fff" stroke-width="8"/>
      <g font-size="30" font-weight="700" fill="#2c3b2c"><text x="190" y="230">Fern Park</text><text x="1010" y="230">North Wood</text><text x="280" y="800" fill="#2b6c91">Slow River</text></g>
      <g transform="translate(940 640)"><rect width="390" height="150" fill="#fff"/><text x="30" y="68" font-size="46" font-weight="800">23 minutes</text><text x="30" y="112" font-size="26" fill="#566">7.4 km, almost flat</text></g></svg></body>`,
  },
  {
    picture: "player.jpg",
    agent: "Wren",
    job: "Music player",
    message:
      "Player with the new cover. Long song names no longer push the buttons out.",
    size: [1300, 820],
    html: `<body style="margin:0;height:820px;background:#1d1230;${font};color:#fff;display:flex;align-items:center;gap:76px;padding:0 90px;box-sizing:border-box">
      <div style="width:500px;height:500px;flex:none;position:relative;overflow:hidden;background:#ff8a5c">${[
        ["#ffd6a0", 250, 90, 300],
        ["#d94f70", -90, 270, 420],
        ["#5b2a86", 170, 330, 440],
      ]
        .map(
          ([c, x, y, s]) =>
            `<i style="position:absolute;left:${x}px;top:${y}px;width:${s}px;height:${s}px;border-radius:50%;background:${c}"></i>`,
        )
        .join("")}</div>
      <div style="flex:1"><div style="font-size:62px;font-weight:800;line-height:1.02;letter-spacing:-2px">Everyone left the lights on again</div><div style="font-size:28px;margin:18px 0 60px;color:#c9b8e6">The Paper Moons</div>
      <div style="height:8px;background:#ffffff2e"><div style="width:38%;height:8px;background:#ff8a5c"></div></div><div style="display:flex;justify-content:space-between;font-size:20px;margin-top:12px;color:#c9b8e6"><span>1:27</span><span>3:48</span></div>
      <svg viewBox="0 0 400 90" width="400" style="margin-top:34px" fill="#fff"><path d="M80 22v46L42 45zM36 22h7v46h-7z"/><circle cx="200" cy="45" r="44" fill="#ff8a5c"/><path d="M186 26h9v38h-9zM205 26h9v38h-9z" fill="#1d1230"/><path d="M320 22v46l38-23zM357 22h7v46h-7z"/></svg></div></body>`,
  },
  {
    picture: "form.jpg",
    agent: "Juniper",
    job: "Checkout",
    message:
      "Before on the left, after on the right: eleven fields became four.",
    size: [1400, 900],
    html: `<body style="margin:0;height:900px;background:#cfd8e6;${font};display:flex;gap:60px;align-items:center;justify-content:center;color:#1a2233">
      <div style="width:520px;background:#fff;padding:34px 40px;box-sizing:border-box;opacity:.86"><b style="font-size:26px">Checkout</b>${["Title", "First name", "Middle name", "Last name", "Company", "Street", "House number", "City", "Region", "Phone", "Fax"].map((n) => `<div style="display:flex;align-items:center;margin-top:15px;font-size:17px"><span style="width:150px;color:#667">${n}</span><i style="flex:1;height:36px;border:1px solid #b8c0cc"></i></div>`).join("")}</div>
      <div style="width:520px;background:#fff;padding:48px;box-sizing:border-box;box-shadow:0 30px 60px -20px #1a223366"><b style="font-size:40px">Nearly yours</b>${["Email", "Name", "Address", "Card"].map((n, i) => `<div style="margin-top:28px;font-size:19px;font-weight:600">${n}<div style="height:58px;margin-top:8px;background:#eef2f8;padding:17px 18px;box-sizing:border-box;font-weight:500;color:#445">${["mira@example.com", "Mira Holm", "4 Canal Street, Aarhus", "•••• •••• •••• 4242"][i]}</div></div>`).join("")}<div style="margin-top:34px;background:#1f5fe0;color:#fff;font-size:24px;font-weight:700;padding:21px;text-align:center">Pay €48</div></div></body>`,
  },
  {
    picture: "sleep.jpg",
    agent: "Otis",
    job: "Sleep study",
    message: "A year of sleep, one square per night. August was warm.",
    size: [1500, 760],
    html: `<body style="margin:0;background:#10182b;${font};color:#fff;padding:60px 64px"><h1 style="font-size:46px;margin:0 0 40px">A year of nights</h1><svg viewBox="0 0 1372 460" width="1372">${Array.from(
      { length: 364 },
      (_, i) => {
        const week = Math.floor(i / 7);
        const warm = Math.exp(-(((week - 32) / 4) ** 2));
        const v = Math.max(
          0,
          Math.min(
            1,
            0.62 + 0.28 * Math.sin(i * 2.1) * Math.cos(i * 0.37) - warm * 0.55,
          ),
        );
        const c = ["#243257", "#2f5d8c", "#3f93b5", "#79c9c0", "#d5f0c4"][
          Math.min(4, Math.floor(v * 5))
        ];
        return `<rect x="${week * 26.3}" y="${(i % 7) * 52}" width="22" height="46" fill="${c}"/>`;
      },
    ).join(
      "",
    )}${["January", "April", "July", "October"].map((m, i) => `<text x="${i * 342}" y="410" font-size="24" fill="#a9b5d3">${m}</text>`).join("")}</svg></body>`,
  },
  {
    picture: "icons.jpg",
    agent: "Mabel",
    job: "Icon set",
    message: "Twelve icons, all from circles and straight lines.",
    size: [1200, 900],
    html: `<body style="margin:0;background:#f7d6e0"><svg viewBox="0 0 1200 900" width="1200" fill="none" stroke="#2b1a4a" stroke-width="15" stroke-linecap="round" stroke-linejoin="round">${[
      '<circle r="38"/><path d="M0-74v-6M0 74v6M-74 0h-6M74 0h6M52-52l5-5M-52 52l-5 5M52 52l5 5M-52-52l-5-5"/>',
      '<path d="M-70 60V-12L0-70l70 58v72zM-18 60V18h36v42"/>',
      '<path d="M0 66C-118-8-62-84 0-34 62-84 118-8 0 66z"/>',
      '<circle cx="-10" cy="-10" r="50"/><path d="M28 28l42 42"/>',
      '<path d="M-52 42V-8a52 52 0 01104 0v50zM-16 66h32M-72 42H72"/>',
      '<path d="M-74-46h148v96H-74zM-70-42L0 14l70-56"/>',
      '<path d="M-76-38h36l14-24h52l14 24h36V56H-76z"/><circle cy="6" r="28"/>',
      '<path d="M-64 0h128M0-64V64"/><circle r="78"/>',
      '<path d="M-60 66V-60l120 40v86M-60 8l120 40"/>',
      '<path d="M18-78L-46 14H0l-18 64L46-14H0z"/>',
      '<path d="M-58-58h116v124L0 24l-58 42z"/>',
      '<path d="M-80 44c40 0 40-88 80-88s40 88 80 88"/><circle cy="-44" r="9"/>',
    ]
      .map(
        (d, i) =>
          `<g transform="translate(${180 + (i % 4) * 280} ${170 + Math.floor(i / 4) * 280})">${d}</g>`,
      )
      .join("")}</svg></body>`,
  },
];

const still = `<body style="margin:0"><canvas width="1400" height="933"></canvas><script type="module">
import * as T from "https://promo.local/three.module.js";
import { RoomEnvironment } from "https://promo.local/RoomEnvironment.js";
const r=new T.WebGLRenderer({canvas:document.querySelector("canvas"),antialias:true,preserveDrawingBuffer:true});
r.setPixelRatio(1);r.shadowMap.enabled=true;r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=1.25;
const s=new T.Scene();s.background=new T.Color("#d9b8a2");s.environment=new T.PMREMGenerator(r).fromScene(new RoomEnvironment(),.03).texture;s.environmentIntensity=.55;
const c=new T.PerspectiveCamera(30,1.5,.1,50);c.position.set(.2,3,10.6);c.lookAt(.2,1.55,0);
const add=(g,m,x,y,z)=>{const o=new T.Mesh(g,new T.MeshPhysicalMaterial(m));o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;s.add(o);return o};
const wall=new T.Shape();
add(new T.PlaneGeometry(40,40).rotateX(-Math.PI/2),{color:"#d9b8a2",roughness:.9},0,0,0);
add(new T.PlaneGeometry(40,20),{color:"#d3ab92",roughness:.95},0,5,-4);
add(new T.SphereGeometry(.95,96,64),{color:"#1f5f5b",roughness:.18,clearcoat:1},-1.75,.95,-.2);
add(new T.CylinderGeometry(.62,.62,2.5,128),{color:"#f3ece1",roughness:.7},.1,1.25,-1);
add(new T.TorusGeometry(.62,.24,64,160),{color:"#e2673f",roughness:.35,clearcoat:.6},.1,3.05,-1).rotation.y=.5;
add(new T.SphereGeometry(.62,96,64),{color:"#ffffff",roughness:0,transmission:1,thickness:1.1,ior:1.45},1.2,.62,1);
add(new T.ConeGeometry(.8,1.9,128),{color:"#e8b23a",roughness:.55},2.35,.95,-.5);
add(new T.SphereGeometry(.26,64,48),{color:"#d9a066",metalness:1,roughness:.16},-.35,.26,1.35);
const l=new T.DirectionalLight("#fff0da",3.4);l.position.set(-5,7,5);l.castShadow=true;l.shadow.mapSize.setScalar(4096);l.shadow.radius=6;Object.assign(l.shadow.camera,{left:-6,right:6,top:6,bottom:-6});l.shadow.normalBias=.02;s.add(l);
r.render(s,c);window.done=true;
</script></body>`;

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--mute-audio", "--use-angle=metal", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage();
await page.route("https://promo.local/**", (route) => {
  const name = route.request().url().split("/").pop();
  const path =
    name === "RoomEnvironment.js"
      ? "node_modules/three/examples/jsm/environments/RoomEnvironment.js"
      : `node_modules/three/build/${name}`;
  return route.fulfill({ path, contentType: "text/javascript" });
});
await page.route("**/three", (route) =>
  route.fulfill({
    path: "node_modules/three/build/three.module.js",
    contentType: "text/javascript",
  }),
);
for (const { picture, size, html, still: scene } of PICTURES) {
  await page.setViewportSize({ width: size[0], height: size[1] });
  const map = `<script type="importmap">{"imports":{"three":"https://promo.local/three.module.js"}}</script>`;
  await page.setContent(`<!doctype html>${scene ? map + still : html}`);
  if (scene) await page.waitForFunction("window.done");
  await page.screenshot({
    path: `demo/${picture}`,
    type: "jpeg",
    quality: 84,
  });
}
await browser.close();
writeFileSync(
  "demo/photos.json",
  `${JSON.stringify(
    PICTURES.map(({ picture, agent, job, message }) => ({
      picture,
      agent,
      job,
      message,
    })),
    null,
    2,
  )}\n`,
);
