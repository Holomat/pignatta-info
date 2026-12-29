import * as T from 'three';
import { OrbitControls } from './lib/OrbitControls.js';
import { CURVAS } from './acrilico.js';
import { ISOLOGO } from './isologo.js';
import { CONFIG, ANTERIOR, NARANJA, CASSETTE } from './config.js';

const RAD = Math.PI / 180, AQUI = new URL('.', import.meta.url).href;
// Único lugar de conversión: objeto (x, y abajo, z) -> local de Three.js (y arriba). `raiz` lo acuesta sobre el piso.
const lx = x => x - CONFIG.caja.ancho / 2, ly = y => CONFIG.caja.alto / 2 - y;

// ───────────────────────── geometría ─────────────────────────
function trazo(c, Clase = T.Path, onda = 0, fase = 0) {   // onda: desvío del corte en mm; ninguna recta real es perfecta
  const p = new Clase(); let u = c[0]; p.moveTo(lx(u[0]), ly(u[1]));
  const recta = s => { const L = Math.hypot(s[0] - u[0], s[1] - u[1]), n = onda ? Math.ceil(L / 4) : 1, nx = (u[1] - s[1]) / L, ny = (s[0] - u[0]) / L;
    for (let i = 1; i <= n; i++) { const t = i / n, d = i < n ? onda * Math.sin(Math.PI * t) ** 0.5 * (Math.sin(t * L * 0.11 + fase) + 0.5 * Math.sin(t * L * 0.37 + fase * 2.7)) : 0; p.lineTo(lx(u[0] + (s[0] - u[0]) * t + nx * d), ly(u[1] + (s[1] - u[1]) * t + ny * d)); } };
  for (const s of c.slice(1)) { s.length === 2 ? recta(s)
    : p.bezierCurveTo(lx(s[0]), ly(s[1]), lx(s[2]), ly(s[3]), lx(s[4]), ly(s[5])); u = s.slice(-2); }
  return p;
}
/** Polígono con vértices redondeados. */
function poligono(pts, f, Clase = T.Shape) {
  const p = new Clase(), n = pts.length, hacia = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(f, l * 0.45) / l; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  pts.forEach((v, i) => { const e = hacia(v, pts[(i + n - 1) % n]), s = hacia(v, pts[(i + 1) % n]); i ? p.lineTo(...e) : p.moveTo(...e); p.quadraticCurveTo(...v, ...s); });
  p.closePath(); return p;
}
function rect(w, h, r = 0, Clase = T.Shape, cx = 0, cy = 0, chaflan = false) {
  const p = new Clase(), a = w / 2, b = h / 2, q = Math.PI / 2;
  if (chaflan) return poligono([[-a + r, -b], [a - r, -b], [a, -b + r], [a, b - r], [a - r, b], [-a + r, b], [-a, b - r], [-a, -b + r]].map(([x, y]) => [cx + x, cy + y]), 0.42, Clase);
  if (!r) { p.moveTo(cx - a, cy - b); p.lineTo(cx + a, cy - b); p.lineTo(cx + a, cy + b); p.lineTo(cx - a, cy + b); p.closePath(); return p; }
  p.moveTo(cx - a + r, cy - b); p.lineTo(cx + a - r, cy - b);
  chaflan ? p.lineTo(cx + a, cy - b + r) : p.absarc(cx + a - r, cy - b + r, r, -q, 0); p.lineTo(cx + a, cy + b - r);
  chaflan ? p.lineTo(cx + a - r, cy + b) : p.absarc(cx + a - r, cy + b - r, r, 0, q); p.lineTo(cx - a + r, cy + b);
  chaflan ? p.lineTo(cx - a, cy + b - r) : p.absarc(cx - a + r, cy + b - r, r, q, 2 * q); p.lineTo(cx - a, cy - b + r);
  chaflan ? p.lineTo(cx - a + r, cy - b) : p.absarc(cx - a + r, cy - b + r, r, 2 * q, 3 * q);
  return p;
}
const circulo = (r, cx = 0, cy = 0, Clase = T.Path) => new Clase().absarc(cx, cy, r, 0, Math.PI * 2, false);

/** Normales promediadas por área entre caras con ángulo menor a `grados`; las caras `fijas` conservan la suya. */
function suavizar(g, grados = 50, fija = null) {
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position, n = p.count, cara = [], lista = new Map(), N = new Float32Array(n * 3), lim = Math.cos(grados * RAD);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), v = new T.Vector3();
  const k = i => ((Math.round(p.getX(i) * 2e3) + 131072) * 262144 + Math.round(p.getY(i) * 2e3) + 131072) * 131072 + Math.round(p.getZ(i) * 2e3) + 65536;   // entero único hasta ±65 mm en x, y y ±32 en z
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const w = b.sub(a).cross(c.sub(a)).clone(), u = w.clone().normalize(); cara.push([w, u]);
    for (let j = 0; j < 3; j++) { const q = k(i + j); lista.has(q) ? lista.get(q).push(i / 3) : lista.set(q, [i / 3]); }
  }
  for (let i = 0; i < n; i++) {
    const [, u] = cara[i / 3 | 0]; v.set(0, 0, 0);
    if (fija && fija(u)) v.copy(u); else for (const f of lista.get(k(i))) if (cara[f][1].dot(u) > lim) v.add(cara[f][0]);
    v.normalize().toArray(N, i * 3);
  }
  const s = new T.BufferGeometry(); s.setAttribute('position', p); s.setAttribute('normal', new T.BufferAttribute(N, 3)); return s;
}
const plana = u => Math.abs(u.z) > 0.999;
/** Extrusión con bisel. z0..z0+h, sin crecer respecto del contorno. */
function extruir(forma, z0, h, bisel = 0.08, seg = 2, curva = 16) {
  const g = new T.ExtrudeGeometry(forma, { depth: h - 2 * bisel, bevelThickness: bisel, bevelSize: bisel, bevelOffset: -bisel, bevelSegments: seg, curveSegments: curva });
  g.translate(0, 0, z0 + bisel); return suavizar(g, seg > 2 ? 34 : 50, plana);
}
const caja = (w, h, d, cx = 0, cy = 0, z0 = 0, b = 0.06, r = 0) => { const k = Math.min(b * 1.7, d / 2.6, w / 4, h / 4); return extruir(rect(w, h, Math.max(r, k * 1.2), T.Shape, cx, cy), z0, d, k, 3, 3); };
const torno = (pts, seg = 32) => suavizar(new T.LatheGeometry(pts.map(q => new T.Vector2(...q)), seg).rotateX(Math.PI / 2), 40);
function unir(...gs) {
  const s = new T.BufferGeometry();
  for (const k of ['position', 'normal']) {
    const a = new Float32Array(gs.reduce((t, g) => t + g.attributes[k].array.length, 0)); let o = 0;
    for (const g of gs) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    s.setAttribute(k, new T.BufferAttribute(a, 3));
  }
  return s;
}
/** Separa en grupos: 0 = cara de arriba, 1 = cara de abajo, 2 = cantos y biseles. */
function porCaras(g) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, L = [[], [], []];
  for (let i = 0; i < p.length; i += 9) L[Math.max(Math.abs(p[i + 2] - p[i + 5]), Math.abs(p[i + 2] - p[i + 8])) > 1e-4 ? 2 : n[i + 2] > 0 ? 0 : 1].push(i);   // cara = triángulo horizontal
  const P = new Float32Array(p.length), N = new Float32Array(p.length); let o = 0; g.clearGroups();
  L.forEach((l, m) => { g.addGroup(o / 3, l.length * 3, m); for (const i of l) { P.set(p.subarray(i, i + 9), o); N.set(n.subarray(i, i + 9), o); o += 9; } });
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); return g;
}
function geoPerilla(c) {
  // r(θ, h): cono apenas marcado con 8 canales cóncavos, más hondos arriba que abajo
  const S = 256, perfil = [[0, -0.5], [0, -0.12], [0.12, 0], [1, 0], [3, 0], [6, 0], [9, 0], [12, 0], [14, 0], [14.5, 0], [14.72, -0.06], [14.88, -0.17], [14.97, -0.32], [15, -0.5]];
  const radio = (t, h) => {
    const f = h / c.alto, R = c.rBase + (c.rTope - c.rBase) * f, prof = 0.24 + 0.4 * f, ancho = 0.175 + 0.05 * f;   // ancho angular
    const paso = 2 * Math.PI / c.estrias, d = Math.abs(((t + paso / 2) % paso + paso) % paso - paso / 2) / ancho;   // 0 en el centro del canal
    const k = d < 1 ? Math.sqrt(1 - d * d * 0.94) - Math.sqrt(0.06) * d * d : 0, borde = Math.exp(-((d - 1.04) ** 2) * 60) * 0.03;
    return R - prof * k - borde;
  };
  const V = [], I = [], pt = (t, h, dr) => { const r = radio(t, Math.min(h, c.alto)) + dr; return [Math.sin(t) * r, Math.cos(t) * r, h]; };
  // la línea apunta a una cresta: los canales arrancan a medio paso
  const desf = Math.PI / c.estrias;
  for (const [h, dr] of perfil) for (let i = 0; i < S; i++) { const r = radio(i / S * 2 * Math.PI + desf, h) + dr, t = i / S * 2 * Math.PI; V.push(Math.sin(t) * r, Math.cos(t) * r, h); }
  for (let j = 0; j < perfil.length - 1; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S; I.push(a, a + S, b, b, a + S, b + S); }
  const lado = new T.BufferGeometry(); lado.setAttribute('position', new T.Float32BufferAttribute(V, 3)); lado.setIndex(I);
  const tapa = new T.Shape(Array.from({ length: S }, (_, i) => { const o = ((perfil.length - 1) * S + i) * 3; return new T.Vector2(V[o], V[o + 1]); }));
  const [L, W] = c.linea; tapa.holes.push(rect(W, L, W * 0.3, T.Path, 0, L / 2 - 0.1));
  const cara = new T.ShapeGeometry(tapa, 6); cara.translate(0, 0, c.alto); cara.deleteAttribute('uv');
  const ranura = extruir(rect(W + 0.02, L + 0.02, W * 0.3, T.Shape, 0, L / 2 - 0.1), c.alto - 0.6, 0.3, 0.02, 1);
  const hueco = new T.ExtrudeGeometry(rect(W, L, W * 0.3, T.Shape, 0, L / 2 - 0.1), { depth: 0.35, bevelEnabled: false, curveSegments: 6 }); hueco.translate(0, 0, c.alto - 0.35);
  return { cuerpo: unir(suavizar(lado, 34), suavizar(cara, 10)), linea: ranura, pared: suavizar(hueco, 40) };
}
/** Cabeza Phillips: cilindro bajo con domo suave y cruz. Todo el perfil es una función r(θ), como un torno. */
function geoCabeza(R, h, [largo, ancho, hondo]) {
  const S = 160, V = [], I = [], domo = r => h - 0.26 * (r / R) ** 2;
  const cruz = t => { const a = Math.abs(((t + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4); return Math.min(largo, ancho / 2 / Math.max(1e-3, Math.sin(a))); };
  const anillos = [() => [0, 0], () => [R - 0.08, 0], () => [R, 0.08], () => [R, h - 0.62]];
  for (let k = 1; k <= 5; k++) { const a = k * Math.PI / 10; anillos.push(() => [R - 0.3 * (1 - Math.cos(a)), h - 0.62 + (domo(R - 0.3) - h + 0.62) * Math.sin(a)]); }
  for (const f of [0.75, 0.5, 0.25]) anillos.push(t => { const c = cruz(t) + 0.07, r = c + (R - 0.3 - c) * f; return [r, domo(r)]; });
  anillos.push(t => { const r = cruz(t) + 0.07; return [r, domo(r)]; }, t => [cruz(t) + 0.02, h - 0.05], t => [cruz(t), h - 0.12], t => [cruz(t) * 0.62, h - hondo], () => [0, h - hondo - 0.12]);
  for (const f of anillos) for (let i = 0; i < S; i++) { const t = (i + 0.5) / S * 2 * Math.PI, [r, z] = f(t); V.push(Math.cos(t) * r, Math.sin(t) * r, z); }
  for (let j = 0; j < anillos.length - 1; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S; I.push(a, b, a + S, b, b + S, a + S); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setIndex(I); return suavizar(g, 38);
}
/** Rosca helicoidal de z0 a z1, con punta redondeada. */
function geoRosca(r, z0, z1, paso = 0.45) {
  const S = 28, V = [], I = []; let n = 0;
  const fila = f => { for (let i = 0; i <= S; i++) { const t = i / S * 2 * Math.PI, [q, z] = f(i / S); V.push(Math.cos(t) * q, Math.sin(t) * q, z); } n++; };
  fila(() => [0, z0]); fila(() => [r - 0.42, z0]); fila(() => [r - 0.2, z0 + 0.1]);
  for (let z = z0 + 0.14; z < z1; z += paso) for (const [d, q] of [[0, r - 0.15], [0.17, r], [0.26, r], [0.43, r - 0.15]]) fila(u => { const y = z + d + u * paso; return [q - 0.16 * Math.max(0, 1 - (y - z0) / 0.55), y]; });
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; I.push(a, a + 1, a + S + 1, a + 1, a + S + 2, a + S + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setIndex(I); return suavizar(g, 40);
}
/** Unión de soldadura: menisco cónico irregular con la pata asomando. */
function geoSoldadura(r, h, pata, rPata, semilla) {
  const g = new T.LatheGeometry([[r, 0], [r * 0.97, h * 0.1], [r * 0.8, h * 0.3], [r * 0.58, h * 0.55], [r * 0.45, h * 0.8], [rPata * 1.12, h], [rPata, h * 1.05], [rPata * 0.95, pata * 0.93], [rPata * 0.6, pata], [0, pata]].map(q => new T.Vector2(...q)), 20);
  g.rotateX(Math.PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = Math.atan2(y, x), q = z > 0 && z < h ? 1 : 0;
    const k = 1 + q * (0.09 * Math.sin(t * 2 + semilla) + 0.06 * Math.sin(t * 3 + semilla * 2.3 + z * 4)); p.setXY(i, x * k, y * k); }
  return suavizar(g, 60);
}

// ───────────────────────── materiales ─────────────────────────
const GLSL = /* glsl */`
varying vec3 vPos; varying vec2 vIns;
float azar(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x*7.13+p.y); }
float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(azar(i),azar(i+vec2(1,0)),f.x),mix(azar(i+vec2(0,1)),azar(i+vec2(1,1)),f.x),f.y); }
float lejos(vec2 p){ vec2 w=fwidth(p); return 1.-smoothstep(.35,1.,max(w.x,w.y)); }   // el detalle se apaga antes de titilar
vec3 relieve(vec3 N, float dx, float dy){ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,N), r2=cross(N,sx); float d=dot(sx,r1); return normalize(abs(d)*N-sign(d)*(dx*r1+dy*r2)); }
`;
// Luz ambiente con sombras reales: con la cámara quieta, cada muestra ilumina desde una dirección distinta de la esfera y
// la segunda luz (`sonda`) dice qué piezas tapan. El promedio es la oclusión verdadera, difusa y de reflejo.
const SONDA = /* glsl */`
#if NUM_DIR_LIGHT_SHADOWS > 1
if (uSonda > .5) { vec3 D = directionalLights[1].direction, Rr = normalize(reflect(-normalize(vViewPosition), normal)+normal*.5); float vis = 1.;
  if (receiveShadow) vis = getShadow(directionalShadowMap[1], directionalLightShadows[1].shadowMapSize, 1., directionalLightShadows[1].shadowBias, directionalLightShadows[1].shadowRadius, vDirectionalShadowCoord[1]);
  reflectedLight.indirectDiffuse *= 4.*vis*max(0.,dot(normal,D)); reflectedLight.indirectSpecular *= mix(1., 4.*vis*max(0.,dot(Rr,D)), .8); }
#endif
`;
function inyectar(m, { u = {}, pars = '', color = '', rug = '', normal = '', luz = '', salida = '' }) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uSonda: m.userData.sonda });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPos; varying vec2 vIns;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPos = position; vIns = vec2(0.);\n#ifdef USE_INSTANCING\n vIns = instanceMatrix[3].xy;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nuniform float uSonda;\n' + GLSL + pars)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + rug)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + SONDA + luz);
    if (salida) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + salida);
  };
  const clave = [pars, color, rug, normal, luz, salida].join('|'); m.customProgramCacheKey = () => clave; return m;
}
const TRANSLUCIDO = k => `{ float q = 1.-abs(dot(normal, normalize(vViewPosition))); reflectedLight.indirectDiffuse *= 1.+${k.toFixed(2)}*q*q; }`;

