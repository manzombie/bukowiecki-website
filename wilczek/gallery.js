import * as T from './three-gallery.js'
const {GLTFLoader,MeshoptDecoder,UnrealBloomPass}=T
import {tabletop} from './tabletop.js'
const d=await fetch('api.php?action=gallery',{cache:'no-store'}).then(r=>r.json())
const lang=new URLSearchParams(location.search).get('lang')
const l=d.enabled.includes(lang)?lang:'pl'
document.documentElement.lang=l==='zh'?'zh-Hans':l
document.title=d.site.seoTitle[l]||d.site.seoTitle.pl
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const raw=o=>escape(o[l]||o.pl)
const names={pl:'PL',en:'EN',es:'ES',zh:'中文',ja:'日本語'}
const links=d.enabled.map(k=>`<a data-lang="${k}" data-suggestion="${escape(d.site.suggestion[k]||d.site.suggestion.pl)}" href="?lang=${k}" ${l===k?'aria-current="page"':''}>${names[k]}</a>`).join(' / ')
const orderedWorks=d.featured.map(id=>d.works.find(w=>w.id===id)).filter(Boolean)
document.querySelector('#mount').innerHTML=tabletop(d,l,links,orderedWorks,raw)
await import('./language.js')
const q=s=>document.querySelector(s),desk=q('#desk'),pen=q('#pen'),paper=q('#paper'),detail=q('#detail'),about=q('#about'),grip=q('.grip')
const works=JSON.parse(desk.dataset.items),n=works.length
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const renderer=new T.WebGLRenderer({canvas:q('#world'),alpha:true,antialias:true})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(23,1,.1,220)
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const TAU=Math.PI*2,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),v=(...a)=>new T.Vector3(...a)
let W,H,mobile,unit,start=0,rotation=0,target=0,lift=0,tilt=0,selected=-1,hover=-1,drag,px=0,py=0,zoom=1,spin=0,spinTo=0,dirty=true

