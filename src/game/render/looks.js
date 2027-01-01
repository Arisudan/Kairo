// looks.js: twelve graphics upgrades for three.js r182 or newer with WebGLRenderer.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

// One switch per look, 0 to 1.
export const on = {};
for (const k of ['noise', 'normal', 'rough', 'ao', 'shadow', 'sss', 'mirror', 'caustics', 'rim', 'fog', 'bloom', 'aces']) on[k] = { value: 1 };

// Shared: change a value once and all materials follow.
export const world = {
	unit: { value: 1 }, // scene units per metre: hero height / 1.8. Set it first
	time: { value: 0 },
	waterY: { value: -1e6 },
	pool: { value: new THREE.Vector4() }, // where the water is: middle x, z and half its size
	deep: { value: new THREE.Color() }, // the colour of deep water in the present light
	foam: { value: 0 },
	murk: { value: 0 },
	sunDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
	sunColor: { value: new THREE.Color(1, 0.8, 0.6) },
	haze: { value: new THREE.Color(0.28, 0.22, 0.15) },
	detail: { value: bakeDetail() },
};

// One tiling picture for looks 1, 2, 3 and 8. Red, green: slope. Blue: height. Alpha: a net of light.
function bakeDetail(n = 512) {
	let seed = 11;
	const rnd = () => (seed = (seed*16807) % 2147483647)/2147483647;
	const wrap = (a, m) => ((a % m) + m) % m, ease = (t) => t*t*(3 - 2*t);
	const layer = (m) => { // smooth noise that repeats after m cells
		const v = Float32Array.from({ length: m*m }, rnd), at = (a, b) => v[wrap(a, m) + wrap(b, m)*m];
		return (x, y) => {
			x *= m; y *= m;
			const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), w = ease(y - j);
			return (at(i, j)*(1 - u) + at(i + 1, j)*u)*(1 - w) + (at(i, j + 1)*(1 - u) + at(i + 1, j + 1)*u)*w;
		};
	};
	const soft = [3, 6, 12, 24, 48, 96, 192].map(layer), hard = [5, 10, 21, 43, 85].map(layer);
	const bend = [4, 4, 9, 9].map(layer), dots = Array.from({ length: 64 }, () => [rnd(), rnd()]);
	const height = new Float32Array(n*n), net = new Float32Array(n*n);
	for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
		const u = x/n, v = y/n, a = bend[0](u, v) - 0.5, b = bend[1](u, v) - 0.5;
		const p = u + a*0.06 + (bend[2](u, v) - 0.5)*0.05, q = v + b*0.06 + (bend[3](u, v) - 0.5)*0.05;
		let h = 0;
		soft.forEach((f, k) => { h += f(p, q)*0.6 ** k; }); // soft hills
		hard.forEach((f, k) => { h += Math.min(0.22, Math.abs(f(p, q) - 0.5))*1.7*0.62 ** k; }); // sharp creases
		height[x + y*n] = h;
		let near = 9, next = 9; // bright where two dots are equally far away: a net
		const cx = (u + a*0.2)*8, cy = (v + b*0.2)*8;
		for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
			const gx = Math.floor(cx) + i, gy = Math.floor(cy) + j, dot = dots[wrap(gx, 8) + wrap(gy, 8)*8];
			const d = Math.hypot(gx + dot[0] - cx, gy + dot[1] - cy);
			if (d < near) { next = near; near = d; } else if (d < next) next = d;
		}
		net[x + y*n] = Math.exp((near - next)*5);
	}
	let mean = 0, dev = 0;
	for (const v of height) mean += v/height.length;
	for (const v of height) dev += (v - mean) ** 2/height.length;
	dev = Math.sqrt(dev);
	const px = new Uint8Array(n*n*4), byte = (v) => Math.max(0, Math.min(255, Math.round(v*255))), at = (x, y) => height[wrap(x, n) + wrap(y, n)*n];
	for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
		const dx = at(x + 1, y) - at(x - 1, y), dy = at(x, y + 1) - at(x, y - 1);
		px.set([byte(0.5 + dx/dev*0.9), byte(0.5 + dy/dev*0.9), byte(0.5 + (at(x, y) - mean)/dev*0.17), byte(net[x + y*n])], (x + y*n)*4);
	}
	return Object.assign(new THREE.DataTexture(px, n, n), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
}

