const TILE = 32;
const ACROSS = 8;
const DOWN = 4;
/** Numbers for each thing drawn: x, y, size, picture, how strong. */
const EACH = 5;

const PLACE = `
attribute vec3 place;
attribute vec2 look;
uniform vec3 screen;
varying vec2 tile;
varying float strong;
void main() {
  gl_Position = vec4(place.xy / screen.xy * vec2(2, -2) + vec2(-1, 1), 0, 1);
  gl_PointSize = place.z * screen.z;
  tile = vec2(mod(look.x, ${ACROSS}.0), floor(look.x / ${ACROSS}.0));
  strong = look.y;
}`;
const PAINT = `
precision mediump float;
uniform sampler2D pictures;
varying vec2 tile;
varying float strong;
void main() {
  gl_FragColor = texture2D(
    pictures, (tile + gl_PointCoord) / vec2(${ACROSS}, ${DOWN})) * strong;
}`;

/**
 * Draws any number of small pictures at once, on the graphics chip. One by one
 * they would keep the processor busy all day.
 */
export function makeSnow(
  canvas: HTMLCanvasElement,
  pictures: HTMLCanvasElement[],
) {
  const gl = canvas.getContext("webgl", { antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, text] of [
    [gl.VERTEX_SHADER, PLACE],
    [gl.FRAGMENT_SHADER, PAINT],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);

  const sheet = document.createElement("canvas");
  sheet.width = TILE * ACROSS;
  sheet.height = TILE * DOWN;
  const pen = sheet.getContext("2d")!;
  pen.imageSmoothingQuality = "high";
  for (const [index, picture] of pictures.entries())
    pen.drawImage(
      picture,
      (index % ACROSS) * TILE,
      Math.floor(index / ACROSS) * TILE,
      TILE,
      TILE,
    );
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  for (const [name, size, from] of [
    ["place", 3, 0],
    ["look", 2, 3],
  ] as const) {
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, EACH * 4, from * 4);
  }
  const screen = gl.getUniformLocation(program, "screen");
  let all = new Float32Array(EACH * 1024);
  let count = 0;

  return {
    resize(sharp: number) {
      canvas.width = innerWidth * sharp;
      canvas.height = innerHeight * sharp;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform3f(screen, innerWidth, innerHeight, sharp);
    },
    add(x: number, y: number, size: number, picture: number, strong: number) {
      if ((count + 1) * EACH > all.length) {
        const more = new Float32Array(all.length * 2);
        more.set(all);
        all = more;
      }
      const at = count++ * EACH;
      all[at] = x;
      all[at + 1] = y;
      all[at + 2] = size;
      all[at + 3] = picture;
      all[at + 4] = strong;
    },
    draw() {
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (count) {
        const used = all.subarray(0, count * EACH);
        gl.bufferData(gl.ARRAY_BUFFER, used, gl.STREAM_DRAW);
        gl.drawArrays(gl.POINTS, 0, count);
      }
      count = 0;
    },
  };
}
