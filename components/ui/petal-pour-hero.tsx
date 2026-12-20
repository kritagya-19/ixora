import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
} from "framer-motion";

/* A beauty hero with four looks to pour on. A woman in a plain black
   t-shirt stands in the middle of a white wall, and the name of the look
   runs behind her in very large letters. Moving across the picture pours the
   look through: the colour on her eyes and cheeks, the clothes, and the
   whole garden behind her, flowers and butterflies where the wall was. A
   moment later the pools draw back in.

   Each before and after pair is framed pixel for pixel the same, so the
   face stays put and only what is around it changes. The plain photo is an
   ordinary img. The dressed one is drawn by WebGL through a small fluid
   simulation: the pointer pushes ink and momentum into a grid, the grid
   swirls, and the ink is cut at a fixed level into a hard edge. The hard
   cut that keeps moving after the hand has stopped is what makes it read as
   poured rather than lit.

   The big word is drawn by the same pass and cut out where she stands. Each
   look has a matte framed exactly like the photos with two outlines: the
   plain one and the dressed one, which is wider (flowers in the hair, a
   bigger blouse). Where the wall shows the word follows the plain outline,
   where the look has been poured it follows the dressed one, so the type
   stays behind her in both.

   Inside the letters three close colours of the photo drift into each
   other, and the word never stands quite still: it glows a little stronger
   in one place and fades a little in another.

   The looks change on their own, like stories: a fine line of four parts at
   the bottom fills in the colour of the look, and a tap on a part jumps
   there. A mouse over the picture holds the current look while it is being
   poured. A change floods out from her face with a soft rippled edge until
   the new look covers everything, the plain photo is swapped underneath
   while nobody can see it, and the flood drains back. Meanwhile the word
   rolls over to the new name and takes on the new colours.

   Before anybody moves, the picture pours one slow stroke of its own every
   few seconds; the first real pointer movement ends that. Without WebGL2
   the line still swaps the photos, the dressed look is shown and the word is
   a plain element in the colour of the look.

   On arrival the picture opens out of a circle around her face, the letters
   rise one after another and the line follows. Under reduced motion
   everything is simply there, nothing pours, floods or changes by itself
   and the word stands still.

   The label and its looks are invented. */

import {
  DISPLAY_FONT as DISPLAY,
  IMAGES,
  INK,
  LOOKS,
  PAPER,
  SERIF_FONT as SERIF,
} from "./looks-data";

const src = (key: string, kind: "bare" | "bloom", w: 1200 | 2000) =>
  IMAGES[key][`${kind}${w}`];
const maskSrc = (key: string) => IMAGES[key].mask;
/* Red: her outline in the plain photo. Green: her outline in the dressed one,
   with the flowers in her hair and the wider blouse. Framed like the photos. */
const matteSrc = (key: string) => IMAGES[key].matte;
const srcSet = (key: string, kind: "bare" | "bloom") =>
  `${src(key, kind, 1200)} 1200w, ${src(key, kind, 2000)} 2000w`;

const IMAGE_RATIO = 3 / 2;
/* object-position of all photos, shared by the img and the shader so the
   layers can never drift apart. */
const POS_X = 0.5;
const POS_Y = 0.3;
/* Where the face sits in every pair, in photo coordinates. */
const FACE: [number, number] = [0.5, 0.36];

// How long each look stays before the next one comes in.
const LOOK_SECONDS = 7.5;

const EASE = [0.22, 1, 0.36, 1] as const;

/* The demo stroke, in photo coordinates: across the brow, over both eyes,
   down the cheek and out into the garden. */
const DEMO: [number, number][] = [
  [0.26, 0.2],
  [0.4, 0.12],
  [0.56, 0.2],
  [0.6, 0.36],
  [0.46, 0.44],
  [0.38, 0.6],
  [0.52, 0.78],
  [0.74, 0.62],
];
const DEMO_SECONDS = 2.2;
const DEMO_PAUSE = 4.6;

/* The simulation. Velocity lives on a coarse grid, the ink on a finer one,
   because the edge is all you look at. */
const SIM_RES = 128;
const INK_RES = 720;
const PRESSURE_STEPS = 18;
const CURL = 16;
const VELOCITY_FADE = 0.3;
/* How fast the ink evaporates, per second. With the cut at 0.26 a full
   splash is gone after a little under two seconds. */
const INK_FADE = 0.8;
const CUT = 0.26;
/* Splat sizes as a share of the frame height, squared. */
const INK_RADIUS = 0.0075;
const PUSH_RADIUS = 0.0045;
const PUSH_FORCE = 2600;

function cover(w: number, h: number) {
  let dw = w;
  let dh = w / IMAGE_RATIO;
  if (dh < h) {
    dh = h;
    dw = h * IMAGE_RATIO;
  }
  return { dx: (w - dw) * POS_X, dy: (h - dh) * POS_Y, dw, dh };
}

function catmull(points: [number, number][], t: number): [number, number] {
  const n = points.length - 1;
  const f = Math.min(n - 1e-6, Math.max(0, t * n));
  const i = Math.floor(f);
  const u = f - i;
  const p0 = points[Math.max(0, i - 1)];
  const p1 = points[i];
  const p2 = points[i + 1];
  const p3 = points[Math.min(n, i + 2)];
  const c = (a: number, b: number, c2: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c2) * u +
      (2 * a - 5 * b + 4 * c2 - d) * u * u +
      (-a + 3 * b - 3 * c2 + d) * u * u * u);
  return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])];
}