// Mapas de uso, comunes a todos los materiales. `gMetal` usa tres planos: sirve para cualquier pieza sin coordenadas propias.
const USO = /* glsl */`
uniform sampler2D uRayas, uVelo, uPolvo, uMetal; uniform float uUso;
vec2 uvCaja(vec2 p){ return (p+vec2(36.25,56.5))/vec2(72.5,113.); }
vec2 dif(sampler2D t, vec2 u){ vec2 a=dFdx(u), b=dFdy(u); float h=texture2D(t,u).r; return vec2(textureGrad(t,u+a,a,b).r-h, textureGrad(t,u+b,a,b).r-h); }
vec2 uvM(float mm){ vec3 n = abs(normalize(cross(dFdx(vPos),dFdy(vPos)))); vec2 s = vIns*vec2(.137,.211);
  return ((n.z>.6 ? vPos.xy : n.x>n.y ? vPos.yz : vPos.xz)/mm)+s; }
`;
function crearMateriales(cfg, tex, movil) {
  const naranja = cfg.modelo === 'naranja', proMicro = !!cfg.micro, M = { sonda: { value: 0 }, uRayos: { value: movil ? 2 : 4 }, uRebotes: { value: movil ? 3 : 8 } }, F = o => { const m = new T.MeshPhysicalMaterial(o); m.userData.sonda = M.sonda; return inyectar(m, {}); };
  const uUso = { uRayas: { value: tex.rayas }, uVelo: { value: tex.velo }, uPolvo: { value: tex.polvo }, uMetal: { value: tex.metal }, uUso: { value: cfg.uso } };
  const gastar = (m, o) => inyectar(m, { ...o, u: { ...uUso, ...o.u }, pars: USO + (o.pars || '') });
  // polvo apoyado sobre lo que mira hacia arriba; p en coordenadas de la caja
  const POLVO = (p, k) => `{ float pv = texture2D(uPolvo, uvCaja(${p})).r*uUso*${k}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5,.49,.47), pv); roughnessFactor = mix(roughnessFactor, .95, pv); metalnessFactor *= 1.-pv; }`;
  const placa = (t, ao) => gastar(F({ color: 0xffffff, roughness: 0.4 }), {
    u: { uT: { value: t }, uAO: { value: ao } }, pars: 'uniform sampler2D uT; uniform sampler2D uAO;\n',
    color: `vec2 uvP = vec2((vPos.x+29.)/58., (vPos.y-(${(ly(cfg.placa.y + cfg.placa.alto)).toFixed(3)}))/94.); vec3 cap = texture2D(uT, uvP).rgb;
      float met = smoothstep(.3,.7,cap.b);
      diffuseColor.rgb = mix(mix(mix(vec3(.0125), vec3(.0205), cap.r), vec3(.66), cap.g), vec3(.72,.72,.71), met);`,
    rug: `{ float g = (ruido(vPos.xy*9.)-.5)*lejos(vPos.xy*9.); roughnessFactor = mix(mix(.34+.05*cap.r+.05*g, .62, cap.g), .3, met); metalnessFactor = met; roughnessFactor += texture2D(uVelo, uvCaja(vPos.xy)).r*.3*uUso; }` + POLVO('vPos.xy', '.6'),
    normal: `{ vec2 a = dFdx(uvP), b = dFdy(uvP); float h0 = cap.r+cap.g*.35+cap.b*.3; vec3 cx = texture2D(uT, uvP+a).rgb, cy = texture2D(uT, uvP+b).rgb;
      normal = relieve(normal, (cx.r+cx.g*.35+cx.b*.3-h0)*.03, (cy.r+cy.g*.35+cy.b*.3-h0)*.03); vec2 r = dif(uRayas, uvCaja(vPos.yx*vec2(.6,1.))); normal = relieve(normal, r.x*.006*uUso, r.y*.006*uUso); }`,
    luz: ao ? '{ float o = texture2D(uAO, uvP).r; o = mix(1., o, .95*(1.-uSonda)); reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o*o; }' : 'reflectedLight.indirectSpecular *= .8;',
  });
  M.placaFrente = placa(tex.frente, tex.ao); M.placaDorso = placa(tex.dorso, null);
  M.placaCanto = inyectar(F({ color: 0x77736a, roughness: 0.75 }), {
    color: `{ float s = vPos.x+vPos.y, hilo = ruido(vec2(s*2.3+floor(vPos.z*6.)*7.3, vPos.z*13.)), punto = smoothstep(.55,.8,ruido(vec2(s*5.,vPos.z*15.)));   // tejido de fibra de vidrio
      diffuseColor.rgb *= mix(1., .55+.6*hilo+.75*punto*step(.3,fract(vPos.z*3.)), lejos(vec2(s*5.,vPos.z*13.))*.9+.1); }` });
  // rasguños de la máscara de soldadura: se ven claros, y brillan según el ángulo
  const RASGUNO = p => `{ vec2 ub = uvCaja(${p}), uf = ${p}/15.; float ra = clamp((.6-texture2D(uRayas, ub).r)*1.8,0.,1.), rf = clamp((.56-texture2D(uMetal, uf).r)*2.6,0.,1.)*smoothstep(.35,.75,ruido(${p}*.22+4.));
      float bx = smoothstep(.7,.0,9.-abs(vPos.x))+smoothstep(.7,.0,16.5-abs(vPos.y)); float gb = bx*smoothstep(.35,.8,ruido(vPos.xy*2.7));   // cantos gastados
      float ma = (ra*1.5+rf*1.1+gb*.6)*uUso*(1.-met); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13,.128,.122), clamp(ma,0.,.8)); roughnessFactor += ma*.25+texture2D(uVelo, ub).r*.35*uUso; }`;
  const relBit = (p, t) => `{ vec2 a = dFdx(uvP), b = dFdy(uvP); vec3 ca = texture2D(${t},uvP+a).rgb-cap, cb = texture2D(${t},uvP+b).rgb-cap; normal = relieve(normal, ca.r*.010+ca.b*.09, cb.r*.010+cb.b*.09); vec2 r = dif(uRayas, uvCaja(${p}))*.014+dif(uMetal, ${p}/15.)*.006; normal = relieve(normal, r.x*uUso, r.y*uUso); }`;
  M.bitcDorso = gastar(F({ color: 0xffffff, roughness: 0.4 }), { u: { uT: { value: tex.bitcDorso } }, pars: 'uniform sampler2D uT;\n',
    color: 'vec2 uvP = vec2(.5-vPos.x/18., (vPos.y+16.5)/33.); vec3 cap = texture2D(uT, uvP).rgb; float met = smoothstep(.3,.7,cap.b); diffuseColor.rgb = mix(mix(mix(vec3(.0125), vec3(.022), cap.r), vec3(.66), cap.g), vec3(.75), met);',
    rug: 'roughnessFactor = mix(.38, .28, met); metalnessFactor = met;' + RASGUNO('(vPos.xy*1.3+vec2(9.,-20.))') });
  M.bitc = gastar(F({ color: 0xffffff, roughness: 0.42, specularIntensity: 0.6 }), {
    u: { uT: { value: tex.bitc }, uLed: M.uLed = { value: 0 }, uLedC: { value: new T.Color(cfg.led.color) } }, pars: 'uniform sampler2D uT; uniform float uLed; uniform vec3 uLedC;\n',
    color: `vec2 uvP = vec2((vPos.x+9.)/18., (vPos.y+16.5)/33.); vec3 cap = texture2D(uT, uvP).rgb; float met = smoothstep(.3,.7,cap.b);
      diffuseColor.rgb = mix(mix(mix(vec3(.0085), vec3(.0125), cap.r), vec3(.6), cap.g), vec3(.70,.685,.65), met);`,
    rug: 'roughnessFactor = mix(mix(.36,.6,cap.g), 0.24+.3*ruido(vPos.xy*5.), met); metalnessFactor = met;' + RASGUNO('(vPos.xy*1.3+vec2(-9.,24.))') + POLVO('vPos.xy+vec2(-8.85,34.)', '.6'),
    normal: relBit('(vPos.xy*1.3+vec2(-9.,24.))', 'uT'),
    luz: 'reflectedLight.indirectSpecular /= 1.+.55*reflectedLight.indirectSpecular; ' + (proMicro ? [-1, 1].map(k => `{ float dl = length(vPos.xy-vec2(${(k * cfg.micro.led[0]).toFixed(1)},${(cfg.micro.alto / 2 - cfg.micro.led[1]).toFixed(1)})); totalEmissiveRadiance += uLedC*uLed*(.10*exp(-dl*dl*.16)+.35*exp(-dl*dl*1.6)); }`).join('') : 'float dl = length((vPos.xy-vec2(0.,-13.1))/vec2(1.25,1.)); totalEmissiveRadiance += uLedC*uLed*(.10*exp(-dl*dl*.35)+.35*exp(-dl*dl*2.2));'),
  });
  M.bitcCanto = F({ color: 0x68645c, roughness: 0.7 });
  M.acero = gastar(F({ color: new T.Color(0.67, 0.64, 0.585), metalness: 1, roughness: 0.3 }), {
    rug: `vec2 q = vPos.xy+vIns*3.7; float gr = ruido(q*vec2(3.,2.6))*.6+ruido(q*vec2(11.,9.))*.4*lejos(q*11.); roughnessFactor += (gr-.5)*.10;
      float mota = smoothstep(.74,.9,ruido(q*6.5+3.))*lejos(q*6.5); roughnessFactor += mota*.045; diffuseColor.rgb *= 1.-.05*mota-.05*(gr-.5);
      vec2 um = uvM(24.); float hm = texture2D(uMetal, um).r; roughnessFactor += (.62-hm)*.5*uUso; diffuseColor.rgb *= 1.-.5*(.62-hm)*uUso;
      float orilla = max(abs(vPos.x), abs(vPos.y)); float roce = smoothstep(5.35,5.95,orilla)*step(3.,vPos.z)*uUso; roughnessFactor = mix(roughnessFactor, .2, roce*.6*ruido(q*3.));   // canto pulido por el uso
      diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.93,.9,.84), vec3(1.03,1.03,1.05), ruido(vIns*.37+q*.12)), uUso);` + POLVO('vPos.xy+vIns', '.45'),
    normal: `{ float techo = step(3.5, vPos.z); vec2 c = q*vec2(1.6,34.), d = vec2(ruido(c+dFdx(c))-ruido(c), ruido(c+dFdy(c))-ruido(c)); normal = relieve(normal, d.x*.0022*lejos(c)*techo, d.y*.0022*lejos(c)*techo);
      vec2 r = dif(uMetal, um); normal = relieve(normal, r.x*.016*uUso, r.y*.016*uUso);
      vec2 o = vPos.xy*.21+vIns; vec2 ab = vec2(ruido(o+dFdx(o))-ruido(o), ruido(o+dFdy(o))-ruido(o)); normal = relieve(normal, ab.x*.09*uUso*techo, ab.y*.09*uUso*techo); }`,   // chapa estampada: nunca del todo plana
    luz: 'reflectedLight.directSpecular *= .4; reflectedLight.indirectSpecular /= 1.+.45*reflectedLight.indirectSpecular;' });   // los reflejos fuertes se comprimen: no se queman
  M.metalPot = gastar(F({ color: new T.Color(0.68, 0.655, 0.615), metalness: 1, roughness: 0.38 }), {
    rug: 'vec2 um = uvM(17.); roughnessFactor += (ruido(vPos.xy*5.+vPos.z*vec2(4.,3.))-.5)*.08+(.62-texture2D(uMetal, um).r)*.5*uUso;',
    normal: '{ vec2 r = dif(uMetal, um); normal = relieve(normal, r.x*.018*uUso, r.y*.018*uUso); }',
    luz: '{ float o = mix(1., mix(.45, 1., smoothstep(4.6, 7., length(vPos.xy))), step(6.6, vPos.z)); reflectedLight.indirectSpecular *= o; reflectedLight.directSpecular *= .3*o; reflectedLight.indirectSpecular /= 1.+.45*reflectedLight.indirectSpecular; }' });
  M.usb = gastar(F({ color: new T.Color(0.79, 0.775, 0.75), metalness: 1, roughness: 0.17 }), { rug: 'vec2 um = uvM(15.); roughnessFactor += (ruido(vPos.xy*1.3)-.5)*.08+(.62-texture2D(uMetal, um).r)*.45*uUso;',
    normal: '{ vec2 r = dif(uMetal, um); normal = relieve(normal, r.x*.011*uUso, r.y*.011*uUso);\n      #define HOYO(p) (.085*exp(-dot((vec2(abs((p).x)-1.5,(p).y-2.5))*vec2(1.5,2.6),(vec2(abs((p).x)-1.5,(p).y-2.5))*vec2(1.5,2.6)))*step(1.,vPos.z))\n      float hh = HOYO(vPos.xy); normal = relieve(normal, HOYO(vPos.xy+dFdx(vPos.xy))-hh, HOYO(vPos.xy+dFdy(vPos.xy))-hh); }', luz: 'reflectedLight.indirectSpecular /= 1.+.45*reflectedLight.indirectSpecular;' });
  M.estano = gastar(F({ color: new T.Color(0.66, 0.655, 0.635), metalness: 1, roughness: 0.2 }), {
    rug: 'roughnessFactor += (ruido(vPos.xy*4.+vIns)-.4)*.3; diffuseColor.rgb *= 1.-.35*uUso*smoothstep(.45,.8,ruido(vPos.xy*2.+vPos.z*2.+vIns*1.7));',
    normal: '{ vec2 o = vPos.xy*3.+vPos.z*2.+vIns; normal = relieve(normal, (ruido(o+dFdx(o))-ruido(o))*.05*uUso*lejos(o), (ruido(o+dFdy(o))-ruido(o))*.05*uUso*lejos(o)); }' });
  const plastico = (color, r) => gastar(F({ color, roughness: r }), { rug: 'vec2 um = uvM(9.); roughnessFactor += (.62-texture2D(uMetal, um).r)*.4*uUso; diffuseColor.rgb *= 1.+.5*(ruido(vPos.xy*1.7+vIns)-.4)*uUso;',
    normal: '{ vec2 o = vPos.xy*14.+vPos.z*11.; float l = lejos(o)*.004*uUso; normal = relieve(normal, (ruido(o+dFdx(o))-ruido(o))*l, (ruido(o+dFdy(o))-ruido(o))*l); }' });
  M.negro = plastico(0x0d0d0e, 0.48); M.negroMate = plastico(0x121213, 0.62);
  M.chip = gastar(F({ color: 0x1d1d1f, roughness: 0.62 }), { rug: `vec2 um = vPos.xy/11.+.3; float rf = clamp((.56-texture2D(uMetal, um).r)*2.6,0.,1.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13), rf*.5*uUso); roughnessFactor += (ruido(vPos.xy*1.2)-.5)*.16-rf*.15*uUso;` + POLVO('vPos.xy+vec2(-8.85,27.1)', '.7'),
    normal: '{ vec2 o = vPos.xy*13.; float l = lejos(o)*.005; normal = relieve(normal, (ruido(o+dFdx(o))-ruido(o))*l, (ruido(o+dFdy(o))-ruido(o))*l); vec2 r = dif(uMetal, um); normal = relieve(normal, r.x*.006*uUso, r.y*.006*uUso); }' });
  M.fusible = plastico(0x2a211b, 0.42); M.capacitor = plastico(0x77716a, 0.45);
  M.calco = (color, opacity) => { const m = F({ color, opacity, roughness: 0.75, alphaMap: tex.marcas, transparent: true, depthWrite: false }); m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; return m; };
  M.eje = F({ color: 0x08080a, roughness: 0.3 });
  M.hueco = new T.MeshBasicMaterial({ color: 0x020202 });
  M.tinta = F({ color: 0x050505, roughness: 0.6 });
  M.embolo = gastar(F({ color: new T.Color(0.715, 0.71, 0.685), roughness: 0.3 }), { pars: 'uniform mat3 normalMatrix;\n',
    rug: `diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.01,1.,.965), vec3(.985,1.,1.015), azar(vIns*.31)), uUso); vec2 um = uvM(19.); roughnessFactor += ((.62-texture2D(uMetal, um).r)*.35+texture2D(uVelo, uvCaja(vPos.xy*2.6+vIns)).r*.3)*uUso;` + POLVO('vPos.xy+vIns', '.3'),
    normal: `{ vec2 rr = dif(uMetal, um); normal = relieve(normal, rr.x*.004*uUso, rr.y*.004*uUso); float r = length(vPos.xy), c = r*9.; normal = relieve(normal, (ruido(vec2(c+dFdx(c),1.))-ruido(vec2(c,1.)))*.0018*lejos(vec2(c)), (ruido(vec2(c+dFdy(c),1.))-ruido(vec2(c,1.)))*.0018*lejos(vec2(c))); }`,
    luz: TRANSLUCIDO(0.35) + `{ float r = length(vPos.xy); reflectedLight.indirectDiffuse *= 1.-.16*smoothstep(2.9,3.6,r);
      #if NUM_DIR_LIGHTS > 0
        // torneado concéntrico: brillo satinado en forma de moño
        if (r > .2) { vec3 tg = normalize(normalMatrix*vec3(-vPos.y,vPos.x,0.)), hh = normalize(directionalLights[0].direction+normalize(vViewPosition)); float th = dot(tg,hh); reflectedLight.directSpecular += .085*pow(max(0.,1.-th*th),22.)*step(4.,vPos.z)*smoothstep(.2,1.,r); }
      #endif
      }` });
  // tornillos y tuercas: nailon blanco opaco; apenas translúcido en los bordes. Entre láminas naranjas toma su color.
  const nailon = (c, r) => gastar(F({ color: new T.Color(...c), roughness: r, ior: 1.53 }), {
    rug: 'vec2 um = uvM(21.); roughnessFactor += (.62-texture2D(uMetal, um).r)*.3*uUso; diffuseColor.rgb *= 1.-.07*uUso*ruido(vPos.xy*.9+vPos.z*.6+vIns);',
    normal: '{ vec2 rr = dif(uMetal, um); normal = relieve(normal, rr.x*.004*uUso, rr.y*.004*uUso); }',
    luz: TRANSLUCIDO(0.5) + (naranja ? 'reflectedLight.indirectDiffuse *= vec3(1.06,.86,.74);' : '') });
  M.nailon = nailon([0.83, 0.82, 0.79], 0.36); M.rosca = nailon([0.74, 0.73, 0.70], 0.42);
  M.perilla = gastar(F({ color: new T.Color(...(cfg.perilla.color || [0.775, 0.755, 0.705])), roughness: 0.24, ior: 1.5 }), {
    rug: `vec2 um = uvM(26.); roughnessFactor += ((.62-texture2D(uMetal, um).r)*.4 + .16*ruido(vPos.xy*.5+vPos.z*vec2(.4,.3)))*uUso; diffuseColor.rgb *= 1.-.10*uUso*smoothstep(3.,0.,vPos.z)-.05*uUso*ruido(vPos.xy*.6+vPos.z*.4);` + POLVO('vPos.xy+vec2(8.75,34.)', '.3'),
    normal: `{ vec2 rr = dif(uMetal, um); normal = relieve(normal, rr.x*.005*uUso, rr.y*.005*uUso); { vec2 g = vec2(atan(vPos.x,vPos.y)*42., vPos.z*7.)+vPos.xy*3.*step(14.99,vPos.z); float l = lejos(g)*.0035*uUso; normal = relieve(normal, (ruido(g+dFdx(g))-ruido(g))*l, (ruido(g+dFdy(g))-ruido(g))*l); } vec2 c = vec2(atan(vPos.x,vPos.y)*2.2, vPos.z*.33); if (abs(vPos.z-15.)<.01) c = vPos.xy*.32; float a = ruido(c); normal = relieve(normal, (ruido(c+dFdx(c))-a)*.02, (ruido(c+dFdy(c))-a)*.02); }`,
    luz: `{ float o = smoothstep(-1.5, 3.5, vPos.z); reflectedLight.indirectDiffuse *= mix(.62,1.,o); }` + TRANSLUCIDO(0.12) });
  M.perillaLinea = M.tinta;
  M.oro = gastar(F({ color: new T.Color(0.74, 0.69, 0.58), metalness: 1, roughness: 0.3 }), { rug: 'vec2 um = uvM(8.); roughnessFactor += (.62-texture2D(uMetal, um).r)*.4*uUso;', normal: '{ vec2 r = dif(uMetal, um); normal = relieve(normal, r.x*.008*uUso, r.y*.008*uUso); }', luz: 'reflectedLight.indirectSpecular /= 1.+.55*reflectedLight.indirectSpecular; ' });
  M.ceramica = F({ color: 0x2a2521, roughness: 0.6 });
  M.fosforo = F({ color: new T.Color(0.80, 0.74, 0.30), roughness: 0.4, emissive: new T.Color(cfg.led.color), emissiveIntensity: 0 });
  M.blanco = F({ color: 0xcfcfc8, roughness: 0.5 });

  // Acrílico: cada superficie se compone sobre lo que hay detrás. El reflejo se suma entero; `velo` es lo que tapa.
  // Los cantos trazan el rayo dentro de la lámina (rebotes internos, hueco de la placa, tornillos): de ahí salen los
  // tramos partidos claros y oscuros del acrílico real. `ext`: caras en contacto con el aire; las internas casi no reflejan.
  const V = [CURVAS.ventana, CURVAS.ventanaTapa].map(c => { const p = c.map(q => q.slice(-2)), X = p.map(q => lx(q[0])), Y = p.map(q => ly(q[1])); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)].map(v => v.toFixed(3)).join(','); });
  const [x0, x1] = cfg.tornillos.x.map(lx), [y0, y1] = cfg.tornillos.y.map(ly), P = cfg.placa, E = naranja ? cfg.laminas.espesor : 2, zU = naranja ? (cfg.laminas.n - 1) * E : 6;
  const TRAZO = /* glsl */`
    vec3 aObj(vec3 w){ return vec3(w.x,-w.z,w.y); }
    vec3 cielo(vec3 o, float r){ return min(textureLod(envMap, envMapRotation*normalize(vec3(o.x,o.z,-o.y)), roughnessToMip(r)).rgb*envMapIntensity, vec3(1.5)); }
    float gL;   // camino recorrido dentro del material, en mm
    vec4 trazar(vec3 p, vec3 d){
      gL = 0.; float z0 = clamp(floor(p.z*${(1 / E).toFixed(5)})*${E.toFixed(1)}, 0., ${zU.toFixed(1)}); vec4 w = ${naranja ? `vec4(${V[0]})` : `z0 > 5. ? vec4(${V[1]}) : vec4(${V[0]})`}; d += vec3(1e-5); p += d*.02;
      for (int i = 0; i < uRebotes; i++) {
        vec3 s = sign(d), tt = max((vec3(s.xy*vec2(36.25,56.5), z0+(s.z > 0. ? ${E.toFixed(1)} : 0.))-p)/d, 0.); int k = 0;
        float t = min(tt.x, min(tt.y, tt.z)); vec3 n = t == tt.x ? vec3(-s.x,0.,0.) : t == tt.y ? vec3(0.,-s.y,0.) : vec3(0.,0.,-s.z);
        if (z0 > 1.${naranja ? ` && z0 < ${(zU - 0.5).toFixed(1)}` : ''}) { vec2 a = (w.xy-p.xy)/d.xy, b = (w.zw-p.xy)/d.xy, mn = min(a,b), mx = max(a,b); float e = max(mn.x,mn.y);
          if (e > (i == 0 ? .25 : 0.) && e < min(mx.x,mx.y) && e < t) { t = e; k = 1; n = mn.x > mn.y ? vec3(-s.x,0.,0.) : vec3(0.,-s.y,0.); } }
        vec2 c = vec2(p.x+d.x*3. > 0. ? ${x1.toFixed(3)} : ${x0.toFixed(3)}, p.y+d.y*3. > 0. ? ${y0.toFixed(3)} : ${y1.toFixed(3)}), m = p.xy-c;   // tornillo más próximo
        float A = dot(d.xy,d.xy), B = dot(m,d.xy), D = B*B-A*(dot(m,m)-2.1);
        if (D > 0.) { float q = (-B-sqrt(D))/A; if (q > 0. && q < t) { gL += q; vec3 h = vec3(normalize(m+d.xy*q),0.); return vec4((.2+.75*cielo(h,.6))*(.92+.08*sin((p.z+d.z*q)*14.)), .9); } }   // nailon blanco
        gL += t; p += d*t; vec3 r = refract(d, n, 1.49);
        if (dot(r,r) < .5) { d = reflect(d, n); p += d*.001; continue; }            // reflexión total
        if (k == 1) {                                                                // sale al hueco donde está la placa
          if (p.z > ${(P.zSup - P.espesor).toFixed(2)} && p.z < ${P.zSup.toFixed(2)}) return vec4(vec3(.13,.125,.11)*(.65+.7*ruido(vec2((p.x+p.y)*1.9+floor(p.z*5.)*3.7, p.z*11.))), .95);
          float w = p.z < ${naranja ? P.zSup.toFixed(1) : '5.'} ? smoothstep(-.13, .05, r.z) : smoothstep(.13, -.05, r.z);   // gradual: a ras del hueco el corte duro titila
          return mix(vec4(cielo(r, .28)*1.1, .72), vec4(vec3(.012)+.05*cielo(reflect(r,vec3(0.,0.,1.)),.4), .94), w);
        }
        return vec4(cielo(r, .28)*1.1, .38);
      }
      return vec4(cielo(d, .5)*.9, .4);
    }`;
  const mezcla = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor };
  const NAR = new T.Color(1, 0.27, 0.012), tono = naranja ? NAR : 0xffffff;
  const acrCara = (velo, ext) => gastar(F({ color: tono, roughness: 0.03, ior: 1.49, ...mezcla }), {
    rug: `vec2 uc = uvCaja(vPos.xy*(vPos.z < 1. ? vec2(-1.,1.) : vec2(1.))${ext < 1 ? '.yx*vec2(.6,1.)' : ''}); float gs = texture2D(uVelo, uc).r*uUso, ra = clamp((.6-texture2D(uRayas, uc).r)*1.8,0.,1.)*uUso, pv = texture2D(uPolvo, uc).r*uUso;
      roughnessFactor += gs*.42+ra*.25;`,
    normal: `{ vec2 r = dif(uRayas, uc); normal = relieve(normal, r.x*.02*uUso, r.y*.02*uUso); vec2 o = vPos.xy*.09;   // la plancha colada ondula apenas
      normal = relieve(normal, (ruido(o+dFdx(o))-ruido(o))*.03*uUso, (ruido(o+dFdy(o))-ruido(o))*.03*uUso); }`,
    salida: `
      float nv = abs(dot(normal, normalize(vViewPosition))), Fr = (.04+.96*pow(1.-nv, 5.))*${ext.toFixed(2)}, v = ${velo.toFixed(3)}+(gs*.075+ra*.16+pv*.55)*${(0.3 + 0.7 * ext).toFixed(2)};
      vec3 sp = totalSpecular/(1.+totalSpecular*.7);
      gl_FragColor = vec4(reflectedLight.indirectDiffuse*v + sp*${ext.toFixed(2)}*(gl_FrontFacing?1.:.4), clamp(v+Fr*.8, 0., 1.));` });
  const acrCanto = velo => {
    const m = gastar(F({ color: tono, roughness: 0.1, ior: 1.49, ...mezcla }), { u: { uTapa: { value: velo }, uRayos: M.uRayos, uRebotes: M.uRebotes }, pars: 'uniform float uTapa; uniform int uRayos, uRebotes;\n' + TRAZO,
      normal: `float per = abs(normal.x)+vPos.x+vPos.y; { per = vPos.x+vPos.y; vec2 c = vec2(per*5.5, vPos.z*.4), e = vec2(per*1.3, vPos.z*.25), h = vec2(per*17., vPos.z*.8);   // estrías verticales del corte láser
        float dx = (ruido(c+dFdx(c))-ruido(c))*.0036*lejos(c)+(ruido(e+dFdx(e))-ruido(e))*.018+(ruido(h+dFdx(h))-ruido(h))*.0008*lejos(h), dy = (ruido(c+dFdy(c))-ruido(c))*.0036*lejos(c)+(ruido(e+dFdy(e))-ruido(e))*.018+(ruido(h+dFdy(h))-ruido(h))*.0008*lejos(h);
        normal = relieve(normal, dx*(.3+.7*uUso), dy*(.3+.7*uUso)); }`,
      salida: `
        vec3 Va = normalize(vViewPosition); float nv = abs(dot(normal, Va)), Fr = .04+.96*pow(1.-nv, 5.), bis = smoothstep(.02,.3,abs(vBis)), sup = step(0., vBis);
        vec3 sp = totalSpecular/(1.+totalSpecular*.55);${naranja ? ' sp *= gl_FrontFacing ? vec3(.6) : vec3(.2,.05,.002);   // canto lejano: su brillo llega teñido por la lámina' : ''}
        vec4 q; if (gl_FrontFacing && bis < .6) {
          vec3 dr = normalize(refract(aObj(transformDirectionByInverseViewMatrix(-Va, viewMatrix)), aObj(transformDirectionByInverseViewMatrix(normal, viewMatrix)), .671)), ax = dFdx(vPos), ay = dFdy(vPos);
          // una sola llamada a trazar(): cada copia suma segundos de compilación. Quieta alcanza una muestra: suaviza la acumulación
          int n = uSonda > .5 ? 1 : uRayos; q = vec4(0.);
          for (int i = 0; i < n; i++) { float f = float(i); vec3 o = n == 1 ? vec3(0.) : ax*((f+.5)/float(n)-.5)+ay*(fract(f*.5+.25)-.5+.125*(f-.5*float(n-1))); vec4 t = trazar(vPos+o, dr); ${naranja ? 't = vec4(t.rgb*exp(-(gL+4.)*vec3(.003,.15,.5)), .96);' : ''} q += vec4(t.rgb*t.a, t.a); }
          q.rgb /= max(q.a, .001); q.a /= float(n);
        } else { vec3 rr = refract(-Va, normal, .671); q = vec4(min(cielo(aObj(transformDirectionByInverseViewMatrix(normalize(rr), viewMatrix)), .35), vec3(.8)), uTapa)${naranja ? '; q.rgb *= vec3(1.,.22,.02); q.a = .8' : ''}; }
        q.a *= mix(1., ${naranja ? '.8' : '.5'}, step(dot(vPos.xy, aObj(transformDirectionByInverseViewMatrix(normal, viewMatrix)).xy), 0.));   // paredes de la ventana: más tenues
        ${naranja ? 'q.rgb += reflectedLight.indirectDiffuse*.42;   // el pigmento devuelve luz desde adentro' : 'q.rgb *= vec3(.95,.968,.958);'}
        // filo: mellas y roce, blanquean el acrílico
        float mn = floor(vPos.z*.5+.5)*9.; float mella = smoothstep(.62,.95,ruido(vec2(per*.31, mn)))*smoothstep(.35,.9,ruido(vec2(per*4.3, mn+vPos.z*5.)))*bis*uUso;
        q.a = mix(q.a, q.a*.8, bis); q = mix(q, vec4(${naranja ? 'vec3(.8,.34,.1)' : 'vec3(.6)'}, .7), mella*.6);
        gl_FragColor = vec4(q.rgb*q.a + sp*(.9+.5*bis*sup), clamp(q.a+Fr*(1.-q.a), 0., 1.));` });
    const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s);
      s.vertexShader = s.vertexShader.replace('varying vec2 vIns;', 'varying vec2 vIns; varying float vBis;').replace('vIns = vec2(0.);', 'vIns = vec2(0.); vBis = normal.z;');
      s.fragmentShader = s.fragmentShader.replace('varying vec2 vIns;', 'varying vec2 vIns; varying float vBis;'); };
    return m;
  };
  if (cfg.acrilico.modo === 'transmision') M.acrCara = M.acrInterna = M.acrCanto = M.acrCantoBase = M.acrCantoCav = F({ color: 0xffffff, roughness: 0.04, transmission: 1, thickness: 2, ior: 1.49 });
  else if (!cfg.modelo) { M.acrCara = acrCara(0.012, 1); M.acrInterna = acrCara(0.006, 0.1); M.acrCantoBase = acrCanto(0.4); M.acrCanto = M.acrCantoCav = acrCanto(0.13); }
  if (naranja) {
    M.acrCara = acrCara(0.05, 1); M.acrInterna = acrCara(0.03, 0.1); M.acrCanto = acrCanto(0.4);
    // el color del acrílico multiplica lo que tiene detrás; más oblicuo, más camino, más saturado
    M.tinte = (...c) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: { c: { value: new T.Vector3(...c) } },
      vertexShader: 'varying vec3 n, v; void main(){ vec4 p = modelViewMatrix*vec4(position,1.); n = normalMatrix*normal; v = -p.xyz; gl_Position = projectionMatrix*p; }',
      fragmentShader: 'varying vec3 n, v; uniform vec3 c; void main(){ float k = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(pow(c, vec3(1./sqrt(1.-(1.-k*k)/2.22))), 1.); }' });
    // el fondo del sitio, pintado detrás de la pieza: sin esto el acrílico no tendría qué teñir (el lienzo es transparente)
    M.fondo = new T.ShaderMaterial({ depthWrite: false, depthTest: false, toneMapped: false, uniforms: { c: { value: Array.from({ length: 10 }, () => new T.Vector3()) }, p: { value: new Float32Array(10) }, n: { value: 1 }, alto: { value: 1 } },
      vertexShader: 'void main(){ gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 c[10]; uniform float p[10], alto; uniform int n; void main(){ float t = 1.-gl_FragCoord.y/alto; vec3 q = c[0];
        for (int i = 1; i < n; i++) q = mix(q, c[i], clamp((t-p[i-1])/max(1e-4, p[i]-p[i-1]), 0., 1.));
        q = mix(q/12.92, pow((q+.055)/1.055, vec3(2.4)), step(.04045, q));
        float g = max(q.r, max(q.g, q.b)); if (g > .76) q *= (.0576/(1.-min(g, .97))+.52)/g;            // inversa del mapeo Neutral: el fondo sale igual al de la página
        float m = min(q.r, min(q.g, q.b)); q += m < .04 ? .4*sqrt(max(m, 0.))-m : .04; gl_FragColor = vec4(q, 1.); }` });
    // tapa blanca: abajo recibe la luz naranja de la lámina
    M.capa = gastar(F({ color: new T.Color(0.80, 0.79, 0.765), roughness: 0.3, ior: 1.5 }), {
      rug: 'vec2 um = uvM(23.); roughnessFactor += ((.62-texture2D(uMetal, um).r)*.35+ruido(vPos.xy*.35+vIns*.7+vPos.z*.2)*.08)*uUso;' + POLVO('vPos.xy+vIns+vPos.z*vec2(.8,.6)', '.25'),
      normal: '{ vec2 rr = dif(uMetal, um); normal = relieve(normal, rr.x*.004*uUso, rr.y*.004*uUso); }',
      luz: 'reflectedLight.indirectDiffuse *= mix(vec3(1.05,.52,.26), vec3(1.), smoothstep(10.6, 13.2, vPos.z));' + TRANSLUCIDO(0.2) });
  }
  if (cfg.modelo === 'cassette') {
    const K = cfg.estuche, a = [lx(K.x), ly(K.y + K.alto), 0], b = [lx(K.x + K.ancho), ly(K.y), K.z], v3g = q => `vec3(${q.map(n => n.toFixed(3)).join(',')})`;
    // poliestireno fumé: la absorción sale del camino del rayo dentro de la cáscara. De frente apenas oscurece; de canto, casi negro
    const fume = fina => gastar(F({ color: 0xffffff, roughness: 0.045, ior: 1.59, ...mezcla, side: T.FrontSide }), {
      pars: `vec3 aObj(vec3 w){ return vec3(w.x,-w.z,w.y); }
        vec3 cielo(vec3 o, float r){ return min(textureLod(envMap, envMapRotation*normalize(vec3(o.x,o.z,-o.y)), roughnessToMip(r)).rgb*envMapIntensity, vec3(1.5)); }
        vec2 losa(vec3 p, vec3 d, vec3 l, vec3 h){ vec3 a = (l-p)/d, b = (h-p)/d, m = min(a,b), M = max(a,b); return vec2(max(m.x,max(m.y,m.z)), min(M.x,min(M.y,M.z))); }\n`,
      rug: `vec2 uc = uvCaja(vPos.xy+vPos.z*vec2(.9,.7)); float gs = texture2D(uVelo, uc).r*uUso, ra = clamp((.6-texture2D(uRayas, uc).r)*1.8,0.,1.)*uUso, pv = texture2D(uPolvo, uc).r*uUso; roughnessFactor += gs*.3+ra*.25;`,
      normal: `{ vec2 r = dif(uRayas, uc); normal = relieve(normal, r.x*.014*uUso, r.y*.014*uUso); vec2 o = (vPos.xy+vPos.z)*.07; normal = relieve(normal, (ruido(o+dFdx(o))-ruido(o))*.04*uUso, (ruido(o+dFdy(o))-ruido(o))*.04*uUso); }`,
      salida: `
        vec3 Va = normalize(vViewPosition); float nv = abs(dot(normal, Va)), Fr = .052+.948*pow(1.-nv, 5.); vec3 nn = normalize(vNormal);
        vec3 d = normalize(refract(aObj(transformDirectionByInverseViewMatrix(-Va, viewMatrix)), aObj(transformDirectionByInverseViewMatrix(nn, viewMatrix)), .629))+vec3(1e-5); float L;
        ${fina ? 'L = 1./max(.12, abs(dot(d, aObj(transformDirectionByInverseViewMatrix(nn, viewMatrix)))));' : `L = max(0., losa(vPos, d, ${v3g(a)}, ${v3g(b)}).y);
        vec2 h = losa(vPos, d, ${v3g([a[0] + K.pared, a[1] + K.pared, K.piso])}, ${v3g([b[0] - K.pared, b[1] - K.pared, K.z - K.tapa])}); if (h.x > .02 && h.x < h.y) L = min(L, h.x);`}
        float Tr = exp(-L*${K.humo.toFixed(3)}), v = (gs*.05+ra*.10+pv*.4)*.6; vec3 sp = totalSpecular/(1.+totalSpecular*.6);
        gl_FragColor = vec4(cielo(d, .3)*vec3(.95,.96,1.)*(1.-Tr)*(.04+.12*exp(-L*.25)*smoothstep(2., 4., L)) + reflectedLight.indirectDiffuse*v + sp, clamp(1.-Tr*(1.-Fr*.8)*(1.-v), 0., 1.));` });
    M.fume = fume(false); M.fumeFino = fume(true);
    M.tintaBlanca = new T.MeshPhysicalMaterial({ color: new T.Color(0.86, 0.88, 0.88), roughness: 0.55, alphaMap: tex.serigrafia, transparent: true, depthWrite: false, side: T.DoubleSide });
    M.guia = inyectar(F({ color: new T.Color(0.9, 0.5, 0.02), roughness: 0.42, ior: 1.5 }), { luz: "reflectedLight.indirectDiffuse *= 1.7;" });
    M.capa = gastar(F({ color: new T.Color(0.80, 0.79, 0.765), roughness: 0.3, ior: 1.5 }), {
      rug: 'vec2 um = uvM(23.); roughnessFactor += ((.62-texture2D(uMetal, um).r)*.35+ruido(vPos.xy*.35+vIns*.7+vPos.z*.2)*.08)*uUso;' + POLVO('vPos.xy+vIns+vPos.z*vec2(.8,.6)', '.25'),
      normal: '{ vec2 rr = dif(uMetal, um); normal = relieve(normal, rr.x*.004*uUso, rr.y*.004*uUso); }',
      luz: 'reflectedLight.indirectDiffuse *= mix(2., 1., smoothstep(6.6, 8.6, vPos.z));' + TRANSLUCIDO(0.2) });
  }
  if (cfg.modelo === 'anterior') {
    const K = cfg.perilla, px = lx(cfg.pot.x).toFixed(2), py = ly(cfg.pot.y).toFixed(2);
    const grano = (esc, k) => `{ vec2 o = pq*${esc}; float l = lejos(o)*${k}; normal = relieve(normal, (ruido(o+dFdx(o))-ruido(o))*l, (ruido(o+dFdy(o))-ruido(o))*l); }`;
    // plano de proyección según la cara: `cn` es la normal geométrica de la pieza
    const PLANO = 'vec3 cn = abs(transformDirectionByInverseViewMatrix(normalize(vNormal), viewMatrix)).xzy; vec2 pq = cn.z>.6 ? vPos.xy : cn.x>cn.y ? vPos.yz+vec2(31.,7.) : vPos.xz+vec2(83.,19.);';
    // carcasa mineral oscura: poros alargados, muchos en los costados y pocos arriba
    M.carcasa = gastar(F({ color: 0x34353a, roughness: 0.72 }), {
      pars: `float poro(vec2 p, float dens){ vec2 c = floor(p), f = fract(p)-.5; float a = azar(c+3.7), b = azar(c+17.3), t = azar(c+41.9)*6.283;
          if (a > dens) return 0.; f -= (vec2(b, azar(c+9.1))-.5)*.5; f = mat2(cos(t),sin(t),-sin(t),cos(t))*f; f.x *= 1.+1.6*b; float R = .09+.24*azar(c+57.)*b;
          return 1.-smoothstep(R*.45, R, length(f)+.05*(ruido(p*7.)-.5)); }
        float poros(vec2 p, float k){ return max(poro(p*.3, .42*k*k), max(poro(p*.62+7., .34*k)*.85, poro(p*1.5+31., .18*k)*.5)); }`,
      color: PLANO + ` float kp = cn.z>.6 ? .42 : 1.; float po = poros(pq, kp); diffuseColor.rgb *= (.88+.24*ruido(pq*.35)+.10*(ruido(pq*6.)-.5))*(1.-.62*po);`,
      rug: `roughnessFactor += .2*po+(ruido(pq*2.)-.5)*.10; vec2 um = pq/24.; roughnessFactor -= clamp((.56-texture2D(uMetal, um).r)*1.6,0.,.22)*uUso;` + POLVO('pq', '.35'),
      normal: `{ vec2 ax = dFdx(pq), ay = dFdy(pq); float l = max(length(ax),length(ay)), k = .42*(1.-smoothstep(.25,.9,l)); normal = relieve(normal, -(poros(pq+ax,kp)-po)*k, -(poros(pq+ay,kp)-po)*k); }` + grano('5.', '.02'),
      luz: `{ float d = length(vPos.xy-vec2(${px},${py})), o = vPos.z > 11.9 ? mix(.35, 1., smoothstep(${(K.r - 2).toFixed(1)}, ${(K.r + 5).toFixed(1)}, d)) : 1.; if (max(abs(vPos.x)-33., abs(vPos.y)-53.5) < 0. && vPos.z > 2.5) o *= mix(.25, 1., smoothstep(12.2, 13.6, vPos.z));
        if (vPos.z > .06 && vPos.z < .9 && abs(vPos.x) < 28. && abs(vPos.y) < 48.) o *= mix(1., .6, smoothstep(.06, .75, vPos.z));   // fondo del sello
        if (vPos.y > ${(cfg.carcasa.alto / 2 - cfg.usb.hondo - 0.1).toFixed(2)} && abs(vPos.x-(${lx(cfg.usb.x).toFixed(2)})) < ${(cfg.usb.ancho / 2 + 0.02).toFixed(2)} && abs(vPos.z-${cfg.usb.z.toFixed(2)}) < ${(cfg.usb.alto / 2 + 0.02).toFixed(2)}) o *= mix(.12, 1., smoothstep(${(cfg.carcasa.alto / 2 - 2.2).toFixed(2)}, ${(cfg.carcasa.alto / 2).toFixed(2)}, vPos.y));   // adentro de los agujeros
        reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o;
        // vista desde abajo: luz rasante, para que se lea el golpe en seco
        float bajo = (1.-smoothstep(.9, 2.4, vPos.z))*smoothstep(.05, .45, transformDirectionByInverseViewMatrix(normalize(vViewPosition), viewMatrix).y*-1.);
        reflectedLight.indirectDiffuse += bajo*o*diffuseColor.rgb*(.45+3.2*pow(max(0., dot(normal, normalize(vec3(-.62,.68,.40)))), 1.4)); }` });
    // perilla: pintura mate, grano fino
    M.amarillo = gastar(F({ color: new T.Color(0.72, 0.74, 0.0), roughness: 0.55, ior: 1.45 }), { color: PLANO.replace('vPos.yz+vec2(31.,7.) : vPos.xz+vec2(83.,19.)', 'vec2(atan(vPos.y,vPos.x)*11.3, vPos.z) : vec2(atan(vPos.y,vPos.x)*11.3, vPos.z)') + ' diffuseColor.rgb *= .95+.1*ruido(pq*7.);',
      rug: 'vec2 um = pq/27.; roughnessFactor += (.62-texture2D(uMetal, um).r)*.3*uUso;', normal: grano('13.', '.006'),
      luz: 'reflectedLight.indirectDiffuse *= mix(.45, 1., smoothstep(-.5, 4., vPos.z));' });
    // tapa del botón: plástico negro brillante con roce fino
    M.tecla = gastar(F({ color: 0x070708, roughness: 0.09, ior: 1.52 }), { rug: 'vec2 um = uvM(23.); float ra = clamp((.6-texture2D(uRayas, uvCaja(vPos.xy*2.3+vIns)).r)*1.8,0.,1.)*uUso*step(13.4,vPos.z); roughnessFactor += (max(0.,.62-texture2D(uMetal, um).r)*.35+ruido(vPos.xy*.35+vIns*.7+vPos.z*.2)*.05)*uUso+ra*.12;' + POLVO('vPos.xy+vIns+vPos.z*vec2(.8,.6)', '.35'),
      normal: `{ vec2 c = vPos.xy*.23+fract(vIns*.37)*5.; float a = ruido(c), e = .05/max(1e-5, max(length(dFdx(c)),length(dFdy(c)))); normal = relieve(normal, (ruido(c+dFdx(c)*e)-a)*.03/e, (ruido(c+dFdy(c)*e)-a)*.03/e); }   // paso largo: con pasos de un píxel el redondeo dibuja curvas de nivel`,
      luz: `{ float o = smoothstep(8.4, 11.2, vPos.z); reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o;
        // la perilla se refleja en las tapas: rayo reflejado contra su cilindro
        vec3 V = normalize(vViewPosition), rw = transformDirectionByInverseViewMatrix(reflect(-V, normal), viewMatrix), d = vec3(rw.x,-rw.z,rw.y), p = vec3(vPos.xy+vIns-vec2(${px},${py}), vPos.z+${cfg.placa.zSup.toFixed(1)});
        float A = dot(d.xy,d.xy), B = dot(p.xy,d.xy), D = B*B-A*(dot(p.xy,p.xy)-${(K.r * K.r).toFixed(2)});
        if (D > 0. && B < 0.) { float t = (-B-sqrt(D))/A, z = p.z+d.z*t, w = max(fwidth(z), .02), en = smoothstep(${K.z0.toFixed(1)}-w, ${K.z0.toFixed(1)}+w, z)*(1.-smoothstep(${(K.z0 + K.alto).toFixed(1)}-w, ${(K.z0 + K.alto).toFixed(1)}+w, z))*o;
          float F = .043+.957*pow(1.-max(dot(V,normal),0.), 5.), n = dot(normalize(p.xy+d.xy*t), normalize(vec2(.45,.55)));
          reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(.72,.74,0.)*(.55+.35*n)*F*1.6, en); } }` });
  }
  return M;
}

