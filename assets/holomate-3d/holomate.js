import * as T from 'three';
import { OrbitControls } from './lib/OrbitControls.js';
import { CURVAS } from './acrilico.js';
import { CONFIG } from './config.js';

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
  const k = i => `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`;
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
  const M = { sonda: { value: 0 } }, F = o => { const m = new T.MeshPhysicalMaterial(o); m.userData.sonda = M.sonda; return inyectar(m, {}); };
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
    luz: 'reflectedLight.indirectSpecular /= 1.+.55*reflectedLight.indirectSpecular; float dl = length((vPos.xy-vec2(0.,-13.1))/vec2(1.25,1.)); totalEmissiveRadiance += uLedC*uLed*(.10*exp(-dl*dl*.35)+.35*exp(-dl*dl*2.2));',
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
  // tornillos y tuercas: casi transparentes y brillantes. Se ve lo de atrás; el borde, donde hay más material, se aclara.
  const cristalino = (v, r) => gastar(F({ color: new T.Color(0.80, 0.81, 0.78), roughness: r, ior: 1.46, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }), {
    normal: '{ vec2 um = uvM(21.), r = dif(uMetal, um); normal = relieve(normal, r.x*.004*uUso, r.y*.004*uUso); }',
    salida: `{ vec3 Va = normalize(vViewPosition); float nv = abs(dot(normal, Va)), g = 1.-nv, Fr = .035+.965*pow(g, 5.), v = ${v.toFixed(2)}+.34*g*g;
      vec3 rr = envMapRotation*transformDirectionByInverseViewMatrix(normalize(refract(-Va, normal, .685)), viewMatrix), dentro = min(textureLod(envMap, rr, roughnessToMip(.3)).rgb*envMapIntensity, vec3(1.1));
      vec3 sp = totalSpecular/(1.+totalSpecular*.4); gl_FragColor = vec4((dentro*.75+.16)*vec3(.97,.985,.95)*v + sp, clamp(v+Fr*(1.-v), 0., 1.)); }` });
  M.nailon = cristalino(0.2, 0.16); M.rosca = cristalino(0.16, 0.2);
  M.perilla = gastar(F({ color: new T.Color(0.775, 0.755, 0.705), roughness: 0.24, ior: 1.5 }), {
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
  const [x0, x1] = cfg.tornillos.x.map(lx), [y0, y1] = cfg.tornillos.y.map(ly), P = cfg.placa;
  const TRAZO = /* glsl */`
    vec3 aObj(vec3 w){ return vec3(w.x,-w.z,w.y); }
    vec3 cielo(vec3 o, float r){ return min(textureLod(envMap, envMapRotation*normalize(vec3(o.x,o.z,-o.y)), roughnessToMip(r)).rgb*envMapIntensity, vec3(1.5)); }
    vec4 trazar(vec3 p, vec3 d){
      float z0 = clamp(floor(p.z*.5)*2., 0., 6.); vec4 w = z0 > 5. ? vec4(${V[1]}) : vec4(${V[0]}); d += vec3(1e-5); p += d*.02;
      for (int i = 0; i < ${movil ? 3 : 8}; i++) {
        vec3 s = sign(d), tt = max((vec3(s.xy*vec2(36.25,56.5), z0+(s.z > 0. ? 2. : 0.))-p)/d, 0.); int k = 0;
        float t = min(tt.x, min(tt.y, tt.z)); vec3 n = t == tt.x ? vec3(-s.x,0.,0.) : t == tt.y ? vec3(0.,-s.y,0.) : vec3(0.,0.,-s.z);
        if (z0 > 1.) { vec2 a = (w.xy-p.xy)/d.xy, b = (w.zw-p.xy)/d.xy, mn = min(a,b), mx = max(a,b); float e = max(mn.x,mn.y);
          if (e > (i == 0 ? .25 : 0.) && e < min(mx.x,mx.y) && e < t) { t = e; k = 1; n = mn.x > mn.y ? vec3(-s.x,0.,0.) : vec3(0.,-s.y,0.); } }
        vec2 c = vec2(p.x+d.x*3. > 0. ? ${x1.toFixed(3)} : ${x0.toFixed(3)}, p.y+d.y*3. > 0. ? ${y0.toFixed(3)} : ${y1.toFixed(3)}), m = p.xy-c;   // tornillo más próximo
        float A = dot(d.xy,d.xy), B = dot(m,d.xy), D = B*B-A*(dot(m,m)-2.1);
        if (D > 0.) { float q = (-B-sqrt(D))/A; if (q > 0. && q < t) { vec3 h = vec3(normalize(m+d.xy*q),0.); return vec4((.12+.8*cielo(refract(d,h,1.02),.3)+.5*cielo(h,.2)*pow(1.-abs(dot(d,h)),3.))*(.94+.06*sin((p.z+d.z*q)*14.)), .42); } }
        p += d*t; vec3 r = refract(d, n, 1.49);
        if (dot(r,r) < .5) { d = reflect(d, n); p += d*.001; continue; }            // reflexión total
        if (k == 1) {                                                                // sale al hueco donde está la placa
          if (p.z > ${(P.zSup - P.espesor).toFixed(2)} && p.z < ${P.zSup.toFixed(2)}) return vec4(vec3(.13,.125,.11)*(.65+.7*ruido(vec2((p.x+p.y)*1.9+floor(p.z*5.)*3.7, p.z*11.))), .95);
          float w = p.z < 5. ? smoothstep(-.13, .05, r.z) : smoothstep(.13, -.05, r.z);   // gradual: a ras del hueco el corte duro titila
          return mix(vec4(cielo(r, .28)*1.1, .72), vec4(vec3(.012)+.05*cielo(reflect(r,vec3(0.,0.,1.)),.4), .94), w);
        }
        return vec4(cielo(r, .28)*1.1, .38);
      }
      return vec4(cielo(d, .5)*.9, .4);
    }`;
  const mezcla = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor };
  const acrCara = (velo, ext) => gastar(F({ color: 0xffffff, roughness: 0.03, ior: 1.49, ...mezcla }), {
    rug: `vec2 uc = uvCaja(vPos.xy*(vPos.z < 1. ? vec2(-1.,1.) : vec2(1.))${ext < 1 ? '.yx*vec2(.6,1.)' : ''}); float gs = texture2D(uVelo, uc).r*uUso, ra = clamp((.6-texture2D(uRayas, uc).r)*1.8,0.,1.)*uUso, pv = texture2D(uPolvo, uc).r*uUso;
      roughnessFactor += gs*.42+ra*.25;`,
    normal: `{ vec2 r = dif(uRayas, uc); normal = relieve(normal, r.x*.02*uUso, r.y*.02*uUso); vec2 o = vPos.xy*.09;   // la plancha colada ondula apenas
      normal = relieve(normal, (ruido(o+dFdx(o))-ruido(o))*.03*uUso, (ruido(o+dFdy(o))-ruido(o))*.03*uUso); }`,
    salida: `
      float nv = abs(dot(normal, normalize(vViewPosition))), Fr = (.04+.96*pow(1.-nv, 5.))*${ext.toFixed(2)}, v = ${velo.toFixed(3)}+(gs*.075+ra*.16+pv*.55)*${(0.3 + 0.7 * ext).toFixed(2)};
      vec3 sp = totalSpecular/(1.+totalSpecular*.7);
      gl_FragColor = vec4(reflectedLight.indirectDiffuse*v + sp*${ext.toFixed(2)}*(gl_FrontFacing?1.:.4), clamp(v+Fr*.8, 0., 1.));` });
  const acrCanto = velo => {
    const m = gastar(F({ color: 0xffffff, roughness: 0.1, ior: 1.49, ...mezcla }), { u: { uTapa: { value: velo } }, pars: 'uniform float uTapa;\n' + TRAZO,
      normal: `float per = abs(normal.x)+vPos.x+vPos.y; { per = vPos.x+vPos.y; vec2 c = vec2(per*5.5, vPos.z*.4), e = vec2(per*1.3, vPos.z*.25), h = vec2(per*17., vPos.z*.8);   // estrías verticales del corte láser
        float dx = (ruido(c+dFdx(c))-ruido(c))*.0036*lejos(c)+(ruido(e+dFdx(e))-ruido(e))*.018+(ruido(h+dFdx(h))-ruido(h))*.0008*lejos(h), dy = (ruido(c+dFdy(c))-ruido(c))*.0036*lejos(c)+(ruido(e+dFdy(e))-ruido(e))*.018+(ruido(h+dFdy(h))-ruido(h))*.0008*lejos(h);
        normal = relieve(normal, dx*(.3+.7*uUso), dy*(.3+.7*uUso)); }`,
      salida: `
        vec3 Va = normalize(vViewPosition); float nv = abs(dot(normal, Va)), Fr = .04+.96*pow(1.-nv, 5.), bis = smoothstep(.02,.3,abs(vBis)), sup = step(0., vBis);
        vec3 sp = totalSpecular/(1.+totalSpecular*.55);
        vec4 q; if (gl_FrontFacing && bis < .6) {
          vec3 dr = normalize(refract(aObj(transformDirectionByInverseViewMatrix(-Va, viewMatrix)), aObj(transformDirectionByInverseViewMatrix(normal, viewMatrix)), .671)), ax = dFdx(vPos), ay = dFdy(vPos);
          // una sola llamada a trazar(): cada copia suma segundos de compilación. Quieta alcanza una muestra: suaviza la acumulación
          int n = uSonda > .5 ? 1 : ${movil ? 2 : 4}; q = vec4(0.);
          for (int i = 0; i < n; i++) { float f = float(i); vec3 o = n == 1 ? vec3(0.) : ax*((f+.5)*${movil ? '.5' : '.25'}-.5)+ay*(fract(f*.5+.25)-.5+.125*(f-1.5)); vec4 t = trazar(vPos+o, dr); q += vec4(t.rgb*t.a, t.a); }
          q.rgb /= max(q.a, .001); q.a /= float(n);
        } else { vec3 rr = refract(-Va, normal, .671); q = vec4(min(cielo(aObj(transformDirectionByInverseViewMatrix(normalize(rr), viewMatrix)), .35), vec3(.8)), uTapa); }
        q.a *= mix(1., .5, step(dot(vPos.xy, aObj(transformDirectionByInverseViewMatrix(normal, viewMatrix)).xy), 0.));   // paredes de la ventana: más tenues
        q.rgb *= vec3(.95,.968,.958);
        // filo: mellas y roce, blanquean el acrílico
        float mn = floor(vPos.z*.5+.5)*9.; float mella = smoothstep(.62,.95,ruido(vec2(per*.31, mn)))*smoothstep(.35,.9,ruido(vec2(per*4.3, mn+vPos.z*5.)))*bis*uUso;
        q.a = mix(q.a, q.a*.8, bis); q = mix(q, vec4(vec3(.6), .7), mella*.6);
        gl_FragColor = vec4(q.rgb*q.a + sp*(.9+.5*bis*sup), clamp(q.a+Fr*(1.-q.a), 0., 1.));` });
    const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s);
      s.vertexShader = s.vertexShader.replace('varying vec2 vIns;', 'varying vec2 vIns; varying float vBis;').replace('vIns = vec2(0.);', 'vIns = vec2(0.); vBis = normal.z;');
      s.fragmentShader = s.fragmentShader.replace('varying vec2 vIns;', 'varying vec2 vIns; varying float vBis;'); };
    return m;
  };
  if (cfg.acrilico.modo === 'transmision') M.acrCara = M.acrInterna = M.acrCanto = M.acrCantoBase = M.acrCantoCav = F({ color: 0xffffff, roughness: 0.04, transmission: 1, thickness: 2, ior: 1.49 });
  else { M.acrCara = acrCara(0.012, 1); M.acrInterna = acrCara(0.006, 0.1); M.acrCantoBase = acrCanto(0.4); M.acrCanto = M.acrCantoCav = acrCanto(0.13); }
  return M;
}