const VERT = `#version 300 es
in vec2 aPos;
uniform vec2 texel;
out vec2 vUv, vL, vR, vT, vB;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vL = vUv - vec2(texel.x, 0.0);
  vR = vUv + vec2(texel.x, 0.0);
  vT = vUv + vec2(0.0, texel.y);
  vB = vUv - vec2(0.0, texel.y);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv, vL, vR, vT, vB;
out vec4 o;
`;

const FRAG = {
  splat: `${HEAD}
uniform sampler2D target;
uniform float aspect, radius, limit;
uniform vec3 color;
uniform vec2 point;
void main() {
  vec2 p = vUv - point;
  p.x *= aspect;
  vec3 add = exp(-dot(p, p) / radius) * color;
  o = vec4(clamp(texture(target, vUv).xyz + add, -limit, limit), 1.0);
}`,
  advect: `${HEAD}
uniform sampler2D velocity, source;
uniform vec2 simTexel;
uniform float dt, fade;
void main() {
  vec2 from = vUv - dt * texture(velocity, vUv).xy * simTexel;
  o = texture(source, from) / (1.0 + fade * dt);
}`,
  divergence: `${HEAD}
uniform sampler2D velocity;
void main() {
  float L = texture(velocity, vL).x;
  float R = texture(velocity, vR).x;
  float T = texture(velocity, vT).y;
  float B = texture(velocity, vB).y;
  vec2 C = texture(velocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y;
  if (vB.y < 0.0) B = -C.y;
  o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`,
  curl: `${HEAD}
uniform sampler2D velocity;
void main() {
  float L = texture(velocity, vL).y;
  float R = texture(velocity, vR).y;
  float T = texture(velocity, vT).x;
  float B = texture(velocity, vB).x;
  o = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`,
  vorticity: `${HEAD}
uniform sampler2D velocity, curlField;
uniform float strength, dt;
void main() {
  float L = texture(curlField, vL).x;
  float R = texture(curlField, vR).x;
  float T = texture(curlField, vT).x;
  float B = texture(curlField, vB).x;
  float C = texture(curlField, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= strength * C;
  force.y *= -1.0;
  vec2 v = texture(velocity, vUv).xy + force * dt;
  o = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
}`,
  pressure: `${HEAD}
uniform sampler2D pressureField, divergenceField;
void main() {
  float L = texture(pressureField, vL).x;
  float R = texture(pressureField, vR).x;
  float T = texture(pressureField, vT).x;
  float B = texture(pressureField, vB).x;
  float div = texture(divergenceField, vUv).x;
  o = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
}`,
  gradient: `${HEAD}
uniform sampler2D pressureField, velocity;
void main() {
  float L = texture(pressureField, vL).x;
  float R = texture(pressureField, vR).x;
  float T = texture(pressureField, vT).x;
  float B = texture(pressureField, vB).x;
  vec2 v = texture(velocity, vUv).xy - vec2(R - L, T - B);
  o = vec4(v, 0.0, 1.0);
}`,
  scale: `${HEAD}
uniform sampler2D source;
uniform float value;
void main() { o = value * texture(source, vUv); }`,
  display: `${HEAD}
uniform sampler2D inkField, velocity, photoPrev, photoNext, mattePrev, matteNext, wordTex;
uniform vec2 size, center;
uniform vec4 draw, wordRect;
uniform float cut, flood, floodReach, time, aspect, useNext;
uniform vec3 colA, colB, colC;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float ink = texture(inkField, vUv).x;
  vec2 v = texture(velocity, vUv).xy;
  float poured = smoothstep(cut - 0.012, cut + 0.012, ink);
  vec2 p = vUv - center;
  p.x *= aspect;
  float a = atan(p.y, p.x);
  float ripple = (0.035 * sin(a * 5.0 + time * 1.7) + 0.02 * sin(a * 11.0 - time * 2.3)) * sin(3.14159 * flood);
  float inside = flood * floodReach - length(p) + ripple;
  float flooded = smoothstep(-0.004, 0.004, inside) * step(0.001, flood);
  float bloom = max(poured, flooded);
  /* Close to the rim the photo slides a touch along the flow. */
  float rim = smoothstep(cut - 0.06, cut, ink) * (1.0 - smoothstep(cut, cut + 0.25, ink));
  vec2 base = vec2(vUv.x, 1.0 - vUv.y) * size;
  vec2 uv = (base - vec2(v.x, -v.y) * rim * 0.012 - draw.xy) / draw.zw;
  vec2 tuv = vec2(uv.x, 1.0 - uv.y);
  vec2 m = (base - draw.xy) / draw.zw;
  vec2 muv = vec2(m.x, 1.0 - m.y);
  /* Inside a rising flood the next look already shows. */
  float nextShare = flooded * useNext;
  vec3 col = mix(texture(photoPrev, tuv).rgb, texture(photoNext, tuv).rgb, nextShare);
  /* Who stands in front of the word: red holds her plain outline, green her
     dressed one with the flowers in her hair and the wider blouse. */
  vec4 mp = texture(mattePrev, muv);
  vec4 mn = texture(matteNext, muv);
  float person = mix(mix(mp.r, mp.g, bloom), mn.g, nextShare);
  vec2 w = (base - wordRect.xy) / wordRect.zw;
  float glyph = 0.0;
  if (w.x >= 0.0 && w.x <= 1.0 && w.y >= 0.0 && w.y <= 1.0)
    glyph = texture(wordTex, vec2(w.x, 1.0 - w.y)).a;
  /* Two slow noise fields: one lets the letters glow and fade a little, the
     other drifts three close colours of the photo into each other. */
  vec2 q = base / size.y;
  float n1 = noise(q * 1.6 + vec2(time * 0.045, -time * 0.03));
  float n2 = noise(q * 2.7 - vec2(time * 0.03, time * 0.05) + 7.3);
  float glow = 0.5 + 0.5 * smoothstep(0.32, 0.85, n1 * 0.65 + n2 * 0.35);
  float hue = noise(q * 1.1 + vec2(time * 0.025, 3.1));
  vec3 wc = mix(colA, colB, smoothstep(0.2, 0.6, hue));
  wc = mix(wc, colC, smoothstep(0.55, 0.9, hue));
  float wa = glyph * glow * (1.0 - person);
  o = vec4(wc * wa + col * bloom * (1.0 - wa), wa + bloom * (1.0 - wa));
}`,
};

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number };
type Pair = { read: Target; write: Target; swap: () => void };

