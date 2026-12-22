/* textures.js — every surface in the game, painted by the GPU at load.
 * Each kind gives two tiling, mip-mapped maps: n (normal.xy, height, cavity)
 * and a (colour multiplier, roughness). Nothing is downloaded. */

import * as THREE from "three";

const NOISE = /* glsl */`
precision highp float; precision highp int;
in vec2 vUv; out vec4 o; uniform vec2 px; uniform sampler2D src;
uint hu(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; return v.x ^ (v.x>>15u); }
float h1(ivec2 i, int n, int s){ i = ((i % n) + n) % n; return float(hu(uvec3(i, s)) & 0xffffu) / 65535.0; }
vec2 h2(ivec2 i, int n, int s){ return vec2(h1(i,n,s), h1(i,n,s+7)); }
float vn(vec2 uv, int n, int s){ vec2 p = uv*float(n); ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h1(i,n,s),h1(i+ivec2(1,0),n,s),f.x), mix(h1(i+ivec2(0,1),n,s),h1(i+ivec2(1,1),n,s),f.x), f.y); }
float fbm(vec2 uv, int n, int s, int oct){ float a=.5, r=0., t=0.; for(int k=0;k<oct;k++){ r += a*vn(uv,n,s+k); t += a; a *= .5; n *= 2; } return r/t; }
float ridge(vec2 uv, int n, int s, int oct){ float a=.5, r=0., t=0.; for(int k=0;k<oct;k++){ r += a*(1.-abs(vn(uv,n,s+k)*2.-1.)); t += a; a *= .5; n *= 2; } return r/t; }
// x = F1, y = F2-F1 (edge distance), z = tilted facet height, w = cell random
vec4 vor(vec2 uv, int n, int s){ vec2 p = uv*float(n); ivec2 b = ivec2(floor(p)); float f1=9., f2=9.; vec2 d1=vec2(0); ivec2 c1=b;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ ivec2 c=b+ivec2(i,j); vec2 d = p - (vec2(c)+.1+.8*h2(c,n,s)); float l=length(d); if(l<f1){f2=f1;f1=l;d1=d;c1=c;} else if(l<f2) f2=l; }
  vec2 t = h2(c1,n,s+20)-.5; return vec4(f1, f2-f1, clamp(.5+dot(d1,t)*1.3+(h1(c1,n,s+31)-.5)*.7,0.,1.), h1(c1,n,s+40)); }
// smooth facets: neighbouring tilted planes melt into each other instead of leaving an outline
float sf(vec2 uv, int n, int s, float k){ vec2 p = uv*float(n); ivec2 b = ivec2(floor(p)); float a=0., w=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ ivec2 c=b+ivec2(i,j); vec2 d = p - (vec2(c)+.1+.8*h2(c,n,s)); float g = exp(-k*dot(d,d)); a += g*clamp(.5+dot(d,h2(c,n,s+20)-.5)*1.5+(h1(c,n,s+31)-.5)*.75,-.2,1.2); w += g; } return a/w; }
`;
const HEIGHT = {
  rock: `float H(vec2 uv){
    vec2 w = uv + (vec2(fbm(uv,5,1,4), fbm(uv,5,9,4))-.5)*.10;
    vec4 a = vor(w,4,3), b = vor(w+.13,11,5);
    float h = sf(w,4,3,14.)*.30 + sf(w+.13,11,5,16.)*.17 + sf(uv+(w-uv)*.5,27,8,14.)*.09 + ridge(w,5,60,7)*.30 + pow(ridge(w*vec2(1.,1.)+.3,3,65,6),2.)*.22;
    float cm = smoothstep(.46,.62,fbm(uv,4,150,3)), cn = smoothstep(.45,.6,fbm(uv,9,160,3));
    h -= .15*(1.-smoothstep(0.,.05,a.y))*cm + .07*(1.-smoothstep(0.,.07,b.y))*cn*step(.45,b.w);
    float pit = vor(uv,46,14).x; h -= .05*(1.-smoothstep(.1,.42,pit))*smoothstep(.45,.7,fbm(uv,6,70,3));
    return h + (fbm(uv,48,80,5)-.5)*.13; }`,
  metal: `float H(vec2 uv){
    vec2 g = uv*vec2(3.,4.); g.x += step(1.,mod(floor(g.y),2.))*.5; vec2 f = fract(g); vec2 e = min(f,1.-f)/vec2(3.,4.);
    float edge = min(e.x,e.y); float h = .55 + (h1(ivec2(floor(g)),12,3)-.5)*.05 + (fbm(uv,3,5,4)-.5)*.28;
    h -= .22*(1.-smoothstep(.0015,.005,edge));
    vec2 rv = vec2(fract(uv.x*36.)-.5, fract(uv.y*36.)-.5); float band = step(.009,edge)*(1.-step(.022,edge));
    h += band*.12*(1.-smoothstep(.16,.30,length(rv)));
    float ru = smoothstep(.50,.72,fbm(uv,5,40,5)); h += ru*((fbm(uv,40,50,4)-.5)*.30 - .03);
    return h; }`,

  grass: `float H(vec2 uv){ vec2 w = uv + (vec2(fbm(uv,6,1,3), fbm(uv,6,9,3))-.5)*.06; float t = 0.; for(int i=0;i<3;i++){ int n = 34 + i*21; vec4 v = vor(w + float(i)*.21, n, 5+i); t = max(t, (1.-smoothstep(0.,.62,v.x))*(.55+.45*v.w)*(1.-float(i)*.16)); }
    return t*.42 + fbm(uv,5,40,4)*.34 + (fbm(uv,90,44,2)-.5)*.16; }`,
  snow: `float H(vec2 uv){ vec2 w = uv + (vec2(fbm(uv,3,1,3), fbm(uv,3,9,3))-.5)*.16; float d = ridge(w*vec2(1.,1.),4,20,4); float r = sin((w.y*13.+w.x*3.+(fbm(uv,5,3,3)-.5)*3.)*6.2832)*.5+.5; return .35 + d*.30 + r*.07*smoothstep(.4,.7,fbm(uv,3,33,3)) + (fbm(uv,110,5,2)-.5)*.05; }`,
  sand: `float H(vec2 uv){ float w = fbm(uv,4,2,4); float r = sin((uv.y*16. + (w-.5)*4.2 + sin(uv.x*6.2832)*.3)*6.2832)*.5+.5; r = pow(r,1.5); vec4 q = vor(uv,38,16); return .3 + r*.20*smoothstep(.25,.6,fbm(uv,3,33,3)) + fbm(uv,4,50,4)*.25 + step(.86,q.w)*max(0.,.3-q.x)*.7 + (fbm(uv,120,5,2)-.5)*.07; }`,
  crust: `float H(vec2 uv){ vec2 w = uv + (vec2(fbm(uv,6,1,4), fbm(uv,6,9,4))-.5)*.07; vec4 a = vor(w,7,3), b = vor(w,19,8); float h = .52 + sf(w,7,3,12.)*.28 + b.z*.08 + (fbm(uv,40,50,4)-.5)*.16; h -= .50*(1.-smoothstep(0.,.09,a.y)); h -= .14*(1.-smoothstep(0.,.07,b.y)); return h; }`,
  city: `float H(vec2 uv){ vec2 g = uv*vec2(8.,8.); vec2 c = floor(g), f = fract(g); float e = min(min(f.x,1.-f.x),min(f.y,1.-f.y)); float h = .5 + (h1(ivec2(c),8,3)-.5)*.10; h -= .16*(1.-smoothstep(.0,.035,e)); vec4 v = vor(uv,9,21); h -= .12*(1.-smoothstep(0.,.03,v.y))*step(.5,v.w); h += (fbm(uv,40,5,4)-.5)*.10; h -= smoothstep(.6,.75,fbm(uv,5,60,4))*.12; return h; }`,
  water: `float H(vec2 uv){ vec2 w = uv + (vec2(fbm(uv,4,1,3), fbm(uv,4,9,3))-.5)*.10; return sf(w,7,3,7.)*.55 + sf(w+.3,15,5,8.)*.28 + fbm(w,24,7,3)*.17; }`,
};
const STRENGTH = { rock: 5.4, metal: 2.6, grass: 3.4, snow: 2.4, sand: 2.6, crust: 5.0, city: 2.6, water: 3.0 };
const ALBEDO = {
  rock: `vec4 n = texture(src,vUv); float m = fbm(vUv,3,90,5), f = fbm(vUv,18,95,4), v = 1.-smoothstep(.0,.05,abs(fbm(vUv,4,120,4)-.5));
    vec3 c = mix(vec3(.40,.42,.46), vec3(.62,.57,.50), m); c = mix(c, vec3(.55,.40,.30), smoothstep(.58,.74,fbm(vUv,4,130,4))*.7);
    c *= .60 + .62*n.z + (f-.5)*.45 + (fbm(vUv,130,97,2)-.5)*.35; c = mix(c, vec3(.78,.77,.74), v*.22*smoothstep(.5,.7,m)); c *= mix(.45,1.06,n.w);
    o = vec4(c, clamp(.94 - n.z*.30 + (f-.5)*.3,.3,1.));`,
  metal: `vec4 n = texture(src,vUv); float ru = smoothstep(.44,.66,fbm(vUv,5,40,5)), f = fbm(vUv,30,95,4), drip = fbm(vUv*vec2(1.,1.),9,99,3);
    vec3 paint = vec3(.44,.50,.53)*(.8+.4*f); vec3 rust = mix(vec3(.62,.30,.13), vec3(.30,.13,.08), f);
    vec3 c = mix(paint, rust, clamp(ru + (1.-n.w)*.8 + smoothstep(.55,.8,drip)*.4,0.,1.)); c *= mix(.4,1.05,n.w);
    o = vec4(c, clamp(.42 + ru*.5 + (f-.5)*.25,.2,1.));`,

  grass: `vec4 n = texture(src,vUv); float m = fbm(vUv,4,90,5), f = fbm(vUv,26,95,3), dry = smoothstep(.52,.72,fbm(vUv,5,130,4)); vec3 c = mix(vec3(.34,.48,.30), vec3(.52,.60,.34), m); c = mix(c, vec3(.66,.58,.38), dry*.55); c *= .50 + 1.0*n.z + (f-.5)*.4; c = mix(c, vec3(.36,.29,.22), (1.-smoothstep(.22,.38,n.z))*.6); o = vec4(c*mix(.5,1.08,n.w), .92);`,
  snow: `vec4 n = texture(src,vUv); float m = fbm(vUv,4,90,4); vec3 c = mix(vec3(.80,.88,.98), vec3(1.), m)*(.80+.34*n.z); c += step(.985,h1(ivec2(vUv*700.),700,3))*.25; o = vec4(c*mix(.72,1.03,n.w), .62);`,
  sand: `vec4 n = texture(src,vUv); float m = fbm(vUv,4,90,4), g = fbm(vUv,150,91,2); vec3 c = mix(vec3(.62,.54,.42), vec3(.82,.72,.56), m)*(.70+.45*n.z)*(.85+.3*g); o = vec4(c*mix(.6,1.05,n.w), .9);`,
  crust: `vec4 n = texture(src,vUv); float f = fbm(vUv,22,95,4); vec3 c = mix(vec3(.20,.19,.20), vec3(.40,.37,.36), n.z)*(.7+.6*f); o = vec4(c*mix(.4,1.05,n.w), .78);`,
  city: `vec4 n = texture(src,vUv); float m = fbm(vUv,5,90,4), f = fbm(vUv,50,95,3), mo = smoothstep(.55,.72,fbm(vUv,6,140,4)); vec3 c = vec3(.50,.51,.53)*(.7+.5*m)*(.75+.5*f); c = mix(c, vec3(.26,.36,.22), mo*.65); o = vec4(c*mix(.45,1.05,n.w), .55 + mo*.35);`,
  water: `o = vec4(.5);`,
};