// ───────────────────────── objeto ─────────────────────────
/** Montaje a mano: cada pieza queda apenas girada e inclinada, siempre igual para la misma posición. */
const torcer = (x, y, k) => { const a = n => { const s = Math.sin(x * 12.9898 + y * 78.233 + n * 37.719) * 43758.5453; return (s - Math.floor(s) - 0.5) * 2 * k * RAD; }; return new T.Matrix4().makeRotationFromEuler(new T.Euler(a(1) * 0.35, a(2) * 0.35, a(3))); };
function materialHalo(cfg, M, radio) {
  M.halo = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { k: M.uLed, c: { value: new T.Color(cfg.led.color) } },
    vertexShader: 'varying vec2 u; void main(){ u = position.xy; vec4 p = modelViewMatrix*vec4(0.,0.,0.,1.); p.xy += position.xy; p.z += .6; gl_Position = projectionMatrix*p; }',
    fragmentShader: `varying vec2 u; uniform float k; uniform vec3 c; void main(){ float r = length(u)/${radio.toFixed(1)}, f = max(0., 1.-r); vec3 l = c*k*(.42*f*f*f+.5*exp(-r*r*40.)*f); gl_FragColor = vec4(l, clamp(max(l.r,max(l.g,l.b)), 0., 1.)); }` });
}
function potenciometro(cfg, M, partes, g, malla) {
  const c = cfg.pot, Z = cfg.placa.zSup;
  // potenciómetro
  const pot = new T.Group(); pot.position.set(lx(c.x), ly(c.y), Z); g.add(pot);
  const w = c.x1 - c.x0, mx = (c.x0 + c.x1) / 2 - c.x, A = c.ancho;
  malla(unir(caja(w - 0.3, A - 0.8, c.alto - 0.6, mx, 0, 0.1, 0.12), ...[[-3.9, -3.9], [4.7, 3.9]].map(([x, y]) => torno([[0, 0], [0.55, 0], [0.55, 0.55], [0.45, 0.65], [0, 0.65]], 16).translate(x, y, c.alto - 0.05))), M.negro, undefined, 0, 0, pot);
  const ftop = rect(w, A, 0.5, T.Shape, mx, 0); ftop.holes.push(circulo(3.5));
  malla(unir(extruir(ftop, c.alto - 0.45, 0.45, 0.2, 4), ...[-1, 1].flatMap(s => [caja(w - 1, 0.4, c.alto - 1.7, mx, s * (A / 2 - 0.2), 1.45, 0.08), caja(3.4, 0.4, 1.6, 0, s * (A / 2 - 0.2), 0, 0.08)])), M.metalPot, undefined, 0, 0, pot);
  malla(unir(...[-2.5, 0, 2.5].flatMap(y => [caja(0.9, 0.9, 1.7, c.x1 - c.x + 0.9, y, 0, 0.1), caja(1.4, 0.9, 0.3, c.x1 - c.x + 0.5, y, 1.5, 0.08)])), M.estano, undefined, 0, 0, pot);
  const giratorio = partes.giratorio = new T.Group(); pot.add(giratorio);
  const D = new T.Shape(), pd = 1.5, ad = Math.acos(pd / 3); D.absarc(0, 0, c.rEje, ad - Math.PI / 2, 2 * Math.PI - ad - Math.PI / 2, false); D.closePath();
  const eje = malla(unir(extruir(circulo(3.42, 0, 0, T.Shape), c.alto - 0.6, 1, 0.12, 1, 24), extruir(circulo(c.rEje, 0, 0, T.Shape), c.alto, c.largoEje - c.plano - c.alto, 0.1, 1, 24), extruir(D, c.largoEje - c.plano - 0.2, c.plano + 0.2, 0.25, 2, 24)), M.eje, undefined, 0, 0, giratorio);
  eje.rotation.z = 3.73;   // cara plana según 17.54.49
  // perilla
  const k = geoPerilla(cfg.perilla), per = partes.perilla = new T.Group(); per.position.z = c.alto + cfg.perilla.aire; giratorio.add(per);
  partes.cuerpoPerilla = malla(k.cuerpo, M.perilla, undefined, 0, 0, per); malla(k.linea, cfg.perilla.linea2 ? M.blanco : M.tinta, undefined, 0, 0, per, false);
  M.paredLinea = new T.MeshPhysicalMaterial({ color: cfg.perilla.linea2 ? 0xb8b8b4 : 0x050505, roughness: 0.6, side: T.DoubleSide }); malla(k.pared, M.paredLinea, undefined, 0, 0, per, false);
  malla(new T.CircleGeometry(cfg.perilla.rBase - 0.5, 40).rotateX(Math.PI), M.negroMate, undefined, 0, 0, per).position.z = 0.3;

}
function* construir(cfg, M, partes) {
  const g = new T.Group(), carcasa = new T.Group(), Z = cfg.placa.zSup, m4 = new T.Matrix4();
  const malla = (geo, mat, x, y, z = 0, padre = g, sombra = true) => { const o = new T.Mesh(geo, mat); if (x !== undefined) o.position.set(lx(x), ly(y), z); o.castShadow = o.receiveShadow = sombra; padre.add(o); return o; };
  const varias = (geo, mat, pos, z = 0, padre = g, giro, sombra = true, mano = 0) => { const o = new T.InstancedMesh(geo, mat, pos.length); pos.forEach(([x, y, zz = 0], i) => { giro ? m4.makeRotationZ(giro(i)) : m4.identity(); if (mano) m4.premultiply(torcer(x, y, mano)); m4.setPosition(lx(x), ly(y), z + zz); o.setMatrixAt(i, m4); }); o.castShadow = o.receiveShadow = sombra; o.frustumCulled = false; padre.add(o); return o; };

  // acrílicos
  const e = cfg.caja.espesor, luz = cfg.caja.luzEntreCapas; partes.acrilicos = [];
  for (let i = 0; i < 4; i++) {
    const f = trazo(CURVAS.contorno, T.Shape, 0.045 * cfg.uso, i * 2.1); CURVAS.agujeros.forEach(a => f.holes.push(trazo(a)));
    if (i) f.holes.push(trazo(i === 3 ? CURVAS.ventanaTapa : CURVAS.ventana, T.Path, 0.03 * cfg.uso, i * 3.3));
    const o = malla(porCaras(extruir(f, i * e + luz / 2, e - luz, cfg.caja.bisel, 4, 12)), [i === 3 ? M.acrCara : M.acrInterna, i ? M.acrInterna : M.acrCara, [M.acrCantoBase, M.acrCantoCav, M.acrCanto, M.acrCanto][i]], undefined, 0, 0, carcasa, false);
    o.renderOrder = 10 + i; o.position.set(...[[0, 0], [0.07, -0.05], [-0.09, 0.06], [0.05, 0.1]][i].map(v => v * cfg.uso), 0); o.rotation.z = [0, 0.05, -0.07, 0.04][i] * RAD * cfg.uso; partes.acrilicos.push(o);
  }
  yield;
  // tornillos de nailon
  const t = cfg.tornillos, pt = t.x.flatMap(x => t.y.map(y => [x, y])), R = t.rCabeza, hc = t.altoCabeza;
  varias(geoCabeza(R, hc, t.cruz), M.nailon, pt, 8.02, carcasa, i => [0.6, 2.1, 1.1, 2.7][i]);
  varias(geoRosca(t.rRosca, -2.02 - t.sobresale, 8), M.rosca, pt, 0, carcasa, i => [0.3, 1.9, 4, 5.2][i], false);
  const hex = poligono(Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)].map(v => v * t.tuerca / Math.sqrt(3))), 0.5); hex.holes.push(circulo(t.rRosca - 0.05));
  varias(extruir(hex, 0, t.altoTuerca, 0.32, 4), M.nailon, pt, -2.02, carcasa, i => [0.2, 0.9, 0.5, 0.05][i]);

  // placa
  const p = cfg.placa, fp = rect(p.ancho - 2 * p.holgura, p.alto - 2 * p.holgura, p.radio, T.Shape, lx(p.x + p.ancho / 2), ly(p.y + p.alto / 2));
  p.agujeros.forEach(([x, y]) => fp.holes.push(circulo(p.rAgujero, lx(x), ly(y))));
  malla(porCaras(extruir(fp, Z - p.espesor, p.espesor, 0.17, 3, 8)), [M.placaFrente, M.placaDorso, M.placaCanto]);
  const b = cfg.botones, pb = b.y.flatMap(y => b.x.map(x => [x, y])), Zi = Z - p.espesor;
  varias(new T.CircleGeometry(0.45, 20).rotateX(Math.PI), M.hueco, pb.flatMap(([x, y]) => [[x, y - 4.5], [x, y + 4.5]]), Zi - 0.012);

  // botones
  const base = unir(extruir(rect(11.5, 11.5, 0.85, T.Shape, 0, 0, true), 0.05, 3.1, 0.16, 3, 5), ...[-1, 1].flatMap(s => [-3.6, 0, 3.6].map(x => caja(1.5, 0.35, 1.3, x, s * 5.8, 0.5))));
  const ft = rect(b.lado - 0.1, b.lado - 0.1, 0.95, T.Shape, 0, 0, true); ft.holes.push(circulo(3.86));
  const tapa = unir(extruir(ft, 3.17, b.zTapa - 3.17, 0.17, 4, 20),
    ...[-1, 1].flatMap(s => [caja(0.28, 9.3, 1.25, s * 5.83, 0, 2.1, 0.07), ...[-3.9, 3.9].map(x => caja(1.7, 0.28, 1.25, x, s * 5.83, 2.05, 0.07))]));
  varias(base, M.negro, pb, Z, g, 0, true, cfg.uso * 0.9); varias(tapa, M.acero, pb, Z, g, 0, true, cfg.uso * 0.9);
  const er = b.rEmbolo; partes.embolos = varias(torno([[0, 2.6], [er, 2.6], ...Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI / 2; return [er - 0.62 * (1 - Math.cos(a)), b.alto - 0.67 + 0.6 * Math.sin(a)]; }), [er * 0.55, b.alto - 0.02], [er * 0.25, b.alto], [0, b.alto]], 56), M.embolo, pb, Z);
  const patas = pb.flatMap(([x, y]) => [-1, 1].flatMap(s => [-2.5, 2.5].map(d => [x + s * 6.15, y + d])));
  varias(caja(0.32, 1, 1.35, 0, 0, 0, 0.05), M.estano, patas, Z);

  // soldaduras
  const giro = i => i * 2.4, pads = pb.flatMap(([x, y]) => [-1, 1].flatMap(s => [-2.5, 2.5].map(d => [x + s * 6.25, y + d])));
  const arriba = geoSoldadura(0.92, 0.5, 0.52, 0.42, 1); varias(arriba, M.estano, pads, Z, g, giro);
  const abajo = [1, 4].map(s => geoSoldadura(1, 0.95, 1.55, 0.34, s).rotateX(Math.PI));
  abajo.forEach((q, k) => varias(q, M.estano, pads.filter((_, i) => i % 2 === k), Zi, g, giro));
  const hil = [-7.62, 7.62].flatMap(d => Array.from({ length: 12 }, (_, i) => [cfg.bitc.cx + d, 9.75 + 2.54 * i]));
  varias(geoSoldadura(0.85, 0.8, 1.75, 0.32, 2).rotateX(Math.PI), M.estano, hil, Zi, g, giro);
  const c = cfg.pot, pp = [-2.5, 0, 2.5].map(d => [c.xPines, c.y + d]), pl = [-4.4, 4.4].map(d => [c.x, c.y + d]);
  varias(geoSoldadura(0.9, 0.8, 1.3, 0.35, 3).rotateX(Math.PI), M.estano, pp, Zi, g, giro);
  varias(geoSoldadura(0.85, 0.6, 0.9, 0.35, 5), M.estano, pp, Z, g, giro);
  varias(geoSoldadura(2.3, 1, 1.35, 0.8, 6).rotateX(Math.PI), M.estano, pl, Zi, g, giro);
  varias(geoSoldadura(2.2, 0.55, 0.6, 0.9, 2), M.estano, pl, Z, g, giro);

  potenciometro(cfg, M, partes, g, malla);

  yield;
  // Bit-C
  const q = cfg.bitc, B = new T.Group(); B.position.set(lx(q.cx), ly(q.y0 + q.alto / 2), 0); g.add(B);
  const by = y => q.y0 + q.alto / 2 - y, zb = q.z0 + q.espesor, en = (geo, mat, x, y, z = zb) => { const o = malla(geo, mat, undefined, 0, 0, B); o.position.set(x - q.cx, by(y), z); return o; };
  const placaB = malla(porCaras(extruir(rect(q.ancho, q.alto, q.radio), q.z0, q.espesor, 0.14, 3, 8)), [M.bitc, M.bitcDorso, M.bitcCanto], undefined, 0, 0, B); placaB.position.z = 0;
  varias(caja(2.5, 2.5, q.z0 - Z - 0.02, 0, 0, 0, 0.14), M.negro, hil, Z);
  const pin = [1, 5].map(s => geoSoldadura(0.86, 0.75, 1.6, 0.3, s)); pin.forEach((o, k) => varias(o, M.estano, hil.filter((_, i) => i % 2 === k), zb, g, giro, true, cfg.uso * 5));
  // USB-C: el eje de extrusión apunta hacia el borde superior del objeto
  const { ancho: US, alto: UH, largo: UL } = USBC, y0 = 4.95, conector = geoUSBC();
  const usb = new T.Group(); usb.position.set(0, by(y0 + UL), zb + UH / 2 - 0.05); B.add(usb);
  malla(unir(conector.metal,
    ...[-1, 1].flatMap(s => [caja(0.35, 1.5, 1.2, s * (US / 2 - 0.05), 1.2, -1.75), caja(0.35, 1.3, 1.2, s * (US / 2 - 0.05), 5.1, -1.75)])), M.usb, undefined, 0, 0, usb);
  malla(conector.negro, M.negro, undefined, 0, 0, usb);
  varias(caja(0.28, 1.5, 0.22, 0, 0, 0, 0.05), M.estano, Array.from({ length: 12 }, (_, i) => [q.cx - 2.97 + 0.54 * i, 13.05]), zb);
  for (const y of [2.6, 6.75]) varias(geoSoldadura(0.72, 0.5, 0.55, 0.3, y), M.estano, [-4.75, 4.75].map(d => [q.cx + d, q.y0 + y]), zb, g, giro);   // patas de la carcasa del USB
  // semiconductores y pasivos: posiciones medidas sobre la foto del Bit-C negro
  const calco = (w, h, x, y, z, u0, v0, u1, v1, color, op) => { const p = new T.PlaneGeometry(w, h), a = p.attributes.uv; for (let i = 0; i < 4; i++) a.setXY(i, u0 + (u1 - u0) * a.getX(i), v0 + (v1 - v0) * a.getY(i)); const o = en(p, M.calco(color, op), x, y, z); o.castShadow = false; return o; };
  en(caja(7, 7, 0.85, 0, 0, 0.05, 0.06), M.chip, 27.4, 29.4); en(new T.CircleGeometry(0.3, 20), M.negro, 30, 32, zb + 0.905); calco(6.6, 6.6, 27.4, 29.4, zb + 0.908, 0, 0, 2 / 3, 1, 0x8c8c8a, 0.42);
  en(caja(3.7, 2.8, 0.4, 0, 0, 0.03), M.ceramica, 27.4, 22.7); en(caja(3.4, 2.5, 0.35, 0, 0, 0.4, 0.09, 0.3), M.oro, 27.4, 22.7); calco(2.6, 1.9, 27.4, 22.7, zb + 0.755, 2 / 3, 0.5, 1, 1, 0x4a463e, 0.45);
  en(caja(1.55, 2.1, 0.55, 0, 0, 0.05, 0.05), M.fusible, 28.3, 18.2); en(unir(caja(1.6, 0.6, 0.6, 0, 1.26, 0.02, 0.1), caja(1.6, 0.6, 0.6, 0, -1.26, 0.02, 0.1)), M.estano, 28.3, 18.2); calco(1.1, 1.3, 28.3, 18.2, zb + 0.606, 2 / 3, 0, 1, 0.5, 0xd8a878, 0.85);
  en(caja(1.35, 1.85, 0.95, 0, 0, 0.05, 0.08), M.negroMate, 30.6, 18.2); en(unir(caja(0.6, 0.5, 0.3, 0, 1.15, 0.02), caja(0.6, 0.5, 0.3, 0, -1.15, 0.02)), M.estano, 30.6, 18.2);
  const chicos = [[3.4, 12.2], [5, 12.2], [6.5, 12.2], [7.9, 12.2], [14, 12.2], [6.2, 16.7], [11.8, 16.7], [14, 23.8], [14, 26.3], [4.1, 26.6], [4.1, 29.6], [6.5, 29.6], [11.6, 29.6], [14, 29.6]].map(([x, y]) => [q.cx - 9 + x, q.y0 + y]), claros = [5, 6, 7, 10];
  const cuerpo = caja(0.72, 0.86, 0.44, 0, 0, 0.02, 0.04);   // 0603: resistencias negras y capacitores tostados
  varias(cuerpo, M.negroMate, chicos.filter((_, i) => !claros.includes(i)), zb, g, 0, true, cfg.uso * 3); varias(cuerpo, M.capacitor, chicos.filter((_, i) => claros.includes(i)), zb, g, 0, true, cfg.uso * 3);
  varias(unir(caja(0.78, 0.4, 0.5, 0, 0.6, 0.01, 0.1), caja(0.78, 0.4, 0.5, 0, -0.6, 0.01, 0.1)), M.estano, chicos, zb, g, 0, true, cfg.uso * 3);
  en(unir(caja(0.42, 0.85, 0.3, -0.98, 0), caja(0.42, 0.85, 0.3, 0.98, 0)), M.estano, 27.4, 35.6);
  en(caja(1.6, 0.82, 0.3, 0, 0, 0.02), M.blanco, 27.4, 35.6); partes.led = en(caja(0.95, 0.7, 0.34, 0, 0, 0.25, 0.1), M.fosforo, 27.4, 35.6);
  // halo del LED: un disco aditivo de pocos milímetros, nada más
  materialHalo(cfg, M, 3.2);
  partes.halo = malla(new T.PlaneGeometry(6.4, 6.4), M.halo, undefined, 0, 0, B, false); partes.halo.position.set(0, by(35.6), zb + 0.5); partes.halo.renderOrder = 20;
  partes.carcasa = carcasa; g.add(carcasa);
  return g;
}