/* Everything WebGL lives in here. Returns null when the browser cannot run
   the simulation, and the section falls back to a plain clip. */
function createPour(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
  });
  if (!gl) return null;
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float"))
    return null;

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vert = compile(gl.VERTEX_SHADER, VERT);
  if (!vert) return null;
  const programs: Record<
    string,
    { prog: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
  > = {};
  for (const [name, src] of Object.entries(FRAG)) {
    const frag = compile(gl.FRAGMENT_SHADER, src);
    const prog = gl.createProgram();
    if (!frag || !prog) return null;
    gl.attachShader(prog, vert);
    gl.attachShader(prog, frag);
    gl.bindAttribLocation(prog, 0, "aPos");
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    const u: Record<string, WebGLUniformLocation | null> = {};
    const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(prog, i);
      if (info) u[info.name] = gl.getUniformLocation(prog, info.name);
    }
    programs[name] = { prog, u };
  }

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  const index = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  const target = (w: number, h: number, internal: number, format: number): Target | null => {
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) return null;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.HALF_FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h };
  };
  /* RGBA16F is the one format every WebGL2 device can render into, so it is
     used for everything, even where one channel would do. */
  const pair = (w: number, h: number): Pair | null => {
    const a = target(w, h, gl.RGBA16F, gl.RGBA);
    const b = target(w, h, gl.RGBA16F, gl.RGBA);
    if (!a || !b) return null;
    const p: Pair = {
      read: a,
      write: b,
      swap: () => {
        const t = p.read;
        p.read = p.write;
        p.write = t;
      },
    };
    return p;
  };

  /* Two slots for the dressed photo and its matte: the look that is showing
     and the one flooding in. promote() swaps them once the flood covers all. */
  const makeTex = () => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  };
  const photos = [makeTex(), makeTex()];
  const mattes = [makeTex(), makeTex()];
  const wordTex = makeTex();
  let prevSlot = 0;
  let photoReady = false;

  let velocity: Pair | null = null;
  let ink: Pair | null = null;
  let pressure: Pair | null = null;
  let divergence: Target | null = null;
  let curl: Target | null = null;
  let width = 1;
  let height = 1;

  const free = () => {
    for (const p of [velocity, ink, pressure])
      if (p)
        for (const t of [p.read, p.write]) {
          gl.deleteTexture(t.tex);
          gl.deleteFramebuffer(t.fbo);
        }
    for (const t of [divergence, curl])
      if (t) {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      }
  };

  const grid = (res: number) => {
    const aspect = width / height;
    return aspect > 1 ? [Math.round(res * aspect), res] : [res, Math.round(res / aspect)];
  };

  const resize = (w: number, h: number) => {
    width = Math.max(2, w);
    height = Math.max(2, h);
    canvas.width = width;
    canvas.height = height;
    free();
    const [sw, sh] = grid(SIM_RES);
    const [iw, ih] = grid(Math.min(INK_RES, Math.min(width, height)));
    velocity = pair(sw, sh);
    pressure = pair(sw, sh);
    ink = pair(iw, ih);
    divergence = target(sw, sh, gl.RGBA16F, gl.RGBA);
    curl = target(sw, sh, gl.RGBA16F, gl.RGBA);
    return !!(velocity && pressure && ink && divergence && curl);
  };

  const program = (name: string) => {
    const p = programs[name];
    gl.useProgram(p.prog);
    return p.u;
  };
  const bind = (unit: number, t: Target) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    return unit;
  };
  const blit = (t: Target | null) => {
    if (t) {
      gl.viewport(0, 0, t.w, t.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    } else {
      gl.viewport(0, 0, width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };

  /* x and y are 0 to 1 from the top left; dx and dy the move in the same units. */
  const splat = (x: number, y: number, dx: number, dy: number, amount = 1) => {
    if (!velocity || !ink) return;
    const aspect = width / height;
    let u = program("splat");
    gl.uniform2f(u.texel, 1 / velocity.read.w, 1 / velocity.read.h);
    gl.uniform1i(u.target, bind(0, velocity.read));
    gl.uniform1f(u.aspect, aspect);
    gl.uniform2f(u.point, x, 1 - y);
    gl.uniform3f(u.color, dx * PUSH_FORCE, -dy * PUSH_FORCE, 0);
    gl.uniform1f(u.radius, PUSH_RADIUS);
    gl.uniform1f(u.limit, 1000);
    blit(velocity.write);
    velocity.swap();
    u = program("splat");
    gl.uniform2f(u.texel, 1 / ink.read.w, 1 / ink.read.h);
    gl.uniform1i(u.target, bind(0, ink.read));
    gl.uniform1f(u.aspect, aspect);
    gl.uniform2f(u.point, x, 1 - y);
    gl.uniform3f(u.color, amount, 0, 0);
    gl.uniform1f(u.radius, INK_RADIUS);
    gl.uniform1f(u.limit, 1);
    blit(ink.write);
    ink.swap();
  };

  const step = (dt: number) => {
    if (!velocity || !ink || !pressure || !divergence || !curl) return;
    const sim: [number, number] = [1 / velocity.read.w, 1 / velocity.read.h];

    let u = program("curl");
    gl.uniform2f(u.texel, ...sim);
    gl.uniform1i(u.velocity, bind(0, velocity.read));
    blit(curl);

    u = program("vorticity");
    gl.uniform2f(u.texel, ...sim);
    gl.uniform1i(u.velocity, bind(0, velocity.read));
    gl.uniform1i(u.curlField, bind(1, curl));
    gl.uniform1f(u.strength, CURL);
    gl.uniform1f(u.dt, dt);
    blit(velocity.write);
    velocity.swap();

    u = program("divergence");
    gl.uniform2f(u.texel, ...sim);
    gl.uniform1i(u.velocity, bind(0, velocity.read));
    blit(divergence);

    u = program("scale");
    gl.uniform2f(u.texel, ...sim);
    gl.uniform1i(u.source, bind(0, pressure.read));
    gl.uniform1f(u.value, 0.8);
    blit(pressure.write);
    pressure.swap();

    u = program("pressure");
    gl.uniform2f(u.texel, ...sim);
    gl.uniform1i(u.divergenceField, bind(1, divergence));
    for (let i = 0; i < PRESSURE_STEPS; i++) {
      gl.uniform1i(u.pressureField, bind(0, pressure.read));
      blit(pressure.write);
      pressure.swap();
    }

    u = program("gradient");
    gl.uniform2f(u.texel, ...sim);
    gl.uniform1i(u.pressureField, bind(0, pressure.read));
    gl.uniform1i(u.velocity, bind(1, velocity.read));
    blit(velocity.write);
    velocity.swap();

    u = program("advect");
    gl.uniform2f(u.texel, ...sim);
    gl.uniform2f(u.simTexel, ...sim);
    gl.uniform1i(u.velocity, bind(0, velocity.read));
    gl.uniform1i(u.source, bind(0, velocity.read));
    gl.uniform1f(u.dt, dt);
    gl.uniform1f(u.fade, VELOCITY_FADE);
    blit(velocity.write);
    velocity.swap();

    u = program("advect");
    gl.uniform2f(u.texel, 1 / ink.read.w, 1 / ink.read.h);
    gl.uniform2f(u.simTexel, ...sim);
    gl.uniform1i(u.velocity, bind(0, velocity.read));
    gl.uniform1i(u.source, bind(1, ink.read));
    gl.uniform1f(u.dt, dt);
    gl.uniform1f(u.fade, INK_FADE);
    blit(ink.write);
    ink.swap();
  };

  const clearInk = () => {
    for (const p of [ink, velocity])
      if (p)
        for (const t of [p.read, p.write]) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
  };

  type Word = { rect: [number, number, number, number]; colors: number[][] };
  const render = (
    draw: [number, number, number, number],
    flood: number,
    useNext: number,
    time: number,
    word: Word,
  ) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!photoReady || !ink || !velocity) return;
    const u = program("display");
    const aspect = width / height;
    const cx = (draw[0] + draw[2] * FACE[0]) / width;
    const cy = 1 - (draw[1] + draw[3] * FACE[1]) / height;
    const reach = Math.hypot(Math.max(cx, 1 - cx) * aspect, Math.max(cy, 1 - cy)) * 1.15 + 0.06;
    gl.uniform2f(u.texel, 1 / width, 1 / height);
    gl.uniform1i(u.inkField, bind(0, ink.read));
    gl.uniform1i(u.velocity, bind(1, velocity.read));
    const tex = (unit: number, t: WebGLTexture | null, name: string) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(u[name], unit);
    };
    tex(2, photos[prevSlot], "photoPrev");
    tex(3, photos[1 - prevSlot], "photoNext");
    tex(4, mattes[prevSlot], "mattePrev");
    tex(5, mattes[1 - prevSlot], "matteNext");
    tex(6, wordTex, "wordTex");
    gl.uniform2f(u.size, width, height);
    gl.uniform4f(u.draw, ...draw);
    gl.uniform4f(u.wordRect, ...word.rect);
    gl.uniform3f(u.colA, word.colors[0][0], word.colors[0][1], word.colors[0][2]);
    gl.uniform3f(u.colB, word.colors[1][0], word.colors[1][1], word.colors[1][2]);
    gl.uniform3f(u.colC, word.colors[2][0], word.colors[2][1], word.colors[2][2]);
    gl.uniform1f(u.cut, CUT);
    gl.uniform1f(u.flood, flood);
    gl.uniform1f(u.floodReach, reach);
    gl.uniform1f(u.useNext, useNext);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.aspect, aspect);
    gl.uniform2f(u.center, cx, cy);
    blit(null);
  };

  const upload = (t: WebGLTexture | null, img: TexImageSource, flip: boolean) => {
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  const loadLook = (slot: "prev" | "next", photo: HTMLImageElement, matte: HTMLImageElement) => {
    const i = slot === "prev" ? prevSlot : 1 - prevSlot;
    upload(photos[i], photo, true);
    upload(mattes[i], matte, true);
    if (slot === "prev") photoReady = true;
  };
  const promote = () => {
    prevSlot = 1 - prevSlot;
  };
  const loadWord = (c: HTMLCanvasElement) => upload(wordTex, c, true);

  const destroy = () => {
    free();
    for (const p of Object.values(programs)) gl.deleteProgram(p.prog);
    for (const t of [...photos, ...mattes, wordTex]) gl.deleteTexture(t);
    gl.deleteBuffer(quad);
    gl.deleteBuffer(index);
  };

  return { resize, splat, step, render, clearInk, loadLook, promote, loadWord, destroy };
}

const hexRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const mixRgb = (a: number[][], b: number[][], t: number) =>
  a.map((c, i) => c.map((v, j) => v + (b[i][j] - v) * t));
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4);
const easeInOut = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

// The look change: the flood rises from her face, holds, and drains back.
const RISE_MS = 1150;
const HOLD_MS = 220;
const DRAIN_MS = 1300;
// The letters: each rolls for this long, one after another.
const ROLL_MS = 700;
const ROLL_STAGGER = 35;
const INTRO_DELAY = 550;

export type PetalPourHeroProps = {
  activeIndex?: number;
  onLookChange?: (index: number) => void;
};

export function PetalPourHero({ activeIndex, onLookChange }: PetalPourHeroProps = {}) {
  const reduce = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inView = useInView(sectionRef, { once: true, amount: 0.25 });
  const [active, setActive] = useState(activeIndex ?? 0);
  /* The plain photo underneath. With WebGL it changes only while the flood
     covers everything, so the swap is never seen. */
  const [bare, setBare] = useState(activeIndex ?? 0);
  const [plain, setPlain] = useState(false);
  const plainRef = useRef(false);
  const [switched, setSwitched] = useState(false);
  const switchRef = useRef<(i: number) => void>(() => {});
  const activeRef = useRef(activeIndex ?? 0);
  const shownRef = useRef(false);
  const shown = reduce || inView;
  shownRef.current = !!shown;
  const onLookChangeRef = useRef(onLookChange);
  onLookChangeRef.current = onLookChange;

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    const pour = createPour(canvas);
    const fallBack = () => {
      plainRef.current = true;
      setPlain(true);
    };
    if (!pour) {
      fallBack();
      return;
    }

    let w = 1;
    let h = 1;
    let dpr = 1;
    let draw: [number, number, number, number] = [0, 0, 1, 1];
    let raf = 0;
    let last = 0;
    let lastRender = 0;
    let lastSplat = -1e9;
    let pointerSeen = false;
    let visible = true;
    let prev: [number, number] | null = null;
    let demoStart = -1;
    let nextDemo = 0;
    let started = false;
    let alive = true;
    let wide = false;

    /* Photos and mattes, loaded once per size and kept. */
    const cache = new Map<string, HTMLImageElement>();
    const image = (url: string) => {
      let img = cache.get(url);
      if (!img) {
        img = new Image();
        // WebGL may only read pixels it was allowed to, so the photos and
        // mattes for the shader are asked for with CORS.
        img.crossOrigin = "anonymous";
        img.decoding = "async";
        img.src = url;
        cache.set(url, img);
      }
      return img;
    };
    const whenLoaded = (
      i: number,
      done: (photo: HTMLImageElement, matte: HTMLImageElement) => void,
    ) => {
      const photo = image(src(LOOKS[i].key, "bloom", wide ? 2000 : 1200));
      const matte = image(matteSrc(LOOKS[i].key));
      const ready = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;
      const check = () => {
        if (!alive) return;
        if (ready(photo) && ready(matte)) done(photo, matte);
      };
      for (const img of [photo, matte])
        if (!ready(img)) img.addEventListener("load", check, { once: true });
      check();
    };

    /* The word: drawn into a strip of canvas that is as wide as the stage
       and one line high, then handed to the shader as a texture. */
    const strip = document.createElement("canvas");
    const ctx = strip.getContext("2d");
    let fontPx = 100;
    let bandTop = 0;
    let bandH = 1;
    let wordDirty = true;
    let fontReady = false;
    type Roll = { from: string | null; to: string; t0: number };
    let roll: Roll = { from: null, to: LOOKS[0].name.toUpperCase(), t0: Infinity };
    let introStarted = false;
    let palFrom = LOOKS[0].palette.map(hexRgb);
    let palTo = palFrom;
    let palT0 = 0;

    const layoutWord = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      fontPx = vw < 768 ? vw * 0.24 : Math.min(vw * 0.19, vh * 0.34);
      bandH = fontPx * 0.92;
      bandTop = h * 0.57 - bandH / 2;
      strip.width = Math.max(1, Math.round(w * dpr));
      strip.height = Math.max(1, Math.round(bandH * dpr));
      wordDirty = true;
    };
    const rollEnd = (r: Roll) => {
      const out = r.from ? ROLL_MS + (r.from.length - 1) * ROLL_STAGGER : 0;
      return { out, end: out + ROLL_MS + (r.to.length - 1) * ROLL_STAGGER };
    };
    /* Draws the letters for this moment; returns true while they still move. */
    const drawWord = (now: number) => {
      if (!ctx || !fontReady) return false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, bandH);
      ctx.font = `400 ${fontPx}px ${SERIF}`;
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#fff";
      const cap = ctx.measureText("H").actualBoundingBoxAscent;
      const baseY = bandH / 2 + cap / 2;
      const travel = bandH * 1.08;
      const set = (text: string, offset: (i: number) => number) => {
        const track = -0.03 * fontPx;
        const widths = [...text].map((ch) => ctx.measureText(ch).width);
        const total = widths.reduce((s, x) => s + x, 0) + track * (text.length - 1);
        let x = (w - total) / 2;
        [...text].forEach((ch, i) => {
          ctx.fillText(ch, x, baseY + offset(i));
          x += widths[i] + track;
        });
      };
      if (reduce) {
        set(roll.to, () => 0);
        return false;
      }
      const t = now - roll.t0;
      const { out, end } = rollEnd(roll);
      if (roll.from && t < out) {
        set(roll.from, (i) => -travel * easeOut((t - i * ROLL_STAGGER) / ROLL_MS));
      } else {
        set(roll.to, (i) => travel * (1 - easeOut((t - out - i * ROLL_STAGGER) / ROLL_MS)));
      }
      return t < end;
    };

    const resize = () => {
      /* Layout size, not the bounding box: the entrance clips and the canvas
         has to match the img underneath. */
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = Math.max(1, box.clientWidth);
      h = Math.max(1, box.clientHeight);
      const c = cover(w, h);
      draw = [c.dx * dpr, c.dy * dpr, c.dw * dpr, c.dh * dpr];
      if (!pour.resize(Math.round(w * dpr), Math.round(h * dpr))) {
        fallBack();
        return;
      }
      layoutWord();
      const nextWide = c.dw * dpr > 1250;
      if (nextWide !== wide || cache.size === 0) {
        wide = nextWide;
        const i = activeRef.current;
        whenLoaded(i, (photo, matte) => {
          if (activeRef.current !== i || trans) return;
          pour.loadLook("prev", photo, matte);
          kick();
        });
      }
      kick();
    };

    /* x and y in CSS pixels inside the card. */
    const pourAt = (x: number, y: number) => {
      const nx = x / w;
      const ny = y / h;
      if (prev) {
        const dx = nx - prev[0];
        const dy = ny - prev[1];
        /* Long jumps are split up, so a fast flick leaves a body, not beads. */
        const n = Math.min(12, Math.max(1, Math.ceil(Math.hypot(dx * (w / h), dy) / 0.03)));
        for (let i = 1; i <= n; i++)
          pour.splat(prev[0] + (dx * i) / n, prev[1] + (dy * i) / n, dx / n, dy / n);
      } else {
        pour.splat(nx, ny, 0, 0);
      }
      prev = [nx, ny];
      lastSplat = performance.now();
    };

    let flood = 0;
    let useNext = 0;
    let trans: { phase: "rise" | "hold" | "drain"; t0: number; from: number } | null = null;

    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 1 / 60;
      last = now;
      let busy = false;

      if (!introStarted && shownRef.current) {
        introStarted = true;
        roll = { from: null, to: roll.to, t0: reduce ? 0 : now + INTRO_DELAY };
        wordDirty = true;
      }

      if (trans) {
        const el = now - trans.t0;
        if (trans.phase === "rise") {
          const span = RISE_MS * (1 - trans.from);
          const t = span > 0 ? el / span : 1;
          flood = trans.from + (1 - trans.from) * easeInOut(t);
          if (t >= 1) {
            /* Everything is covered: change the plain photo underneath, drop
               the old pools and make the new look the current one. */
            setBare(activeRef.current);
            pour.clearInk();
            pour.promote();
            useNext = 0;
            flood = 1;
            trans = { phase: "hold", t0: now, from: 1 };
          }
        } else if (trans.phase === "hold") {
          if (el >= HOLD_MS) trans = { phase: "drain", t0: now, from: 1 };
        } else {
          const t = el / DRAIN_MS;
          flood = 1 - easeInOut(t);
          if (t >= 1) {
            flood = 0;
            trans = null;
            nextDemo = now + DEMO_PAUSE * 1000;
          }
        }
        busy = true;
      }

      if (!reduce && !pointerSeen && started && visible && !trans) {
        /* The automatic stroke, until somebody takes over. */
        if (demoStart < 0 && now >= nextDemo) {
          demoStart = now;
          prev = null;
        }
        if (demoStart >= 0) {
          const t = Math.min(1, (now - demoStart) / 1000 / DEMO_SECONDS);
          const [u, v] = catmull(DEMO, t);
          pourAt(draw[0] / dpr + u * (draw[2] / dpr), draw[1] / dpr + v * (draw[3] / dpr));
          if (t >= 1) {
            demoStart = -1;
            prev = null;
            nextDemo = now + DEMO_PAUSE * 1000;
          }
        }
        busy = true;
      }

      if (now - lastSplat < 4500) {
        pour.step(dt);
        busy = true;
      }

      const rolling = !reduce && introStarted && now - roll.t0 < rollEnd(roll).end + 50;
      if (wordDirty || rolling) {
        drawWord(now);
        pour.loadWord(strip);
        wordDirty = false;
      }
      const k = reduce ? 1 : easeInOut((now - palT0) / 500);
      const colors = mixRgb(palFrom, palTo, k);

      /* The glow drifts all the time, but slowly: when nothing else moves, a
         frame every 50 ms is plenty. */
      if (busy || rolling || wordDirty || now - lastRender > 48 || reduce) {
        pour.render(draw, flood, useNext, reduce ? 6 : now / 1000, {
          rect: [0, bandTop * dpr, w * dpr, bandH * dpr],
          colors,
        });
        lastRender = now;
      }
      if (visible && !(reduce && !busy)) raf = requestAnimationFrame(frame);
    };

    const kick = () => {
      if (!raf && visible) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };

    switchRef.current = (i: number) => {
      const now = performance.now();
      const current = mixRgb(palFrom, palTo, easeInOut((now - palT0) / 500));
      const shownWord = roll.to;
      roll = { from: reduce ? null : shownWord, to: LOOKS[i].name.toUpperCase(), t0: now };
      palFrom = current;
      palTo = LOOKS[i].palette.map(hexRgb);
      /* The new colours arrive as the new letters start to rise. */
      palT0 = reduce ? 0 : now + rollEnd(roll).out - 150;
      wordDirty = true;
      prev = null;
      demoStart = -1;
      whenLoaded(i, (photo, matte) => {
        if (activeRef.current !== i) return;
        if (reduce) {
          pour.clearInk();
          pour.loadLook("prev", photo, matte);
          setBare(i);
          kick();
          return;
        }
        pour.loadLook("next", photo, matte);
        useNext = 1;
        trans = { phase: "rise", t0: performance.now(), from: flood };
        kick();
      });
      kick();
    };

    const local = (e: PointerEvent): [number, number] => {
      const r = box.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h];
    };
    const onMove = (e: PointerEvent) => {
      if (!pointerSeen) {
        pointerSeen = true;
        demoStart = -1;
        prev = null;
      }
      const [x, y] = local(e);
      pourAt(x, y);
      kick();
    };
    const onLeave = () => {
      prev = null;
    };

    const ro = new ResizeObserver(resize);
    ro.observe(box);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) kick();
    });
    io.observe(box);
    box.addEventListener("pointermove", onMove);
    box.addEventListener("pointerdown", onMove);
    box.addEventListener("pointerleave", onLeave);
    box.addEventListener("pointercancel", onLeave);

    document.fonts
      .load(`400 100px ${SERIF}`)
      .catch(() => undefined)
      .then(() => {
        fontReady = true;
        wordDirty = true;
        kick();
      });

    /* The first demo waits for the entrance to finish. */
    const startTimer = window.setTimeout(() => {
      started = true;
      nextDemo = performance.now();
      kick();
    }, 1500);
    /* The other looks load quietly once the first one is up. */
    const preload = window.setTimeout(() => {
      LOOKS.forEach((_, i) => whenLoaded(i, () => undefined));
    }, 2500);

    resize();
    return () => {
      alive = false;
      window.clearTimeout(startTimer);
      window.clearTimeout(preload);
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      box.removeEventListener("pointermove", onMove);
      box.removeEventListener("pointerdown", onMove);
      box.removeEventListener("pointerleave", onLeave);
      box.removeEventListener("pointercancel", onLeave);
      pour.destroy();
    };
  }, [reduce]);

  const progress = useMotionValue(0);
  const [holding, setHolding] = useState(false);
  const onScreen = useInView(sectionRef, { amount: 0.3 });

  const applyLook = (i: number, notify: boolean) => {
    progress.set(0);
    if (i === activeRef.current) return;
    activeRef.current = i;
    setActive(i);
    setSwitched(true);
    if (plainRef.current) setBare(i);
    else switchRef.current(i);
    if (notify) onLookChangeRef.current?.(i);
  };

  const choose = (i: number) => applyLook(i, true);
  const chooseRef = useRef(choose);
  chooseRef.current = choose;

  /* Mirror external look updates (e.g., from scrolling or clicking in the
     editorial lookbook) back into the hero's WebGL pour stage. */
  useEffect(() => {
    if (typeof activeIndex !== "number") return;
    const clamped = ((activeIndex % LOOKS.length) + LOOKS.length) % LOOKS.length;
    if (clamped !== activeRef.current) {
      applyLook(clamped, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  // The story timer: fills the line of the current look, then moves on.
  // It holds while the section is off screen or a mouse is pouring.
  useEffect(() => {
    if (reduce || !inView || !onScreen || holding) return;
    const left = Math.max(0.05, (1 - progress.get()) * LOOK_SECONDS);
    const run = animate(progress, 1, {
      duration: left,
      ease: "linear",
      onComplete: () => chooseRef.current((activeRef.current + 1) % LOOKS.length),
    });
    return () => run.stop();
  }, [active, reduce, inView, onScreen, holding, progress]);

  const look = LOOKS[active];
  const objectPosition = `${POS_X * 100}% ${POS_Y * 100}%`;
  const mask = `url(${maskSrc(look.key)})`;
  const letters = look.name.toUpperCase().split("");

  return (
    <section
      ref={sectionRef}
      className="petal-pour relative w-full overflow-hidden"
      style={{ background: PAPER, color: INK, fontFamily: DISPLAY }}
    >
      <style>{`
        @font-face { font-family: "Hanken Grotesk"; font-style: normal; font-weight: 100 900; font-display: swap; src: url(https://cdn.21st.dev/assets/mirror/e9/e9201eddf1d41d0b62253295d869ce3cf65768f7102b797f02c7f8c876b4a9d5.woff2) format("woff2-variations"); }
        @font-face { font-family: "Instrument Serif"; font-style: normal; font-weight: 400; font-display: swap; src: url(https://cdn.21st.dev/assets/mirror/5e/5eb09b5ac0e28b67c2f041c8ba6d244604ca0c0980d65912ab2d47fed84ddc31.woff2) format("woff2"); }
        .petal-pour .pp-stage { height: 100vh; height: 100svh; height: 100dvh; min-height: 560px; touch-action: pan-y; }
        .petal-pour .pp-word { font-size: min(19vw, 34svh); }
        @media (max-width: 767px) { .petal-pour .pp-stage { height: 100vh; height: 100dvh; min-height: 520px; } .petal-pour .pp-word { font-size: 20vw; } }
        /* The glow: a pale base plus three soft clouds that drift through the
           letters, so the word is stronger in one place and fainter in
           another and never quite still. */
        .petal-pour .pp-word {
          -webkit-mask-image: linear-gradient(rgba(0,0,0,.5), rgba(0,0,0,.5)), radial-gradient(closest-side, #000, transparent), radial-gradient(closest-side, #000, transparent), radial-gradient(closest-side, rgba(0,0,0,.8), transparent);
          mask-image: linear-gradient(rgba(0,0,0,.5), rgba(0,0,0,.5)), radial-gradient(closest-side, #000, transparent), radial-gradient(closest-side, #000, transparent), radial-gradient(closest-side, rgba(0,0,0,.8), transparent);
          -webkit-mask-size: 100% 100%, 46% 190%, 38% 170%, 22% 120%;
          mask-size: 100% 100%, 46% 190%, 38% 170%, 22% 120%;
          -webkit-mask-repeat: no-repeat;
          mask-repeat: no-repeat;
          -webkit-mask-position: 0 0, 0% 40%, 70% 60%, 40% 20%;
          mask-position: 0 0, 0% 40%, 70% 60%, 40% 20%;
          animation: pp-glow 13s ease-in-out infinite alternate;
        }
        @keyframes pp-glow {
          0% { -webkit-mask-position: 0 0, 0% 40%, 70% 60%, 40% 20%; mask-position: 0 0, 0% 40%, 70% 60%, 40% 20%; }
          35% { -webkit-mask-position: 0 0, 45% 70%, 100% 30%, 5% 80%; mask-position: 0 0, 45% 70%, 100% 30%, 5% 80%; }
          70% { -webkit-mask-position: 0 0, 90% 30%, 25% 75%, 75% 40%; mask-position: 0 0, 90% 30%, 25% 75%, 75% 40%; }
          100% { -webkit-mask-position: 0 0, 100% 60%, 0% 40%, 100% 90%; mask-position: 0 0, 100% 60%, 0% 40%, 100% 90%; }
        }
        .petal-pour .pp-seg { cursor: pointer; }
        .petal-pour .pp-seg .pp-track { transition: background-color 0.3s; }
        .petal-pour .pp-seg:hover .pp-track { background-color: rgba(255,255,255,0.6); }
        @media (prefers-reduced-motion: reduce) {
          .petal-pour .pp-word { animation: none; }
        }
      `}</style>

      <h1 className="sr-only">Ixora summer colour: {look.name}, one of four looks to try on</h1>

      <motion.div
        ref={boxRef}
        className="pp-stage relative w-full"
        onPointerEnter={(e) => e.pointerType === "mouse" && setHolding(true)}
        onPointerLeave={() => setHolding(false)}
        initial={reduce ? false : { clipPath: "circle(14% at 50% 36%)" }}
        animate={shown ? { clipPath: "circle(120% at 50% 36%)" } : undefined}
        transition={{ duration: 1.4, ease: EASE, delay: 0.1 }}
      >
        {LOOKS.map((l, i) => (
          <img
            key={l.key}
            src={src(l.key, "bare", 2000)}
            srcSet={srcSet(l.key, "bare")}
            sizes="100vw"
            alt={i === bare ? "Portrait of a woman with a long dark braid in a black t-shirt" : ""}
            aria-hidden={i === bare ? undefined : true}
            className="absolute inset-0 h-full w-full select-none object-cover"
            style={{
              objectPosition,
              opacity: i === bare ? 1 : 0,
              transition: plain && !reduce ? "opacity 0.6s ease" : "none",
            }}
            draggable={false}
            loading={i === 0 ? "eager" : "lazy"}
          />
        ))}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        {plain && (
          <img
            src={src(look.key, "bloom", 2000)}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition }}
          />
        )}

        {/* Without WebGL the name is an element over the photo, cut out where
            she stands with a mask framed exactly like the photos. With WebGL
            the shader draws it. */}
        {plain && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              maskImage: mask,
              WebkitMaskImage: mask,
              maskSize: "cover",
              WebkitMaskSize: "cover",
              maskPosition: objectPosition,
              WebkitMaskPosition: objectPosition,
              maskRepeat: "no-repeat",
              WebkitMaskRepeat: "no-repeat",
            }}
          >
            <div className="absolute inset-x-0 top-[57%] flex -translate-y-1/2 justify-center">
              <AnimatePresence mode="wait" initial={false}>
                <span
                  key={look.key}
                  className="pp-word flex whitespace-nowrap leading-[0.86] tracking-[-0.03em]"
                  style={{ fontFamily: SERIF, color: look.word }}
                >
                  {letters.map((ch, i) => (
                    <span key={i} className="block overflow-hidden pb-[0.04em]">
                      <motion.span
                        className="block"
                        initial={reduce ? false : { y: "108%" }}
                        animate={shown ? { y: "0%" } : undefined}
                        exit={reduce ? undefined : { y: "-108%" }}
                        transition={{
                          duration: 0.7,
                          ease: EASE,
                          delay: (switched ? 0 : 0.55) + i * 0.035,
                        }}
                      >
                        {ch}
                      </motion.span>
                    </span>
                  ))}
                </span>
              </AnimatePresence>
            </div>
          </div>
        )}

        <motion.div
          className="absolute inset-x-0 bottom-5 flex justify-center px-5 md:bottom-8"
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={shown ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.8, ease: EASE, delay: 1.05 }}
        >
          <div className="flex w-[min(380px,72vw)] gap-1.5" role="group" aria-label="Choose a look">
            {LOOKS.map((l, i) => (
              <button
                key={l.key}
                type="button"
                onClick={() => choose(i)}
                aria-pressed={i === active}
                aria-label={l.name}
                title={l.name}
                className="pp-seg flex h-6 flex-1 items-center outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span
                  className="pp-track relative block h-[2px] w-full overflow-hidden"
                  style={{ background: "rgba(255,255,255,0.38)" }}
                >
                  <motion.span
                    className="absolute inset-0 block origin-left"
                    style={{
                      background: look.swatch,
                      scaleX: i === active ? (reduce ? 1 : progress) : i < active ? 1 : 0,
                    }}
                  />
                </span>
              </button>
            ))}
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}

export default PetalPourHero;