export function bakeTextures(renderer, kinds, size = 1024) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene();
  quad.frustumCulled = false; sc.add(quad);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const pass = (frag, target, uniforms = {}) => {
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { px: { value: new THREE.Vector2(1 / size, 1 / size) }, src: { value: null }, ...uniforms },
      vertexShader: "in vec3 position; out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }", fragmentShader: frag });
    quad.material = m; renderer.setRenderTarget(target); renderer.render(sc, cam); m.dispose();
  };
  const rt = (mip) => new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, anisotropy: aniso });
  const keep = renderer.getRenderTarget(), tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  const out = {};
  for (const k of kinds) {
    const n = rt(true), a = rt(true);
    pass(NOISE + HEIGHT[k] + `void main(){ float e = px.x; float c = H(vUv), x1 = H(vUv+vec2(e,0)), x0 = H(vUv-vec2(e,0)), y1 = H(vUv+vec2(0,e)), y0 = H(vUv-vec2(0,e));
      float s = ${(STRENGTH[k] * size / 256).toFixed(2)}; vec3 nn = normalize(vec3((x0-x1)*s, (y0-y1)*s, 1.));
      float av = 0.; for(int i=0;i<8;i++){ float t = float(i)*.7854; av += H(vUv + vec2(cos(t),sin(t))*.012); } av /= 8.;
      o = vec4(nn.xy*.5+.5, clamp(c,0.,1.), clamp(.62 + (c-av)*4.5,0.,1.)); }`, n);
    pass(NOISE + "void main(){" + ALBEDO[k] + "}", a, { src: { value: n.texture } });
    out[k] = { n: n.texture, a: a.texture };
  }
  renderer.setRenderTarget(keep); renderer.toneMapping = tm;
  return out;
}


/** the one noise field shared by the terrain shader and the prop placer */
export function heightNoise(n = 256) {
  const d = new Uint8Array(n * n * 4), S = (t) => t * t * (3 - 2 * t); let seed = 9; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let ch = 0; ch < 3; ch++) {
    const g = new Float32Array(n * n); let amp = 0.55; for (const m of [8, 16, 32, 64]) { const a = Float32Array.from({ length: m * m }, R), k = m / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x * k, Y = y * k, i = X | 0, j = Y | 0, u = S(X - i), v = S(Y - j), q = (I, J) => a[(I % m) + m * (J % m)]; g[x + n * y] += amp * ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v); } amp *= 0.5; }
    let lo = 9, hi = -9; for (const v of g) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < g.length; i++) d[i * 4 + ch] = (g[i] - lo) / (hi - lo) * 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const at = (u, v, ch) => { u = (u - Math.floor(u)) * n - 0.5; v = (v - Math.floor(v)) * n - 0.5; const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, q = (I, J) => d[(((I % n) + n) % n + n * (((J % n) + n) % n)) * 4 + ch]; return ((q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g) / 255; };
  return { tex: t, at };
}