/** Caja de cassette: base con paredes y paso del cable, tapa con agujeros y faldones; la placa cuelga de la tapa. */
function* estuche(cfg, M, partes, g, carcasa, malla, varias) {
  const K = cfg.estuche, b = cfg.botones, p = cfg.placa, Z = p.zSup, zt = K.z - K.tapa, x0 = lx(K.x), x1 = lx(K.x + K.ancho), y1 = ly(K.y), y0 = ly(K.y + K.alto), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = K.pared;
  const nada = new T.MeshBasicMaterial({ visible: false }), grupos = [0, 1, 2].map(() => { const o = new T.Group(); carcasa.add(o); return o; }), [base, faldones, tapa] = grupos; partes.acrilicos = grupos;
  grupos.forEach(o => Object.defineProperty(o, 'renderOrder', { set(v) { o.children.forEach(c => { c.renderOrder = v; }); }, get() { return 0; } }));
  const pieza = (geo, mat, padre) => malla(geo, mat, undefined, 0, 0, padre, false), recta = (f, z, h) => porCaras(suavizar(new T.ExtrudeGeometry(f, { depth: h, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, z), 50, plana));
  // base: piso, paredes corridas hasta el paso del cable y el tramo de pared con la media luna
  pieza(extruir(rect(K.ancho, K.alto, K.radio, T.Shape, cx, cy), 0, K.piso, 0.18, 3, 10), M.fume, base);
  const zc = zt - 0.1, zb = zc - K.cable.r, ux0 = lx(K.cable.x - K.cable.r), ux1 = lx(K.cable.x + K.cable.r), anillo = rect(K.ancho, K.alto, K.radio, T.Shape, cx, cy); anillo.holes.push(rect(K.ancho - 2 * w, K.alto - 2 * w, 0.4, T.Path, cx, cy));
  pieza(recta(anillo, K.piso, zb - K.piso), [nada, nada, M.fume], base);
  const r = K.radio, e = 0.4, C = new T.Shape(), q = Math.PI / 2;   // contorno abierto en el paso del cable
  C.moveTo(ux1, y1); C.lineTo(x1 - r, y1); C.absarc(x1 - r, y1 - r, r, q, 0, true); C.lineTo(x1, y0 + r); C.absarc(x1 - r, y0 + r, r, 0, -q, true); C.lineTo(x0 + r, y0); C.absarc(x0 + r, y0 + r, r, -q, -2 * q, true); C.lineTo(x0, y1 - r); C.absarc(x0 + r, y1 - r, r, 2 * q, q, true); C.lineTo(ux0, y1);
  C.lineTo(ux0, y1 - w); C.lineTo(x0 + w + e, y1 - w); C.lineTo(x0 + w, y1 - w - e); C.lineTo(x0 + w, y0 + w + e); C.lineTo(x0 + w + e, y0 + w); C.lineTo(x1 - w - e, y0 + w); C.lineTo(x1 - w, y0 + w + e); C.lineTo(x1 - w, y1 - w - e); C.lineTo(x1 - w - e, y1 - w); C.lineTo(ux1, y1 - w); C.closePath();
  pieza(recta(C, zb, zc - zb), [M.fume, nada, M.fume], base);
  const U = new T.Shape(), um = (ux0 + ux1) / 2; U.moveTo(ux0, zb); U.lineTo(ux1, zb); U.lineTo(ux1, zc); U.absarc(um, zc, K.cable.r, 0, -Math.PI, true); U.closePath();
  pieza(suavizar(new T.ExtrudeGeometry(U, { depth: w, bevelEnabled: false, curveSegments: 32 }).rotateX(q).translate(0, y1, 0), 40), M.fume, base);
  for (const s of [-1, 1]) for (const [y, h] of [[15, 11], [95, 8.5], [102, 10]]) pieza(caja(0.5, 0.9, h, cx + s * (K.ancho / 2 - w - 0.25), ly(y), K.piso, 0.1), M.fumeFino, base);
  yield;
  // faldones de la tapa, por dentro de las paredes largas
  const [f0, f1, fz] = K.faldon, eje = new T.Matrix4().makeBasis(new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0));
  for (const s of [-1, 1]) pieza(extruir(rect(f1 - f0, zt - fz, 1.3, T.Shape, ly((f0 + f1) / 2), (zt + fz) / 2), 0, 0.9, 0.15, 3, 10).applyMatrix4(eje).translate(cx + s * (K.ancho / 2 - w - 0.8) - 0.45, 0, 0), M.fumeFino, faldones);
  const ft = rect(K.ancho - 0.5, K.alto - 1.6, K.radio, T.Shape, cx, cy); b.y.forEach(y => b.x.forEach(x => ft.holes.push(circulo(b.rAgujero, lx(x), ly(y))))); ft.holes.push(circulo(cfg.pot.rAgujero, lx(cfg.pot.x), ly(cfg.pot.y)));
  pieza(extruir(ft, zt, K.tapa, 0.2, 3, 32), M.fume, tapa);
  // serigrafía sobre el piso, por dentro: se lee desde abajo (56 x 96 mm desde x 8, y 8)
  const s = pieza(new T.PlaneGeometry(56, 96), M.tintaBlanca, carcasa); s.position.set(lx(36), ly(56), K.piso + 0.03); s.renderOrder = 5;
  // separadores de nailon entre placa y tapa, tornillo arriba y tuerca abajo
  const t = cfg.tornillos, pt = p.agujeros, hex = d => poligono(Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)].map(v => v * d / Math.sqrt(3))), 0.4), giro = i => [0.2, 0.9, 0.5, 0.05][i];
  varias(extruir(hex(cfg.separador), Z, zt - Z, 0.15, 3), M.nailon, pt, 0, giro);
  varias(geoCabeza(t.rCabeza, t.altoCabeza, t.cruz), M.nailon, pt, K.z + 0.02, i => [0.6, 2.1, 1.1, 2.7][i]);
  varias(extruir(hex(4.8), Z - p.espesor - 1.7, 1.7, 0.25, 3), M.nailon, pt, 0, giro); varias(geoRosca(t.rRosca, Z - p.espesor - 2.4, Z - p.espesor), M.rosca, pt, 0, giro);
}
/** Caja del modelo naranja: seis láminas de 3 mm con tornillos pasantes. */
function* laminas(cfg, M, partes, g, carcasa, malla, varias) {
  const L = cfg.laminas, b = cfg.botones;
  // láminas: fondo entero, cuatro marcos (los del medio abiertos para el cable) y tapa entera con agujeros
  const W = cfg.caja.ancho, A = cfg.caja.alto, [vx0, vy0, vx1, vy1, vr] = L.ventana, [mu0, mu1] = L.muesca; partes.acrilicos = [];
  const vuelta = (x0, y0, x1, y1, r, n) => [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]].flatMap(([x, y, a]) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + 90 * i / n) * RAD; return [x + r * Math.cos(t), y + r * Math.sin(t)]; }));
  const forma = (pts, Clase = T.Shape) => { const f = new Clase(); pts.forEach(([x, y], i) => i ? f.lineTo(lx(x), ly(y)) : f.moveTo(lx(x), ly(y))); f.closePath(); return f; };
  const fuera = vuelta(0, 0, W, A, 5, 12), dentro = vuelta(vx0, vy0, vx1, vy1, vr, 7), t = cfg.tornillos, pt = t.x.flatMap(x => t.y.map(y => [x, y])), H = L.n * L.espesor;
  const casco = malla(new T.ExtrudeGeometry(forma(fuera), { depth: H - 0.1, bevelEnabled: false }).translate(0, 0, 0.05), M.fondo, undefined, 0, 0, carcasa, false); casco.renderOrder = -10;
  const ver = m => [m, m, new T.MeshBasicMaterial({ visible: false })], tapaT = ver(M.tinte(0.97, 0.36, 0.05)), marcoT = ver(M.tinte(0.985, 0.84, 0.42));
  for (let i = 0; i < L.n; i++) {
    const entera = i === 0 || i === L.n - 1, f = !entera && i >= L.desde && i <= L.n - 2 ? forma([[mu1, 0], ...fuera, [mu0, 0], [mu0, vy0], ...dentro.slice().reverse(), [mu1, vy0]]) : forma(fuera);
    pt.forEach(([x, y]) => f.holes.push(circulo(1.5, lx(x), ly(y))));
    if (!entera && !(i >= L.desde && i <= L.n - 2)) f.holes.push(forma(dentro, T.Path));
    if (i === L.n - 1) { b.y.forEach(y => b.x.forEach(x => f.holes.push(circulo(b.rAgujero, lx(x), ly(y))))); f.holes.push(circulo(cfg.pot.rAgujero, lx(cfg.pot.x), ly(cfg.pot.y))); }
    yield;
    const geo = porCaras(extruir(f, i * L.espesor + L.luz / 2, L.espesor - L.luz, L.bisel, 3, 28)), grupo = new T.Group();
    const cuerpo = malla(geo, [i === L.n - 1 ? M.acrCara : M.acrInterna, i ? M.acrInterna : M.acrCara, M.acrCanto], undefined, 0, 0, grupo, false), color = malla(geo, entera ? tapaT : marcoT, undefined, 0, 0, grupo, false);
    Object.defineProperty(grupo, 'renderOrder', { set(v) { color.renderOrder = v; cuerpo.renderOrder = v + 0.5; }, get() { return color.renderOrder; } });   // primero tiñe, después refleja
    grupo.position.set(...[[0, 0], [0.06, -0.05], [-0.07, 0.04], [0.04, 0.07], [-0.05, -0.04], [0.03, 0.03]][i % 6].map(v => v * cfg.uso), 0); carcasa.add(grupo); partes.acrilicos.push(grupo);
  }
  // tornillos
  varias(geoCabeza(t.rCabeza, t.altoCabeza, t.cruz), M.nailon, pt, t.zCabeza, i => [0.6, 2.1, 1.1, 2.7][i]);
  varias(geoRosca(t.rRosca, -2.02 - t.sobresale, H), M.rosca, pt, 0, i => [0.3, 1.9, 4, 5.2][i]);
  const hex = poligono(Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)].map(v => v * t.tuerca / Math.sqrt(3))), 0.5); hex.holes.push(circulo(t.rRosca - 0.05));
  varias(extruir(hex, 0, t.altoTuerca, 0.32, 4), M.nailon, pt, -2.02, i => [0.2, 0.9, 0.5, 0.05][i]);
}
/** Modelos naranja y cassette: la PCB actual con Pro Micro y botones B3W-4050; cambia la caja. */
function* construirNaranja(cfg, M, partes) {
  const g = new T.Group(), carcasa = new T.Group(), Z = cfg.placa.zSup, m4 = new T.Matrix4(), L = cfg.laminas, b = cfg.botones, q = b.cap;
  const malla = (geo, mat, x, y, z = 0, padre = g, sombra = true) => { const o = new T.Mesh(geo, mat); if (x !== undefined) o.position.set(lx(x), ly(y), z); o.castShadow = o.receiveShadow = sombra; padre.add(o); return o; };
  const varias = (geo, mat, pos, z = 0, giro, mano = 0) => { const o = new T.InstancedMesh(geo, mat, pos.length); pos.forEach(([x, y, zz = 0], i) => { giro ? m4.makeRotationZ(giro(i)) : m4.identity(); if (mano) m4.premultiply(torcer(x, y, mano)); m4.setPosition(lx(x), ly(y), z + zz); o.setMatrixAt(i, m4); }); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); return o; };
  // placa
  const p = cfg.placa, fp = rect(p.ancho - 2 * p.holgura, p.alto - 2 * p.holgura, p.radio, T.Shape, lx(p.x + p.ancho / 2), ly(p.y + p.alto / 2));
  p.agujeros.forEach(([x, y]) => fp.holes.push(circulo(p.rAgujero, lx(x), ly(y))));
  malla(porCaras(extruir(fp, Z - p.espesor, p.espesor, 0.17, 3, 8)), [M.placaFrente, M.placaDorso, M.placaCanto]);
  yield; yield* (cfg.estuche ? estuche : laminas)(cfg, M, partes, g, carcasa, malla, varias); yield;
  // botones
  const pb = b.y.flatMap(y => b.x.map(x => [x, y])), { base, placa, tapa } = geoB3W(b);
  varias(base, M.negro, pb, Z); varias(placa, M.acero, pb, Z, 0, cfg.uso * 0.6); if (cfg.estuche) varias(torno([[0, 3.4], [3.5, 3.4], [3.5, 4.5], [3.3, 4.7], [0, 4.7]], 40), M.guia, pb, Z);   // guía amarilla del B3W-4050
  partes.embolos = varias(cfg.estuche ? unir(tapa, caja(b.embolo + 0.2, b.embolo + 0.2, 3.6, 0, 0, 4.4, 0.2)) : tapa, M.capa, pb, Z);
  varias(new T.CircleGeometry(0.45, 20).rotateX(Math.PI), M.hueco, pb.flatMap(([x, y]) => [[x, y - 4.5], [x, y + 4.5]]), Z - p.espesor - 0.012);
  // soldaduras
  const giro = i => i * 2.4, Zi = Z - p.espesor, pads = pb.flatMap(([x, y]) => [-1, 1].flatMap(s => [-2.5, 2.5].map(d => [x + s * 6.25, y + d]))), mi = cfg.micro, hil = [-7.62, 7.62].flatMap(d => Array.from({ length: 12 }, (_, i) => [mi.cx + d, mi.y0 + mi.pin + 2.54 * i])), c = cfg.pot;
  varias(geoSoldadura(1, 0.95, 1.5, 0.34, 1).rotateX(Math.PI), M.estano, pads, Zi, giro); varias(geoSoldadura(0.92, 0.5, 0.52, 0.42, 1), M.estano, pads, Z, giro);
  varias(geoSoldadura(0.85, 0.8, 1.5, 0.32, 2).rotateX(Math.PI), M.estano, hil, Zi, giro);
  varias(geoSoldadura(0.9, 0.8, 1.3, 0.35, 3).rotateX(Math.PI), M.estano, [-2.5, 0, 2.5].map(d => [c.xPines, c.y + d]), Zi, giro);
  for (const [r, z, k] of [[2.2, Z, 1], [2.3, Zi, -1]]) { const s = geoSoldadura(r, 0.7, 0.9, 0.8, 6); if (k < 0) s.rotateX(Math.PI); varias(s, M.estano, [-4.4, 4.4].map(d => [c.x, c.y + d]), z, giro); }
  potenciometro(cfg, M, partes, g, malla);
  yield;
  // Pro Micro
  const B = new T.Group(), by = y => mi.alto / 2 - y, zb = mi.z0 + mi.espesor; B.position.set(lx(mi.cx), ly(mi.y0 + mi.alto / 2), 0); g.add(B);
  const en = (geo, mat, x, y, z = zb, rz = 0) => { const o = malla(geo, mat, undefined, 0, 0, B); o.position.set(x, by(y), z); o.rotation.z = rz; return o; };
  malla(porCaras(extruir(rect(mi.ancho, mi.alto, mi.radio), mi.z0, mi.espesor, 0.12, 3, 5)), [M.bitc, M.bitcDorso, M.bitcCanto], undefined, 0, 0, B);
  varias(caja(2.5, 2.5, mi.z0 - Z - 0.02, 0, 0, 0, 0.14), M.negro, hil, Z);
  [1, 5].forEach((s, k) => varias(geoSoldadura(0.84, 0.7, 1.3, 0.3, s), M.estano, hil.filter((_, i) => i % 2 === k), zb, giro, cfg.uso * 4));
  en(caja(7, 7, 0.85, 0, 0, 0.05, 0.06), M.chip, 0, 17.8, zb, Math.PI / 4);                            // el ATmega va girado 45°
  const patas = []; for (let e = 0; e < 4; e++) for (let i = 0; i < 11; i++) { const a = e * Math.PI / 2 + Math.PI / 4, u = (i - 5) * 0.5, x = 3.62 * Math.cos(a) - u * Math.sin(a), y = 3.62 * Math.sin(a) + u * Math.cos(a); patas.push(caja(0.24, 0.24, 0.2, x, y)); }
  en(unir(...patas), M.estano, 0, 17.8);
  en(caja(3.6, 2.9, 0.4, 0, 0, 0.03), M.ceramica, 0, 27.9); en(caja(3.3, 2.6, 0.45, 0, 0, 0.36, 0.1, 0.35), M.oro, 0, 27.9);   // cristal
  for (const x of [-3.9, 3.4]) { en(caja(2, 3.1, 1.35, 0, 0, 0.05, 0.12), M.capacitor, x, 11.3); en(unir(caja(1.5, 0.5, 0.8, 0, 1.55, 0.02), caja(1.5, 0.5, 0.8, 0, -1.55, 0.02)), M.estano, x, 11.3); }
  const chicos = [[-5.3, 6.4], [-5.3, 8], [-2.6, 7.7], [-.9, 8.6], [.7, 8.6], [2.4, 7.4], [-4.6, 24.6], [4.4, 24.4], [-1.4, 24.9], [0, 24.9], [1.4, 24.9], [-5, 28.6], [5, 28.6], [4.8, 7]].map(([x, y]) => [mi.cx + x, mi.y0 + y]), cuerpo = caja(0.72, 0.86, 0.44, 0, 0, 0.02, 0.04), cl = [1, 4, 8, 10];
  varias(cuerpo, M.negroMate, chicos.filter((_, i) => !cl.includes(i)), zb, 0, cfg.uso * 3); varias(cuerpo, M.capacitor, chicos.filter((_, i) => cl.includes(i)), zb, 0, cfg.uso * 3);
  varias(unir(caja(0.78, 0.4, 0.5, 0, 0.6, 0.01, 0.1), caja(0.78, 0.4, 0.5, 0, -0.6, 0.01, 0.1)), M.estano, chicos, zb, 0, cfg.uso * 3);
  // micro-USB: boca trapezoidal hacia el borde superior
  const US = 7.5, UH = 2.6, UL = 5.6, tr = (k) => poligono([[-US / 2 + k + 0.9, -UH / 2 + k], [US / 2 - k - 0.9, -UH / 2 + k], [US / 2 - k, -0.1], [US / 2 - k, UH / 2 - k], [-US / 2 + k, UH / 2 - k], [-US / 2 + k, -0.1]], 0.45), boca = tr(0); boca.holes.push(new T.Path(tr(0.32).getPoints(6)));
  const subir = geo => geo.rotateX(-Math.PI / 2).rotateY(Math.PI), usb = new T.Group(); usb.position.set(0, by(4.3), zb + UH / 2 - 0.02); B.add(usb);
  malla(unir(subir(extruir(boca, 0, UL, 0.1, 3, 8)), subir(extruir(tr(0.2), 0.02, 0.5, 0.05, 1))), M.usb, undefined, 0, 0, usb);
  malla(subir(extruir(rect(4.6, 0.55, 0.1, T.Shape, 0, 0.25), 0.4, UL - 1.2, 0.05, 1)), M.negro, undefined, 0, 0, usb);
  varias(caja(0.26, 1.2, 0.2, 0, 0, 0, 0.05), M.estano, [-1.3, -.65, 0, .65, 1.3].map(d => [mi.cx + d, mi.y0 + 4.9]), zb);
  // LED rojos
  const [ldx, ldy] = mi.led; materialHalo(cfg, M, 5); partes.halo = new T.Group(); B.add(partes.halo);
  for (const x of [-ldx, ldx]) { en(caja(1.5, 0.8, 0.3, 0, 0, 0.02), M.blanco, x, ldy); partes.led = en(caja(0.9, 0.66, 0.34, 0, 0, 0.25, 0.1), M.fosforo, x, ldy); const h = malla(new T.PlaneGeometry(10, 10), M.halo, undefined, 0, 0, partes.halo, false); h.position.set(x, by(ldy), zb + 0.5); h.renderOrder = 30; }
  partes.carcasa = carcasa; g.add(carcasa); return g;
}
/** Omron B3W-4050 y su tapa redonda con pestaña; z desde la cara de la placa. */
function geoB3W(b) {
  const q = b.cap, ft = rect(b.lado, b.lado, 1.2, T.Shape, 0, 0, true); ft.holes.push(circulo(3.7));
  const arco = (r, z, k, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI / 2; return [r - k * (1 - Math.cos(a)), z - k * (1 - Math.sin(a))]; });
  return {
    base: unir(extruir(rect(11.7, 11.7, 1.1, T.Shape, 0, 0, true), 0.05, 3.1, 0.16, 2, 4), torno([[0, 3], [3.6, 3], [3.6, 4.15], [3.45, b.zGoma], [0, b.zGoma]]), torno([[0, 4.2], [1.6, 4.2], [1.6, 5.6], [0, 5.6]], 20), caja(b.embolo, b.embolo, 1.8, 0, 0, b.alto - 1.8, 0.15)),
    placa: extruir(ft, 3.15, b.zTapa - 3.15, 0.12, 2, 16),
    tapa: torno([[0, q.z0 + 0.8], [q.r - 1, q.z0 + 0.8], [q.r - 1, q.z0], [q.rPestana - 0.12, q.z0], [q.rPestana, q.z0 + 0.12], ...arco(q.rPestana, q.z0 + q.pestana, 0.25, 3), [q.r + 0.2, q.z0 + q.pestana], [q.r + 0.05, q.z0 + q.pestana + 0.15], ...arco(q.r, q.alto, q.canto), [q.r * 0.5, q.alto], [0, q.alto]], 96),
  };
}
/** Carcasa anterior, medida sobre Holo 0003.stl: cantos y esquinas de radio 2, 12 agujeros y el del potenciómetro con filo redondeado. */
function geoCarcasa(cfg) {
  const { ancho, alto, espesor: H, canto: R, filo: f, panel, tapa: [tx, ty, tw, th] } = cfg.carcasa, a = ancho / 2 - R, b = alto / 2 - R, n = 10, V = [], I = [], q = Math.PI / 2;
  const anillos = []; for (let i = 0; i <= n; i++) { const t = i / n * q; anillos.push([R * Math.sin(t), R - R * Math.cos(t)]); } for (let i = 0; i <= n; i++) { const t = i / n * q; anillos.push([R * Math.cos(t), H - R + R * Math.sin(t)]); }
  const S = 4 * (n + 1); for (const [ra, z] of anillos) [[a, b], [-a, b], [-a, -b], [a, -b]].forEach(([x, y], e) => { for (let i = 0; i <= n; i++) { const t = (e + i / n) * q; V.push(x + ra * Math.cos(t), y + ra * Math.sin(t), z); } });
  for (let j = 0; j < anillos.length - 1; j++) for (let i = 0; i < S; i++) { const k = (i + 1) % S, A = j * S; I.push(A + i, A + k, A + S + i, A + k, A + S + k, A + S + i); }
  const lado = new T.BufferGeometry(); lado.setAttribute('position', new T.Float32BufferAttribute(V, 3)); lado.setIndex(I);
  const agujeros = [...cfg.botones.y.flatMap(y => cfg.botones.x.map(x => [x, y, cfg.botones.rAgujero])), [cfg.pot.x, cfg.pot.y, cfg.pot.rAgujero]], cara = rect(2 * a, 2 * b), paredes = [];
  for (const [x, y, ra] of agujeros) {
    cara.holes.push(circulo(ra + f, lx(x), ly(y)));
    const p = []; for (let i = 0; i <= 6; i++) { const t = i / 6 * q; p.push([ra + f * (1 - Math.cos(t)), H - panel + f - f * Math.sin(t)]); } p.reverse(); for (let i = 0; i <= 6; i++) { const t = i / 6 * q; p.push([ra + f * (1 - Math.cos(t)), H - f + f * Math.sin(t)]); }
    const g = new T.LatheGeometry(p.reverse().map(v => new T.Vector2(...v)), 96).rotateX(q); g.translate(lx(x), ly(y), 0); paredes.push(suavizar(g, 40));
  }
  // ranura del USB-C en la pared corta de arriba: se quita ese paño y se pone uno con la ranura, de filo redondeado
  const { x: ux, z: uz, ancho: uw, alto: uh, filo: uf, hondo } = cfg.usb, Y = b + R, paso = 18 * (n * S + n), liso = suavizar(lado, 40, u => Math.max(Math.abs(u.x), Math.abs(u.y)) > 0.9999), pared = new T.BufferGeometry();
  for (const k of ['position', 'normal']) { const o = liso.attributes[k].array, v = new Float32Array(o.length - 18); v.set(o.subarray(0, paso)); v.set(o.subarray(paso + 18), paso); pared.setAttribute(k, new T.BufferAttribute(v, 3)); }
  const pano = rect(2 * a, H - 2 * R, 0, T.Shape, 0, H / 2), cu = -lx(ux);
  const contorno = d => [1, -1].flatMap(s => Array.from({ length: 17 }, (_, i) => { const t = i / 16 * Math.PI - q; return new T.Vector2(cu + s * ((uw - uh) / 2 + (uh / 2 + d) * Math.cos(t)), uz + s * (uh / 2 + d) * Math.sin(t)); }));   // dos medias lunas, siempre 34 puntos
  pano.holes.push(new T.Path(contorno(uf)));
  const perfil = [...Array.from({ length: 7 }, (_, i) => { const t = i / 6 * q; return [uf * (1 - Math.sin(t)), uf * (1 - Math.cos(t))]; }), [0, hondo]], C = perfil.map(([d]) => contorno(d)), Vu = [], Iu = [], m = C[0].length;
  C.forEach((pts, j) => pts.forEach(p => Vu.push(-p.x, Y - perfil[j][1], p.y)));
  for (let j = 0; j < C.length - 1; j++) for (let i = 0; i < m; i++) { const k = (i + 1) % m, A = j * m; Iu.push(A + i, A + m + i, A + k, A + k, A + m + i, A + m + k); }
  const tunel = new T.BufferGeometry(); tunel.setAttribute('position', new T.Float32BufferAttribute(Vu, 3)); tunel.setIndex(Iu);
  const frente = new T.ShapeGeometry(pano, 12), P = frente.attributes.position, NF = frente.attributes.normal; for (let i = 0; i < P.count; i++) { P.setXYZ(i, -P.getX(i), Y, P.getY(i)); NF.setXYZ(i, 0, 1, 0); } frente.deleteAttribute('uv');
  const arriba = new T.ShapeGeometry(cara, 48); arriba.translate(0, 0, H);
  const marco = rect(2 * a, 2 * b); marco.holes.push(rect(tw + 0.3, th + 0.3, 1.95, T.Path, lx(tx), ly(ty)));
  const abajo = new T.ShapeGeometry(marco, 10).rotateX(Math.PI); abajo.scale(1, -1, 1); { const id = abajo.index.array; for (let i = 0; i < id.length; i += 3) [id[i], id[i + 1]] = [id[i + 1], id[i]]; }
  const pozo = new T.ExtrudeGeometry(marco, { depth: 2, bevelEnabled: false, curveSegments: 10 });   // aporta el escalón donde calza la tapa
  return unir(pared, frente.toNonIndexed(), suavizar(tunel, 40), suavizar(arriba, 10), suavizar(abajo, 10), ...paredes, soloHueco(pozo, a, b));
}
/** De una extrusión deja solo las paredes interiores. */
function soloHueco(g, a, b) {
  g = suavizar(g, 40); const p = g.attributes.position.array, m = g.attributes.normal.array, P = [], N = [];
  for (let i = 0; i < p.length; i += 9) { if (Math.abs(m[i + 2]) > 0.5) continue; let borde = true; for (let j = 0; j < 9; j += 3) if (Math.abs(Math.abs(p[i + j]) - a) > 1e-3 && Math.abs(Math.abs(p[i + j + 1]) - b) > 1e-3) borde = false; if (!borde) for (let j = 0; j < 9; j++) { P.push(p[i + j]); N.push(m[i + j]); } }
  const s = new T.BufferGeometry(); s.setAttribute('position', new T.Float32BufferAttribute(P, 3)); s.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); return s;
}
/** Versión anterior: carcasa del STL, B3W-4050 con tapa redonda y perilla ancha. */
/** Tapa inferior con el isologo hundido en seco. Se lee desde abajo, a lo largo; los contornos dejan la tinta a la izquierda. */
function geoTapaMarcada(cfg) {
  const [tx, ty, tw, th, te] = cfg.carcasa.tapa, { largo, hondo, filo } = cfg.sello, z0 = 0.05, k = largo / ISOLOGO.ancho, q = Math.PI / 2, cx = lx(tx), cy = ly(ty);
  const lazos = ISOLOGO.lazos.map(L => { const P = []; for (let i = 0; i < L.length; i += 2) P.push([cx + (L[i + 1] - ISOLOGO.alto / 2) * k, cy - (L[i] - ISOLOGO.ancho / 2) * k]); return P; });
  const area = P => P.reduce((s, [x, y], i) => { const [u, v] = P[(i + 1) % P.length]; return s + x * v - u * y; }, 0) / 2;
  const correr = (P, d) => P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], n = (m, o) => { const l = Math.hypot(o[0] - m[0], o[1] - m[1]); return [(o[1] - m[1]) / l, -(o[0] - m[0]) / l]; }, u = n(a, p), v = n(p, b), e = Math.max(0.35, 1 + u[0] * v[0] + u[1] * v[1]); return [p[0] + (u[0] + v[0]) / e * d, p[1] + (u[1] + v[1]) / e * d]; });
  const camino = (P, C) => { const f = new C(); P.forEach(([x, y], i) => i ? f.lineTo(x, y) : f.moveTo(x, y)); f.closePath(); return f; };
  const plano = (f, z) => { const g = new T.ShapeGeometry(f, 10).toNonIndexed(), p = g.attributes.position.array, n = g.attributes.normal.array; g.deleteAttribute('uv'); for (let i = 0; i < p.length; i += 9) for (let j = 0; j < 3; j++) { const t = p[i + 3 + j]; p[i + 3 + j] = p[i + 6 + j]; p[i + 6 + j] = t; } for (let i = 2; i < p.length; i += 3) { p[i] = z; n[i] = -1; } return g; };
  const tintas = lazos.filter(P => area(P) > 0), huecos = lazos.filter(P => area(P) < 0), dentro = (P, [x, y]) => P.reduce((s, [a, b], i) => { const [u, v] = P[(i + 1) % P.length]; return (b > y) !== (v > y) && x < (u - a) * (y - b) / (v - b) + a ? !s : s; }, false);
  const cara = rect(tw - 0.4, th - 0.4, 1.6, T.Shape, cx, cy); tintas.forEach(P => cara.holes.push(camino(correr(P, filo), T.Path)));
  const cuerpo = porCaras(extruir(rect(tw, th, 1.8, T.Shape, cx, cy), z0, te, 0.2, 3, 10)), partes = [], [, abajo] = cuerpo.groups, sin = new T.BufferGeometry();
  for (const n of ['position', 'normal']) { const o = cuerpo.attributes[n].array, a = abajo.start * 3, b = a + abajo.count * 3, v = new Float32Array(o.length - (b - a)); v.set(o.subarray(0, a)); v.set(o.subarray(b), a); sin.setAttribute(n, new T.BufferAttribute(v, 3)); }
  for (const P of tintas) { const f = camino(P, T.Shape); huecos.filter(h => dentro(P, h[0])).forEach(h => f.holes.push(camino(h, T.Path))); partes.push(plano(f, z0 + hondo)); }
  huecos.forEach(h => partes.push(plano(camino(correr(h, filo), T.Shape), z0)));
  const perfil = [...Array.from({ length: 5 }, (_, i) => { const t = i / 4 * q; return [filo * (1 - Math.sin(t)), filo * (1 - Math.cos(t))]; }), [0, hondo]];
  for (const P of lazos) { const V = [], I = [], m = P.length; perfil.forEach(([d, h]) => correr(P, d).forEach(([x, y]) => V.push(x, y, z0 + h)));
    for (let j = 0; j < perfil.length - 1; j++) for (let i = 0; i < m; i++) { const b = (i + 1) % m, A = j * m; I.push(A + i, A + m + i, A + b, A + b, A + m + i, A + m + b); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setIndex(I); partes.push(suavizar(g, 40)); }
  return unir(sin, plano(cara, z0), ...partes);
}
/** USB-C hembra: caño metálico y lengüeta. Eje hacia +y, boca en y = largo, centrado en x y z. */
const USBC = { ancho: 8.94, alto: 3.2, largo: 7.35 };
function geoUSBC() {
  const { ancho: US, alto: UH, largo: UL } = USBC, haciaArriba = geo => geo.rotateX(-Math.PI / 2);   // z de extrusión -> +y local
  const boca = rect(US, UH, 1.5), forro = rect(US - 0.56, UH - 0.56, 1.2); boca.holes.push(rect(US - 0.6, UH - 0.6, 1.2, T.Path)); forro.holes.push(rect(US - 0.9, UH - 0.9, 1.05, T.Path));
  return { metal: unir(haciaArriba(extruir(boca, 0, UL, 0.125, 4, 12)), haciaArriba(extruir(rect(US - 0.4, UH - 0.4, 1.3), 0.02, 0.5, 0.05, 1))),
    negro: unir(haciaArriba(extruir(rect(6.7, 0.7, 0.2), 0.4, UL - 1.4, 0.06, 1)), haciaArriba(extruir(rect(US - 0.7, UH - 0.7, 1.1), 0.4, 1, 0.02, 1)), haciaArriba(extruir(forro, 0.4, UL - 0.75, 0.05, 1))) };
}
function* construirAnterior(cfg, M, partes) {
  const g = new T.Group(), m4 = new T.Matrix4(), b = cfg.botones, Z = cfg.placa.zSup, c = cfg.pot, K = cfg.perilla, q = b.cap;
  const malla = (geo, mat, padre = g) => { const o = new T.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; padre.add(o); return o; };
  const varias = (geo, mat, pos, z, mano = 0) => { const o = new T.InstancedMesh(geo, mat, pos.length); pos.forEach(([x, y], i) => { m4.identity(); if (mano) m4.premultiply(torcer(x, y, mano)); m4.setPosition(lx(x), ly(y), z); o.setMatrixAt(i, m4); }); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); return o; };
  const C = malla(geoCarcasa(cfg), M.carcasa);
  const dentro = malla(new T.BoxGeometry(cfg.carcasa.ancho - 6, cfg.carcasa.alto - 6, 10.6).translate(0, 0, 7.4), new T.MeshBasicMaterial({ color: 0x020202, side: T.BackSide })); dentro.castShadow = false;   // interior oscuro: por las ranuras no se ve a través
  const [tx, ty, tw, th, te] = cfg.carcasa.tapa; malla(geoTapaMarcada(cfg), M.carcasa); yield;
  malla(caja(58, 93, cfg.placa.espesor, lx(tx), ly(ty), Z - cfg.placa.espesor), M.negroMate);
  yield;
  // USB-C de la placa, detrás de la ranura
  const U = cfg.usb, usb = new T.Group(), k = geoUSBC(); usb.position.set(lx(U.x), cfg.carcasa.alto / 2 - U.retiro - USBC.largo, U.z); g.add(usb); malla(k.metal, M.usb, usb); malla(k.negro, M.negro, usb);
  // Omron B3W-4050: base y placa negras, goma de sello y émbolo cuadrado
  const pb = b.y.flatMap(y => b.x.map(x => [x, y])), { base, placa, tapa } = geoB3W(b);
  varias(base, M.negro, pb, Z); varias(placa, M.negro, pb, Z); partes.embolos = varias(tapa, M.tecla, pb, Z);
  const arco = (r, z, k, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI / 2; return [r - k * (1 - Math.cos(a)), z - k * (1 - Math.sin(a))]; });
  // potenciómetro y perilla
  const pot = new T.Group(); pot.position.set(lx(c.x), ly(c.y), 0); g.add(pot);
  malla(unir(caja(12, 11, 6.5, 0, 0, Z, 0.2), torno([[0, 10], [3.4, 10], [3.4, 14.4], [0, 14.4]], 32)), M.negroMate, pot);
  const giratorio = partes.giratorio = new T.Group(); pot.add(giratorio); const per = partes.perilla = new T.Group(); per.position.z = K.z0; giratorio.add(per);
  malla(torno([[0, -1], [3, -1], [3, 1], [0, 1]], 24), M.eje, per);
  partes.cuerpoPerilla = malla(torno([[0, 0.4], [K.r - 1.6, 0.4], [K.r - 1.5, 0], [K.r - 0.25, 0], [K.r, 0.25], ...arco(K.r, K.alto, K.canto), [K.r * 0.5, K.alto], [0, K.alto]], 160), M.amarillo, per);
  partes.acrilicos = []; partes.halo = new T.Object3D(); partes.carcasa = C;
  return g;
}