const project=p=>{p.project(camera);return [(p.x+1)*W/2,(1-p.y)*H/2]}
const THEMES={
 spotlight:{skin:'spotlight',bg:0x1e120d,fog:0x1e120d,density:0,
 floor:{color:0xede3d3,texture:'paper',roughness:.88,metalness:0,reflectivity:0},
 grid:{on:true,color:0x415ead,opacity:.23,emissive:0},ring:{style:'dots',color:0x1b2a8c},
 lights:[['hemisphere',0xf5f3ff,1.65,[0,1,0]],['key',0xffefdb,2.35,[-7,15,6]],['rim',0x8faaff,1.7,[4,4,-6]]],
 bloom:{on:false,strength:0},highlight:'original'},
 marble:{skin:'marble',bg:0x0b0a09,fog:0x0b0a09,density:.006,
 floor:{color:0x0e0d0c,texture:'nero',roughness:.15,metalness:.12,reflectivity:.35},
 grid:{on:false,color:0xc9a24b,opacity:0,emissive:0},ring:{style:'inlay',color:0xc9a24b},
 lights:[['hemisphere',0xb3c9e6,.77,[0,1,0]],['key',0xffe6c2,3.35,[-4,16,5]],['rim',0xffcf83,2.2,[5,4,-8]]],
 bloom:{on:false,strength:0},highlight:'gold'},
 neon:{skin:'neon',bg:0x05060a,fog:0x05060a,density:.012,
 floor:{color:0x05060a,texture:'grid',roughness:.22,metalness:.48,reflectivity:.19},
 grid:{on:true,color:0x00f0ff,opacity:.82,emissive:1.15},ring:{style:'trail',color:0xff2bd6},
 lights:[['hemisphere',0xd4d2ff,.64,[0,1,0]],['key',0xff64ce,1.76,[-7,8,6]],['rim',0x00f0ff,3.5,[2,4,-8]]],
 bloom:{on:true,strength:.72,threshold:.16},highlight:'scan'}
}
const styleNames={
 pl:['Styl','Galeria w świetle','Marmurowy noir','Neonowa siatka'],
 en:['Style','Gallery Spotlight','Marble Noir','Neon Grid'],
 es:['Estilo','Luz de galería','Mármol negro','Retícula de neón'],
 zh:['风格','画廊聚光','黑色大理石','霓虹网格'],
 ja:['スタイル','ギャラリー照明','黒大理石','ネオングリッド']
}
const themeKeys=Object.keys(THEMES)
const urlStyle=new URLSearchParams(location.search).get('style')
let stored
try{stored=localStorage.getItem('wilczek-theme')}catch{}
const initialStyle=[urlStyle,stored,'spotlight'].find(k=>themeKeys.includes(k))
const ui=styleNames[l]
const controls=document.createElement('div')
controls.id='styles'
const symbols=[
 `<defs><linearGradient id="beam" x2="0" y2="1"><stop stop-color="#ffc677" stop-opacity=".1"/><stop offset="1" stop-color="#ffdfac"/></linearGradient></defs>
 <rect width="80" height="40" fill="#321d16"/><path d="M36 3h8l22 27H14Z" fill="url(#beam)"/>
 <ellipse cx="40" cy="30" rx="26" ry="5" fill="#fff1cf"/><ellipse cx="40" cy="30" rx="17" ry="3" fill="none" stroke="#273787" stroke-width="1.8" stroke-dasharray="2 3"/>
 <path d="M35 5h10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
 `<rect width="80" height="40" fill="#171514"/><path d="M-1 35L16 23 19 16 35 10 42 0M14 25L22 25 29 18M48 40L58 29 59 24 76 12 81 3M59 24L72 21 77 24" stroke="#b4ada5" opacity=".55" fill="none"/>
 <g fill="none" stroke="#eec87e" stroke-width="2.2"><path d="M26 9H54M30 13H50M33 16V28M40 16V28M47 16V28M30 31H50M26 35H54"/><circle cx="29" cy="13" r="3"/><circle cx="51" cy="13" r="3"/></g>`,
 `<rect width="80" height="40" fill="#06091c"/><path d="M0 21H80M0 25H80M0 31H80M0 39H80M40 21V40M33 21L17 40M47 21L63 40M26 21L-6 40M54 21L86 40" stroke="#00f0ff" fill="none"/>
 <path d="M26 19a14 14 0 0 1 28 0Z" fill="#ff2bd6"/><path d="M25 14H55M25 17H55" stroke="#06091c" stroke-width="1.5"/>`
]
controls.innerHTML='<div class="themes" role="group" aria-label="'+ui[0]+'">'+themeKeys.map((k,i)=>
 `<button data-style="${k}" aria-label="${ui[i+1]}"><svg aria-hidden="true" viewBox="0 0 80 40">${symbols[i]}</svg></button>`
).join('')+'</div>'
q('header').append(controls)
const roman=num=>{let s='';for(const [value,symbol] of [[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])while(num>=value){s+=symbol;num-=value}return s}
let theme=initialStyle,fromWeights=[0,0,0],weights=themeKeys.map(k=>+(k===theme)),transitionStart=-Infinity,selectedAt=0
const numberText=i=>theme==='marble'?roman(i):theme==='neon'?'['+String(i).padStart(2,'0')+']':String(i).padStart(2,'0')
function updateLabels(){
 works.forEach((w,i)=>{if(w.tag)w.tag.firstChild.textContent=numberText(i+1);w.tw=w.th=0})
 if(selected>=0)detail.querySelector('small').textContent=numberText(selected+1)+' / '+numberText(n)
 dirty=true
}
function applyTheme(name,initial=false){
 if(!themeKeys.includes(name))return
 if(!initial&&name===theme)return
 if(!initial){
 fromWeights=weights.slice();transitionStart=performance.now()
 if(name==='neon')selectedAt=transitionStart
 }
 theme=name
 document.body.dataset.theme=THEMES[name].skin
 for(const k of themeKeys)document.body.classList.toggle('skin-'+k,k===name)
 controls.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.style===name))
 for(const link of document.querySelectorAll('nav a')){const url=new URL(link.href);url.searchParams.set('style',name);link.href=url}
 try{localStorage.setItem('wilczek-theme',name)}catch{}
 if(!initial&&urlStyle!==null){const url=new URL(location.href);url.searchParams.set('style',name);history.replaceState(null,'',url)}
 updateLabels()
}
controls.querySelectorAll('button').forEach(el=>el.onclick=()=>applyTheme(el.dataset.style))
document.fonts.addEventListener('loadingdone',updateLabels)
const mixStyle={value:new T.Vector3()},clock={value:0},rez={value:1}
const ambient=new T.HemisphereLight(0xf5f3ff,0xafa0fa,1.65)
const curve=f=>f*f*(3-2*f)
const palette=Object.values(THEMES)
const lights=palette.map(t=>t.lights.map(([,color,power,pos])=>({c:new T.Color(color),power,pos:v(...pos)})))
const backgrounds=palette.map(t=>new T.Color(t.bg))
const fogs=palette.map(t=>new T.Color(t.fog))
let bloom,mirror
function updateStyle(now){
 const progress=reduced?1:clamp((now-transitionStart)/600)
 weights=themeKeys.map((k,i)=>T.MathUtils.lerp(fromWeights[i],+(k===theme),curve(progress)))
 mixStyle.value.fromArray(weights)
 clock.value=reduced?0:now*.001
 rez.value=reduced?1:clamp((now-selectedAt)/400)
 scene.background.setRGB(0,0,0);scene.fog.color.setRGB(0,0,0);scene.fog.density=0
 for(let i=0;i<3;i++){
 scene.background.add(tmpColor.copy(backgrounds[i]).multiplyScalar(weights[i]))
 scene.fog.color.add(tmpColor.copy(fogs[i]).multiplyScalar(weights[i]))
 scene.fog.density+=palette[i].density*weights[i]
 }
 ;[ambient,lamp,rim].forEach((light,j)=>{
 light.color.setRGB(0,0,0);light.position.set(0,0,0);light.intensity=0
 for(let i=0;i<3;i++){
 const spec=lights[i][j]
 light.color.add(tmpColor.copy(spec.c).multiplyScalar(weights[i]))
 light.intensity+=spec.power*weights[i]
 light.position.addScaledVector(spec.pos,weights[i])
 }
 })
}
const tmpColor=new T.Color()

renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
scene.background=new T.Color(0x271610)
scene.add(ambient)
scene.fog=new T.FogExp2(0x1e120d,0)
applyTheme(initialStyle,true)
const lamp=new T.DirectionalLight(0xffefdb,2.35)
lamp.position.set(-7,15,6);lamp.castShadow=true
lamp.shadow.mapSize.set(1536,1536)
Object.assign(lamp.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:.1,far:60})
lamp.shadow.camera.updateProjectionMatrix()
lamp.shadow.radius=5;lamp.shadow.normalBias=.025
scene.add(lamp)
const rim=new T.DirectionalLight(0x8faaff,1.7)
rim.position.set(4,4,-6);scene.add(rim)
const floorSettings={
 span:{value:new T.Vector2()},mode:mixStyle,tick:clock,orbitSize:{value:new T.Vector2()},
 orbitVisible:{value:0},phase:{value:0},mirrorMap:{value:null},hasMirror:{value:false},
 marbleColor:{value:new T.Color(THEMES.marble.floor.color)},gold:{value:new T.Color(THEMES.marble.ring.color)},
 cyan:{value:new T.Color(THEMES.neon.grid.color)},pink:{value:new T.Color(THEMES.neon.ring.color)},
 neonBase:{value:new T.Color(THEMES.neon.floor.color)},paperBase:{value:new T.Color(THEMES.spotlight.floor.color)},
 polish:{value:THEMES.marble.floor.reflectivity},emission:{value:THEMES.neon.grid.emissive}
}
const sheet=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
 uniforms:floorSettings,
 vertexShader:`varying vec2 coord; varying vec4 clipPos;
 void main(){vec4 world=modelMatrix*vec4(position,1.);coord=world.xz;gl_Position=projectionMatrix*viewMatrix*world;clipPos=gl_Position;}`,
 fragmentShader:`varying vec2 coord;varying vec4 clipPos;
 uniform vec2 span,orbitSize;
 uniform vec3 mode,marbleColor,gold,cyan,pink,neonBase,paperBase;
 uniform float tick,phase,orbitVisible,polish,emission;
 uniform bool hasMirror;
 uniform sampler2D mirrorMap;
 float hash(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 float fbm(vec2 p){
 float r=0.,a=.5;
 for(int i=0;i<5;i++){r+=a*noise(p);p=mat2(1.61,1.24,-1.24,1.61)*p+8.3;a*=.5;}
 return r;}
 float gridDist(vec2 p){vec2 g=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.001));return min(g.x,g.y);}
 void main(){
 vec2 p=coord/span;
 float d=length((p+vec2(.04,.075))*vec2(1.69,1.46));
 vec3 color=vec3(0.);
 if(mode.x>0.){
 float grid=1.-smoothstep(.05,.95,gridDist(coord*1.43));
 vec3 paper=mix(vec3(.99,.91,.79),vec3(.54,.38,.29),smoothstep(.34,.98,d));
 paper*=1.-grid*.23*vec3(1.,.85,.32);
 float falloff=mix(smoothstep(.49,1.03,d),smoothstep(.49,1.31,d),smoothstep(.67,1.31,d));
 color+=mode.x*mix(vec3(.0203,.008,.0052),paper,1.-falloff);
 }
 vec2 polar=coord/orbitSize;
 float r=length(polar),edge=abs(r-1.),aa=max(fwidth(r),.0001);
 float ring=(1.-smoothstep(.002,.004+aa,edge))*orbitVisible;
 if(mode.y>0.){
 vec2 tile=mat2(.707,.707,-.707,.707)*coord/3.8;
 vec2 q=tile+17.*floor(tile);
 float warp=fbm(q*2.1);
 float line=abs(sin(q.x*2.7+q.y*1.8+3.9*warp+1.45*fbm(q*6.+warp)));
 float veins=.48*exp(-line*97.)+.105*exp(-line*15.)+.044*exp(-abs(line-.15)*65.);
 float light=1.-smoothstep(.26,1.2,d);
 vec3 stone=marbleColor*(.7+3.5*warp)+vec3(.94,.90,.86)*veins*(.22+warp);
 stone*=.36+.64*smoothstep(.1,1.35,gridDist(tile));
 stone+=gold*.32*(1.-smoothstep(.001,.0018+aa,abs(r-.946)))*orbitVisible;
 stone+=vec3(.09,.07,.041)*exp(-7.*dot(p,p));
 if(hasMirror){
 vec2 uv=clipPos.xy/clipPos.w*vec2(.5,-.5)+.5;
 vec3 reflection=texture2D(mirrorMap,uv).rgb;
 for(int i=1;i<=4;i++){
 vec2 delta=vec2(.002,.003)*float(i);
 reflection+=texture2D(mirrorMap,uv+delta).rgb+texture2D(mirrorMap,uv-delta).rgb;}
 stone+=reflection*(polish/9.);
 }else{stone+=vec3(.045,.036,.024)*pow(max(0.,1.-abs(p.x+.07)),12.);}
 stone*=.13+light*.87;
 stone=mix(stone,gold*(.85+.6*pow(abs(polar.y),8.)),ring);
 color+=mode.y*stone;
 }
 if(mode.z>0.){
 float g=gridDist(coord*1.25);
 float fade=exp(-2.7*dot(p,p))*(.86+.14*sin(tick*1.9-r*3.));
 vec3 base=neonBase+cyan*(.28*exp(-g*g*1.8)+.045*exp(-g*.27))*fade*emission;
 float arc=fract((atan(polar.x,polar.y)-phase)/6.283185+1.);
 float trail=pow(arc,8.);
 base+=pink*(ring*(.58+trail*1.7)+exp(-edge*53.)*(.12+.35*trail)*orbitVisible);
 color+=mode.z*mix(neonBase,base,exp(-.42*d*d));
 }
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 }`
}))

sheet.rotation.x=-Math.PI/2
const shade=new T.Mesh(sheet.geometry,new T.ShadowMaterial({color:0x331525,opacity:.43}))
shade.rotation.x=-Math.PI/2;shade.receiveShadow=true
scene.add(sheet,shade)
const eye=v(),goal=v(),hands=new Map()
let pinch=null
function moveView(x,y,z){
 goal.set(clamp(x,-.68,.68),clamp(y,-.45,.45),clamp(z,-.45,.64))
 dirty=true
}
function resetView(){moveView(0,0,0);tilt=0;dirty=true}
function fingers(){
 const [a,b]=[...hands.values()]
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
}

// Keep the UI outside the depth pass. Camera-space distance drives the blur.
const buffer=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:2})
const post=new T.Scene(),screenCam=new T.OrthographicCamera(-1,1,1,-1,0,2)
const lens={mode:mixStyle,tick:clock,image:{value:buffer.texture},depthMap:{value:buffer.depthTexture},pixel:{value:new T.Vector2()},focus:{value:0},span:{value:1}}
post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
 uniforms:lens,depthTest:false,depthWrite:false,
 vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`varying vec2 st;uniform sampler2D image,depthMap;uniform vec2 pixel;uniform float focus,span,tick;uniform vec3 mode;
 void main(){
 float z=texture2D(depthMap,st).x;
 float dist=22./(220.-z*219.9);
 float blur=smoothstep(.02,.53,(dist-focus)/span);
 vec3 col=texture2D(image,st).rgb;
 if(blur>.04){
 vec2 dir=vec2(1.,0.);
 for(int k=0;k<16;k++){
 dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
 vec2 sampleUV=st+dir*pixel*blur*sqrt((float(k)+.5)/16.);
 col+=texture2D(image,sampleUV).rgb;
 }
 col/=17.;
 }
 if(mode.y>0.){
 float cone=abs(st.x-.49-.03*sin(tick*.32))/(.095+.32*(1.-st.y));
 col+=smoothstep(0.,1.,texture2D(image,st).a)*mode.y*vec3(.055,.042,.026)*exp(-cone*cone*2.)*smoothstep(.15,1.,st.y);
 col*=1.-mode.y*.55*smoothstep(.33,.72,length(st-.5));
 }
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`
})))

function resize(){
 W=desk.clientWidth;H=desk.clientHeight;mobile=W<760||W<=H
 unit=Math.min(H/10,W/(mobile?5.6:15))
 renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.4:1.7));renderer.setSize(W,H,false)
 buffer.setSize(renderer.domElement.width,renderer.domElement.height)
 const radius=clamp(H*.005,2,5)
 lens.pixel.value.set(radius/W,radius/H)
 camera.aspect=W/H;camera.updateProjectionMatrix()
 for(const w of works)w.tw=w.th=0;dirty=true
}
resize();addEventListener('resize',resize)
const shadowTexture=(()=>{
 const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),grad=g.createRadialGradient(64,64,0,64,64,64)
 grad.addColorStop(0,'rgba(55,32,99,.56)');grad.addColorStop(.52,'rgba(79,42,98,.22)');grad.addColorStop(1,'rgba(114,37,84,0)')
 g.fillStyle=grad;g.fillRect(0,0,128,128);return new T.CanvasTexture(c)
})()
const orbit=new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({length:320},(_,i)=>v(Math.sin(i*TAU/320),0,Math.cos(i*TAU/320)))),new T.LineDashedMaterial({color:0x2849dd,dashSize:.014,gapSize:.015,transparent:true,opacity:.7}))
orbit.computeLineDistances();scene.add(orbit)
const dots=new T.Points(new T.BufferGeometry().setFromPoints(Array.from({length:126},(_,i)=>v(Math.sin(i*TAU/126),0,Math.cos(i*TAU/126)))),new T.PointsMaterial({size:3,sizeAttenuation:false,transparent:true}))
orbit.add(dots)
const meshes=[]
// Every work uses the same local-coordinate cut plane and surface grain.
function ink(mesh,state){
 const old=mesh.material
 const mat=new T.MeshStandardMaterial({roughness:.72,vertexColors:!!old.vertexColors,fog:false,map:old.map,color:old.color||0x2347cd,side:T.DoubleSide,alphaTest:.25})
 mat.onBeforeCompile=shader=>{
 Object.assign(shader.uniforms,{level:state.level,lit:state.lit,mode:mixStyle,rez})
 shader.vertexShader='varying vec3 localPos;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nlocalPos=position;')
 shader.fragmentShader='uniform vec3 mode; uniform float lit,rez,level; varying vec3 localPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float noise=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.54);
 float line=localPos.y+0.009*sin(localPos.x*35.)+0.012*noise;
 if(line>level)discard;
 if(level-line<.036)diffuseColor.rgb=vec3(.01,.06,.75);
 `).replace('#include <opaque_fragment>',`
 // Keep the artwork under the same neutral studio light in each room.
 vec3 keyDir=normalize(mat3(viewMatrix)*vec3(-7.,15.,6.));
 float key=max(dot(normal,keyDir),0.);
 float soft=.48+.12*normal.y+.56*key;
 outgoingLight=diffuseColor.rgb*soft+vec3(.025)*pow(max(dot(normal,normalize(keyDir+normalize(vViewPosition))),0.),24.);
 if(mode.z>0. && rez<1. && lit>0.){
 float scan=smoothstep(rez,rez+.03,localPos.y);
 vec3 cell=localPos*24.;
 vec3 wire=abs(fract(cell)-.5)/max(fwidth(cell),vec3(.001));
 float lines=1.-smoothstep(.08,.75,min(wire.x,min(wire.y,wire.z)));
 outgoingLight=mix(outgoingLight,vec3(.004)+lines*vec3(0.,.65,.8),scan*mode.z);
 }
 #include <opaque_fragment>
 gl_FragColor.a=0.; // Offscreen alpha masks artwork out of the bloom source.
 `)
 }
 mesh.castShadow=true;mesh.material=mat
}
async function prepare(w,i){
 const tag=document.createElement('button');tag.className='tag'+(i?'':' hero')
 tag.append(document.createElement('em'),document.createTextNode(w.title));tag.firstChild.textContent=numberText(i+1)
 tag.onclick=()=>select(i);q('#labels').append(tag)
 const root=new T.Group(),body=new T.Group();root.add(body);scene.add(root)
 const state={root,body,tag,lit:{value:0},level:{value:-1},bins:Array.from({length:72},()=>[Infinity,-Infinity,0]),progress:0}
 Object.assign(w,state)
 const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false}))
 shadow.rotation.x=-Math.PI/2;root.add(shadow);w.shadow=shadow
 let obj
 if(w.model)try{obj=(await loader.loadAsync(w.model)).scene}catch(e){console.warn(e)}
 if(!obj&&!w.photo){w.failed=true;return}
 if(!obj){
 const map=await new T.TextureLoader().loadAsync(w.photo).catch(()=>null);if(!map){w.failed=true;return};map.colorSpace=T.SRGBColorSpace
 obj=new T.Mesh(new T.PlaneGeometry(map.image.width/map.image.height,1,24,72),new T.MeshBasicMaterial({map}))
 }
 obj.updateMatrixWorld(true)
 const box=new T.Box3().setFromObject(obj),size=box.getSize(v()),center=box.getCenter(v())
 const normalize=new T.Matrix4().makeScale(1/size.y,1/size.y,1/size.y).multiply(new T.Matrix4().makeTranslation(-center.x,-box.min.y,-center.z))
 w.ratio=size.x/size.y;w.depth=size.z/size.y
 obj.traverse(o=>{
 if(!o.isMesh)return
 const geo=o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(normalize,o.matrixWorld))
 const mesh=new T.Mesh(geo,Array.isArray(o.material)?o.material[0]:o.material)
 const pos=geo.attributes.position
 for(let j=0;j<pos.count;j++){
 const b=w.bins[Math.round(clamp(pos.getY(j))*71)]
 b[0]=Math.min(b[0],pos.getX(j));b[1]=Math.max(b[1],pos.getX(j));b[2]=Math.max(b[2],pos.getZ(j))
 }
 ink(mesh,w);mesh.userData.index=i;body.add(mesh);meshes.push(mesh)
 })
 for(let j=0;j<72;j++)if(!isFinite(w.bins[j][0]))w.bins[j]=w.bins[j-1]||[-.05,.05,0]
}
let ringHot=false
const increment=TAU/Math.max(1,n-1)
// Screen-space tolerance stays constant through zoom, tilt and panning.
function nearRing(e){
 if(!ready||selected>=0)return false
 const coords=orbit.geometry.attributes.position,margin=e.pointerType==='touch'?24:14
 const point=v()
 for(let i=0;i<coords.count;i++){
 const [x,y]=project(point.fromBufferAttribute(coords,i).applyMatrix4(orbit.matrixWorld))
 if((e.clientX-x)**2+(e.clientY-y)**2<margin**2)return true
 }
 return false
}
function snap(){target=Math.round(target/increment)*increment;dirty=true}
const ray=new T.Raycaster()
function hit(e){
 ray.setFromCamera(new T.Vector2(e.clientX/W*2-1,1-e.clientY/H*2),camera)
 return ray.intersectObjects(meshes,false).find(h=>works[h.object.userData.index].root.visible)?.object.userData.index??-1
}
const guide=document.createElement('div')
guide.id='measure'
guide.hidden=true
guide.innerHTML='<svg width="100%" height="100%"><path class="extend" pathLength="1"/><path class="rule" pathLength="1"/></svg><span></span><span></span>'
desk.insertBefore(guide,detail)
const labels=guide.querySelectorAll('span')
const projection=new T.Matrix4(),pt=v()
function measure(w){
 // Project the mesh itself, so guides follow the silhouette even after a turn.
 let left=W,right=0,top=H,bottom=0
 projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(w.body.matrixWorld)
 for(const m of w.body.children){
  const pos=m.geometry.attributes.position
  for(let j=0;j<pos.count;j++){
   pt.fromBufferAttribute(pos,j).applyMatrix4(projection)
   const x=(pt.x+1)*W/2,y=(1-pt.y)*H/2
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
  }
 }
 const dx=right+clamp(W*.048,22,68),dy=bottom+(mobile?15:25)
 const paths=guide.querySelectorAll('path')
 paths[0].setAttribute('d',`M${right+6} ${top}H${dx+8}M${right+6} ${bottom}H${dx+8}M${left} ${bottom+4}V${dy+7}M${right} ${bottom+4}V${dy+7}`)
 paths[1].setAttribute('d',`M${dx} ${top}V${bottom}M${left} ${dy}H${right}M${dx-4} ${top+4}l8 -8M${dx-4} ${bottom+4}l8 -8M${left-4} ${dy+4}l8 -8M${right-4} ${dy+4}l8 -8`)
 labels[0].style.left=(left+right)/2+'px';labels[0].style.top=dy+'px'
 labels[1].style.left=dx+'px';labels[1].style.top=(top+bottom)/2+'px'
}
function setMeasure(i){
 guide.hidden=i<0
 if(i<0)return
 const w=works[i]
 const lang=document.documentElement.lang.split('-')[0]
 const terms={pl:['Szerokość','Wysokość'],en:['Width','Height'],es:['Ancho','Alto'],zh:['宽度','高度'],ja:['幅','高さ']}[lang]
 const dims=[w.width,w.height]
 labels.forEach((label,k)=>label.textContent=dims[k]?Number(dims[k]).toLocaleString(document.documentElement.lang)+' cm':terms[k])
 guide.getAnimations({subtree:true}).forEach(a=>{a.cancel();a.play()})
}