// == Looks 1, 2, 3, 6, 8, 9: patch a material. Always assign the result.
const done = new WeakMap(), values = new WeakMap(), asked = new WeakMap();
export const knobs = (mat) => values.get(mat);

export function surface(mat, options = {}) {
	if (Array.isArray(mat)) return mat.map((m) => surface(m, options));
	if (done.has(mat)) { // shared: patched once
		const first = done.get(mat);
		if (JSON.stringify(options) !== asked.get(first)) console.warn('looks: this material already has a surface. Clone it before you give it other options.', first.name);
		return first;
	}
	if (mat.isShaderMaterial) return mat; // someone's own shader: leave it alone
	const old = mat;
	if (!mat.isMeshStandardMaterial) {
		mat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
		THREE.Material.prototype.copy.call(mat, old);
		for (const k of ['color', 'emissive', 'normalScale']) if (old[k]) mat[k].copy(old[k]);
		for (const k of ['map', 'alphaMap', 'normalMap', 'bumpMap', 'bumpScale', 'aoMap', 'lightMap', 'emissiveMap', 'emissiveIntensity', 'flatShading', 'wireframe', 'fog']) if (old[k] != null) mat[k] = old[k];
		mat.onBeforeCompile = old.onBeforeCompile;
	}
	const { space = 'world', tile = 3, second = null, patches = 0.6, level = -1e6, contrast = 0.5, bump = 0.6, gloss = 0.35, grain = [1, 1, 1], thin = 0, thinColor = null, rim = 0 } = options;
	const v = (value) => ({ value });
	const u = {
		lkTile: v(tile), lkSecond: v(new THREE.Color(second ?? mat.color)), lkPatches: v(second === null ? 0 : patches), lkLevel: v(level), lkContrast: v(contrast), lkBump: v(bump), lkGloss: v(gloss),
		lkGrain: v(new THREE.Vector3(...grain)), lkThin: v(thin), lkThinColor: v(new THREE.Color(thinColor ?? mat.color)), lkRim: v(rim),
		lkTex: world.detail, lkUnit: world.unit, lkTime: world.time, lkSun: world.sunDir, lkWaterY: world.waterY, lkPool: world.pool, lkDeep: world.deep, lkFoam: world.foam, lkMurk: world.murk,
		onNoise: on.noise, onNormal: on.normal, onRough: on.rough, onSss: on.sss, onCaustics: on.caustics, onRim: on.rim,
	};
	const before = mat.onBeforeCompile;
	mat.onBeforeCompile = (sh, renderer) => {
		before.call(mat, sh, renderer);
		Object.assign(sh.uniforms, u);
		sh.vertexShader = sh.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec3 vLkP, vLkN, vLkW; uniform float lkUnit, lkThin; uniform vec3 lkGrain, lkSun;')
			.replace('#include <project_vertex>', `#include <project_vertex>
			mat4 lkM = modelMatrix;
			#ifdef USE_BATCHING
				lkM = lkM*batchingMatrix;
			#endif
			#ifdef USE_INSTANCING
				lkM = lkM*instanceMatrix;
			#endif
			vLkW = (lkM*vec4(transformed,1.)).xyz;
			${space === 'world'
				? 'vLkP = vLkW/lkUnit; vLkN = mat3(lkM)*objectNormal;'
				: 'vLkP = position*vec3(length(lkM[0].xyz), length(lkM[1].xyz), length(lkM[2].xyz))/lkUnit; vLkN = normal;'}
			vLkP *= lkGrain;`)
			.replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('vec4 shadowWorldPosition;', // a leaf or a flag must not shade itself, or no light comes through
				'vec4 shadowWorldPosition; if (lkThin > 0. && dot(shadowWorldNormal, lkSun) < 0.) shadowWorldNormal = -shadowWorldNormal;'));
		sh.fragmentShader = sh.fragmentShader
			.replace('#include <common>', `#include <common>
			varying vec3 vLkP, vLkN, vLkW;
			uniform sampler2D lkTex;
			uniform vec3 lkSecond, lkThinColor, lkSun, lkDeep;
			uniform vec4 lkPool;
			uniform float lkUnit, lkTile, lkPatches, lkContrast, lkBump, lkGloss, lkThin, lkRim, lkTime, lkWaterY, lkFoam, lkMurk, lkLevel, onNoise, onNormal, onRough, onSss, onCaustics, onRim;
			float lkMask, lkRound, lkDown, lkWet;
			vec4 lkBig, lkMid, lkFine;
			vec3 lkS0, lkS1, lkS2, lkS3;
			vec4 lkRead(vec3 p, vec3 w, out vec3 slope) { // read the pattern from three sides: no UVs needed
				vec4 a = texture2D(lkTex, p.zy), b = texture2D(lkTex, p.xz), c = texture2D(lkTex, p.xy);
				vec2 x = a.rg*2. - 1., y = b.rg*2. - 1., z = c.rg*2. - 1.;
				slope = vec3(0.,x.y,x.x)*w.x + vec3(y.x,0.,y.y)*w.y + vec3(z.x,z.y,0.)*w.z;
				return a*w.x + b*w.y + c*w.z;
			}
			float lkNet(vec2 p) {
				return min(texture2D(lkTex, p + lkTime*vec2(.021,.013)).a, texture2D(lkTex, p*1.27 + .37 - lkTime*vec2(.017,.023)).a);
			}`)
			.replace('#include <color_fragment>', `#include <color_fragment>
			vec3 lkW = pow(abs(normalize(dot(vLkN, vLkN) < 1e-6 ? cross(dFdx(vLkP), dFdy(vLkP)) : vLkN)), vec3(4.));
			lkW /= lkW.x + lkW.y + lkW.z;
			lkBig = lkRead(vLkP/(lkTile*6.3) + .17, lkW, lkS0);
			vec4 lkAlt = lkRead(vLkP/(lkTile*-1.7) + .41, lkW, lkS3); // two sizes in patches, so no repeat shows
			float lkSwap = smoothstep(.42, .58, lkBig.b);
			lkMid = mix(lkRead(vLkP/lkTile, lkW, lkS1), lkAlt, lkSwap);
			lkS1 = mix(lkS1, -lkS3, lkSwap);
			float lkNear = 1. - smoothstep(.01, .05, length(fwidth(vLkP))/(lkTile*.21)); // fine detail fades out before it turns into dots
			lkFine = mix(vec4(.5), lkRead(vLkP/(lkTile*.21) + .53, lkW, lkS2), lkNear);
			lkS2 *= lkNear;
			// 1. procedural noise: patches of a second colour, dark cracks, light ridges
			float lkEven = lkBig.b*.62 + lkMid.b*.38;
			lkMask = max(onNoise*lkPatches*smoothstep(.36, .64, lkEven), smoothstep(-.1, .1, (lkLevel - vLkW.y)/lkUnit + (lkEven + lkFine.b*.3 - .65)*1.6)); // all of it below the level
			diffuseColor.rgb = mix(diffuseColor.rgb, lkSecond, lkMask);
			diffuseColor.rgb *= max(.15, 1. + onNoise*lkContrast*((lkMid.b - .5)*1.7 + (lkFine.b - .5)*1.1 + (lkBig.b - .5)*.7));
			// metres under water, a dark wet band above it, foam
			lkDown = (lkWaterY - vLkW.y)/lkUnit - 1e3*max(0., length(max(abs(vLkW.xz - lkPool.xy) - lkPool.zw, 0.))/lkUnit - .1);
			lkWet = smoothstep(-.09, 0., lkDown + (lkBig.b - .5)*.08);
			diffuseColor.rgb *= 1. - .35*lkWet;
			if (lkFoam > 0.) {
				float at = lkDown - .06*sin(lkTime*.8 + lkBig.b*14.), line = smoothstep(.07, .02, abs(at))*smoothstep(.4, .55, lkFine.b);
				float lace = smoothstep(-.02, .05, at)*smoothstep(.6, .1, at)*smoothstep(.3, .8, lkNet(vLkW.xz/lkUnit*.3))*.8;
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95), lkFoam*max(line, lace));
			}`)
			.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
			// 3. roughness map: ridges polished, cracks dull
			roughnessFactor = clamp(roughnessFactor + onRough*lkGloss*((.5 - lkMid.b)*2.2 + (.5 - lkFine.b)*1.2), .05, 1.);
			roughnessFactor = mix(roughnessFactor, min(roughnessFactor, .6), lkWet);`)
			.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
			roughnessFactor = mix(roughnessFactor, .9, lkMask*metalnessFactor); // rust and dirt are not metal
			metalnessFactor *= 1. - lkMask;`)
			.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
			lkRound = smoothstep(.5, 3., length(fwidth(normal))/max(length(fwidth(vViewPosition)), 1e-6)*length(vViewPosition)); // how curved the shape looks from here: 0 = flat
			{ // 2. normal mapping: tilt the surface by the slope of the pattern
				vec3 g = (lkS1 + lkS2*.55)*lkBump*lkUnit*onNormal;
				vec3 X = dFdx(-vViewPosition), Y = dFdy(-vViewPosition), r1 = cross(Y, normal), r2 = cross(normal, X);
				float det = dot(X, r1);
				normal = normalize(abs(det)*normal - sign(det)*(dot(g, dFdx(vLkP))*r1 + dot(g, dFdy(vLkP))*r2));
			}`)
			.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
			void lkDirect(const in IncidentLight light, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cN, const in PhysicalMaterial m, inout ReflectedLight r) {
				IncidentLight l = light; // l.color already includes this light's shadow
				if (lkDown > 0. && dot(l.direction, (viewMatrix*vec4(lkSun,0.)).xyz) > .999) { // 8. caustics: follow the bent ray to the surface, read the net there
					vec3 up = -refract(-lkSun, vec3(0.,1.,0.), .75);
					float net = lkNet((vLkW.xz/lkUnit + up.xz*lkDown/up.y)*.16);
					l.color *= mix(1., .35 + 5.*net*net, onCaustics*smoothstep(0., .18, lkDown)*exp(-lkDown*.35));
				}
				RE_Direct_Physical(l, P, N, V, cN, m, r);
				float nl = dot(N, l.direction);
				// 6. subsurface scattering: light from behind comes through
				float through = saturate(-nl)*.45 + pow(saturate(dot(V, -normalize(l.direction + N*.35))), 3.)*.55;
				r.directDiffuse += l.color*lkThinColor*onSss*lkThin*through*(.6 + .8*lkFine.b);
				// 9. Fresnel rim light: round edges catch light from behind, flat tops do not
				float behind = .5 - .5*dot(V, l.direction);
				r.directSpecular += l.color*onRim*lkRim*lkRound*behind*behind*behind*pow(1. - saturate(dot(N, V)), 4.)*smoothstep(-.35, .45, nl);
			}
			#undef RE_Direct
			#define RE_Direct lkDirect`)
			.replace('#include <opaque_fragment>', `
			if (lkDown > 0.) { // water swallows light, red first
				float y = dot(geometryViewDir, viewMatrix[1].xyz); // how steeply we look down
				outgoingLight = mix(lkDeep, outgoingLight, exp(-lkDown*(1. + 1./sqrt(.44 + .56*y*y))*(vec3(.5,.17,.14) + 6.*lkMurk*lkMurk)));
			}
			#include <opaque_fragment>`);
	};
	mat.customProgramCacheKey = () => 'looks-' + space + before.toString();
	if (!thin) mat.shadowSide = THREE.DoubleSide; // or a bright line shows where a rock meets the ground
	mat.needsUpdate = true;
	done.set(old, mat); done.set(mat, mat); values.set(mat, u); asked.set(mat, JSON.stringify(options));
	return mat;
}

