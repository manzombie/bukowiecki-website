/* textures.js — surface textures baked on the GPU at load (nothing to download).
 *
 * Each kind (rock, silt, metal) becomes two tiling, mip-mapped textures:
 *   n: normal.xy, height, cavity      a: colour multiplier (0.5 = neutral), roughness
 * Baking once lets the shaders afford detail that would be far too slow, and
 * would shimmer, as per-pixel noise. */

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
  silt: `float H(vec2 uv){
    float w = fbm(uv,4,2,4); float r = sin((uv.y*11. + (w-.5)*2.6 + sin(uv.x*6.2832)*.25)*6.2832)*.5+.5; r = pow(r,1.6);
    float h = .30 + r*.16*smoothstep(.3,.65,fbm(uv,3,33,3)) + (fbm(uv,40,5,4)-.5)*.10;
    vec4 p = vor(uv,24,6), q = vor(uv,60,16);
    h += step(.72,p.w)*max(0.,.34-p.x)*.95; h += step(.6,q.w)*max(0.,.32-q.x)*.35;
    return h; }`,
  metal: `float H(vec2 uv){
    vec2 g = uv*vec2(3.,4.); g.x += step(1.,mod(floor(g.y),2.))*.5; vec2 f = fract(g); vec2 e = min(f,1.-f)/vec2(3.,4.);
    float edge = min(e.x,e.y); float h = .55 + (h1(ivec2(floor(g)),12,3)-.5)*.05 + (fbm(uv,3,5,4)-.5)*.28;
    h -= .22*(1.-smoothstep(.0015,.005,edge));
    vec2 rv = vec2(fract(uv.x*36.)-.5, fract(uv.y*36.)-.5); float band = step(.009,edge)*(1.-step(.022,edge));
    h += band*.12*(1.-smoothstep(.16,.30,length(rv)));
    float ru = smoothstep(.50,.72,fbm(uv,5,40,5)); h += ru*((fbm(uv,40,50,4)-.5)*.30 - .03);
    return h; }`,
};
const STRENGTH = { rock: 5.2, silt: 3.2, metal: 2.6 };
const ALBEDO = {
  rock: `vec4 n = texture(src,vUv); float m = fbm(vUv,3,90,5), f = fbm(vUv,18,95,4), v = 1.-smoothstep(.0,.05,abs(fbm(vUv,4,120,4)-.5));
    vec3 c = mix(vec3(.40,.42,.46), vec3(.62,.57,.50), m); c = mix(c, vec3(.55,.40,.30), smoothstep(.58,.74,fbm(vUv,4,130,4))*.7);
    c *= .60 + .62*n.z + (f-.5)*.45 + (fbm(vUv,130,97,2)-.5)*.35; c = mix(c, vec3(.78,.77,.74), v*.22*smoothstep(.5,.7,m)); c *= mix(.45,1.06,n.w);
    o = vec4(c, clamp(.94 - n.z*.30 + (f-.5)*.3,.3,1.));`,
  silt: `vec4 n = texture(src,vUv); float m = fbm(vUv,5,90,4), g = fbm(vUv,120,91,2); vec4 p = vor(vUv,24,6);
    vec3 c = mix(vec3(.56,.54,.49), vec3(.70,.65,.56), m) * (.80+.36*g); c = mix(c, mix(vec3(.34,.36,.39),vec3(.82,.80,.76),p.w*3.5-2.5), step(.72,p.w)*(1.-smoothstep(.26,.34,p.x)));
    o = vec4(c*mix(.5,1.05,n.w), .93);`,
  metal: `vec4 n = texture(src,vUv); float ru = smoothstep(.44,.66,fbm(vUv,5,40,5)), f = fbm(vUv,30,95,4), drip = fbm(vUv*vec2(1.,1.),9,99,3);
    vec3 paint = vec3(.44,.50,.53)*(.8+.4*f); vec3 rust = mix(vec3(.62,.30,.13), vec3(.30,.13,.08), f);
    vec3 c = mix(paint, rust, clamp(ru + (1.-n.w)*.8 + smoothstep(.55,.8,drip)*.4,0.,1.)); c *= mix(.4,1.05,n.w);
    o = vec4(c, clamp(.42 + ru*.5 + (f-.5)*.25,.2,1.));`,
};

export function bakeTextures(renderer, size = 1024) {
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
  for (const k of ["rock", "silt", "metal"]) {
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

/** tiling 3D noise for the murk inside the light beams */
export function noise3D(n = 32) {
  const d = new Uint8Array(n * n * n), g = new Float32Array(n * n * n);
  const lat = (m) => { const a = new Float32Array(m * m * m); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };
  for (const [m, amp] of [[4, 0.55], [8, 0.3], [16, 0.15]]) {
    const a = lat(m), s = n / m, S = (t) => t * t * (3 - 2 * t);
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const X = x / s, Y = y / s, Z = z / s, i = X | 0, j = Y | 0, k = Z | 0, u = S(X - i), v = S(Y - j), w = S(Z - k);
      const q = (I, J, K) => a[(I % m) + m * ((J % m) + m * (K % m))], L = (p, r, t) => p + (r - p) * t;
      g[x + n * (y + n * z)] += amp * L(L(L(q(i, j, k), q(i + 1, j, k), u), L(q(i, j + 1, k), q(i + 1, j + 1, k), u), v), L(L(q(i, j, k + 1), q(i + 1, j, k + 1), u), L(q(i, j + 1, k + 1), q(i + 1, j + 1, k + 1), u), v), w);
    }
  }
  for (let i = 0; i < d.length; i++) d[i] = g[i] * 255;
  const t = new THREE.Data3DTexture(d, n, n, n);
  t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