// ───────────────────────── estudio ─────────────────────────
function estudio(renderer, modo) {
  const s = new T.Scene(), geos = [], mats = [], atm = modo === 'atmosfera';
  // cuarto con contraste: piso claro, horizonte medio, techo en penumbra. En atmósfera toma los tonos del degradado, a media saturación.
  const [piso, medio, techo] = atm ? ['.50,.50,.485', '.175,.183,.22', '.038,.041,.056'] : ['.55,.55,.545', '.2,.2,.2', '.10,.10,.103'];
  const cielo = new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; void main(){ vec3 n = normalize(d); float h = n.y; vec3 c = mix(vec3(${piso}), vec3(${medio}), smoothstep(-.35,.10,h)); c = mix(c, vec3(${techo}), smoothstep(.15,.8,h));
      c *= 1.+.22*sin(n.x*5.+1.)*sin(n.z*4.+.6)+.12*sin(n.x*11.+n.y*7.); gl_FragColor = vec4(c, 1.); }` });
  const esf = new T.SphereGeometry(50, 48, 32); s.add(new T.Mesh(esf, cielo)); geos.push(esf); mats.push(cielo);
  const panel = (w, h, pos, i, borde = 0.12, [nx, ny] = [1, 1], tono = [1, 1, 1]) => {   // luz con caída desigual; nx × ny paños si es ventana
    const g = new T.PlaneGeometry(w, h), m = new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false, uniforms: { i: { value: i }, b: { value: borde }, n: { value: new T.Vector2(nx, ny) }, c: { value: new T.Vector3(...tono) } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; uniform float i, b; uniform vec2 n; uniform vec3 c; void main(){ vec2 e = smoothstep(vec2(0.), vec2(b), min(u, 1.-u)), q = abs(fract(u*n)-.5)*2.; vec2 v = n.x*n.y > 1. ? 1.-.85*smoothstep(vec2(.86),vec2(.93),q) : vec2(1.);
        gl_FragColor = vec4(c*i*(.72+.4*u.y+.16*sin(u.x*4.))*v.x*v.y, e.x*e.y); }` });
    const o = new T.Mesh(g, m); o.position.set(...pos); o.lookAt(0, 0, 0); s.add(o); geos.push(g); mats.push(m);
  };
  panel(30, 23, [5, 27, -15], 2.35, 0.05, [3, 2], [1, 1, 1.01]);    // ventana: principal, arriba y atrás
  panel(3.2, 34, [-26, 12, -17], 4.2, 0.2);                       // tiras laterales
  panel(3.2, 34, [27, 11, 15], 4.4, 0.2, [1, 1], [1, 0.985, 0.95]);
  panel(46, 15, [-14, -2, -31], 1.15, 0.45);                      // rasante: al bajar la vista, los metales siguen vivos
  panel(30, 7, [0, 13, 34], 0.9, 0.35);                          // relleno frontal bajo
  const pm = new T.PMREMGenerator(renderer), rt = pm.fromScene(s, 0, 0.1, 100, { size: 512 });
  pm.dispose(); geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); return rt;
}