// Three takes 5 samples of a shadow edge: grainy. Take 16.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/shadow = \(\s*texture\( shadowMap, vec3\([\s\S]*?\) \* 0\.2;/,
	'shadow = 0.; for (int i = 0; i < 16; i++) shadow += texture(shadowMap, vec3(shadowCoord.xy + vogelDiskSample(i, 16, phi)*radius, shadowCoord.z))/16.;');

// Colours that follow the light.
const lakes = [], bounce = new THREE.Color(), below = { value: new THREE.Color() };
function relight() {
	const c = world.sunColor.value, h = world.haze.value;
	if (lakes.length) world.deep.value.set(lakes.at(-1).userData.deep).multiplyScalar((c.r*0.21 + c.g*0.72 + c.b*0.07)*world.sunDir.value.y*0.5 + h.g*0.7);
	below.value.copy(lakes.length ? world.deep.value : bounce);
}

// == Look 5: a low sun with soft shadows, and a sky.
export function sunAndSky(renderer, scene, sun, options = {}) {
	const { direction = [-0.95, 0.65, -0.35], color = 0xffd4a0, intensity = 5.4, softness = 4, zenith = 0x1f5cb4, horizon = 0xc9dff0, ground = 0x8a7a68, skyLight = 0.8, clouds = 0.65, shadowSize = 2048 } = options;
	const area = (options.area ?? 40)*world.unit.value, half = area/2, sh = sun.shadow;
	const dir = world.sunDir.value.set(...direction).normalize(), col = new THREE.Color(color);
	sun.color.copy(col); sun.intensity = intensity;
	world.sunColor.value.copy(col).multiplyScalar(intensity);
	world.haze.value.set(horizon).multiplyScalar(skyLight*0.75);

	renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
	sun.castShadow = true; sh.mapSize.set(shadowSize, shadowSize);
	Object.assign(sh.camera, { left: -half, right: half, top: half, bottom: -half, near: world.unit.value, far: area*4 });
	sh.camera.updateProjectionMatrix();
	sh.radius = softness; sh.normalBias = area/shadowSize*Math.max(2, softness); sh.bias = -0.0001;
	scene.add(sun.target);

	bounce.set(ground); relight();
	const sky = (disc) => new THREE.ShaderMaterial({
		side: THREE.BackSide, depthWrite: false,
		uniforms: { t: world.time, tex: world.detail, clouds: { value: clouds }, s: world.sunDir, c: { value: col }, z: { value: new THREE.Color(zenith) }, h: { value: new THREE.Color(horizon) }, g: disc ? below : { value: new THREE.Color(ground) } },
		vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = (projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*(isOrthographic ? 1e5 : 1.), 1.)).xyww; }',
		fragmentShader: `varying vec3 d; uniform vec3 s, c, z, h, g; uniform float t, clouds; uniform sampler2D tex;
			float puff(vec2 p) { return texture2D(tex, p, 1.).b*.55 + texture2D(tex, p*2.9 + .3, 1.).b*.3 + texture2D(tex, p*8.3 - t*.002, 1.).b*.15; }
			void main() {
				vec3 v = normalize(d); float a = max(dot(v, s), 0.);
				vec3 k = mix(sqrt(h), sqrt(z), pow(smoothstep(0., .5, v.y), .6)); k = k*k + c*(pow(a, 6.)*.16 + pow(a, 60.)*.45 ${disc ? '+ smoothstep(.9994, .9997, a)*30.' : ''});
				${disc ? `vec2 p = v.xz/(max(v.y, 0.) + .12)*.055 + t*.0008; float n = puff(p), lit = smoothstep(-.06, .1, n - puff(p + s.xz*.02)); // clouds: bright on the side of the sun
				k = mix(k, h*mix(vec3(.6), .7 + c, lit), smoothstep(.74 - clouds*.4, .88 - clouds*.3, n)*smoothstep(.0, .16, v.y)*.92);` : ''}
				gl_FragColor = vec4(mix(k, g, smoothstep(0., -.12, v.y)), 1.);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}`,
	});
	const last = scene.getObjectByName('looks-sky'); // called again: swap the old sky
	if (last) { last.removeFromParent(); last.geometry.dispose(); last.material.dispose(); scene.environment?.dispose(); }
	const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), sky(true));
	dome.name = 'looks-sky'; dome.frustumCulled = false; dome.renderOrder = -1;
	scene.background = null; scene.add(dome);
	const small = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
	small.add(new THREE.Mesh(dome.geometry, sky(false)));
	scene.environment = pm.fromScene(small, 0.02).texture; scene.environmentIntensity = skyLight; pm.dispose();

	// Call every frame with the player's position. Whole texels, so shadow edges do not crawl.
	const m = new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), inv = m.clone().invert(), p = new THREE.Vector3(), step = area/shadowSize;
	const follow = (at) => {
		p.copy(at).applyMatrix4(inv);
		p.x = Math.round(p.x/step)*step; p.y = Math.round(p.y/step)*step;
		p.applyMatrix4(m); sun.target.position.copy(p); sun.position.copy(p).addScaledVector(dir, area*2);
	};
	follow(new THREE.Vector3());
	return { dome, follow };
}