// ───────────────────────── objeto ─────────────────────────
/** Montaje a mano: cada pieza queda apenas girada e inclinada, siempre igual para la misma posición. */
const torcer = (x, y, k) => { const a = n => { const s = Math.sin(x * 12.9898 + y * 78.233 + n * 37.719) * 43758.5453; return (s - Math.floor(s) - 0.5) * 2 * k * RAD; }; return new T.Matrix4().makeRotationFromEuler(new T.Euler(a(1) * 0.35, a(2) * 0.35, a(3))); };
function construir(cfg, M, partes) {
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
  // tornillos de nailon
  const t = cfg.tornillos, pt = t.x.flatMap(x => t.y.map(y => [x, y])), R = t.rCabeza, hc = t.altoCabeza;
  varias(geoCabeza(R, hc, t.cruz), M.nailon, pt, 8.02, carcasa, i => [0.6, 2.1, 1.1, 2.7][i]).renderOrder = 6;
  varias(geoRosca(t.rRosca, -2.02 - t.sobresale, 8), M.rosca, pt, 0, carcasa, i => [0.3, 1.9, 4, 5.2][i], false).renderOrder = 4;
  const hex = poligono(Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)].map(v => v * t.tuerca / Math.sqrt(3))), 0.5); hex.holes.push(circulo(t.rRosca - 0.05));
  varias(extruir(hex, 0, t.altoTuerca, 0.32, 4), M.nailon, pt, -2.02, carcasa, i => [0.2, 0.9, 0.5, 0.05][i]).renderOrder = 5;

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
  partes.cuerpoPerilla = malla(k.cuerpo, M.perilla, undefined, 0, 0, per); malla(k.linea, M.tinta, undefined, 0, 0, per, false);
  M.paredLinea = new T.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.6, side: T.DoubleSide }); malla(k.pared, M.paredLinea, undefined, 0, 0, per, false);
  malla(new T.CircleGeometry(cfg.perilla.rBase - 0.5, 40).rotateX(Math.PI), M.negroMate, undefined, 0, 0, per).position.z = 0.3;

  // Bit-C
  const q = cfg.bitc, B = new T.Group(); B.position.set(lx(q.cx), ly(q.y0 + q.alto / 2), 0); g.add(B);
  const by = y => q.y0 + q.alto / 2 - y, zb = q.z0 + q.espesor, en = (geo, mat, x, y, z = zb) => { const o = malla(geo, mat, undefined, 0, 0, B); o.position.set(x - q.cx, by(y), z); return o; };
  const placaB = malla(porCaras(extruir(rect(q.ancho, q.alto, q.radio), q.z0, q.espesor, 0.14, 3, 8)), [M.bitc, M.bitcDorso, M.bitcCanto], undefined, 0, 0, B); placaB.position.z = 0;
  varias(caja(2.5, 2.5, q.z0 - Z - 0.02, 0, 0, 0, 0.14), M.negro, hil, Z);
  const pin = [1, 5].map(s => geoSoldadura(0.86, 0.75, 1.6, 0.3, s)); pin.forEach((o, k) => varias(o, M.estano, hil.filter((_, i) => i % 2 === k), zb, g, giro, true, cfg.uso * 5));
  // USB-C: el eje de extrusión apunta hacia el borde superior del objeto
  const US = 8.94, UH = 3.2, UL = 7.35, y0 = 4.95, boca = rect(US, UH, 1.5); boca.holes.push(rect(US - 0.6, UH - 0.6, 1.2, T.Path));
  const forro = rect(US - 0.56, UH - 0.56, 1.2); forro.holes.push(rect(US - 0.9, UH - 0.9, 1.05, T.Path));
  const haciaArriba = geo => geo.rotateX(-Math.PI / 2);   // z de extrusión -> +y local
  const usb = new T.Group(); usb.position.set(0, by(y0 + UL), zb + UH / 2 - 0.05); B.add(usb);
  malla(unir(haciaArriba(extruir(boca, 0, UL, 0.125, 4, 12)), haciaArriba(extruir(rect(US - 0.4, UH - 0.4, 1.3), 0.02, 0.5, 0.05, 1)),
    ...[-1, 1].flatMap(s => [caja(0.35, 1.5, 1.2, s * (US / 2 - 0.05), 1.2, -1.75), caja(0.35, 1.3, 1.2, s * (US / 2 - 0.05), 5.1, -1.75)])), M.usb, undefined, 0, 0, usb);
  malla(unir(haciaArriba(extruir(rect(6.7, 0.7, 0.2), 0.4, UL - 1.4, 0.06, 1)), haciaArriba(extruir(rect(US - 0.7, UH - 0.7, 1.1), 0.4, 1, 0.02, 1)), haciaArriba(extruir(forro, 0.4, UL - 0.75, 0.05, 1))), M.negro, undefined, 0, 0, usb);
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
  M.halo = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { k: M.uLed, c: { value: new T.Color(cfg.led.color) } },
    vertexShader: 'varying vec2 u; void main(){ u = position.xy; vec4 p = modelViewMatrix*vec4(0.,0.,0.,1.); p.xy += position.xy; p.z += .6; gl_Position = projectionMatrix*p; }',
    fragmentShader: 'varying vec2 u; uniform float k; uniform vec3 c; void main(){ float r = length(u)/3.2, f = max(0., 1.-r); vec3 l = c*k*(.42*f*f*f+.5*exp(-r*r*40.)*f); gl_FragColor = vec4(l, clamp(max(l.r,max(l.g,l.b)), 0., 1.)); }' });
  partes.halo = malla(new T.PlaneGeometry(6.4, 6.4), M.halo, undefined, 0, 0, B, false); partes.halo.position.set(0, by(35.6), zb + 0.5); partes.halo.renderOrder = 20;
  partes.carcasa = carcasa; g.add(carcasa);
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