/** Imagen lista para subir a la placa de video, decodificada fuera del hilo principal. Si el navegador no sabe, imagen común. */
async function imagen(url, cargador) {
  try { const r = await fetch(url); if (!r.ok) throw 0; return await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
  catch { const t = await cargador.loadAsync(url).catch(() => { throw new Error('No cargó ' + url); }); await t.image.decode().catch(() => {}); return t.image; }
}

// ───────────────────────── montaje ─────────────────────────
/** Arma todo de una vez y devuelve el control de la pieza; `listo` avisa cuando hay imagen. */
export function mount(contenedor, opciones) { const a = armar(contenedor, opciones); let r; do r = a.next(); while (!r.done); return r.value; }
/** Igual, pero por tramos: espera `pausa()` entre uno y otro. Para preparar un modelo sin trabar la página. */
export async function montar(contenedor, opciones, pausa) { const a = armar(contenedor, { ...opciones, pausa }); let r; for (;;) { r = a.next(); if (r.done) return r.value; await pausa(); } }
const ritmo = { nivel: 0, ocupado: 0 };   // detalle en movimiento, común a todos los modelos: 0 completo · 1 menos rayos y sombra alternada · 2 mínimo
function* armar(contenedor, opciones = {}) {
  const cfg = structuredClone(CONFIG), otro = { anterior: ANTERIOR, naranja: NARANJA, cassette: CASSETTE }[opciones.modelo], previo = otro === ANTERIOR;   // sin modelo: el actual
  for (const o of [otro || {}, opciones.config || {}]) for (const k in o) cfg[k] = typeof cfg[k] === 'object' ? { ...cfg[k], ...structuredClone(o[k]) } : structuredClone(o[k]);
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const movil = opciones.calidad ? opciones.calidad === 'baja' : matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  let renderer; const lienzo = document.createElement('canvas');
  try { renderer = new T.WebGLRenderer({ canvas: lienzo, antialias: false, alpha: !cfg.fondo, premultipliedAlpha: true, powerPreference: 'high-performance' }); }
  catch { const im = document.createElement('img'); im.src = AQUI + 'foto-respaldo.jpg'; im.alt = 'Controlador MIDI Holomate, vista superior'; im.className = 'holo-foto'; contenedor.append(im); return { dispose: () => im.remove(), listo: Promise.resolve(), sinWebGL: true }; }
  lienzo.className = 'holo-lienzo'; Object.assign(lienzo.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', outline: 'none' });
  const envoltorio = document.createElement('div'); Object.assign(envoltorio.style, { position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }); envoltorio.append(lienzo); contenedor.append(envoltorio);
  const corte = new AbortController(), oir = (o, e, f, x = {}) => o.addEventListener(e, f, { signal: corte.signal, ...x });
  let escala = 1, usada = 1, lentos = 0;   // densidad adaptable: baja de a pasos si el equipo no llega a 45 fps en movimiento
  let vivo = true, sucio = true, rafId = 0, visible = true, activo = !opciones.pausa, moviendo = false, rebajada = false, muestra = 0, listo = false, post = opciones.post ?? !movil, controlesActivos = true;
  const MUESTRAS = 80, partes = {}, camRef = new T.Matrix4();
  let apoyo = false, fundido = 0, buena = false;   // buena: la imagen conservada ya estaba terminada; la nueva entra recién cuando es igual de fina
    // apoyo: hay imagen terminada para esta cámara · fundido: cuánto de la acumulación ya se ve

  renderer.debug.checkShaderErrors = false;   // leer el registro de cada shader frena el primer cuadro
  yield;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = T[cfg.mapeo + 'ToneMapping']; renderer.toneMappingExposure = cfg.exposicion;
  const escena = new T.Scene(), rtEnv = estudio(renderer, cfg.ambiente); escena.environment = rtEnv.texture;
  const fondo = new T.Mesh(new T.SphereGeometry(1500, 24, 16), new T.MeshBasicMaterial({ color: cfg.fondo || 0, side: T.BackSide })); fondo.visible = !!cfg.fondo; escena.add(fondo);   // sin fondo: lienzo transparente
  renderer.setClearColor(0, cfg.fondo ? 1 : 0);

  yield;
  const cargador = new T.TextureLoader(), suf = movil ? '-m' : '', texs = [];
  const repetir = t => { t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
  const promesas = [], tx = n => { const t = new T.Texture(); promesas.push(imagen(`${AQUI}tex/${n}.webp`, cargador).then(i => { t.image = i; if (!(i instanceof HTMLImageElement)) t.flipY = false; t.needsUpdate = true; })); t.anisotropy = renderer.capabilities.getMaxAnisotropy(); texs.push(t); return t; };
  const PROPIOS = { ['placa-frente' + suf]: 'placa-frente' + suf, ['placa-dorso' + suf]: 'placa-dorso' + suf, bitc: 'promicro', 'bitc-dorso': 'bitc-dorso' };
  const tp = n => !otro ? tx(n) : !previo && PROPIOS[n] ? tx(PROPIOS[n]) : null;   // cada modelo baja solo sus mapas
  const M = crearMateriales(cfg, { frente: tp('placa-frente' + suf), dorso: tp('placa-dorso' + suf), ao: tp('oclusion-placa'), bitc: tp('bitc'), bitcDorso: tp('bitc-dorso'), marcas: tp('bitc-marcas'), rayas: tx('uso-rayas' + suf), velo: tx('uso-velo' + suf), polvo: tx('uso-polvo' + suf), metal: repetir(tx('uso-metal')), serigrafia: cfg.estuche ? tx('serigrafia') : null }, movil);
  if (movil && !previo) [M.acrCara, M.acrInterna, M.acrCanto, M.acrCantoBase, M.acrCantoCav].forEach(m => { if (m) m.forceSinglePass = true; });
  const raiz = new T.Group(); raiz.rotation.x = -Math.PI / 2; escena.add(raiz); yield; raiz.add(yield* (previo ? construirAnterior : otro ? construirNaranja : construir)(cfg, M, partes)); yield;
  if (cfg.sombraPiso) { const sombra = new T.Mesh(new T.PlaneGeometry(192.5, 233), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: tx('sombra-piso') } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ gl_FragColor = vec4(vec3(.03), pow(texture2D(t,u).r, .8)*.9); }' }));
  sombra.position.z = -2.03; sombra.renderOrder = 1; raiz.add(sombra); }

  const sol = new T.DirectionalLight(0xffffff, 1.9), dirSol = new T.Vector3(0.45, 1, -0.55).normalize(); sol.castShadow = true;
  Object.assign(sol.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 50, far: 350 }); sol.shadow.mapSize.setScalar(movil ? 1024 : 2048); sol.shadow.radius = 2; sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.05; escena.add(sol, sol.target);
  const sonda = new T.DirectionalLight(0xffffff, 0);   // no ilumina: solo aporta su mapa de sombra
  if (!movil) { sonda.castShadow = true; Object.assign(sonda.shadow.camera, { left: -68, right: 68, top: 68, bottom: -68, near: 50, far: 350 }); sonda.shadow.mapSize.setScalar(1024); sonda.shadow.radius = 2.5; sonda.shadow.bias = -0.001; sonda.shadow.normalBias = 0.12; sonda.shadow.autoUpdate = false; sonda.shadow.needsUpdate = true; escena.add(sonda, sonda.target); }
  const giroLuz = new T.Quaternion(), quat0 = new T.Quaternion();   // inversa de la vista inicial
  { const o = new T.PerspectiveCamera(); o.position.setFromSphericalCoords(1, cfg.camara.polar * RAD, cfg.camara.azimut * RAD); o.lookAt(0, 0, 0); quat0.copy(o.quaternion).invert(); }

  // cámara
  const cam = new T.PerspectiveCamera(20, 1, 5, 3000), ctl = new OrbitControls(cam, lienzo), centro = new T.Vector3(0, cfg.centro ?? 5, 0); ctl.target.copy(centro);
  Object.assign(ctl, { enableDamping: !quieto, dampingFactor: 0.07, enablePan: false, rotateSpeed: 0.75, zoomSpeed: 0.7, minPolarAngle: 0.02, maxPolarAngle: 170 * RAD });
  let distBase = 500, ancho = 1, alto = 1, encuadrada = false;
  function resolucion(s = usada) {
    usada = s; renderer.setPixelRatio((opciones.densidad ?? Math.max(1, Math.min(devicePixelRatio || 1, 2))) * s); renderer.setSize(ancho, alto, false);
    const d = renderer.getDrawingBufferSize(new T.Vector2()); [rtA, rtB, rtQ, rtP].forEach(r => r.setSize(d.x, d.y)); apoyo = false; if (M.fondo) M.fondo.uniforms.alto.value = d.y;
  }
  function medir() {
    ancho = Math.max(1, envoltorio.clientWidth); alto = Math.max(1, envoltorio.clientHeight);
    resolucion();
    if (controlesActivos) {
      // la focal equivale al lado mayor del cuadro (36 mm)
      const med = 18 / cfg.camara.focal; cam.aspect = ancho / alto; cam.fov = 2 * Math.atan(cam.aspect >= 1 ? med / cam.aspect : med) / RAD; cam.updateProjectionMatrix();
      const antes = distBase, tv = Math.tan(cam.fov * RAD / 2); distBase = Math.max(57 / tv, 60 / (tv * cam.aspect)) * (opciones.aire ?? 1) + 20;
      ctl.minDistance = distBase * 0.2; ctl.maxDistance = distBase * 1.5;
      if (!encuadrada) { cam.position.setFromSphericalCoords(distBase, cfg.camara.polar * RAD, cfg.camara.azimut * RAD).add(centro); encuadrada = true; }
      else cam.position.sub(ctl.target).multiplyScalar(distBase / antes).add(ctl.target);
    }
    invalidar();
  }

  // Salida: escena en HDR lineal con MSAA -> (acumulación con la cámara quieta) -> mapeo de tono
  const rtA = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }), rtB = new T.WebGLRenderTarget(4, 4, { type: post ? T.FloatType : T.HalfFloatType, depthBuffer: false }), rtQ = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false }), rtP = rtQ.clone();   // rtQ: último cuadro crudo · rtP: imagen terminada
  if (post && !renderer.extensions.has('EXT_float_blend')) rtB.texture.type = T.HalfFloatType;
  const vs = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', orto = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), cuad = new T.Mesh(new T.PlaneGeometry(2, 2)); cuad.frustumCulled = false;
  const mSuma = new T.ShaderMaterial({ transparent: true, blending: T.CustomBlending, blendSrc: T.ConstantAlphaFactor, blendDst: T.OneMinusConstantAlphaFactor, blendAlpha: 1, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: rtA.texture } }, vertexShader: vs, fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ vec4 c = texture2D(t,u); gl_FragColor = vec4(min(c.rgb, vec3(12.)), c.a); }' });
  const mSal = new T.ShaderMaterial({ blending: T.NoBlending, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, q: { value: null }, c0: { value: null }, k: { value: 1 }, dif: { value: 0 } }, vertexShader: vs, fragmentShader: `varying vec2 u; uniform sampler2D t, q, c0; uniform float k, dif;
    float d(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715))))-.5; }
    void main(){ vec4 c = texture2D(t,u); if (dif > .5) { vec4 o = texture2D(c0,u); c = max(texture2D(q,u)+vec4(min(c.rgb,vec3(12.))-o.rgb, c.a-o.a), vec4(0.)); } else if (k < .999) c = mix(texture2D(q,u), c, k); float a = clamp(c.a, 0., 1.); gl_FragColor = vec4(c.rgb/max(a, .004), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vec4(clamp(gl_FragColor.rgb + d(gl_FragCoord.xy)/255., 0., 1.)*a, a); }` });
  const mDif = new T.ShaderMaterial({ transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: rtA.texture }, q: { value: rtQ.texture } }, vertexShader: vs, fragmentShader: 'varying vec2 u; uniform sampler2D t, q; void main(){ vec4 a = texture2D(t,u), b = texture2D(q,u); gl_FragColor = vec4(min(a.rgb, vec3(12.))-b.rgb, a.a-b.a); }' });
  const encima = (m, a) => { renderer.autoClear = false; pasar(m, a); renderer.autoClear = true; };
  const pasar = (m, a) => { cuad.material = m; renderer.setRenderTarget(a); renderer.render(cuad, orto); renderer.setRenderTarget(null); };
  const halton = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = i / b | 0; } return r; };

  // estado
  const presion = new Float32Array(12), veloc = new Float32Array(12), meta = new Float32Array(12), origenes = Array.from({ length: 12 }, () => new Set());
  let valor = cfg.perilla.valor, giro = valor; const m4 = new T.Matrix4(), v3 = new T.Vector3(), dirCam = new T.Vector3();
  const emitir = (n, d) => contenedor.dispatchEvent(new CustomEvent(n, { detail: d, bubbles: true }));
  function pulsar(i, on, origen) {
    const s = origenes[i], antes = s.size > 0; on ? s.add(origen) : s.delete(origen); const ahora = s.size > 0; if (antes === ahora) return;
    meta[i] = ahora ? 1 : 0; botonesHTML[i].setAttribute('aria-pressed', ahora); emitir('holomate:pad', { index: i, pressed: ahora }); invalidar();
  }
  function fijar(v) { v = Math.min(1, Math.max(0, v)); if (v === valor) return; valor = v; aria(); emitir('holomate:knob', { value: v }); invalidar(); }
  function posar() {
    for (let i = 0; i < 12; i++) { const c = cfg.botones; m4.makeTranslation(lx(c.x[i % 3]), ly(c.y[i / 3 | 0]), cfg.placa.zSup - presion[i] * c.recorrido); partes.embolos.setMatrixAt(i, m4); }
    partes.embolos.instanceMatrix.needsUpdate = true; partes.giratorio.rotation.z = -(giro - 0.5) * cfg.pot.giro * RAD; renderer.shadowMap.needsUpdate = true;
  }
  function animar(dt) {
    let mueve = false;
    for (let i = 0; i < 12; i++) {
      if (quieto) { if (presion[i] !== meta[i]) { presion[i] = meta[i]; mueve = true; } continue; }
      const d = meta[i] - presion[i]; if (Math.abs(d) < 0.002 && Math.abs(veloc[i]) < 0.02) { if (d) { presion[i] = meta[i]; mueve = true; } veloc[i] = 0; continue; }
      const k = meta[i] ? 3200 : 1500, n = 4, h = dt / n; for (let j = 0; j < n; j++) { veloc[i] += ((meta[i] - presion[i]) * k - veloc[i] * 2 * Math.sqrt(k) * 0.82) * h; presion[i] += veloc[i] * h; } mueve = true;
    }
    if (giro !== valor) { giro += (valor - giro) * (quieto ? 1 : 1 - Math.exp(-dt * 38)); if (Math.abs(valor - giro) < 4e-4) giro = valor; mueve = true; }
    if (mueve) posar(); return mueve;
  }
  function ambiente() {
    // el estudio queda fijo respecto de quien mira: la luz no se mueve, se mueve la pieza, como al darla vuelta en la mano
    cam.getWorldDirection(dirCam); if (controlesActivos) giroLuz.copy(cam.quaternion).multiply(quat0); else giroLuz.identity();
    escena.environmentRotation.setFromQuaternion(giroLuz); sol.userData.dir = v3.copy(dirSol).applyQuaternion(giroLuz).clone();
    const abajo = dirCam.y > 0; partes.acrilicos.forEach((o, i) => { o.renderOrder = 10 + (abajo ? 3 - i : i); }); fondo.position.copy(cam.position);
    const on = cfg.led.encendido ? cfg.led.intensidad : 0; M.uLed.value = on; M.fosforo.emissiveIntensity = on * 6; partes.halo.visible = on > 0 && !abajo;
  }
  function ubicarSol(j) {
    v3.copy(sol.userData.dir); if (j !== undefined) { const r = Math.sqrt(halton(j + 1, 5)) * 0.16, t = halton(j + 1, 7) * 2 * Math.PI; v3.x += r * Math.cos(t); v3.z += r * Math.sin(t); v3.y += r * 0.4 * Math.sin(t * 2); v3.normalize(); }
    const p = sol.position.clone(); sol.position.copy(v3).multiplyScalar(200); if (p.distanceToSquared(sol.position) > 1e-6 || ubicarSol.debe) { ubicarSol.debe = moviendo && ritmo.nivel > 0 && !ubicarSol.debe; if (!ubicarSol.debe) renderer.shadowMap.needsUpdate = true; }   // con nivel 1, un cuadro sí y uno no
  }
  // fondo de la página, para el acrílico de color: [{ c: { r, g, b }, p }] con p de 0 (arriba) a 1; un solo tramo = color liso
  function fijarFondo(L) { if (!M.fondo) return; const u = M.fondo.uniforms; u.n.value = Math.min(10, L.length); L.slice(0, 10).forEach((q, i) => { u.c.value[i].set(q.c.r / 255, q.c.g / 255, q.c.b / 255); u.p.value[i] = q.p; }); invalidar(); }
  const rayo = new T.Raycaster(), posCam = new T.Vector3(), der = new T.Vector3(), arr = new T.Vector3();
  // la cámara sigue donde estaba cuando se terminó la imagen (tolerancia: el redondeo de la órbita)
  function camaraQuieta() { if (!apoyo || !post) return false; cam.updateMatrixWorld(); const a = cam.matrixWorld.elements, b = camRef.elements; for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > (i > 11 ? 2e-3 : 1e-5)) return false; return true; }
  function dibujar(j, fija) {
    ambiente(); const acum = j !== undefined;
    if (j === 0) { M.sonda.value = 0; ubicarSol(); renderer.setRenderTarget(rtA); renderer.render(escena, cam); mSuma.blendAlpha = 1; if (apoyo) encima(mDif, rtP); else pasar(mSuma, rtP); pasar(mSuma, rtQ); apoyo = true; cam.updateMatrixWorld(); camRef.copy(cam.matrixWorld); }   // última imagen en movimiento
    ubicarSol(acum ? j : undefined); M.sonda.value = acum && !movil ? 1 : 0;
    if (M.sonda.value) { const y = 1 - 2 * ((j * 0.7548776662 + 0.5) % 1), r = Math.sqrt(1 - y * y), t = 2 * Math.PI * ((j * 0.5698402910 + 0.5) % 1); sonda.position.set(r * Math.cos(t), y, r * Math.sin(t)).multiplyScalar(200); sonda.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true; }
    if (acum && j > 0) {
      // muestra desplazada en la lente: enfoque real, sin halos en el acrílico; solo de cerca
      cam.updateMatrixWorld(); posCam.copy(cam.position); const P = cam.projectionMatrix.elements, p8 = P[8], p9 = P[9], d = cam.position.distanceTo(ctl.target), foco = dibujar.foco || d;
      const cerca = opciones.sinEnfoque || !controlesActivos ? 0 : 1 - 0.6 * T.MathUtils.smoothstep(d / distBase, 0.3, 0.7), R = cerca * foco * 0.011, suave = opciones.sinEnfoque ? 1 : 2.2, r = Math.sqrt(halton(j, 2)) * R, t = halton(j, 3) * 2 * Math.PI, dx = r * Math.cos(t), dy = r * Math.sin(t);
      der.setFromMatrixColumn(cam.matrixWorld, 0); arr.setFromMatrixColumn(cam.matrixWorld, 1); cam.position.addScaledVector(der, dx).addScaledVector(arr, dy);
      P[8] += -P[0] * dx / foco + lente(halton(j, 5)) * suave * 2 / rtA.width; P[9] += -P[5] * dy / foco + lente(halton(j, 7)) * suave * 2 / rtA.height;
      renderer.setRenderTarget(rtA); renderer.render(escena, cam); cam.position.copy(posCam); P[8] = p8; P[9] = p9; cam.updateMatrixWorld();
    } else { renderer.setRenderTarget(rtA); renderer.render(escena, cam); }
    if (acum) { mSuma.blendAlpha = 1 / (j + 1); renderer.autoClear = j === 0; pasar(mSuma, rtB); renderer.autoClear = true; }
    mSal.uniforms.t.value = acum ? rtB.texture : rtA.texture; mSal.uniforms.q.value = rtP.texture; mSal.uniforms.c0.value = rtQ.texture; mSal.uniforms.dif.value = fija ? 1 : 0; mSal.uniforms.k.value = acum ? fundido = T.MathUtils.smoothstep((j + 1) / MUESTRAS, buena ? 0.6 : 0.12, 1) : 1; pasar(mSal, null);
  }
  // al girar se gasta lo que el equipo puede; quieta, siempre el detalle completo
  function detalle(mov) { const n = mov ? ritmo.nivel : 0; moviendo = mov; rebajada = n > 0; M.uRayos.value = (movil ? [2, 1, 1] : [4, 2, 1])[n]; M.uRebotes.value = movil ? 3 : [8, 5, 4][n]; if (n > 1 && post && rtA.samples > 2) { rtA.samples = 2; rtA.dispose(); } }
  const lente = u => u < 0.5 ? Math.sqrt(u / 2) - 0.5 : 0.5 - Math.sqrt((1 - u) / 2);   // filtro triangular: suavidad de lente, no de píxel
  function enfocar() { rayo.setFromCamera(new T.Vector2(), cam); const h = rayo.intersectObjects([partes.cuerpoPerilla, partes.embolos, raiz.children[0].children[0]], false)[0]; dibujar.foco = h ? h.distance : cam.position.distanceTo(ctl.target);
    // sobre la placa el foco queda a la altura de los botones: los circuitos salen apenas blandos, como en una macro
    if (h && !otro && h.object !== partes.cuerpoPerilla && h.object !== partes.embolos) dibujar.foco -= Math.min(9, h.distance * 0.08); }

  let ultimo = 0, seguido = false;
  function cuadro(t) {
    rafId = 0; if (!vivo || !visible || !listo || !activo) return; const ms = t - ultimo, dt = Math.min(0.033, ms / 1000 || 0.016); ultimo = t;
    if (seguido && ms < 250) { if (!ritmo.ocupado) lentos = ms > (ritmo.nivel < 2 ? 18.5 : 22) ? lentos + 1 : Math.max(0, lentos - 1); if (lentos > 7 && ritmo.nivel < 2) { ritmo.nivel++; lentos = 0; } else if (lentos > 14 && escala > 0.65) { escala *= 0.8; lentos = 0; } } seguido = false;
    const giraCam = controlesActivos && ctl.update(), mueve = animar(dt);
    if (sucio || giraCam || mueve) { sucio = false; muestra = 0;
      const fija = camaraQuieta(); seguido = !fija;   // apretar o girar la perilla no toca la calidad: imagen terminada + lo que cambió
      if (fija) { if (fundido > 0.95) buena = true; if (fundido) { mSuma.uniforms.t.value = rtB.texture; mSuma.blendAlpha = fundido; encima(mSuma, rtP); mSuma.uniforms.t.value = rtA.texture; } } else { apoyo = buena = false; dibujar.foco = 0; if (usada !== escala) resolucion(escala); }
      fundido = 0; detalle(!fija); dibujar(undefined, fija); ubicarFoco(); pedir(); }
    else if (post && muestra < MUESTRAS) { if (!muestra) { if (!dibujar.foco) enfocar(); detalle(false); if (usada !== 1) resolucion(1); } dibujar(muestra++); if (muestra < MUESTRAS) pedir(); }
    else if (!post && (rebajada || usada !== 1)) { detalle(false); if (usada !== 1) resolucion(1); dibujar(); }   // teléfono: último cuadro a detalle completo
  }
  const pedir = () => { if (!rafId && vivo && visible && activo) rafId = requestAnimationFrame(cuadro); };
  function invalidar() { sucio = true; pedir(); }
  ctl.addEventListener('change', invalidar);

  // ── entrada: los punteros sobre un control no llegan a la órbita ──
  const punteros = new Map(), ndc = new T.Vector2();
  const zonaBoton = new T.InstancedMesh(new T.CylinderGeometry(cfg.botones.rZona ?? 4.6, cfg.botones.rZona ?? 4.6, 1.2, 20).rotateX(Math.PI / 2), new T.MeshBasicMaterial(), 12); zonaBoton.frustumCulled = false;
  for (let i = 0; i < 12; i++) zonaBoton.setMatrixAt(i, m4.makeTranslation(lx(cfg.botones.x[i % 3]), ly(cfg.botones.y[i / 3 | 0]), cfg.placa.zSup + (cfg.botones.zZona ?? 3.7)));
  raiz.add(zonaBoton); zonaBoton.visible = false;
  function tocar(e) {
    const r = lienzo.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); rayo.setFromCamera(ndc, cam);
    const tapan = raiz.children[0].children.filter(o => o.isMesh && !o.isInstancedMesh);   // la placa tapa los botones desde el dorso
    const h = rayo.intersectObjects([partes.cuerpoPerilla, zonaBoton, ...tapan], false)[0];
    if (!h) return null; if (h.object === partes.cuerpoPerilla && partes.perilla.visible) return { perilla: true }; return h.object === zonaBoton ? { boton: h.instanceId } : null;
  }
  const angulo = e => { partes.cuerpoPerilla.getWorldPosition(v3); v3.y += 15; v3.project(cam); const r = lienzo.getBoundingClientRect(); const x = e.clientX - r.left - (v3.x + 1) / 2 * r.width, y = e.clientY - r.top - (1 - v3.y) / 2 * r.height; return [Math.atan2(y, x), Math.hypot(x, y)]; };
  const mio = e => { e.stopImmediatePropagation(); };
  oir(envoltorio, 'pointerdown', e => {
    if (e.target !== lienzo || e.button > 0 || !controlesActivos) return; const q = tocar(e); if (!q) return; mio(e); e.preventDefault(); lienzo.setPointerCapture?.(e.pointerId);
    if (q.perilla) { cam.getWorldDirection(dirCam); punteros.set(e.pointerId, { ...q, x: e.clientX, y: e.clientY, a: null, circular: dirCam.y < -0.6, v: valor }); lienzo.style.cursor = 'grabbing'; }
    else { punteros.set(e.pointerId, q); pulsar(q.boton, true, 'p' + e.pointerId); }
  }, { capture: true });
  let toque0 = null;   // un clic con temblor de la mano no es un giro
  oir(lienzo, 'pointerdown', e => { toque0 = toque0 ? null : { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  oir(window, 'pointermove', e => {
    const q = punteros.get(e.pointerId);
    if (toque0 && toque0.id === e.pointerId && !q) { if (Math.hypot(e.clientX - toque0.x, e.clientY - toque0.y) < 4) { mio(e); return; } toque0 = null; }
    if (!q) { if (e.pointerType === 'mouse' && !e.buttons && e.target === lienzo && controlesActivos) lienzo.style.cursor = (h => h ? h.perilla ? 'grab' : 'pointer' : 'default')(tocar(e)); return; }
    mio(e); if (!q.perilla) return; let d;
    if (q.circular) { const [a, radio] = angulo(e); d = radio < 14 || q.a === null ? 0 : a - q.a; d = Math.atan2(Math.sin(d), Math.cos(d)); q.a = radio < 14 ? null : a; d /= cfg.pot.giro * RAD; }   // desde arriba se gira en círculo
    else d = (e.clientX - q.x - (e.clientY - q.y)) / 220;                                                                             // de costado, arrastre lineal
    q.x = e.clientX; q.y = e.clientY; q.v = Math.min(1.12, Math.max(-0.12, q.v + d)); fijar(q.v);
  }, { capture: true });
  const soltar = e => { const q = punteros.get(e.pointerId); if (!q) return; mio(e); punteros.delete(e.pointerId); if (q.perilla) lienzo.style.cursor = 'grab'; else pulsar(q.boton, false, 'p' + e.pointerId); };
  for (const n of ['pointerup', 'pointercancel']) oir(window, n, () => { toque0 = null; }, { capture: true });
  oir(window, 'pointerup', soltar, { capture: true }); oir(window, 'pointercancel', soltar, { capture: true }); oir(lienzo, 'lostpointercapture', soltar);

  // ── teclado: controles HTML enfocables, invisibles, que siguen a su pieza ──
  const grupo = document.createElement('div'); grupo.setAttribute('role', 'group'); grupo.setAttribute('aria-label', 'Controlador MIDI Holomate'); envoltorio.append(grupo);
  const control = (tag, nombre) => { const b = document.createElement(tag); b.setAttribute('aria-label', nombre); b.className = 'holo-control'; Object.assign(b.style, { position: 'absolute', left: 0, top: 0, padding: 0, border: 0, background: 'none', color: 'transparent', pointerEvents: 'none', borderRadius: '6px', outlineOffset: '2px' }); grupo.append(b); return b; };
  const perillaHTML = control('div', 'Perilla'); perillaHTML.tabIndex = 0; perillaHTML.setAttribute('role', 'slider'); perillaHTML.setAttribute('aria-valuemin', 0); perillaHTML.setAttribute('aria-valuemax', 100); perillaHTML.style.borderRadius = '50%';
  function aria() { const n = Math.round(valor * 100); perillaHTML.setAttribute('aria-valuenow', n); perillaHTML.setAttribute('aria-valuetext', n + ' por ciento'); } aria();
  const botonesHTML = Array.from({ length: 12 }, (_, i) => { const b = control('button', `Botón ${i + 1} de 12`); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
    oir(b, 'keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) pulsar(i, true, 't'); } }); oir(b, 'keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pulsar(i, false, 't'); } }); oir(b, 'blur', () => pulsar(i, false, 't'));
    oir(b, 'click', e => { if (e.detail === 0 && e.isTrusted) { pulsar(i, true, 'c'); setTimeout(() => vivo && pulsar(i, false, 'c'), 120); } }); return b; });   // lectores de pantalla
  oir(perillaHTML, 'keydown', e => { const p = e.shiftKey ? 0.1 : 0.02, d = { ArrowRight: p, ArrowUp: p, ArrowLeft: -p, ArrowDown: -p, PageUp: 0.1, PageDown: -0.1, Home: -1, End: 1 }[e.key]; if (d) { e.preventDefault(); fijar(valor + d); } });
  for (const b of [perillaHTML, ...botonesHTML]) oir(b, 'focus', () => ubicarFoco());
  function ubicarFoco() {
    const f = document.activeElement, i = botonesHTML.indexOf(f); if (i < 0 && f !== perillaHTML) return; const P = i < 0, c = P ? [cfg.pot.x, cfg.pot.y, cfg.perilla.zFoco ?? 28.7, cfg.perilla.rFoco ?? 6.4] : [cfg.botones.x[i % 3], cfg.botones.y[i / 3 | 0], cfg.botones.zFoco ?? 10, 6];
    let a = 1e9, b = 1e9, z = -1e9, w = -1e9; for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4; v3.set(lx(c[0]) + Math.cos(t) * c[3], ly(c[1]) + Math.sin(t) * c[3], c[2]); raiz.localToWorld(v3).project(cam); const x = (v3.x + 1) / 2 * ancho, y = (1 - v3.y) / 2 * alto; a = Math.min(a, x); z = Math.max(z, x); b = Math.min(b, y); w = Math.max(w, y); }
    Object.assign(f.style, { transform: `translate(${a}px,${b}px)`, width: z - a + 'px', height: w - b + 'px' });
  }

  const ro = new ResizeObserver(medir); ro.observe(envoltorio);
  const io = new IntersectionObserver(([x]) => { visible = x.isIntersecting && !document.hidden; visible && invalidar(); }); io.observe(envoltorio);
  oir(document, 'visibilitychange', () => { visible = !document.hidden; visible && invalidar(); });
  oir(window, 'blur', () => origenes.forEach((s, i) => [...s].forEach(o => pulsar(i, false, o))));
  oir(lienzo, 'webglcontextrestored', invalidar);
  fijarFondo(cfg.fondo ? [{ c: { r: 214, g: 215, b: 216 }, p: 0 }] : [[0, 0, 0, 0], [6, 7, 15, .25], [51, 56, 106, .47], [100, 109, 136, .58], [154, 157, 151, .7], [203, 203, 195, .83], [244, 243, 238, 1]].map(([r, g, b, p]) => ({ c: { r, g, b }, p })));
  medir(); ambiente(); posar();
  // se compila en paralelo con la descarga y para el destino real (rtA): con otro destino, three rehace todo en el primer cuadro
  renderer.setRenderTarget(rtA); promesas.push(renderer.compileAsync(escena, cam)); renderer.setRenderTarget(null);
  ritmo.ocupado++;
  const promesa = Promise.all(promesas).then(async () => { for (const t of texs) { if (!vivo) return; if (opciones.pausa) await opciones.pausa(); renderer.initTexture(t); } if (opciones.pausa) await opciones.pausa(); if (!vivo) return; listo = true; dibujar(); invalidar(); }).finally(() => { ritmo.ocupado--; });   // «listo» = primer cuadro ya dibujado

  return {
    listo: promesa, config: cfg, get activo() { return activo; }, set activo(v) { activo = v; if (v) { ultimo = 0; invalidar(); } }, get valor() { return valor; }, fijarPerilla: fijar, fijarFondo, get vista() { return cam.position.clone().sub(ctl.target).toArray(); }, set vista(v) { cam.position.fromArray(v).add(ctl.target); ctl.update(); invalidar(); }, pulsar: (i, on) => pulsar(i, on, 'api'), invalidar,
    get info() { return { calidad: movil ? 'baja' : 'alta', post, triangulos: renderer.info.render.triangles, ancho: rtA.width, alto: rtA.height }; },
    // herramientas de verificación
    _: { T, cam, ctl, partes, escena, renderer, M, get quieto() { return listo && !sucio && !rafId; }, dibujar: j => dibujar(j), post: v => { post = v; invalidar(); },
      vista({ pos, quat, fov }) { controlesActivos = false; ctl.enabled = false; cam.position.fromArray(pos); cam.quaternion.fromArray(quat); cam.fov = fov; cam.aspect = ancho / alto; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); invalidar(); },
      mirar(polar, az, zoom = 1, blanco) { if (blanco) ctl.target.set(lx(blanco[0]), blanco[2], -ly(blanco[1])); cam.position.setFromSphericalCoords(distBase / zoom, polar * RAD, az * RAD).add(ctl.target); ctl.update(); invalidar(); } },
    dispose() {
      if (!vivo) return; vivo = false; cancelAnimationFrame(rafId); corte.abort(); ro.disconnect(); io.disconnect(); ctl.dispose();
      escena.traverse(o => { o.geometry?.dispose(); o.isInstancedMesh && o.dispose(); [].concat(o.material || []).forEach(m => m.dispose()); });
      texs.forEach(t => t.dispose()); sol.shadow.dispose(); sonda.shadow.dispose(); [rtA, rtB, rtQ, rtP, rtEnv].forEach(r => r.dispose()); [cuad.geometry, mSuma, mSal, mDif].forEach(r => r.dispose()); renderer.dispose(); renderer.forceContextLoss(); envoltorio.remove();
    },
  };
}