// == Look 7: water that mirrors the scene.
export function water(geometry, y, { deep = 0x1d3a3c, murk = 0.15, ripple = 0.35, foam = 0, quality = 0.5 } = {}) {
	world.waterY.value = y; world.foam.value = foam; world.murk.value = murk;
	const shader = {
		name: 'LooksWater', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
		vertexShader: `uniform mat4 textureMatrix; varying vec4 q; varying vec3 w;
			void main() { q = textureMatrix*vec4(position,1.); vec4 p = modelMatrix*vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }`,
		fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 color, sun, sunColor; uniform float t, ripple, unit, onMirror; varying vec4 q; varying vec3 w;
			void main() {
				vec3 V = isOrthographic ? vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z) : normalize(cameraPosition - w);
				float far = length(cameraPosition - w)/unit, r = max(ripple, .1), amp = .16, f = .45/r, turn = .4;
				vec2 at = w.xz/unit, dx = dFdx(at), dy = dFdy(at), s = vec2(0.);
				for (int i = 0; i < 9; i++) { // nine waves. Too small to see: left out, or they flicker
					vec2 dir = vec2(cos(turn), sin(turn));
					s += dir*amp*cos(dot(dir, at)*f + t*sqrt(f)*1.7 + turn)*smoothstep(2., .7, f*(abs(dot(dir, dx)) + abs(dot(dir, dy))));
					amp *= .86; f *= 1.55; turn += 2.4;
				}
				s *= ripple;
				vec3 N = normalize(vec3(-s.x,1.,-s.y));
				float F = .02 + .98*pow(1. - max(dot(normalize(vec3(-s.x*.4,1.,-s.y*.4)), V), .045 + .1*r), 5.); // looking down: the bottom. Looking across: a mirror
				vec4 k = q; k.xy += vec2(N.x, -abs(N.z))*.175/(1. + far*.021/r)*k.w;
				vec3 mirror = texture2DProj(tDiffuse, k).rgb;
				float glint = pow(max(dot(N, normalize(V + sun)), 0.), 900.)*(1.5 + .22/F);
				gl_FragColor = mix(vec4(color*3.,.8), vec4(mirror + sunColor*glint,F), onMirror);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}`,
	};
	const size = (px) => Math.round(px*quality*devicePixelRatio);
	const o = new Reflector(geometry, { color: deep, clipBias: 0.003, textureWidth: size(innerWidth), textureHeight: size(innerHeight), shader });
	Object.assign(o.material.uniforms, { color: world.deep, t: world.time, unit: world.unit, sun: world.sunDir, sunColor: world.sunColor, onMirror: on.mirror, ripple: { value: ripple } });
	o.material.transparent = true; o.rotation.x = -Math.PI/2; o.position.y = y;
	o.userData.deep = deep; lakes.push(o); relight();
	const draw = o.onBeforeRender, box = new THREE.Box3();
	o.onBeforeRender = (...a) => { // where the water is
		box.makeEmpty(); for (const l of lakes) box.expandByObject(l);
		world.pool.value.set(box.min.x + box.max.x, box.min.z + box.max.z, box.max.x - box.min.x, box.max.z - box.min.z).multiplyScalar(0.5);
		o.getReflectionCamera?.(a[2]).layers.disable(1); // layer 1 is not mirrored
		draw.apply(o, a);
	};
	return o;
}

// == Looks 4 and 10: ambient occlusion, and fog with sun shafts.
export class AirPass extends Pass {
	constructor(camera, sun, { aoRadius = 0.7, aoStrength = 1.6, density = 0.0025, base = 0, falloff = 0.1, far = 120, shafts = 1, indoors = false } = {}) {
		super();
		this.camera = camera; this.sun = sun;
		this.half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
		this.soft = this.half.clone();
		const v = (value) => ({ value }), m = () => v(new THREE.Matrix4()), unit = world.unit.value;
		this.u = {
			tColor: v(null), tDepth: v(null), tAir: v(null), tShadow: v(null), P: m(), Pi: m(), C: m(), S: m(), px: v(new THREE.Vector2()),
			aoRadius: v(aoRadius*unit), aoStrength: v(aoStrength), density: v(density/unit), base: v(base), falloff: v(falloff/unit), far: v(far*unit), shafts: v(shafts), outside: v(indoors ? 0 : 1), // air outside the shadow map: sunny outdoors, dark indoors
			fogColor: world.haze, sun: world.sunDir, sunColor: world.sunColor, onAo: on.ao, onFog: on.fog, show: v(0),
		};
		const head = `varying vec2 vUv; uniform sampler2D tColor, tDepth, tAir; uniform sampler2DShadow tShadow; uniform mat4 P, Pi, C, S; uniform vec2 px;
			uniform vec3 fogColor, sun, sunColor; uniform float aoRadius, aoStrength, density, base, falloff, far, shafts, outside, onAo, onFog; uniform int show;
			vec3 at(vec2 uv) { // where this pixel is, seen from the camera
				uv = (floor(clamp(uv, vec2(0.), 1. - px)/px) + .5)*px; vec4 p = Pi*vec4(vec3(uv, texture2D(tDepth, uv).r)*2. - 1., 1.); return p.xyz/p.w; }
			float grain() { // 16 values in every 4x4 block, which the blur cancels
				ivec2 c = ivec2(gl_FragCoord.xy) & 3; return float((c.x*4 + c.y)*7 % 16)/16.; }
			`;
		const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }';
		const quad = (body) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader: head + body, depthTest: false, depthWrite: false }));
		this.march = quad(`
			vec3 pick(vec3 a, vec3 b) { float x = dot(a, a), y = dot(b, b); return y == 0. || (x > 0. && x < y) ? a : b; } // the neighbour on the same surface
			float lit(vec3 w) { // is this point of the air in the sun?
				vec3 c = (S*vec4(w,1.)).xyz; return any(lessThan(c, vec3(0.))) || any(greaterThan(c, vec3(1.))) ? outside : texture(tShadow, vec3(c.xy,c.z - .0015)); }
			void main() {
				vec2 uv = (floor(gl_FragCoord.xy)*2. + .5)*px; // half size: use every second pixel exactly, or stripes appear
				vec3 p = at(uv); float g = grain(), ao = 1.; bool ortho = P[3][3] > .5;
				if (texture2D(tDepth, uv).r < .99999) { // 4. ambient occlusion: how much of the space around is blocked
					vec2 X = vec2(px.x,0.), Y = vec2(0.,px.y);
					vec3 a = at(uv + X) - p, b = p - at(uv - X), c = at(uv + Y) - p, d = p - at(uv - Y);
					vec3 N = normalize(cross(pick(a, b), pick(c, d)));
					vec2 r = aoRadius*.5*vec2(P[0][0],P[1][1])/(ortho ? 1. : max(-p.z, aoRadius*2.)); float sum = 0.;
					for (int i = 0; i < 16; i++) {
						float k = (float(i) + fract(g*5.))/16., t = float(i)*2.39996 + g*6.2832;
						vec3 v = (at(uv + vec2(cos(t), sin(t))*k*r) - p)/aoRadius;
						float vv = dot(v, v), f = max(1. - vv, 0.); sum += f*f*f*max((dot(v, N) - .04)/(.03 + vv), 0.);
					}
					ao = exp(-sum*aoStrength*.5);
				}
				// 10. volumetric fog: walk along the view ray, add fog, check if the sun reaches it
				vec3 o = ortho ? (C*vec4(p.xy,0.,1.)).xyz : C[3].xyz, d = (C*vec4(p,1.)).xyz - o;
				float L = length(d), all = 0., sunny = 0., clear = 1.; d /= L; L = min(L, far);
				for (int i = 0; i < 24; i++) {
					float t0 = L*pow(float(i)/24., 1.5), t1 = L*pow(float(i + 1)/24., 1.5); vec3 w = o + d*mix(t0, t1, g);
					float a = 1. - exp(-density*(w.y < base ? outside : exp(-(w.y - base)*falloff))*(t1 - t0));
					all += clear*a; sunny += clear*a*lit(w); clear *= 1. - a;
				}
				gl_FragColor = vec4(all,sunny,ao,-p.z);
			}`);
		const near = 'exp(-abs(k.a - z)/(abs(z)*.02)) + 1e-4', tap = 'ivec2 n = textureSize(tAir, 0) - 1; vec4 k = texelFetch(tAir, n - abs(n - abs(i + ivec2(x,y))), 0);'; // mirrored at the border of the screen
		this.blur = quad(`
			void main() { // 5x5, half weight at the rim. Stops at edges
				ivec2 i = ivec2(gl_FragCoord.xy); float z = texelFetch(tAir, i, 0).a, ws = 0.; vec3 m = vec3(0.);
				for (int y = -2; y < 3; y++) for (int x = -2; x < 3; x++) { ${tap} float w = (abs(x) == 2 ? .5 : 1.)*(abs(y) == 2 ? .5 : 1.)*(${near}); m += k.rgb*w; ws += w; }
				gl_FragColor = vec4(m/ws,z);
			}`);
		this.mix = quad(`
			void main() {
				vec3 p = at(vUv), m = vec3(0.); float z = -p.z, ws = 0.; vec2 q = (gl_FragCoord.xy - .5)*.5, f = fract(q); ivec2 i = ivec2(q);
				for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { ${tap} float w = (x == 0 ? 1. - f.x : f.x)*(y == 0 ? 1. - f.y : f.y)*(${near}); m += k.rgb*w; ws += w; }
				m /= ws;
				if (texture2D(tDepth, vUv).r > .99999) m.xy *= vec2(.3,.5); // the sky has its haze already
				vec3 c = texture2D(tColor, vUv).rgb, d = normalize((C*vec4(P[3][3] > .5 ? vec3(0.,0.,-1.) : p, 0.)).xyz);
				float ao = mix(m.z, 1., .5*smoothstep(.5, 2., dot(c, vec3(.3,.6,.1)))); // sunlit pixels keep half their light
				float g = .6, phase = (1. - g*g)/pow(1. + g*g - 2.*g*dot(d, sun), 1.5); // haze is brightest towards the sun
				c *= mix(1., ao, onAo);
				c = mix(c, c*(1. - m.x) + fogColor*m.x + sunColor*shafts*phase*m.y*.022, onFog);
				if (show == 1) c = vec3(m.z); if (show == 2) c = vec3(m.x,m.y,m.y); // one alone
				gl_FragColor = vec4(c + (grain() - .5)*.008*sqrt(max(c, 0.)), 1.); // grain hides banding
			}`);
	}
	setSize(w, h) { for (const t of [this.half, this.soft]) t.setSize(Math.ceil(w/2), Math.ceil(h/2)); this.u.px.value.set(1/w, 1/h); }
	render(renderer, write, read) {
		const u = this.u, c = this.camera, sh = this.sun.shadow;
		u.tColor.value = read.texture; u.tDepth.value = read.depthTexture; u.tAir.value = null; u.tShadow.value = sh.map?.depthTexture ?? null;
		u.P.value.copy(c.projectionMatrix); u.Pi.value.copy(c.projectionMatrixInverse); u.C.value.copy(c.matrixWorld); u.S.value.copy(sh.matrix);
		renderer.setRenderTarget(this.half); this.march.render(renderer);
		u.tAir.value = this.half.texture; renderer.setRenderTarget(this.soft); this.blur.render(renderer);
		u.tAir.value = this.soft.texture;
		renderer.setRenderTarget(this.renderToScreen ? null : write); this.mix.render(renderer);
	}
}

// Indoors: a picture of the lit room becomes the bounced light.
export function roomLight(renderer, scene, at, strength = 1) {
	const pm = new THREE.PMREMGenerator(renderer), unit = world.unit.value, old = scene.environment;
	scene.environment = pm.fromScene(scene, 0.03, 0.05*unit, 200*unit, { position: at }).texture;
	scene.environmentIntensity = strength; old?.dispose(); pm.dispose();
}

// == Looks 11 and 12, and the whole chain.
export function createLooks(renderer, scene, camera, sun, { exposure = 1.15, bloom = 0.3, bloomRadius = 0.6, bloomFrom = 1.5, ...air } = {}) {
	const size = renderer.getSize(new THREE.Vector2());
	const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(size.x, size.y) });
	const composer = new EffectComposer(renderer, target), airPass = new AirPass(camera, sun, air), glow = new UnrealBloomPass(size.clone(), bloom, bloomRadius, bloomFrom);
	for (const p of [new RenderPass(scene, camera), airPass, glow, new OutputPass()]) composer.addPass(p);
	const setSize = (w, h) => { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); };
	setSize(size.x, size.y);
	renderer.toneMappingExposure = exposure;
	const strength = { value: bloom };
	const render = (dt = 0) => {
		world.time.value += dt;
		sun.shadow.intensity = on.shadow.value;
		glow.strength = strength.value*on.bloom.value;
		// KAIRO keeps its own tone mapping (NeutralToneMapping, set in GameEngine), so no ACES here.
		composer.render(dt);
	};
	return { composer, air: airPass.u, bloom: strength, glow, setSize, render };
}
