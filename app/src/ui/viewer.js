// Листалка (ЛОГИКА §19): объёмный просмотр книги из текущих разворотов, повторяющий её формат, и запись видео MP4.
// Сцена — WebGL 2 из прототипа kniga_anim; геометрия, список листов и расчёты — core/flipbook.js.
// Листалка берёт снимок книги при открытии, ничего не пишет в неё и ничего не отслеживает.

import {
  bookGeometry, leafPlan, pageRect, boardRect, textureHeight, positionLabel, normalizeSettings,
  videoSeconds, videoFrames, positionAt, videoInfo, videoName,
} from '../core/flipbook.js';
import { coverZones } from '../core/profile.js';
import { rawNameOf } from '../core/printplan.js';
import { buildMp4Parts } from '../core/mp4.js';
import { drawSpread } from './render.js';
import * as screen from '../core/screen.js';
import { esc, ic, tip, plural } from './html.js';

const TP = window.TIPS;
const STORE_KEY = 'fotokniga.viewer.v1';
const COVER = -1;
const NARROW = 1040;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const ru1 = (x) => x.toFixed(1).replace('.', ',');

/* ---------- сцена WebGL (перенос из прототипа; единицы — высота страницы = 1) ---------- */
const NSEG = 48;
const TILT = 0.42;
const BEND = 0.46;      // загиб страницы у сгиба, рад: у корешка страница уходит вниз, к центру книги
const BEND_K = 7;       // чем больше, тем уже полоса загиба (в долях ширины страницы)
const YAW = 0.5;        // поворот закрытой книги, рад: так виден корешок
const bendAt = (s) => BEND * Math.exp(-BEND_K * s);
const FOV = (28 * Math.PI) / 180;
const LX = -0.3;
const LZ = 0.95;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const shadeOf = (nx, nz) => 0.5 + 0.5 * clamp((nx * LX + nz * LZ) / 0.95, -1, 1);
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const persp = (fv, as, n, f) => { const t = 1 / Math.tan(fv / 2); return new Float32Array([t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]); };
const trans = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const rotX = (a) => { const c = Math.cos(a); const s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
const rotY = (a) => { const c = Math.cos(a); const s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
const camDist = (asp, w, h) => { const t = Math.tan(FOV / 2); return Math.max(h / 2 / t, w / 2 / (t * asp)); };

function createScene(gl, g) {
  const NL = g.leaves;
  const PW = g.aspect;
  const dimsOf = (i) => (i === 0 ? g.front : i === NL - 1 ? g.back : { w: PW, h: 1 });
  const compile = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aUv'); gl.bindAttribLocation(p, 2, 'aShade'); gl.bindAttribLocation(p, 3, 'aSp');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  const pMain = compile(`#version 300 es
in vec3 aPos;in vec2 aUv;in float aShade;in float aSp;
uniform mat4 uMVP;out vec2 vUv;out float vShade;out float vSp;
void main(){vUv=aUv;vShade=aShade;vSp=aSp;gl_Position=uMVP*vec4(aPos,1.0);}`, `#version 300 es
precision highp float;in vec2 vUv;in float vShade;in float vSp;
uniform sampler2D uTex;uniform float uAlpha;uniform float uAo;out vec4 o;
void main(){vec4 c=texture(uTex,vUv);float g=1.0-0.42*uAo*exp(-vSp*11.0);o=vec4(c.rgb*vShade*g,c.a*uAlpha);}`);
  const pBg = compile(`#version 300 es
out vec2 vP;void main(){vec2 q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.0-1.0;vP=q;gl_Position=vec4(q,0.999,1.0);}`, `#version 300 es
precision highp float;in vec2 vP;uniform float uAsp;out vec4 o;
void main(){vec2 d=vP*vec2(uAsp*0.62,0.85)-vec2(0.0,0.08);float r=length(d);
vec3 c=mix(vec3(0.235,0.205,0.175),vec3(0.075,0.065,0.056),smoothstep(0.05,1.25,r));
float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);c+=(n-0.5)*0.012;o=vec4(c,1.0);}`);
  const uMVP = gl.getUniformLocation(pMain, 'uMVP');
  const uTex = gl.getUniformLocation(pMain, 'uTex');
  const uAlpha = gl.getUniformLocation(pMain, 'uAlpha');
  const uAo = gl.getUniformLocation(pMain, 'uAo');
  const uAsp = gl.getUniformLocation(pBg, 'uAsp');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  const mkTex = (src, flip = true) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    if (gl.getError() === gl.OUT_OF_MEMORY) { gl.deleteTexture(t); throw Object.assign(new Error('memory'), { code: 'memory' }); }
    return t;
  };

  const V = 2 * (NSEG + 1);
  const idx = new Uint16Array(12 * NSEG);
  for (let j = 0; j < NSEG; j++) {
    const b0 = 2 * j; const t0 = 2 * j + 1; const b1 = 2 * j + 2; const t1 = 2 * j + 3;
    idx.set([b0, b1, t1, b0, t1, t0], 6 * j);
    idx.set([V + b0, V + t1, V + b1, V + b0, V + t0, V + t1], 6 * NSEG + 6 * j);
  }
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  const attribs = () => {
    const S = 28;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, S, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, S, 20);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, S, 24);
  };

  const leaves = [];
  const textures = [];
  function addLeaf(i, tf, tb) {
    const { w, h } = dimsOf(i);
    const data = new Float32Array(2 * V * 7);
    for (let j = 0; j <= NSEG; j++) {
      const s = j / NSEG;
      for (let r = 0; r < 2; r++) {
        const v = 2 * j + r;
        let o = v * 7; data[o + 3] = s; data[o + 4] = r; data[o + 6] = s;
        o = (V + v) * 7; data[o + 3] = 1 - s; data[o + 4] = r; data[o + 6] = s;
      }
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    attribs();
    gl.bindVertexArray(null);
    leaves.push({ i, w, h, data, vao, vbo, tf, tb, last: -1, stiff: i === 0 || i === NL - 1 ? 0.12 : 1 });   // картонная обложка почти не гнётся
  }

  function updateLeaf(L, t, bs) {   // bs — насколько раскрыта книга: у закрытой загиба нет
    const key = `${t}|${bs}`;
    if (L.last === key) return;
    L.last = key;
    const e = ease(t); const th = Math.PI * e; const W = L.w; const hh = L.h / 2; const ds = W / NSEG;
    const c = clamp(0.9 * Math.cos(Math.PI * e) + 0.3, -1, 1);
    const k = 0.85 * Math.sin(th) * c;
    const zr = (NL - 1 - L.i) * g.dz; const zl = L.i * g.dz; const base = zr + (zl - zr) * e;
    let x = 0; let z = 0; let pa = 0;
    const d = L.data;
    for (let j = 0; j <= NSEG; j++) {
      const gg = Math.pow(j / NSEG, 1.3);
      const a = clamp(th - k * gg + Math.cos(th) * bendAt(j / NSEG) * L.stiff * bs, 0, Math.PI);
      if (j > 0) { const m = (a + pa) / 2; x += Math.cos(m) * ds; z += Math.sin(m) * ds; }
      pa = a;
      const sa = Math.sin(a); const ca = Math.cos(a);
      const sf = shadeOf(-sa, ca); const sb = shadeOf(sa, -ca);
      for (let r = 0; r < 2; r++) {
        const v = 2 * j + r; const y = r ? hh : -hh;
        let o = v * 7; d[o] = x; d[o + 1] = y; d[o + 2] = base + z; d[o + 5] = sf;
        o = (V + v) * 7; d[o] = x; d[o + 1] = y; d[o + 2] = base + z; d[o + 5] = sb;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, L.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
  }

  /* профиль страницы в покое (с загибом у сгиба): x и z от корешка; для левой стороны x зеркалится */
  const profile = (bs) => {
    const xs = [0]; const zs = [0]; let pa = 0;
    const ds = PW / NSEG;
    for (let j = 0; j <= NSEG; j++) {
      const a = clamp(bendAt(j / NSEG) * bs, 0, Math.PI);
      if (j > 0) { const m = (a + pa) / 2; xs.push(xs[j - 1] + Math.cos(m) * ds); zs.push(zs[j - 1] + Math.sin(m) * ds); }
      pa = a;
    }
    return { xs, zs };
  };

  /* динамическая сетка: блок страниц (торцы стопок) и корешок */
  const dyn = (maxV, maxI) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, maxV * 28, gl.DYNAMIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, maxI * 2, gl.DYNAMIC_DRAW);
    attribs(); gl.bindVertexArray(null);
    return { vao, vbo, ib, v: [], i: [] };
  };
  const dynPush = (m, x, y, z, u, v, sh) => { m.v.push(x, y, z, u, v, sh, 10); return m.v.length / 7 - 1; };
  const dynQuad = (m, a, b, c, d) => m.i.push(a, b, c, a, c, d);
  const dynDraw = (m, tex) => {
    if (!m.i.length) return;
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(m.v));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, new Uint16Array(m.i));
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.drawElements(gl.TRIANGLES, m.i.length, gl.UNSIGNED_SHORT, 0);
    m.v.length = 0; m.i.length = 0;
  };
  const blockMesh = dyn(2 * (4 * (NSEG + 1) + 4), 2 * (12 * NSEG + 6));
  const spineMesh = dyn(4, 6);
  const edgeTex = (() => {   // торец блока: бумага с тонкими линиями листов (по одному периоду на лист)
    const c = document.createElement('canvas'); c.width = 4; c.height = 32;
    const x = c.getContext('2d'); x.fillStyle = '#f1ede3'; x.fillRect(0, 0, 4, 32); x.fillStyle = '#bdb6a4'; x.fillRect(0, 0, 4, 5);
    const t = mkTex(c, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    textures.push(t);
    return t;
  })();
  let spineTex = null;
  const blank = (() => { const c = document.createElement('canvas'); c.width = 2; c.height = 2; const x = c.getContext('2d'); x.fillStyle = '#2b2b2b'; x.fillRect(0, 0, 2, 2); const t = mkTex(c); textures.push(t); return t; })();

  // Торцы двух стопок листов. flipped — сколько листов уже слева; стопка идёт от нуля до верхнего листа и повторяет загиб у сгиба.
  // movingR / movingL — на этой стороне сейчас летит лист: он в стопку не входит.
  function buildBlocks(flipped, hh, movingR, movingL, bs) {
    const m = blockMesh; const prof = profile(bs);
    for (const side of [1, -1]) {
      const fl = side === 1 ? flipped + (movingR ? 1 : 0) : flipped - (movingL ? 1 : 0);   // листов слева без летящего
      const cnt = side === 1 ? NL - fl : fl;
      if (cnt < 1) continue;
      const top = (side === 1 ? NL - 1 - fl : fl - 1) * g.dz;
      const ring = [];
      for (let j = 0; j <= NSEG; j++) {
        const flat = side === 1 ? fl === 0 : fl === NL;   // сверху картонная обложка: она не гнётся
        const x = side * (flat ? j * (PW / NSEG) : prof.xs[j]); const zt = top + (flat ? 0 : prof.zs[j]);
        const row = [];
        for (const y of [-hh, hh]) {
          row.push(dynPush(m, x, y, 0, 0, 0, 0.8), dynPush(m, x, y, zt, 0, zt / g.dz, 0.8));
        }
        ring.push(row);
        if (j) { const p = ring[j - 1]; dynQuad(m, p[0], row[0], row[1], p[1]); dynQuad(m, p[2], p[3], row[3], row[2]); }
      }
      const e = ring[NSEG];   // торец у внешнего края
      dynQuad(m, e[0], e[2], e[3], e[1]);
    }
  }

  // Корешок: лента между сгибами первого и последнего листа; пока книга раскрыта, лента сжата в нуль.
  function buildSpine(z0, z1, hh) {
    if (!spineTex || Math.abs(z0 - z1) < 1e-4) return;
    const m = spineMesh;
    const a = dynPush(m, 0, -hh, z0, 1, 0, 0.78); const b = dynPush(m, 0, hh, z0, 1, 1, 0.78);
    const c = dynPush(m, 0, hh, z1, 0, 1, 0.78); const d = dynPush(m, 0, -hh, z1, 0, 0, 0.78);
    dynQuad(m, a, b, c, d);
  }

  /* мягкая тень из 9 частей */
  const shTex = (() => {
    const n = 64; const c = document.createElement('canvas'); c.width = n; c.height = n;
    const x = c.getContext('2d'); const im = x.createImageData(n, n); const m = 0.5;
    const f = (u) => { u = clamp(Math.min(u, 1 - u) / m, 0, 1); return u * u * (3 - 2 * u); };
    for (let yy = 0; yy < n; yy++) for (let xx = 0; xx < n; xx++) { const a = f((xx + 0.5) / n) * f((yy + 0.5) / n); im.data[(yy * n + xx) * 4 + 3] = Math.round(255 * a * a); }
    x.putImageData(im, 0, 0);
    return mkTex(c, false);
  })();
  const shVao = gl.createVertexArray(); const shVbo = gl.createBuffer(); const shIbo = gl.createBuffer(); const shData = new Float32Array(16 * 7);
  gl.bindVertexArray(shVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, shVbo);
  gl.bufferData(gl.ARRAY_BUFFER, shData, gl.DYNAMIC_DRAW);
  { const ix = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const a = r * 4 + c; ix.push(a, a + 1, a + 5, a, a + 5, a + 4); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shIbo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); attribs(); }
  gl.bindVertexArray(null);
  const nullVao = gl.createVertexArray();
  function drawShadow(x0, x1, y0, y1, alpha) {
    if (alpha < 0.01) return;
    const M = 0.1; const z = -0.02;
    const xs = [x0 - M, x0, x1, x1 + M]; const ys = [y0 - M, y0, y1, y1 + M]; const uu = [0, 0.5, 0.5, 1];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const o = (r * 4 + c) * 7; shData[o] = xs[c]; shData[o + 1] = ys[r]; shData[o + 2] = z; shData[o + 3] = uu[c]; shData[o + 4] = uu[r]; shData[o + 5] = 1; shData[o + 6] = 10; }
    gl.bindVertexArray(shVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, shVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, shData);
    gl.bindTexture(gl.TEXTURE_2D, shTex);
    gl.uniform1f(uAlpha, alpha);
    gl.drawElements(gl.TRIANGLES, 54, gl.UNSIGNED_SHORT, 0);
  }

  // f — положение 0…N+1 (дробное: лист в движении); W, H — размер холста в px.
  function draw(f, W, H) {
    const asp = W / H;
    gl.viewport(0, 0, W, H);
    gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(pBg); gl.uniform1f(uAsp, asp); gl.bindVertexArray(nullVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const p = (i) => clamp(f - i, 0, 1);
    const e0 = ease(p(0)); const eL = ease(p(NL - 1));
    const cw = g.front.w; const ch = g.front.h;
    const gx = (-cw / 2) * (1 - e0) + (cw / 2) * eL;
    const open = e0 * (1 - eL);
    const dO = camDist(asp, 2 * cw * 1.16, ch * 1.346);
    const dC = Math.min(dO, camDist(asp, cw * 1.25, ch * 1.3));
    const d = dC + (dO - dC) * open;
    const yaw = YAW * ((1 - e0) - eL);   // закрытая книга чуть довёрнута: виден корешок
    const mvp = mul(persp(FOV, asp, 0.5, 30), mul(trans(0, -0.02, -d), mul(rotX(-TILT), mul(rotY(yaw), trans(gx, 0, 0)))));
    gl.useProgram(pMain); gl.uniformMatrix4fv(uMVP, false, mvp); gl.uniform1i(uTex, 0); gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
    const oh = ch / 2;
    drawShadow(gx + 0.012, gx + cw + 0.012, -oh - 0.022, oh - 0.022, 0.55 * (1 - eL));
    drawShadow(gx - cw + 0.012, gx + 0.012, -oh - 0.022, oh - 0.022, 0.55 * e0);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.uniform1f(uAlpha, 1); gl.uniform1f(uAo, 0.2 + 0.8 * open);   // затенение у сгиба сильнее на раскрытой книге
    for (const L of leaves) {
      updateLeaf(L, p(L.i), open);
      gl.bindVertexArray(L.vao);
      gl.bindTexture(gl.TEXTURE_2D, L.tf); gl.drawElements(gl.TRIANGLES, 6 * NSEG, gl.UNSIGNED_SHORT, 0);
      gl.bindTexture(gl.TEXTURE_2D, L.tb); gl.drawElements(gl.TRIANGLES, 6 * NSEG, gl.UNSIGNED_SHORT, 12 * NSEG);
    }
    gl.disable(gl.CULL_FACE);
    let flipped = 0;
    for (const L of leaves) if (p(L.i) >= 0.5) flipped += 1;
    const hb = Math.min(g.front.h, g.back.h, 1) / 2;
    const movingR = flipped < NL && p(flipped) > 0;
    const movingL = flipped > 0 && p(flipped - 1) < 1;
    buildBlocks(flipped, hb, movingR, movingL, open);
    dynDraw(blockMesh, edgeTex);
    const hinge = (L) => { const e = ease(p(L.i)); const zr = (NL - 1 - L.i) * g.dz; const zl = L.i * g.dz; return zr + (zl - zr) * e; };
    buildSpine(hinge(leaves[0]), hinge(leaves[NL - 1]), g.front.h / 2);
    dynDraw(spineMesh, spineTex ?? blank);
    gl.bindVertexArray(null);
  }

  return {
    setSpine: (canvas) => { spineTex = mkTex(canvas); textures.push(spineTex); },
    texture: (canvas) => { const t = mkTex(canvas); textures.push(t); return t; },
    addLeaf,
    draw,
    dispose() {
      for (const t of textures) gl.deleteTexture(t);
      gl.deleteTexture(shTex);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

/* ---------- сохранённые параметры ---------- */
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
function loadSettings() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') ?? {}; } catch { raw = {}; }
  return normalizeSettings(raw, { reducedMotion: reduced() });
}
function saveSettings(s) { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* память браузера недоступна — работаем без неё */ } }

/* ---------- окно листалки ---------- */
// ctx: { profile, project, startPos, layoutOf(i, project), lib, fonts, metaOf, onClose, onPickFolder }
export function openViewer(ctx) {
  const { profile, project, lib, fonts, metaOf } = ctx;
  const g = bookGeometry(profile, project);
  const n = g.n;
  const maxPos = n + 1;
  const title = `${project.title} · ${profile.label.replace('x', '×')}`;
  const canVideo = typeof window.VideoEncoder === 'function';
  const previous = document.activeElement;

  const host = document.createElement('div');
  host.className = 'app';
  host.style.cssText = 'display:block;position:fixed;inset:0;z-index:60;height:auto;width:auto';
  // Масштаб интерфейса и режим «ТВ» (ЛОГИКА §60.6): листалка живёт вне #app, поэтому масштабируется сама
  try {
    const sx = screen.screenOf(window.innerWidth, window.innerHeight, screen.load(window.localStorage).size);
    if (sx.k !== 1 && window.CSS?.supports?.('zoom', '2')) {
      host.style.zoom = String(sx.k); host.style.width = `${window.innerWidth / sx.k}px`; host.style.height = `${window.innerHeight / sx.k}px`;
      if (sx.tv) host.classList.add('sz-tv', 'sz-viewer');
    }
  } catch { /* без хранилища — обычный размер */ }
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.setAttribute('aria-label', 'Листалка');
  const appRoot = document.getElementById('app');
  const vbtn = (icon, key, v, cls = 'ghost') => `<button class="btn icon ${cls}" data-v="${v}" data-fid="v-${v}" aria-label="${esc(TP[key][0])}"${tip(key)}>${ic(icon)}</button>`;

  host.innerHTML = `<div class="viewer">
    <div class="vtop"><b>${esc(title)}</b>${vbtn('close', 'v-close', 'close')}</div>
    <div class="vstage"><canvas class="vcv" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain" aria-hidden="true"></canvas><div class="vover"></div></div>
    <div class="vbar"><div class="vrow">${vbtn('first', 'v-first', 'first')}${vbtn('back', 'v-prev', 'prev')}<span class="vlab" role="status"></span><button class="btn primary icon" data-v="next" data-fid="v-next" aria-label="${esc(TP['v-next'][0])}"${tip('v-next')}>${ic('forward')}</button>${vbtn('last', 'v-last', 'last')}<button class="btn" data-v="auto" data-fid="v-auto"${tip('v-auto')}></button></div>
      <input class="range" type="range" min="0" max="${maxPos}" step="1" value="0" data-v="pos" data-fid="v-pos" aria-label="${esc(TP['v-pos'][0])}"${tip('v-pos')}>
      <div class="vvideo"></div></div></div>`;
  document.body.appendChild(host);
  if (appRoot) appRoot.inert = true;

  const $ = (s) => host.querySelector(s);
  let cv = $('.vcv');
  const over = $('.vover');
  const stage = $('.vstage');
  const lab = $('.vlab');
  const slider = $('[data-v="pos"]');
  const autoBtn = $('[data-v="auto"]');
  const videoBox = $('.vvideo');
  over.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;pointer-events:none';

  /* ---------- состояние ---------- */
  let settings = loadSettings();
  let gl = null;
  let scene = null;
  let ready = false;
  let alive = true;
  let shrink = 0;
  let preparing = 0;           // номер запуска подготовки: прежний прекращается при новом или закрытии
  let f = clamp(ctx.startPos ?? 0, 0, maxPos);
  let target = f;
  let need = true;
  let exporting = false;
  let auto = false;
  let idleAt = 0;
  let last = performance.now();
  let rec = null;              // { state: 'idle'|'run'|'done'|'fail', ... }
  let videoOpen = false;
  let raf = 0;

  const narrow = () => window.innerWidth <= NARROW;
  let wasNarrow = null;
  const applyNarrow = () => {
    const now = narrow();
    if (now === wasNarrow) return;
    wasNarrow = now;
    host.classList.toggle('narrow', now);
    renderVideo();
  };

  /* ---------- сообщения и полосы ---------- */
  const banner = (kind, text, extra = '') => `<div class="banner ${kind} top">${ic(kind === 'info' ? 'info' : 'warn')}<span class="t">${text}</span>${extra}</div>`;
  const showMsg = (icon, h, text, buttons) => {
    over.innerHTML = `<div class="vmsg" style="pointer-events:auto">${ic(icon)}<h2>${h}</h2><span>${text}</span><div class="row" style="gap:var(--s3)">${buttons}</div></div>`;
    over.querySelector('button')?.focus();
  };
  const fatal = (kind) => {
    ready = false;
    if (kind === 'webgl') showMsg('warn', 'Листалка недоступна', 'Для листалки нужен браузер с WebGL 2: Chrome, Edge, Safari 15+ или Firefox', '<button class="btn" data-v="close">Закрыть</button>');
    else if (kind === 'memory') showMsg('warn', 'Не хватило памяти', 'Не хватило памяти для листалки. Закройте другие вкладки и попробуйте ещё раз', `${shrink < 3 ? '<button class="btn primary" data-v="retry">Повторить в меньшем размере</button>' : ''}<button class="btn" data-v="close">Закрыть</button>`);
    else showMsg('warn', 'Просмотр прервался', 'Откройте листалку снова. Книга не затронута', '<button class="btn primary" data-v="again">Открыть снова</button><button class="btn" data-v="close">Закрыть</button>');
    syncControls();
  };

  /* ---------- управление ---------- */
  const label = () => positionLabel(Math.round(target), n);
  function syncControls() {
    const s = Math.round(target);
    lab.textContent = label();
    slider.value = String(s);
    const lock = !ready || exporting;
    const dis = (el, v) => { if (v) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled'); };
    host.querySelectorAll('[data-v="first"],[data-v="prev"]').forEach((b) => dis(b, lock || s <= 0));
    host.querySelectorAll('[data-v="next"],[data-v="last"]').forEach((b) => dis(b, lock || s >= maxPos));
    dis(autoBtn, lock);
    slider.disabled = lock;
    autoBtn.innerHTML = `${ic(auto ? 'pause' : 'play')}${auto ? 'Остановить' : 'Листать само'}`;
    autoBtn.hidden = reduced();
  }
  const go = (p) => { target = clamp(p, 0, maxPos); syncControls(); };
  const stopAuto = () => { if (auto) { auto = false; syncControls(); } };
  const manual = (p) => { if (!ready || exporting) return; stopAuto(); go(p); };
  function toggleAuto() {
    if (!ready || exporting || reduced()) return;
    if (auto) return stopAuto();
    if (Math.round(target) >= maxPos) { go(0); f = Math.min(f, maxPos); }
    auto = true; idleAt = performance.now() + settings.hold * 1000; syncControls();
  }

  /* ---------- подготовка страниц (§19.4) ---------- */
  const trimH = profile.trimMm[1];
  const faceKey = (leaf, side) => `${leaf}${side}`;
  async function ready1(layout) {   // шрифты и фото листа готовы; возвращает, чего не хватило
    const lost = { photos: new Set(), fonts: new Set() };
    const names = [...new Set((layout.texts ?? []).filter((t) => !t.disabled && t.block.text.trim()).map((t) => t.block.font))];
    for (const name of names) {
      fonts.ensure(name);
      let ok = false;
      try { ok = (await Promise.race([document.fonts.load(`16px "${name}"`, 'АБВабв Abc'), wait(4000).then(() => [])])).length > 0; } catch { ok = false; }
      if (!ok) lost.fonts.add(name);
    }
    for (const c of layout.cells) {
      if (c.state === 'missing' || (c.state === 'photo' && !lib.has(c.photo))) { lost.photos.add(c.photo); continue; }
      if (c.state === 'photo') { try { await lib.ensurePreview(c.photo); } catch { lost.photos.add(c.photo); } }
    }
    return lost;
  }
  const canvasOf = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    const x = c.getContext('2d');
    if (!x || c.width < 1) throw Object.assign(new Error('memory'), { code: 'memory' });
    return { c, x };
  };
  const crop = (src, k, rect, w, h) => {
    const { c, x } = canvasOf(w, h);
    x.drawImage(src, rect.x * k, rect.y * k, rect.w * k, rect.h * k, 0, 0, c.width, c.height);
    return c;
  };
  const fallbackFonts = { state: () => 'ok', ensure: (nm) => fonts.ensure(nm) };   // не загрузился — рисуется запасным шрифтом
  const draw1 = (layout, k) => {
    const { c, x } = canvasOf(layout.size.w * k, layout.size.h * k);
    drawSpread(x, layout, (id) => lib.previewOf(id) ?? lib.thumbOf(id), metaOf, { placeholder: '#FFFFFF', fonts: fallbackFonts, onColorFail: () => { throw Object.assign(new Error('memory'), { code: 'memory' }); } });
    return c;
  };

  async function prepare() {
    const run = ++preparing;
    const alive1 = () => alive && run === preparing;
    ready = false; need = true; scene?.dispose(); scene = null; over.innerHTML = '';
    if (gl) { gl = null; freshCanvas(); }
    syncControls();
    over.innerHTML = `<div class="vprep" style="pointer-events:auto"><span role="status">Готовлю страницы: 0 из ${n + 1}</span><div class="bar"><i style="width:0"></i></div><button class="btn" data-v="close">Закрыть</button></div>`;
    const status = over.querySelector('span'); const barFill = over.querySelector('.bar i');
    const progress = (i) => { status.textContent = `Готовлю страницы: ${i} из ${n + 1}`; barFill.style.width = `${(100 * i) / (n + 1)}%`; };
    try {
      gl = cv.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
      if (!gl) return fatal('webgl');
      const texH = textureHeight(n, g.aspect, { shrink });
      const k = texH / trimH;                       // px на мм
      const pw = Math.round(texH * g.aspect);
      const s = createScene(gl, g);
      const plan = leafPlan(n);
      const tex = new Map();                        // «лист+сторона» → текстура
      const lost = { photos: new Set(), fonts: new Set() };
      const merge = (l) => { l.photos.forEach((p) => lost.photos.add(p)); l.fonts.forEach((p) => lost.fonts.add(p)); };
      const zones = coverZones(profile, project.cover.spineMm);
      const boardPx = (b) => [b.w * texH, b.h * texH];
      // обложка: лицевая и задняя стороны картона
      const coverLayout = ctx.layoutOf(COVER, project);
      merge(await ready1(coverLayout));
      if (!alive1()) return s.dispose();
      const coverFull = draw1(coverLayout, k);
      const board = { front: crop(coverFull, k, boardRect(zones, 'front'), ...boardPx(g.front)), back: crop(coverFull, k, boardRect(zones, 'back'), ...boardPx(g.back)) };
      const sp = { x: zones.spine[0], y: zones.flapTopBottomMm, w: zones.spine[1] - zones.spine[0], h: zones.heightMm - 2 * zones.flapTopBottomMm };
      if (sp.w > 0) s.setSpine(crop(coverFull, k, sp, Math.max(2, sp.w * k), g.front.h * texH));
      coverFull.width = 1; coverFull.height = 1;
      tex.set(faceKey(0, 'front'), s.texture(board.front));
      tex.set(faceKey(n, 'back'), s.texture(board.back));
      progress(1);
      await wait();
      const inner = (which, page) => {   // внутренняя сторона картона: цвет фона обложки и приклеенная страница
        const b = which === 'front' ? g.front : g.back;
        const [bw, bh] = boardPx(b);
        const { c, x } = canvasOf(bw, bh);
        x.fillStyle = project.cover.bg; x.fillRect(0, 0, c.width, c.height);
        x.drawImage(page, which === 'front' ? c.width - page.width : 0, Math.round((c.height - page.height) / 2));
        return c;
      };
      for (let i = 0; i < n; i++) {
        const layout = ctx.layoutOf(i, project);
        merge(await ready1(layout));
        if (!alive1()) return s.dispose();
        const full = draw1(layout, k);
        for (const [leaf, lf] of plan.entries()) {
          for (const side of ['front', 'back']) {
            const face = lf[side];
            const pg = face.page ?? face;
            if (pg.spread !== i) continue;
            const page = crop(full, k, pageRect(profile, pg.side), pw, texH);
            tex.set(faceKey(leaf, side), s.texture(face.inner ? inner(face.inner, page) : page));
            page.width = 1; page.height = 1;
          }
        }
        full.width = 1; full.height = 1;
        progress(i + 2);
        await wait();
        if (!alive1()) return s.dispose();
      }
      plan.forEach((_, leaf) => s.addLeaf(leaf, tex.get(faceKey(leaf, 'front')), tex.get(faceKey(leaf, 'back'))));
      if (!alive1()) return s.dispose();
      scene = s;
      over.innerHTML = '';
      showLost(lost);
      ready = true; need = true; resize();
      syncControls();
      $('[data-v="next"]').focus();
    } catch (e) {
      if (!alive1()) return;
      console.error(e);
      fatal(e?.code === 'memory' || e instanceof RangeError ? 'memory' : 'lost');
    }
  }

  function showLost(lost) {
    const parts = [];
    if (lost.photos.size) parts.push(banner('warn', `Для ${lost.photos.size} фото нет файлов: на их местах пусто. Укажите папку с фото, чтобы увидеть всё`, '<button class="btn" data-v="folder">Указать папку</button>'));
    if (lost.fonts.size) parts.push(banner('info', `Шрифт «${esc([...lost.fonts][0])}» не загрузился: текст показан запасным шрифтом`).replace('class="banner info top"', `class="banner info top"${parts.length ? ' style="top:var(--hit);margin-top:var(--s2)"' : ''}`));
    stage.querySelectorAll(':scope > .banner').forEach((b) => b.remove());   // полосы — прямые дети сцены: так их раскладывает дизайн
    stage.insertAdjacentHTML('afterbegin', parts.join(''));
  }

  /* ---------- цикл и размер ---------- */
  const dur = () => settings.dur;
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!exporting && ready) {
      if (f !== target) {
        const dist = Math.abs(target - f); const sp = Math.max(1 / dur(), dist / 2.6);
        f += Math.sign(target - f) * Math.min(dist, sp * dt); need = true;
        if (f === target) idleAt = now + settings.hold * 1000;
      } else if (auto && now >= idleAt) {
        if (Math.round(target) >= maxPos) stopAuto(); else go(Math.round(target) + 1);
      }
      if (need) { scene.draw(f, cv.width, cv.height); need = false; }
    }
    raf = requestAnimationFrame(frame);
  }
  function resize() {
    if (exporting || !gl) return;
    const r = cv.getBoundingClientRect(); const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.max(2, Math.round(r.width * dpr)); cv.height = Math.max(2, Math.round(r.height * dpr)); need = true;
  }
  const ro = new ResizeObserver(() => { resize(); applyNarrow(); });
  ro.observe($('.vstage'));
  function bindCanvas() {
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (e.target === cv && alive && !exporting) fatal('lost'); });
    cv.addEventListener('click', (e) => { const r = cv.getBoundingClientRect(); manual(Math.round(target) + (e.clientX - r.left < r.width / 2 ? -1 : 1)); });
  }
  bindCanvas();
  // Контекст, который потеряли или отпустили, у того же холста не вернуть: на каждую подготовку берём новый холст.
  function freshCanvas() {
    const next = document.createElement('canvas');
    next.className = 'vcv'; next.style.cssText = cv.style.cssText; next.setAttribute('aria-hidden', 'true');
    cv.replaceWith(next); cv = next; bindCanvas();
  }

  /* ---------- видео (§19.6) ---------- */
  const fmtMB = (b) => ru1(b / 1048576);
  function renderVideo() {
    if (narrow()) { videoBox.innerHTML = ''; return; }   // на узком экране видео нет (§19.6)
    if (!videoOpen) { videoBox.innerHTML = `<button class="vh" data-v="video-toggle" aria-expanded="false">${ic('download')}Видео MP4${ic('chev')}</button>`; return; }
    const run = rec?.state === 'run';
    const val = (id) => host.querySelector(`#vid-${id}`)?.value;
    const keep = { hold: val('hold') ?? String(settings.hold).replace('.', ','), dur: val('dur') ?? String(settings.dur).replace('.', ',') };
    const sel = (id, items, cur) => `<select class="inp" id="vid-${id}" data-vset="${id}"${run ? ' disabled' : ''}>${items.map(([v, t]) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    let tail;
    if (run) tail = `<div class="vrec"><div class="bar"><i style="width:${(100 * rec.i) / rec.total}%"></i></div><span class="hint" role="status">Рендерю кадр ${rec.i} из ${rec.total}</span><button class="btn" data-v="video-cancel">Отмена</button></div>`;
    else tail = `<div class="vrec"><button class="btn primary" data-v="video-save"${tip('v-video')}>${ic('download')}Сохранить видео</button><span class="hint" id="vid-info">${esc(videoInfo(n, settings))}</span></div>${rec?.note ? `<span class="hint${rec.state === 'fail' ? ' err' : ''}" role="${rec.state === 'fail' ? 'alert' : 'status'}">${esc(rec.note)}</span>` : ''}`;
    videoBox.innerHTML = `<button class="vh" data-v="video-toggle" aria-expanded="true"${run ? ' aria-disabled="true"' : ''}>${ic('download')}Видео MP4${ic('up')}</button>
      <div class="vgrid"><div class="field"><label for="vid-hold">Пауза между листаниями, с</label><input class="inp" id="vid-hold" data-vset="hold" inputmode="decimal" value="${esc(keep.hold)}"${run ? ' disabled' : ''}></div>
      <div class="field"><label for="vid-dur">Длительность листания, с</label><input class="inp" id="vid-dur" data-vset="dur" inputmode="decimal" value="${esc(keep.dur)}"${run ? ' disabled' : ''}></div>
      <div class="field"><label for="vid-res">Размер видео</label>${sel('res', [['1280x720', '1280×720'], ['1920x1080', '1920×1080']], settings.res)}</div>
      <div class="field"><label for="vid-fps">Кадров в секунду</label>${sel('fps', [[30, '30'], [60, '60']], settings.fps)}</div></div>${tail}`;
  }
  function setting(id, value) {
    settings = normalizeSettings({ ...settings, [id]: value }, { reducedMotion: false });
    saveSettings(settings);
    const info = host.querySelector('#vid-info');
    if (info) info.textContent = videoInfo(n, settings);
  }

  async function saveVideo() {
    if (exporting || !ready) return;
    rec = { state: 'idle' };
    const say = (note, state = 'fail') => { rec = { state, note }; renderVideo(); };
    if (!canVideo) return say('Видео сохраняется в Chrome и Edge');
    const [w, h] = settings.res.split('x').map(Number);
    const fps = settings.fps;
    const bitrate = Math.round(w * h * (fps >= 60 ? 3.4 : 2.4));
    let cfg = null;
    rec = { state: 'idle', note: 'Проверяю, умеет ли браузер кодировать видео…' };
    renderVideo();
    for (const codec of ['avc1.64002A', 'avc1.640028', 'avc1.4D0028', 'avc1.42E028']) {
      const c = { codec, width: w, height: h, bitrate, bitrateMode: 'quantizer', latencyMode: 'quality', framerate: fps, avc: { format: 'avc' } };
      let r;
      try { r = await Promise.race([VideoEncoder.isConfigSupported(c), wait(3000).then(() => 'hang')]); } catch { r = null; }   // в некоторых сборках проверка зависает
      if (r === 'hang') break;
      if (r?.supported) { cfg = c; break; }
    }
    if (!cfg) return say('Этот браузер не умеет кодировать H.264');
    stopAuto();
    exporting = true;
    const total = videoFrames(n, settings.hold, settings.dur, fps);
    rec = { state: 'run', i: 0, total, cancel: false };
    syncControls(); renderVideo();
    const chunks = []; let desc = null; let err = null;
    const enc = new VideoEncoder({
      output: (c, meta) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); chunks.push({ data: d, key: c.type === 'key' }); if (meta?.decoderConfig?.description && !desc) desc = new Uint8Array(meta.decoderConfig.description); },
      error: (e) => { err = e; },
    });
    let outcome = null;
    try {
      enc.configure(cfg);
      cv.width = w; cv.height = h;
      for (let i = 0; i < total; i++) {
        if (rec.cancel || !alive) { outcome = { cancelled: true }; break; }
        if (err) throw err;
        scene.draw(positionAt(i / fps, n, settings.hold, settings.dur), w, h);
        const vf = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
        enc.encode(vf, { keyFrame: i % (fps * 6) === 0, avc: { quantizer: 22 } });
        vf.close();
        while (enc.encodeQueueSize > 8) await wait(2);
        if (i % 6 === 0) {
          rec.i = i;
          const bar = videoBox.querySelector('.bar i'); const hint = videoBox.querySelector('.vrec .hint');
          if (bar) bar.style.width = `${(100 * i) / total}%`;
          if (hint) hint.textContent = `Рендерю кадр ${i} из ${total}`;
          await wait();
        }
      }
      if (!outcome) {
        await enc.flush();
        if (err) throw err;
        if (!desc) throw new Error('кодек не вернул описание потока');
        const blob = new Blob(buildMp4Parts(chunks, desc, w, h, fps), { type: 'video/mp4' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = videoName(rawNameOf(project), profile);
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        outcome = { done: `Готово: вес ${fmtMB(blob.size)} МБ, ${total} ${plural(total, 'кадр', 'кадра', 'кадров')}, ${ru1(total / fps)} с. Файл сохранён в «Загрузки»` };
      }
    } catch (e) {
      outcome = { error: `Не получилось сохранить видео: ${e?.message ?? e}` };   // частичный файл не сохраняется
    } finally {
      try { enc.close(); } catch { /* кодировщик уже закрыт */ }
      exporting = false;
      resize(); need = true;
    }
    if (!alive) return;
    if (outcome.done) rec = { state: 'done', note: outcome.done };
    else if (outcome.cancelled) rec = { state: 'fail', note: 'Запись отменена, файл не сохранён' };
    else rec = { state: 'fail', note: outcome.error };
    syncControls(); renderVideo();
  }

  /* ---------- закрытие ---------- */
  function close() {
    if (!alive) return;
    alive = false; preparing += 1;
    if (rec?.state === 'run') rec.cancel = true;
    cancelAnimationFrame(raf); ro.disconnect();
    document.removeEventListener('keydown', onKey, true);
    scene?.dispose(); scene = null;
    host.remove();
    if (appRoot) appRoot.inert = false;
    try { previous?.focus?.(); } catch { /* фокус вернуть некуда */ }
    ctx.onClose?.();
  }

  /* ---------- события ---------- */
  host.addEventListener('click', (e) => {
    const el = e.target.closest('[data-v]');
    if (!el || el.getAttribute('aria-disabled') === 'true' || el.matches('input,select')) return;
    switch (el.dataset.v) {
      case 'close': return rec?.state === 'run' ? undefined : close();
      case 'first': return manual(0);
      case 'prev': return manual(Math.round(target) - 1);
      case 'next': return manual(Math.round(target) + 1);
      case 'last': return manual(maxPos);
      case 'auto': return toggleAuto();
      case 'video-toggle': videoOpen = !videoOpen; return renderVideo();
      case 'video-save': return void saveVideo();
      case 'video-cancel': if (rec) rec.cancel = true; return undefined;
      case 'retry': shrink += 1; return void prepare();
      case 'again': return void prepare();
      case 'folder': { const pick = ctx.onPickFolder; close(); return pick?.(); }
      default: return undefined;
    }
  });
  slider.addEventListener('input', () => manual(Number(slider.value)));
  host.addEventListener('input', (e) => { const el = e.target.closest('[data-vset]'); if (el) setting(el.dataset.vset, el.value); });
  host.addEventListener('change', (e) => { const el = e.target.closest('[data-vset]'); if (el && (el.id === 'vid-hold' || el.id === 'vid-dur')) { el.value = String(settings[el.dataset.vset]).replace('.', ','); } });

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (rec?.state === 'run') rec.cancel = true; else close(); return; }
    if (e.key === 'Tab') {   // фокус не уходит за окно
      const list = [...host.querySelectorAll('button:not([aria-disabled="true"]):not([hidden]), input:not(:disabled), select:not(:disabled)')];
      if (!list.length) return;
      const i = list.indexOf(document.activeElement);
      const to = e.shiftKey ? (i <= 0 ? list.length - 1 : i - 1) : (i === list.length - 1 ? 0 : i + 1);
      e.preventDefault(); list[to].focus();
      return;
    }
    if (e.target.closest?.('input,select')) return;
    const key = e.key;
    const act = { ArrowRight: 'next', PageDown: 'next', ArrowLeft: 'prev', PageUp: 'prev', Home: 'first', End: 'last', ' ': 'auto' }[key];
    if (!act) return;
    if (e.target.closest?.('button') && key === ' ') return;   // пробел на кнопке нажимает кнопку
    e.preventDefault(); e.stopPropagation();
    const s = Math.round(target);
    if (act === 'next') manual(s + 1); else if (act === 'prev') manual(s - 1); else if (act === 'first') manual(0); else if (act === 'last') manual(maxPos); else toggleAuto();
  }
  document.addEventListener('keydown', onKey, true);

  applyNarrow();
  renderVideo();
  syncControls();
  raf = requestAnimationFrame(frame);
  prepare();
  return { close, get open() { return alive; } };
}
