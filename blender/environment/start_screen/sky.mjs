// sky.mjs OUT.png : golden-hour panorama (equirectangular, upper 60 degrees), clouds ray-marched on the GPU
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out, W = 4096, seed = 3] = process.argv.slice(2); const w = +W, h = Math.round(w / 6);   // 360 x 60 degrees
const FRAG = `#version 300 es
precision highp float; out vec4 o; uniform vec2 size; uniform float y0; uniform float seed;
const float PI = 3.14159265;
float h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
const mat3 R = mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fbm(vec3 p, int n) { float a = .5, s = 0.; for (int i = 0; i < n; i++) { s += a * n3(p); p = R * p * 2.03; a *= .5; } return s; }
const float LO = 1500., HI = 2700.;
uniform vec3 sun;
float dens(vec3 p, int n) {
  float up = (p.y - LO) / (HI - LO); if (up < 0. || up > 1.) return 0.;
  vec3 q = p * vec3(1., 1.9, 1.) / 1500. + seed * 7.;
  float cover = smoothstep(.40, .66, fbm(vec3(p.xz / 14000., seed).xzy, 4));
  float d = fbm(q + .55 * fbm(q * 2.1, 3), n) - mix(.66, .46, cover);
  d -= .22 * pow(up, 1.6) + .16 * smoothstep(.18, 0., up);
  d -= .30 * smoothstep(.988, .9995, dot(normalize(p), sun));
  return clamp(d * 9., 0., 1.);
}
vec3 air(vec3 d) {
  float e = max(d.y, 0.), a = max(dot(d, sun), 0.), side = pow(.5 + .5 * dot(normalize(d.xz), normalize(sun.xz)), 5.);
  vec3 low = mix(vec3(.62,.34,.30), vec3(1.15,.40,.07), side), mid = mix(vec3(.24,.30,.56), vec3(.95,.46,.17), side * .95), top = vec3(.03,.11,.36);
  vec3 c = mix(low, mid, smoothstep(0., .09, e)); c = mix(c, mix(vec3(.08,.21,.54), vec3(.36,.33,.46), side * .75), smoothstep(.055, .17, e)); c = mix(c, top, smoothstep(.15, .5, e));
  c += vec3(1., .36, .06) * .9 * pow(a, 40.) + vec3(1., .66, .30) * 1.1 * pow(a, 220.);
  return c;
}
void main() {
  vec2 uv = vec2(gl_FragCoord.x, gl_FragCoord.y + y0) / size;
  float az = (uv.x - .5) * 2. * PI, el = uv.y * PI / 3.;
  vec3 d = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
  vec3 sky = air(d), c = vec3(0.); float T = 1.;
  if (d.y > .012) {
    float t0 = LO / d.y, t1 = min(HI / d.y, t0 + 16000.); const int N = 90; float dt = (t1 - t0) / float(N), t = t0 + dt * h3(vec3(gl_FragCoord.xy + y0, 1.));
    float mu = dot(d, sun), hg = mix(.35 / pow(1.36 - 1.2 * mu, 1.5), .10, .45);
    for (int i = 0; i < N && T > .01; i++, t += dt) {
      vec3 p = d * t; float q = dens(p, 7); if (q < .004) continue;
      float od = 0.; for (int k = 1; k <= 6; k++) od += dens(p + sun * float(k * k) * 45., 4) * float(2 * k - 1) * 45.;
      float up = (p.y - LO) / (HI - LO), light = exp(-od * .0042) + .28 * exp(-od * .0011);
      vec3 lit = vec3(2.0,.66,.20) * light * (min(hg, 1.3) * 1.15 + .26) + mix(vec3(.12,.09,.16), vec3(.12,.16,.31), up) * .8;
      float a = 1. - exp(-q * dt * .0075);
      vec3 far = mix(lit, sky, 1. - exp(-t / 26000.));
      c += T * a * far; T *= 1. - a;
    }
  }
  // High thin cloud, drawn out by the wind.
  vec2 s = d.xz / max(d.y, .05); float wisp = fbm(vec3(s * vec2(1.1, 3.6) + seed, 2.), 7); wisp = smoothstep(.50, .82, wisp) * smoothstep(.05, .2, d.y) * .55;
  vec3 back = mix(sky, vec3(1.0,.56,.34) * (.55 + .6 * pow(max(dot(d, sun), 0.), 6.)), wisp);
  float disc = smoothstep(.99985, .99992, dot(d, sun)); back += vec3(1.,.86,.6) * 1.2 * disc;
  c += T * back;
  c = max(c, 0.); o = vec4(pow(c / 2.5, vec3(1. / 2.2)), 1.);   // 2.5 is white; decoded again in Blender
}`;
const az = +(process.argv[5] ?? 12) * Math.PI / 180, el = +(process.argv[6] ?? 7) * Math.PI / 180;
const sun = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=vulkan', '--enable-features=Vulkan'] }); const p = await b.newPage(); p.on('console', (m) => console.log(m.text().slice(0, 600)));
await p.setContent('<canvas></canvas>');
const png = await p.evaluate(async ({ FRAG, w, h, seed, sun }) => {
  const strip = 16, c = document.querySelector('canvas'); c.width = w; c.height = strip; const g = c.getContext('webgl2', { preserveDrawingBuffer: true }); const P = g.createProgram();
  for (const [t, s] of [[g.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'], [g.FRAGMENT_SHADER, FRAG]]) { const S = g.createShader(t); g.shaderSource(S, s); g.compileShader(S); if (!g.getShaderParameter(S, g.COMPILE_STATUS)) console.log(g.getShaderInfoLog(S)); g.attachShader(P, S); }
  g.linkProgram(P); g.useProgram(P); const U = (n) => g.getUniformLocation(P, n); g.uniform2f(U('size'), w, h); g.uniform1f(U('seed'), seed); g.uniform3f(U('sun'), ...sun); g.viewport(0, 0, w, strip); g.enable(g.SCISSOR_TEST);
  const O = document.createElement('canvas'); O.width = w; O.height = h; const x = O.getContext('2d');
  for (let y = 0; y < h; y += strip) { g.uniform1f(U('y0'), y); for (let k = 0; k < w; k += 256) { g.scissor(k, 0, 256, strip); g.drawArrays(g.TRIANGLES, 0, 3); g.finish(); } x.drawImage(c, 0, h - y - strip); await new Promise((r) => setTimeout(r)); }
  return O.toDataURL('image/png');
}, { FRAG, w, h, seed: +seed, sun });
fs.writeFileSync(out, Buffer.from(png.split(',')[1], 'base64')); await b.close();