let trailStart=0,trailEnd=0
function select(i){
 if(i>=0){
  trailStart=floorSettings.phase.value
  const [x,,z]=works[i].lastPlace||[0,0,1]
  const angle=Math.atan2(x/orbit.scale.x,z/orbit.scale.z)
  trailEnd=trailStart+T.MathUtils.euclideanModulo(angle-trailStart,TAU)
 }
 selectedAt=performance.now()
 setMeasure(i)
 resetView();selected=i;dirty=true;spin=spinTo=0;zoom=1;detail.hidden=i<0
 q('#labels').hidden=i>=0;about.close()
 if(i>=0){
 detail.querySelector('small').textContent=numberText(i+1)+' / '+numberText(n)
 detail.querySelector('h2').textContent=works[i].title
 const w=works[i],lang=document.documentElement.lang
 const depth={pl:'Głębokość',en:'Depth',es:'Fondo','zh-Hans':'深度',ja:'奥行き'}[lang]
 const meta=[w.year,w.material==='—'?'':w.material,w.depth?depth+' '+Number(w.depth).toLocaleString(lang)+' cm':''].filter(Boolean)
 detail.querySelector('p').textContent=[w.desc,meta.join(' · ')].filter(Boolean).join('\n\n')
 }
}
function step(dir){dirty=true;if(selected>=0)select((selected+dir+n)%n);else target+=dir*TAU/Math.max(1,n-1)}
document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>step(b.classList.contains('next')?1:-1))
q('.exit').onclick=()=>select(-1)
q('#home').onclick=()=>{select(-1);target=tilt=0}
q('#reset').onclick=()=>q('#home').click()
q('#replay').onclick=()=>{select(-1);rotation=target=tilt=lift=0;lastTip=null;start=performance.now();dirty=true}
desk.oncontextmenu=e=>{if(!e.target.closest('a,button,dialog'))e.preventDefault()}
desk.onpointerdown=e=>{
 if(e.target.closest('button,a,select,label,dialog,#detail'))return
 hands.set(e.pointerId,{x:e.clientX,y:e.clientY})
 desk.setPointerCapture(e.pointerId)
 desk.classList.add('moving')
 if(hands.size===2){pinch={...fingers(),origin:goal.clone()};drag=null;return}
 const ring=nearRing(e)
 drag={ring,x:e.clientX,y:e.clientY,angle:target,tilt,spin:spinTo,origin:goal.clone(),pan:!ring&&selected<0&&!e.shiftKey&&!e.button}
}
desk.onpointermove=e=>{
 px=e.clientX/W-.5;py=e.clientY/H-.5
 if(hands.has(e.pointerId))hands.set(e.pointerId,{x:e.clientX,y:e.clientY})
 if(pinch&&hands.size===2){
 const p=fingers(),o=pinch.origin
 moveView(o.x-(p.x-pinch.x)/W*(1-o.z),o.y+(p.y-pinch.y)/H*(1-o.z),o.z+Math.log(p.d/Math.max(1,pinch.d))*.6)
 }else if(drag){
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y,o=drag.origin
 if(drag.ring){
 target=drag.angle+dx/Math.min(W*.195,260)*increment
 tilt=clamp(drag.tilt+dy/H*1.35,-.235,.52)
 dirty=true
 }else if(drag.pan){
 moveView(o.x-dx/W*(1-o.z),o.y+(e.altKey?dy/H*(1-o.z):0),o.z)
 if(!e.altKey)tilt=clamp(drag.tilt+dy/H*1.35,-.235,.52)
 }
 else{
 if(selected<0)target=drag.angle+dx/W*TAU
 else spinTo=drag.spin+dx/W*TAU
 tilt=clamp(drag.tilt+dy/H*1.35,-.235,.52);dirty=true
 }
 }else if(!e.target.closest('button,a,select,label,dialog,#detail'))hover=hit(e)
 else hover=-1
 ringHot=drag?drag.ring:!e.target.closest('button,a,select,label,dialog,#detail')&&nearRing(e)
 desk.classList.toggle('over',hover>=0&&!ringHot)
 if(ringHot)hover=-1
 if(reduced)dirty=true
}
function release(e){
 hands.delete(e.pointerId);pinch=null;drag=null
 if(!hands.size)desk.classList.remove('moving')
}
desk.onpointerup=e=>{
 if(drag&&!drag.pan&&selected<0)snap()
 if(drag&&!drag.ring&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6&&selected<0){const i=hit(e);if(i>=0)select(i)}
 release(e)
}
desk.onpointercancel=e=>{if(drag?.ring)snap();release(e)}
desk.onpointerleave=()=>{ringHot=false;dirty=true}
desk.onwheel=e=>{
 if(e.target.closest('dialog,#detail'))return
 e.preventDefault()
 const amt=e.deltaMode?20:1
 moveView(goal.x+e.deltaX*amt*.001,goal.y,goal.z-e.deltaY*amt*(e.ctrlKey?.006:.00085))
}
function move(x,y){about.style.left=clamp(x,0,W-about.offsetWidth)+'px';about.style.top=clamp(y,0,H-about.offsetHeight)+'px'}
q('#bio').onclick=()=>{select(-1);about.show();move(.65*W,(H-about.offsetHeight)/2);grip.focus()}
grip.querySelector('button').onclick=()=>about.close()
grip.onpointerdown=e=>{
 if(e.target.closest('button'))return
 const x=e.clientX-about.offsetLeft,y=e.clientY-about.offsetTop
 grip.setPointerCapture(e.pointerId);grip.onpointermove=a=>move(a.clientX-x,a.clientY-y)
 grip.onlostpointercapture=()=>grip.onpointermove=null
}
onkeydown=e=>{
 if(e.target.matches?.("select"))return
 if(!about.open&&!e.ctrlKey&&!e.metaKey){
 const k=e.key.toLowerCase(),x=goal.x,y=goal.y,z=goal.z
 if(k==='0'||k==='home')q('#home').click()
 if(k==='a'||k==='d')moveView(x+(k==='a'?-.065:.065),y,z)
 if(k==='q'||k==='e')moveView(x,y+(k==='q'?-.06:.06),z)
 if(['w','s','=','+','-'].includes(k))moveView(x,y,z+(['s','-'].includes(k)?-.065:.065))
 }
 if(e.key==='Escape'){if(about.open)about.close();else select(-1)}
 if(e.key.startsWith('Arrow')){
 e.preventDefault()
 const x=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),y=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')
 if(about.open)move(about.offsetLeft+x*20,about.offsetTop+y*20)
 else if(x)step(x);else tilt=clamp(tilt+y*.1,-.235,.52)
 dirty=true
 }}