// ───────────────────────── montaje ─────────────────────────
export function mount(contenedor, opciones = {}) {
  const cfg = structuredClone(CONFIG); for (const k in opciones.config || {}) cfg[k] = typeof cfg[k] === 'object' ? { ...cfg[k], ...opciones.config[k] } : opciones.config[k];
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const movil = opciones.calidad ? opciones.calidad === 'baja' : matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  let renderer; const lienzo = document.createElement('canvas');
  try { renderer = new T.WebGLRenderer({ canvas: lienzo, antialias: false, alpha: !cfg.fondo, premultipliedAlpha: true, powerPreference: 'high-performance' }); }
  catch { const im = document.createElement('img'); im.src = AQUI + 'foto-respaldo.jpg'; im.alt = 'Controlador MIDI Holomate, vista superior'; im.className = 'holo-foto'; contenedor.append(im); return { dispose: () => im.remove(), listo: Promise.resolve(), sinWebGL: true }; }
  lienzo.className = 'holo-lienzo'; Object.assign(lienzo.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', outline: 'none' });
  const envoltorio = document.createElement('div'); Object.assign(envoltorio.style, { position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }); envoltorio.append(lienzo); contenedor.append(envoltorio);
  const corte = new AbortController(), oir = (o, e, f, x = {}) => o.addEventListener(e, f, { signal: corte.signal, ...x });
  let escala = 1, usada = 1, lentos = 0;   // densidad adaptable: baja de a pasos si el equipo no llega a 45 fps en movimiento
  let vivo = true, sucio = true, rafId = 0, visible = true, muestra = 0, listo = false, post = opciones.post ?? !movil, controlesActivos = true;
  const MUESTRAS = 80, partes = {};

  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = T[cfg.mapeo + 'ToneMapping']; renderer.toneMappingExposure = cfg.exposicion;
  const escena = new T.Scene(), rtEnv = estudio(renderer, cfg.ambiente); escena.environment = rtEnv.texture;
  const fondo = new T.Mesh(new T.SphereGeometry(1500, 24, 16), new T.MeshBasicMaterial({ color: cfg.fondo || 0, side: T.BackSide })); fondo.visible = !!cfg.fondo; escena.add(fondo);   // sin fondo: lienzo transparente
  renderer.setClearColor(0, cfg.fondo ? 1 : 0);

  const cargador = new T.TextureLoader(), suf = movil ? '-m' : '', texs = [];
  const repetir = t => { t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
  const promesas = [], tx = n => { let t; promesas.push(new Promise((ok, no) => { t = cargador.load(`${AQUI}tex/${n}.webp`, () => t.image.decode().then(ok, ok), undefined, () => no(new Error('No cargó ' + n))); })); t.anisotropy = renderer.capabilities.getMaxAnisotropy(); texs.push(t); return t; };
  const M = crearMateriales(cfg, { frente: tx('placa-frente' + suf), dorso: tx('placa-dorso' + suf), ao: tx('oclusion-placa'), bitc: tx('bitc'), bitcDorso: tx('bitc-dorso'), marcas: tx('bitc-marcas'), rayas: tx('uso-rayas' + suf), velo: tx('uso-velo' + suf), polvo: tx('uso-polvo' + suf), metal: repetir(tx('uso-metal')) }, movil);
  if (movil) [M.acrCara, M.acrInterna, M.acrCanto, M.acrCantoBase, M.acrCantoCav].forEach(m => { m.forceSinglePass = true; });
  const raiz = new T.Group(); raiz.rotation.x = -Math.PI / 2; escena.add(raiz); raiz.add(construir(cfg, M, partes));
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
  const cam = new T.PerspectiveCamera(20, 1, 5, 3000), ctl = new OrbitControls(cam, lienzo), centro = new T.Vector3(0, 5, 0); ctl.target.copy(centro);
  Object.assign(ctl, { enableDamping: !quieto, dampingFactor: 0.07, enablePan: false, rotateSpeed: 0.75, zoomSpeed: 0.7, minPolarAngle: 0.02, maxPolarAngle: 170 * RAD });
  let distBase = 500, ancho = 1, alto = 1, encuadrada = false;
  function resolucion(s = usada) {
    usada = s; renderer.setPixelRatio((opciones.densidad ?? Math.max(1, Math.min(devicePixelRatio || 1, 2))) * s); renderer.setSize(ancho, alto, false);
    const d = renderer.getDrawingBufferSize(new T.Vector2()); [rtA, rtB, rtQ].forEach(r => r.setSize(d.x, d.y));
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
  const rtA = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }), rtB = new T.WebGLRenderTarget(4, 4, { type: post ? T.FloatType : T.HalfFloatType, depthBuffer: false }), rtQ = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false });
  if (post && !renderer.extensions.has('EXT_float_blend')) rtB.texture.type = T.HalfFloatType;
  const vs = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', orto = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), cuad = new T.Mesh(new T.PlaneGeometry(2, 2)); cuad.frustumCulled = false;
  const mSuma = new T.ShaderMaterial({ transparent: true, blending: T.CustomBlending, blendSrc: T.ConstantAlphaFactor, blendDst: T.OneMinusConstantAlphaFactor, blendAlpha: 1, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: rtA.texture } }, vertexShader: vs, fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ vec4 c = texture2D(t,u); gl_FragColor = vec4(min(c.rgb, vec3(12.)), c.a); }' });
  const mSal = new T.ShaderMaterial({ blending: T.NoBlending, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, q: { value: null }, k: { value: 1 } }, vertexShader: vs, fragmentShader: `varying vec2 u; uniform sampler2D t, q; uniform float k;
    float d(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715))))-.5; }
    void main(){ vec4 c = texture2D(t,u); if (k < .999) c = mix(texture2D(q,u), c, k); float a = clamp(c.a, 0., 1.); gl_FragColor = vec4(c.rgb/max(a, .004), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vec4(clamp(gl_FragColor.rgb + d(gl_FragCoord.xy)/255., 0., 1.)*a, a); }` });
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
    const p = sol.position.clone(); sol.position.copy(v3).multiplyScalar(200); if (p.distanceToSquared(sol.position) > 1e-6) renderer.shadowMap.needsUpdate = true;
  }
  const rayo = new T.Raycaster(), posCam = new T.Vector3(), der = new T.Vector3(), arr = new T.Vector3();
  function dibujar(j) {
    ambiente(); const acum = j !== undefined;
    if (j === 0) { M.sonda.value = 0; ubicarSol(); renderer.setRenderTarget(rtA); renderer.render(escena, cam); mSuma.blendAlpha = 1; pasar(mSuma, rtQ); }   // última imagen en movimiento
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
    mSal.uniforms.t.value = acum ? rtB.texture : rtA.texture; mSal.uniforms.q.value = rtQ.texture; mSal.uniforms.k.value = acum ? T.MathUtils.smoothstep((j + 1) / MUESTRAS, 0.12, 1) : 1; pasar(mSal, null);
  }
  const lente = u => u < 0.5 ? Math.sqrt(u / 2) - 0.5 : 0.5 - Math.sqrt((1 - u) / 2);   // filtro triangular: suavidad de lente, no de píxel
  function enfocar() { rayo.setFromCamera(new T.Vector2(), cam); const h = rayo.intersectObjects([partes.cuerpoPerilla, partes.embolos, raiz.children[0].children[0]], false)[0]; dibujar.foco = h ? h.distance : cam.position.distanceTo(ctl.target);
    // sobre la placa el foco queda a la altura de los botones: los circuitos salen apenas blandos, como en una macro
    if (h && h.object !== partes.cuerpoPerilla && h.object !== partes.embolos) dibujar.foco -= Math.min(9, h.distance * 0.08); }

  let ultimo = 0, seguido = false;
  function cuadro(t) {
    rafId = 0; if (!vivo || !visible || !listo) return; const ms = t - ultimo, dt = Math.min(0.033, ms / 1000 || 0.016); ultimo = t;
    if (seguido && ms < 250) { lentos = ms > 22 ? lentos + 1 : Math.max(0, lentos - 1); if (lentos > 14 && escala > 0.65) { escala *= 0.8; lentos = 0; } } seguido = false;
    const giraCam = controlesActivos && ctl.update(), mueve = animar(dt);
    if (sucio || giraCam || mueve) { sucio = false; seguido = true; muestra = 0; if (usada !== escala) resolucion(escala); dibujar(); ubicarFoco(); pedir(); }
    else if (post && muestra < MUESTRAS) { if (!muestra) { enfocar(); if (usada !== 1) resolucion(1); } dibujar(muestra++); if (muestra < MUESTRAS) pedir(); }
  }
  const pedir = () => { if (!rafId && vivo && visible) rafId = requestAnimationFrame(cuadro); };
  function invalidar() { sucio = true; pedir(); }
  ctl.addEventListener('change', invalidar);

  // ── entrada: los punteros sobre un control no llegan a la órbita ──
  const punteros = new Map(), ndc = new T.Vector2();
  const zonaBoton = new T.InstancedMesh(new T.CylinderGeometry(4.6, 4.6, 1.2, 20).rotateX(Math.PI / 2), new T.MeshBasicMaterial(), 12); zonaBoton.frustumCulled = false;
  for (let i = 0; i < 12; i++) zonaBoton.setMatrixAt(i, m4.makeTranslation(lx(cfg.botones.x[i % 3]), ly(cfg.botones.y[i / 3 | 0]), cfg.placa.zSup + 3.7));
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
  oir(window, 'pointermove', e => {
    const q = punteros.get(e.pointerId);
    if (!q) { if (e.pointerType === 'mouse' && !e.buttons && e.target === lienzo && controlesActivos) lienzo.style.cursor = (h => h ? h.perilla ? 'grab' : 'pointer' : 'default')(tocar(e)); return; }
    mio(e); if (!q.perilla) return; let d;
    if (q.circular) { const [a, radio] = angulo(e); d = radio < 14 || q.a === null ? 0 : a - q.a; d = Math.atan2(Math.sin(d), Math.cos(d)); q.a = radio < 14 ? null : a; d /= cfg.pot.giro * RAD; }   // desde arriba se gira en círculo
    else d = (e.clientX - q.x - (e.clientY - q.y)) / 220;                                                                             // de costado, arrastre lineal
    q.x = e.clientX; q.y = e.clientY; q.v = Math.min(1.12, Math.max(-0.12, q.v + d)); fijar(q.v);
  }, { capture: true });
  const soltar = e => { const q = punteros.get(e.pointerId); if (!q) return; mio(e); punteros.delete(e.pointerId); if (q.perilla) lienzo.style.cursor = 'grab'; else pulsar(q.boton, false, 'p' + e.pointerId); };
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
    const f = document.activeElement, i = botonesHTML.indexOf(f); if (i < 0 && f !== perillaHTML) return; const P = i < 0, c = P ? [cfg.pot.x, cfg.pot.y, 28.7, 6.4] : [cfg.botones.x[i % 3], cfg.botones.y[i / 3 | 0], 10, 6];
    let a = 1e9, b = 1e9, z = -1e9, w = -1e9; for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4; v3.set(lx(c[0]) + Math.cos(t) * c[3], ly(c[1]) + Math.sin(t) * c[3], c[2]); raiz.localToWorld(v3).project(cam); const x = (v3.x + 1) / 2 * ancho, y = (1 - v3.y) / 2 * alto; a = Math.min(a, x); z = Math.max(z, x); b = Math.min(b, y); w = Math.max(w, y); }
    Object.assign(f.style, { transform: `translate(${a}px,${b}px)`, width: z - a + 'px', height: w - b + 'px' });
  }

  const ro = new ResizeObserver(medir); ro.observe(envoltorio);
  const io = new IntersectionObserver(([x]) => { visible = x.isIntersecting && !document.hidden; visible && invalidar(); }); io.observe(envoltorio);
  oir(document, 'visibilitychange', () => { visible = !document.hidden; visible && invalidar(); });
  oir(window, 'blur', () => origenes.forEach((s, i) => [...s].forEach(o => pulsar(i, false, o))));
  oir(lienzo, 'webglcontextrestored', invalidar);
  medir(); ambiente(); posar();
  // se compila en paralelo con la descarga y para el destino real (rtA): con otro destino, three rehace todo en el primer cuadro
  renderer.setRenderTarget(rtA); promesas.push(renderer.compileAsync(escena, cam)); renderer.setRenderTarget(null);
  const promesa = Promise.all(promesas).then(() => { if (!vivo) return; listo = true; dibujar(); invalidar(); });   // «listo» = primer cuadro ya dibujado

  return {
    listo: promesa, config: cfg, get valor() { return valor; }, fijarPerilla: fijar, pulsar: (i, on) => pulsar(i, on, 'api'), invalidar,
    get info() { return { calidad: movil ? 'baja' : 'alta', post, triangulos: renderer.info.render.triangles, ancho: rtA.width, alto: rtA.height }; },
    // herramientas de verificación
    _: { T, cam, ctl, partes, escena, renderer, M, get quieto() { return listo && !sucio && !rafId; }, dibujar: j => dibujar(j), post: v => { post = v; invalidar(); },
      vista({ pos, quat, fov }) { controlesActivos = false; ctl.enabled = false; cam.position.fromArray(pos); cam.quaternion.fromArray(quat); cam.fov = fov; cam.aspect = ancho / alto; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); invalidar(); },
      mirar(polar, az, zoom = 1, blanco) { if (blanco) ctl.target.set(lx(blanco[0]), blanco[2], -ly(blanco[1])); cam.position.setFromSphericalCoords(distBase / zoom, polar * RAD, az * RAD).add(ctl.target); ctl.update(); invalidar(); } },
    dispose() {
      if (!vivo) return; vivo = false; cancelAnimationFrame(rafId); corte.abort(); ro.disconnect(); io.disconnect(); ctl.dispose();
      escena.traverse(o => { o.geometry?.dispose(); o.isInstancedMesh && o.dispose(); [].concat(o.material || []).forEach(m => m.dispose()); });
      texs.forEach(t => t.dispose()); sol.shadow.dispose(); sonda.shadow.dispose(); [rtA, rtB, rtQ, rtEnv].forEach(r => r.dispose()); [cuad.geometry, mSuma, mSal].forEach(r => r.dispose()); renderer.dispose(); renderer.forceContextLoss(); envoltorio.remove();
    },
  };
}
