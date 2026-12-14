import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
const q=s=>document.querySelector(s),desk=q('#desk'),pen=q('#pen'),paper=q('#paper'),detail=q('#detail'),about=q('#about'),grip=q('.grip')
const works=JSON.parse(desk.dataset.items),n=works.length
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const renderer=new T.WebGLRenderer({canvas:q('#world'),alpha:true,antialias:true})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(23,1,.1,220)
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const TAU=Math.PI*2,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),v=(...a)=>new T.Vector3(...a)
let W,H,mobile,unit,start=0,rotation=0,target=0,lift=0,tilt=0,selected=-1,hover=-1,drag,px=0,py=0,zoom=1,spin=0,spinTo=0,dirty=true

const project=p=>{p.project(camera);return [(p.x+1)*W/2,(1-p.y)*H/2]}
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
scene.background=new T.Color(0x271610)
scene.add(new T.HemisphereLight(0xf5f3ff,0xafa0fa,1.65))
const lamp=new T.DirectionalLight(0xffefdb,2.35)
lamp.position.set(-7,15,6);lamp.castShadow=true
lamp.shadow.mapSize.set(1536,1536)
Object.assign(lamp.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:.1,far:60})
lamp.shadow.camera.updateProjectionMatrix()
lamp.shadow.radius=5;lamp.shadow.normalBias=.025
scene.add(lamp)
const rim=new T.DirectionalLight(0x8faaff,1.7)
rim.position.set(4,4,-6);scene.add(rim)
const sheet=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
 vertexShader:`varying vec2 coord;
 void main(){vec4 world=modelMatrix*vec4(position,1.);coord=world.xz;gl_Position=projectionMatrix*viewMatrix*world;}`,
 uniforms:{span:{value:new T.Vector2()}},
 fragmentShader:`varying vec2 coord;uniform vec2 span;
 void main(){
 vec2 p=coord/span;
 float d=length((p+vec2(.04,.075))*vec2(1.69,1.46));
 vec2 cell=coord*1.43;
 vec2 g=abs(fract(cell-.5)-.5)/max(fwidth(cell),vec2(.001));
 float grid=1.-smoothstep(.05,.95,min(g.x,g.y));
 vec3 color=mix(vec3(.99,.91,.79),vec3(.54,.38,.29),smoothstep(.34,.98,d));
 color*=1.-grid*.23*vec3(1.,.85,.32);
 float falloff=mix(smoothstep(.49,1.03,d),smoothstep(.49,1.31,d),smoothstep(.67,1.31,d));
 color=mix(vec3(.0203,.008,.0052),color,1.-falloff);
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
const lens={image:{value:buffer.texture},depthMap:{value:buffer.depthTexture},pixel:{value:new T.Vector2()},focus:{value:0},span:{value:1}}
post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
 uniforms:lens,depthTest:false,depthWrite:false,
 vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`varying vec2 st;uniform sampler2D image,depthMap;uniform vec2 pixel;uniform float focus,span;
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
 const mat=new T.MeshStandardMaterial({roughness:.72,map:old.map,color:old.color||0x2347cd,side:T.DoubleSide,alphaTest:.25})
 mat.onBeforeCompile=shader=>{
 shader.uniforms.level=state.level
 shader.vertexShader='varying vec3 localPos;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nlocalPos=position;')
 shader.fragmentShader='uniform float level; varying vec3 localPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float noise=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.54);
 float line=localPos.y+0.009*sin(localPos.x*35.)+0.012*noise;
 if(line>level)discard;
 float hatch=smoothstep(.5,1.,sin(dot(localPos,vec3(114.,92.,35.))+noise*1.12));
 float stroke=smoothstep(.72,1.,sin(line*192.+localPos.x*4.));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.93,.8),.028*noise+.15*hatch);
 diffuseColor.rgb*=1.-.34*stroke;
 if(level-line<.036)diffuseColor.rgb=vec3(.01,.06,.75);
 `)
 }
 mesh.castShadow=true;mesh.material=mat
}
async function prepare(w,i){
 const tag=document.createElement('button');tag.className='tag'+(i?'':' hero')
 tag.append(document.createElement('em'),document.createTextNode(w.title));tag.firstChild.textContent=String(i+1).padStart(2,'0')
 tag.onclick=()=>select(i);q('#labels').append(tag)
 const root=new T.Group(),body=new T.Group();root.add(body);scene.add(root)
 const state={root,body,tag,level:{value:-1},bins:Array.from({length:72},()=>[Infinity,-Infinity,0]),progress:0}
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

function select(i){
 setMeasure(i)
 resetView();selected=i;dirty=true;spin=spinTo=0;zoom=1;detail.hidden=i<0
 q('#labels').hidden=i>=0;about.close()
 if(i>=0){
 detail.querySelector('small').textContent=String(i+1).padStart(2,'0')+' / '+n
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
 if(e.target.closest('button,a,dialog,#detail'))return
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
 }else if(!e.target.closest('button,a,dialog,#detail'))hover=hit(e)
 else hover=-1
 ringHot=drag?drag.ring:!e.target.closest('button,a,dialog,#detail')&&nearRing(e)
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
function frame(now){
 requestAnimationFrame(frame)
 if(!ready||reduced&&!dirty)return
 dirty=false
 const time=reduced?1e6:(now-start)/1000
 previous=now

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
 dots.material.opacity=clamp(time*2)*.94
 dots.material.color.setHex(ringHot?0xf00068:0x233bbc)


 let tip=null,travel=0
 for(let i=0;i<n;i++){
 const w=works[i],{root,body,tag}=w
 if(w.failed){tag.hidden=true;continue}
 
 const active=selected===i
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
 }
 body.scale.setScalar(size)
 const desired=active?spin:(rotation+(reduced?0:px*.25))*w.speed
 body.rotation.y=smooth(body.rotation.y,desired+w.rotation*Math.PI/180+(hover===i&&!reduced?.27:0))
 w.level.value=progress===1?1.2:progress*1.024-.004
 const width=size*Math.max(.18,w.ratio)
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
 renderer.setRenderTarget(buffer)
 renderer.render(scene,camera)
 renderer.setRenderTarget(null)
 renderer.render(post,screenCam)
}
Promise.all(works.map(prepare)).then(()=>{ready=true;start=performance.now();requestAnimationFrame(frame)})