const smooth=(a,b)=>reduced?b:a+(b-a)*.14
let previous=0,ready=false,lastTip
const pedestal=new T.Mesh(new T.CylinderGeometry(1,1.04,1,64),new T.MeshStandardMaterial({color:0xc9a24b,metalness:.63,roughness:.24}))
scene.add(pedestal)
const reflected=camera.clone()
function reflect(){
 floorSettings.hasMirror.value=weights[1]>.001&&!mobile
 if(!floorSettings.hasMirror.value)return
 mirror??=new T.WebGLRenderTarget(1,1)
 mirror.setSize(Math.ceil(W*.38),Math.ceil(H*.38))
 reflected.copy(camera)
 reflected.position.y=2*sheet.position.y-camera.position.y
 reflected.rotation.x=-camera.rotation.x
 const show=orbit.visible
 sheet.visible=shade.visible=orbit.visible=false
 renderer.shadowMap.autoUpdate=false
 renderer.setRenderTarget(mirror)
 renderer.render(scene,reflected)
 sheet.visible=shade.visible=renderer.shadowMap.autoUpdate=true
 orbit.visible=show
 floorSettings.mirrorMap.value=mirror.texture
}
function frame(now){
 requestAnimationFrame(frame)
 if(!ready||reduced&&!dirty)return
 dirty=false
 const time=reduced?1e6:(now-start)/1000
 previous=now
 updateStyle(now)
 pedestal.visible=false

 rotation=smooth(rotation,target);lift=smooth(lift,tilt);spin=smooth(spin,spinTo)
 const base=.38,pitch=base+lift+(reduced?0:py*.025)
 const vh=H/unit,vw=W/unit,dist=vh/(2*Math.tan(camera.fov*Math.PI/360))
 eye.lerp(goal,reduced?1:.16)
 const along=dist*(1-eye.z+Math.max(0,lift)*(selected<0?.84:.1)),up=eye.y*vh
 camera.position.set(eye.x*vw,Math.max(-.12*vh+.25,Math.sin(pitch)*along+Math.cos(pitch)*up),Math.cos(pitch)*along-Math.sin(pitch)*up)
 camera.rotation.x=-pitch
 camera.updateMatrixWorld()
 const offset=rotation+(reduced?0:px*.06)
 const floor=-.12*vh/Math.cos(base)
 const rx=vw*(mobile?.36:.373)
 sheet.material.uniforms.span.value.set(vw,vh*(mobile?1.84:1.53))
 sheet.position.y=floor-.016;shade.position.y=floor-.01
 sheet.scale.set(vw*1.65,vh*3.3,1);shade.scale.copy(sheet.scale)
 orbit.scale.set(rx,1,(mobile?.25:.20)*vh/Math.sin(base));orbit.position.y=floor;orbit.visible=selected<0
 orbit.material.opacity=0
 dots.rotation.y=rotation
 dots.material.size=ringHot?5:2.7
 floorSettings.orbitSize.value.set(rx,orbit.scale.z)
 floorSettings.phase.value=selected<0?offset+TAU*curve(clamp(time/3.5)):T.MathUtils.lerp(trailStart,trailEnd,curve(clamp(rez.value*1.5)))
 floorSettings.orbitVisible.value=orbit.visible?clamp(time*2):weights[2]*(1.-curve(clamp((rez.value-.7)/.3)))
 dots.material.opacity=weights[0]*clamp(time*2)*.94
 dots.material.color.setHex(ringHot?0xf00068:THEMES.spotlight.ring.color)


 let tip=null,travel=0
 for(let i=0;i<n;i++){
 const w=works[i],{root,body,tag}=w
 if(w.failed){tag.hidden=true;continue}

 const active=selected===i
 w.lit.value=+(active||(!i&&selected<0))
 const progress=selected>=0?1:clamp((time-i*.56)/.432)
 w.progress=progress;root.visible=progress>0&&(selected<0||active)
 tag.style.opacity=clamp((progress-.7)*3.34);tag.style.pointerEvents=progress>.7?'auto':'none'
 if(!root.visible&&(selected>=0||(i!==Math.ceil(time/.56)||time<i*.56-.128)))continue
 // Fit the orbital path to the projected table while keeping the centrepiece clear.
 const slots=mobile?[[.50,.57,.24],[.19,.356,.18],[.19,.758,.185],[.756,.334,.17],[.84,.588,.158],[.68,.825,.185]]:[[.50,.71,.532],[.263,.438,.305],[.151,.796,.31],[.703,.406,.312],[.866,.651,.335],[.692,.812,.297]]
 let [sx,sy,h]=slots[0]
 if(i){
  const t=(offset/TAU+(i-1)/Math.max(1,n-1))*5
  const j=((Math.floor(t)%5)+5)%5,k=t-Math.floor(t)
  const order=[1,3,4,5,2]
  const from=slots[order[j]],to=slots[order[(j+1)%5]]
  ;[sx,sy,h]=from.map((a,b)=>a+(to[b]-a)*k)
  sy+=(j===0?-.075:j===3?.05:0)*Math.sin(k*Math.PI)
  if(n>6)h*=Math.min(1,5/(n-1))
 }
 const height=active?(mobile?.4:.65)*H/unit:Math.min(h*H/unit,W/unit*(i?(mobile?.263:.184):(mobile?.337:.31))/Math.max(.2,w.ratio))
 let size=height*w.scale
 let y=floor,z=((sy-.5)*vh*(1-floor*Math.sin(base)/dist)+floor*Math.cos(base))/(Math.sin(base)+(sy-.5)*vh*Math.cos(base)/dist)
 const factor=1-(floor*Math.sin(base)+z*Math.cos(base))/dist
 let x=(sx-.5)*vw*factor
 size*=factor*.97
 if(active){
 size=Math.min(size,(mobile?.33:.59)*vh,(mobile?.61:.365)*vw/Math.max(w.ratio,w.depth,.01))
 x=(mobile?-.043:-.227)*vw;z=0;y=-size/2+(mobile?.137:.016)*vh
 }
 if(w.focused!==active){
  if(w.focused!==undefined&&w.lastPlace)w.flight={from:w.lastPlace,t:now}
  w.focused=active
 }
 if(w.flight&&!reduced){
  const a=clamp((now-w.flight.t)/380),ease=a*a*(3-2*a)
  ;[x,y,z,size]=[x,y,z,size].map((r,k)=>w.flight.from[k]+(r-w.flight.from[k])*ease)
  if(a===1)w.flight=null
 }
 w.lastPlace=[x,y,z,size]
 root.position.set(x+w.x,y+w.y,z)
 if(active){
  sheet.position.y=root.position.y-.016
  shade.position.y=root.position.y-.01
  const rise=.16*weights[1]*curve(rez.value)
  if(rise>.001){
   const radius=size*Math.max(.13,w.ratio*.53)
   pedestal.visible=true
   pedestal.scale.set(radius,rise,radius)
   pedestal.position.copy(root.position);pedestal.position.y+=rise/2
   root.position.y+=rise
  }
 }
 body.scale.setScalar(size)
 const desired=active?spin:(rotation+(reduced?0:px*.25))*w.speed
 body.rotation.y=smooth(body.rotation.y,desired+w.rotation*Math.PI/180+(hover===i&&!reduced?.27:0))
 w.level.value=progress===1?1.2:progress*1.024-.004
 const width=size*Math.max(.18,w.ratio)
 w.shadow.material.color.setScalar(weights[0]);w.shadow.position.y=active?-.16*weights[1]*curve(rez.value):0
 w.shadow.scale.set(width*2.05,width*2.2,1);w.shadow.position.x=width*.31;w.shadow.material.opacity=progress
 root.updateMatrixWorld(true)
 body.traverse(m=>{if(m.isMesh)m.castShadow=progress===1});const [tx,ty]=project(root.position.clone())
 if(active){measure(w);continue}w.tw||=tag.offsetWidth;w.th||=tag.offsetHeight;tag.style.visibility=tx<0||tx>W||ty<0||ty>H-45?'hidden':'visible';tag.classList.toggle('dim',Math.hypot(x/vw,z/vh*.43)>.43);tag.style.left=clamp(tx,w.tw/2+6,W-w.tw/2-6)+'px'
 tag.style.top=clamp(ty+width*.024*unit,0,H-w.th-8)+'px'
 tag.classList.toggle('hot',hover===i)
 if(progress<1){
 const [a,b,c]=w.bins[Math.floor(progress*71)]
 const pt=v(a+(b-a)*(.5+.49*Math.sin(progress*TAU*6)),progress,c*.75).applyMatrix4(body.matrixWorld)
 const [u,vv]=project(pt)
 tip=[u,vv]
 if(!progress&&lastTip){
  travel=clamp((time-i*.56+.128)/.128)
  tip=[lastTip[0]+(u-lastTip[0])*travel,lastTip[1]+(vv-lastTip[1])*travel-55*Math.sin(travel*Math.PI)]
 }else lastTip=tip
 }
 }
 pen.hidden=!tip
 if(tip){
  const [u,vv]=tip
  pen.style.transform='translate('+u+'px,calc('+vv+'px - 50%)) rotate('+(-42-75*clamp((u/W-.68)*6)+Math.sin(time*42)*3)+'deg)'
 }
 lens.focus.value=selected<0?along:1000
 lens.span.value=vh
 reflect()
 renderer.setRenderTarget(buffer)
 renderer.render(scene,camera)
 if(weights[2]>.001&&THEMES.neon.bloom.on){
  if(!bloom){
   bloom=new UnrealBloomPass(new T.Vector2(640,360),1,.35,THEMES.neon.bloom.threshold)
   const filter=bloom.materialHighPassFilter
   filter.fragmentShader=filter.fragmentShader.replace('luminance( texel.xyz )','texel.a * luminance( texel.xyz )')
  }
  bloom.strength=weights[2]*THEMES.neon.bloom.strength
  bloom.render(renderer,null,buffer,0,false)
 }
 renderer.setRenderTarget(null)
 renderer.render(post,screenCam)
}
Promise.all(works.map(prepare)).then(()=>{ready=true;start=performance.now();requestAnimationFrame(frame)})
