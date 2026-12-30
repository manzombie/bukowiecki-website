const T=THREE,S=new T.Scene,C=new T.PerspectiveCamera(69,1,.025,90),R=renderer(),pi=Math.PI,q=pi/4,O=4.157,I=2.4,k=Math.tan(q/2),{sin,cos,abs,min,max}=Math;
document.body.append(R.domElement);R.setPixelRatio(min(devicePixelRatio,1.65));onresize=()=>{R.setSize(innerWidth,innerHeight);C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix()};onresize()
let seed=23,rand=()=>((seed=seed*16807%2147483647)/2147483647)
function texture(type,n,m,size){
let c=document.createElement('canvas');c.width=c.height=1024;let g=c.getContext('2d'),w=1024/n,h=1024/m;
g.fillStyle=['#b39a81','#3e271b','#655e58','#68311d'][type];g.fillRect(0,0,1024,1024)
for(let j=0;j<m;j++)for(let i=-1;i<n;i++){
let x=i*w+j%2*w/2,y=j*h,l=rand()*17+29,d=[3,1,4,2][type];
g.fillStyle=['hsl('+(7+rand()*12)+' '+(rand()<.11?17:43)+'% '+l+'%)','hsl(29 41% '+l+'%)','hsl(28 7% '+(l+10)+'%)','hsl(16 55% '+l+'%)'][type];g.beginPath();g.roundRect(x+d,y+d,w-d*2,h-d*2,type==2?13:4);g.fill();g.strokeStyle='#2e160951';g.lineWidth=3;g.stroke()
for(let a=0;a<90;a++){g.fillStyle=rand()<.5?'#ffebc522':'#1c110b29';g.fillRect(x+rand()*w,y+rand()*h,type==1?rand()*145:rand()*8,rand()*3)}
g.fillStyle='#ffddb44a';g.fillRect(x+d,y+d,w-2*d,2)}
let im=g.getImageData(0,0,1024,1024);for(let i=0;i<im.data.length;i+=4){let a=(rand()-.5)*32;for(let j=0;j<3;j++)im.data[i+j]+=a}g.putImageData(im,0,0)
let t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/size,1/size);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return new T.MeshStandardMaterial({map:t,bumpMap:t,bumpScale:.012,side:T.DoubleSide})}
let brick=texture(0,8,24,2.4),oak=texture(1,2,16,2.7),stone=texture(2,12,16,2.4),tile=texture(3,14,9,2.5),iron=0x252326,cream=0xe5d5b9,brass=0xb4894c,cache={}
function put(p,g,m,x,y,z){let a=new T.Mesh(g,m.isMaterial?m:cache[m]??=new T.MeshStandardMaterial({color:m,side:T.DoubleSide}));a.position.set(x,y,z);p.add(a);return a}
function group(p,x,y,z,a=0){let b=new T.Group();p.add(b);b.position.set(x,y,z);b.rotation.y=a;return b}
function B(p,m,x,y,z,w,h,d,f=0){let g=new T.BoxGeometry(w,h,d),{position:v,uv:u,normal:n}=g.attributes
for(let i=0;i<v.count;i++){let X=v.getX(i),Y=v.getY(i),Z=v.getZ(i);if(f)v.setX(i,X+Math.sign(X)*Z*f);u.setXY(i,n.getX(i)?Z+z:X+x,n.getY(i)?Z+z:Y+y)}
g.computeVertexNormals();return put(p,g,m,x,y,z)}
function cyl(p,m,x,y,z,r,h,t=r,N=24){return put(p,new T.CylinderGeometry(t,r,h,N),m,x,y,z)}
function rod(p,m,a,b,r){let A=new T.Vector3(...a),D=new T.Vector3(...b).sub(A),o=cyl(p,m,...A.addScaledVector(D,.5).toArray(),r,D.length());o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),D.normalize());return o}
let sky=new T.HemisphereLight(0xfff4e3,0xbba08f,1.55),sun=new T.DirectionalLight(0xffe6c1,2.1);sun.position.set(6,10,5);S.add(sky,sun)
let night=false
function daylight(){S.background=new T.Color(night?0x22334b:0xc1def6);S.fog=new T.FogExp2(S.background,.033);sky.intensity=night?.29:1.42;sun.intensity=night?.11:1.95;light.textContent=night?'☾ Dusk':'☀ Day'}
light.onclick=()=>{night=!night;daylight()};daylight()
let H=[-2.8,0,3.55,6.65,9.32,13.8],door,windows=[],lamps=[]
function lamp(p,x,y,z){let l=new T.PointLight(0xffbd76,5,5);l.position.set(x,y,z);p.add(l);lamps.push(l);cyl(p,new T.MeshBasicMaterial({color:0xffe1ad}),x,y,z,.089,.29);for(let a of [-.16,.16])cyl(p,brass,x,y+a,z,.1,.036)}
for(let j=0;j<5;j++){
let p=group(S,0,H[j],0),h=H[j+1]-H[j];windows[j]=[]
// Floor boards clipped at the facets and stairwell
for(let i=0;i<48;i++){let z=-2.35+i*.1,w=min(I,I*Math.SQRT2-abs(z)+.05)
if(j&&z> -1.6&&z<-.7){for(let s of [-1,1])B(p,oak,s*(w+1.16)/2,-.09,z,w-1.16,.18,.101)}
else B(p,j?oak:stone,0,-.09,z,2*w,.18,.101)}
if(j<4)for(let i=0;i<8;i++){
let a=i*q,b=group(p,0,0,0,a),D=O-I,M=(O+I)/2,entry=j==1&&i==0,win=j>=2&&i<=2,slit=j==1&&i==2;
function wall(y,H){if(H>0)B(b,brick,0,y+H/2,M,2*M*k,H,D,k)}
if(entry||win||slit){
let w=entry?1.13:slit?.17:j==2?.78:1.14,base=entry?0:slit?1.42:j==2?.75:.82,top=entry?2.36:slit?1.96:j==2?2.26:1.99
wall(0,base);wall(top,h-top)
for(let s of [-1,1]){
let block=B(b,brick,s*(M*k+w/2)/2,(base+top)/2,M,M*k-w/2,top-base,D,k/2)
let v=block.geometry.attributes.position;for(let t=0;t<v.count;t++)v.setX(t,v.getX(t)+s*v.getZ(t)*k/2);block.geometry.computeVertexNormals()
}
if(entry){door=group(b,-.55,0,O-.12);for(let t=0;t<11;t++)B(door,0x243133,t*.1+.05,1.16,0,.097,2.32,.08)
for(let y of [.23,1.97,2.2]){B(door,iron,.55,y,.055,1.08,.075,.025);for(let x of [.1,.45,.95])cyl(door,brass,x,y,.078,.016,.03).rotation.x=pi/2}
B(door,brass,.94,1,.08,.08,.23,.04);B(door,iron,.87,1.03,.12,.19,.04,.05)
B(b,stone,0,-.06,M,1.14,.12,D);B(b,0x254872,-.85,2.16,O+.02,.14,.18,.04)
}else{
windows[j].push(i)
B(b,oak,0,base+.025,M,w,.05,D)
for(let x of (win?[-w/2,w/2]:[-w/2,0,w/2]))B(b,0x483126,x,(top+base)/2,O-.23,.045,top-base,.09)
for(let y of (win?[base,top-.05]:[base,top-.05,top-.42]))B(b,0x49332b,0,y,O-.23,w,.06,.09)
if(win)put(b,new T.PlaneGeometry(w-.045,top-base-.11),new T.MeshStandardMaterial({color:0xbad5e2,transparent:true,opacity:.075,roughness:.15,depthWrite:false,side:T.DoubleSide}),0,(top+base-.05)/2,O-.23)
for(let t=-5;t<=5;t++){let x=t*w/11,y=top+.045-.12*(2*x/w)**2;B(b,brick,x,y,O-.035,w/11,.18,.13).rotation.z=-x*.68}
let l=new T.PointLight(0xffefcf,2.6,4);l.position.set(0,1.5,I-.12);b.add(l);l.userData.window=true
}
}else wall(0,h)
if(j>0){for(let y of j==3?[.12,h-.18,h-.04]:[h-.06])B(b,brick,0,y,O+.025,2*(O+.025)*k,.12,.15,k)
if(j<3)for(let x of [-1.23,0,1.23])B(b,0x412921,x,h-.55,O+.003,.108,.095,.01)}
}
if(j<4){
for(let z of [-1.8,-.52,.24,1,1.76])B(p,oak,0,h-.3,z,2*min(I,3.41-abs(z)),.25,.17)
let N=Math.ceil(h/.2)
for(let t=0;t<N;t++)B(p,oak,-1.16+(t+.5)*2.32/N,(t+1)*h/N-.034,-1.15,.22,.068,.86)
for(let z of [-1.56,-.74]){rod(p,oak,[-1.16,0,z],[1.16,h,z],.085);rod(p,0x543823,[-1.16,.84,z],[1.16,h+.84,z],.038)
for(let t=0;t<=6;t++)cyl(p,iron,-1.16+2.32*t/6,.39+h*t/6,z,.018,.92)}
}
lamp(p,-2.14,1.63,.32);lamp(p,2.12,1.65,-.45)
}
let roof=new T.ConeGeometry(4.66,5.1,8,1,true,pi/8);let uv=roof.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*27,uv.getY(i)*6)
put(S,roof,tile,0,11.87,0);cyl(S,brass,0,14.61,0,.038,1.1);put(S,new T.TorusGeometry(.22,.035,8,24),brass,0,14.88,0)
for(let i=0;i<8;i++){let p=group(S,0,9.32,0,q*i+q/2);rod(p,oak,[0,0,4.42],[0,5,0],.13);rod(p,0xb05b36,[0,0,4.67],[0,5.1,0],.065)}
let street=group(S,0,0,0,q)
B(street,stone,0,-.16,6,70,.21,13)
for(let s of [-1,1]){
B(street,brick,s*11,1.63,1.62,16,3.26,.62);B(street,0x64514a,s*11,3.3,1.62,16,.14,.8)
for(let i=0;i<40;i++){let x=s*(i*.8+.4);B(street,0xaaa39a,x,-.06,4.63,.795,.12,1.16);B(street,0x817971,x,-.06,5.28,.796,.14,.15)}
for(let i=0;i<5;i++){
let p=group(street,s*(3+i*6),0,11.7),h=7+rand()*5
B(p,[0xcdbca3,0xe8dec9,0xc99c83,0xd3cfc6,0xb9a893][i],0,h/2,1.6,6,h,4)
for(let y=1.6;y<h-.7;y+=3){
B(p,cream,0,y-1.11,-.49,6,.16,.29)
for(let x of [-1.84,0,1.84]){
B(p,0x344653,x,y,-.44,1.17,1.82,.12)
for(let u of [-.61,0,.61])B(p,cream,x+u,y,-.53,.08,1.94,.09)
for(let v of [-.91,.27,.91])B(p,cream,x,y+v,-.54,1.39,.09,.18)
}}
B(p,0x59423c,0,h,-.45,6,.23,.65)
}
for(let t=0;t<4;t++){let x=s*(5.2+t*4);cyl(street,0x514031,x,3,0,.23,6,.12)
for(let a=0;a<15;a++)put(street,new T.DodecahedronGeometry(1+rand()),[0x536835,0x74843a,0x395332][a%3],x+rand()*3-1.5,4+rand()*4,rand()*2-1)}
}
for(let x of [-8,-6,-4,4,6,8]){cyl(street,iron,x,.42,3.65,.048,.84);cyl(street,iron,x,.81,3.65,.068,.07)}
for(let x of [-6.6,5.3]){B(street,0x342b28,x,1.1,1.96,1.22,2.2,.1);for(let t=0;t<9;t++)B(street,0x67432e,x-.52+t*.13,1.06,2.03,.12,2.12,.07)}
let furniture=[]
function table(p,x,z,w,d,h){B(p,oak,x,h,z,w,.09,d);for(let i of [-1,1])for(let t of [-1,1])B(p,iron,x+i*(w/2-.078),h/2,z+t*(d/2-.07),.055,h,.055)}
function books(p,x,y,z){for(let i=0;i<3;i++){B(p,[0x71412f,cream,0x414f42][i],x,y+i*.055,z,.31,.05,.22).rotation.y=i*.17}}
for(let j=0;j<5;j++){
let p=group(S,0,H[j],0);furniture[j]=p
if(j==0){for(let i=0;i<9;i++){let a=group(p,0,0,0,i*.21-.8);for(let y of [.4,1.16]){cyl(a,oak,0,y,1.96,.2,.72);for(let t of [-.23,.23])cyl(a,iron,0,y+t,1.96,.207,.04)}}}
if(j==1){let a=group(p,-1.69,0,.32,pi/2);table(a,0,0,1.5,.57,.84);books(a,.43,.915,0);cyl(a,0x829184,-.42,1.04,0,.12,.32,.067);for(let t=0;t<6;t++)rod(a,0x687340,[-.42,1.15,0],[-.65+rand()*.45,1.55+rand()*.3,rand()*.24],.014)
B(p,0x7d4230,0,.012,.72,1.1,.024,2.52);for(let x of [-.48,.48])B(p,0xc29866,x,.027,.72,.034,.01,2.4)}
if(j==2){B(p,0x985139,-.16,.016,.59,2.32,.03,1.85)
for(let x of [-1.23,.91])B(p,cream,x,.034,.59,.023,.01,1.73)
let a=group(p,-1.45,0,.52,pi/2);B(a,oak,0,.18,0,1.84,.22,.78)
for(let x of [-.45,.45]){B(a,cream,x,.39,0,.88,.22,.79);B(a,cream,x,.66,-.32,.89,.53,.2).rotation.x=-.14;B(a,0x637360,x,.65,-.13,.37,.38,.16).rotation.x=-.23}
for(let x of [-.93,.93])B(a,cream,x,.44,0,.14,.49,.79)
cyl(p,oak,-.09,.39,.61,.47,.075);cyl(p,iron,-.09,.21,.61,.13,.4);books(p,-.13,.46,.54)
cyl(p,0x415748,.17,.51,.73,.067,.16)}
if(j==3){B(p,oak,-1.04,.23,.53,2.09,.37,1.45);B(p,cream,-1.04,.49,.53,2.02,.23,1.4);B(p,0x849080,-.65,.64,.53,1.26,.11,1.45);for(let z of [.2,.88])B(p,0xffeee0,-1.75,.69,z,.42,.18,.59);B(p,oak,-2.05,.56,.53,.09,1.1,1.45)}
if(j==4){table(p,0,1.16,1.4,.64,.75);books(p,-.35,.83,1.13);cyl(p,oak,0,.43,.48,.26,.1);cyl(p,iron,0,.22,.48,.065,.43)}
}
// Only illuminate the current chamber
let all=[];S.traverse(a=>{if(a.isPointLight)all.push(a)})
let names=['Cellar','Entrance hall','Sitting room','Bedroom','Roof study','Podmurna'],keys={},x,z,y,yaw,pitch,j,auto=false,stairs=false,last=-1,drag,angle=0
names.forEach((v,i)=>levels.add(new Option(v,i)))
function jump(i){auto=stairs=false;j=i;[x,z,yaw,pitch]=i==5?[-2,12.5,-.23,.38]:i==1?[0,1.94,0,-.12]:[.53,-.42,2.77,-.32];y=i==5?0:H[i];C.fov=69;C.updateProjectionMatrix();last=-1;update()}
levels.onchange=()=>{jump(+levels.value);levels.blur()}
function update(){
if(j!=last){last=j;levels.value=j;room.textContent=names[j];go.textContent=auto?'Stop walk':j==5?'Walk inside →':'Back to street';all.forEach(a=>a.visible=a.parent.parent===S?abs(a.parent.position.y-y)<1:a.parent.parent.position.y===y)
let f=j==5?1:j
let poly=r=>Array.from({length:8},(_,i)=>[r*sin(i*q+q/2)/cos(q/2),r*cos(i*q+q/2)/cos(q/2)].join()).join(' ')
let shapes=[[[ -1.3,1.3,2.6,.52]],[[-1.98,-.43,.57,1.5]],[[-1.84,-.43,.79,1.9],[-.56,.14,.94,.94]],[[-2.08,-.2,2.09,1.45]],[[-.7,.84,1.4,.64]]][f].map(v=>'<rect x="'+v[0]+'" y="'+v[1]+'" width="'+v[2]+'" height="'+v[3]+'" fill="#d2c4ac" stroke="#958571" stroke-width=".025" rx=".08"/>').join('')
drawing.innerHTML='<svg viewBox="-5 -5 10 11"><polygon fill="#94513d" points="'+poly(O)+'"/><polygon fill="#fffdf3" points="'+poly(I)+'"/>'+ (f==1?'<rect x="-.565" y="2.38" width="1.13" height="1.81" fill="#fffdf3"/><text y="4.65" text-anchor="middle" font-size=".33">Street door</text>':'')+windows[f].map(a=>'<rect transform="rotate('+(-45*a)+')" x="-.42" y="2.38" width=".84" height="1.82" fill="#b5d5da"/>').join('')+shapes+Array.from({length:15},(_,i)=>'<rect x="'+(-1.16+i*.155)+'" y="-1.6" width=".15" height=".9" fill="#b68e64" stroke="white" stroke-width=".017"/>').join('')+'<path d="M-1 -1.15H1l-.25 -.16m.25 .16l-.25 .16" stroke="#382617" fill="none" stroke-width=".045"/><path id=dot fill="#036e78" d="M0 -.32L.19 .19 0 .11 -.19 .19Z"/><path d="M-1 5.2h2" stroke="black" stroke-width=".08"/><text y="5.65" font-size=".31" text-anchor="middle">2 m</text></svg>'
notes.textContent=['Storage concept.','Dark door on the angled face.','Three street-facing windows.','Wider upper openings.','Roof space shown schematically.','Follow the dark door into the hall.'][j]+' Stairs rise from left to right.'}
document.getElementById('dot').setAttribute('transform','translate('+(j==5?0:x)+' '+(j==5?4.25:z)+') rotate('+(-yaw*180/pi)+')')}
plan.onclick=()=>sheet.classList.toggle('open')
go.onclick=()=>{if(auto){auto=false;last=-1;return}if(j!=5)return jump(5);jump(5);auto=true;last=-1}
onkeydown=e=>{keys[e.key.toLowerCase()]=1;if(e.key=='Escape')sheet.classList.remove('open')}
onkeyup=e=>keys[e.key.toLowerCase()]=0;onblur=()=>{keys={};drag=null}
document.querySelectorAll('[data-k]').forEach(b=>{b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[b.dataset.k]=1};b.onlostpointercapture=()=>keys[b.dataset.k]=0})
let canvas=R.domElement
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e}
canvas.onpointermove=e=>{if(drag){yaw-=(e.clientX-drag.clientX)*.004;pitch=max(-1.39,min(1.48,pitch-(e.clientY-drag.clientY)*.004));drag=e}}
canvas.onlostpointercapture=()=>drag=null;canvas.onwheel=e=>{C.fov=max(36,min(91,C.fov+e.deltaY*.036));C.updateProjectionMatrix()}
jump(5)
let clock=new T.Clock()
function move(X,Z){
let r=max(abs(X),abs(Z),(abs(X)+abs(Z))/Math.SQRT2)
if(j==5||j==1){
let passage=abs(X)<.415&&Z>2
if(!passage&&r>I-.14&&r<O+.14)return
if(r>O&&((X+Z)*.707<2.34||(X+Z)*.707>10.9||abs(X-Z)>23))return
if(Z>O&&j==1)j=5
if(j==5&&passage&&Z<O)j=1
}else if(r>I-.14)return
if(j!=5){
if(stairs){if(Z< -1.49||Z>-.81)return
if(X>=1.16){j++;stairs=false;y=H[j]}
else if(X<=-1.16){stairs=false;y=H[j]}
else y=H[j]+(X+1.16)/2.32*(H[j+1]-H[j])
}else if(Z<-.71&&Z> -1.6&&abs(X)<1.16){
if(z>-.81||z< -1.49)return
if(x<=-1.16&&j<4)stairs=true
else if(x>=1.16&&j>0){j--;stairs=true}else return
}
if(!stairs&&((j==1&&X< -1.25&&abs(Z-.32)<.94)||(j==2&&((X<-.9&&abs(Z-.52)<1.14)||Math.hypot(X+.09,Z-.61)<.58))||(j==3&&X<.14&&Z>-.32&&Z<1.38)||(j==4&&abs(X)<.8&&Z>.29&&Z<1.55)||(j==0&&Z>1.05&&Math.hypot(X,Z)>1.59)))return
}
x=X;z=Z
}
function tick(){
let dt=min(clock.getDelta(),.085),v=dt*1.72,F=(keys.w||keys.arrowup||0)-(keys.s||keys.arrowdown||0),A=(keys.d||0)-(keys.a||0)
yaw+=dt*1.7*((keys.arrowleft||0)-(keys.arrowright||0))
if(F||A){if(auto){auto=false;last=-1}move(x+v*(A*cos(yaw)-F*sin(yaw)),z);move(x,z-v*(F*cos(yaw)+A*sin(yaw)))}
if(auto){let X=0,Z=z>5.38?5.36:.52,L=Math.hypot(X-x,Z-z);if(L<v&&Z==.52){auto=false;last=-1}else{move(x+(X-x)*min(1,v/L),z+(Z-z)*min(1,v/L));yaw+=(Math.atan2(x,max(.01,z-4.9))-yaw)*dt*4;pitch+=(-.1-pitch)*dt*1.4}}
angle+=((abs(x)<1.7&&abs(z-O)<2.05?1.57:0)-angle)*min(1,dt*6);door.rotation.y=angle
C.position.set(x,y+1.59,z);C.rotation.set(pitch,yaw,0,'YXZ');update();R.render(S,C);requestAnimationFrame(tick)}
tick()
function renderer(){
let el=document.createElement('canvas')
if(el.getContext('webgl2',{antialias:true})||el.getContext('webgl',{antialias:true}))return new T.WebGLRenderer({canvas:el,antialias:true})
let ctx=el.getContext('2d'),W,H,img,Z,prev='',meshes=[],cache=new Map()
function render(s,c){
let key=[...c.position.toArray(),...c.rotation.toArray(),c.fov,night,door.rotation.y.toFixed(3)].join()
if(key==prev)return;prev=key
c.updateMatrixWorld();s.updateMatrixWorld()
let pixels=img.data,F=H*.5/Math.tan(c.fov*pi/360),bg=s.background.getHex()
Z.fill(0);new Uint32Array(pixels.buffer).fill(0xff000000|(bg>>16)|(bg&65280)|((bg&255)<<16))
if(!meshes.length)s.traverse(o=>{if(o.isMesh&&!o.material.transparent){meshes.push(o);o.geometry.computeBoundingSphere()}})
let fr=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse))
let lights=all.filter(l=>l.visible).map(l=>l.getWorldPosition(new T.Vector3()))
for(let o of meshes){
if(!fr.intersectsObject(o))continue
let g=o.geometry,idx=g.index?.array,{position:v,uv:u,normal:n}=g.attributes,m=o.material,t=m.map,data,col=m.color.getHex()
if(t){if(!cache.has(t))cache.set(t,t.image.getContext('2d').getImageData(0,0,1024,1024).data);data=cache.get(t)}
let A=new T.Matrix4().multiplyMatrices(c.matrixWorldInverse,o.matrixWorld),pts=[]
for(let i=0;i<v.count;i++){let p=new T.Vector3().fromBufferAttribute(v,i).applyMatrix4(A);pts.push([p.x,p.y,-p.z,u.getX(i)*(t?t.repeat.x:1)*1024,u.getY(i)*(t?t.repeat.y:1)*1024])}
for(let i=0;i<(idx?idx.length:v.count);i+=3){
let a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,d=idx?idx[i+2]:i+2,P=[pts[a],pts[b],pts[d]]
if(P.every(p=>p[2]<.04))continue
if(P.some(p=>p[2]<.04)){let Q=[];for(let l=0;l<3;l++){let p=P[l],r=P[(l+1)%3];if(p[2]>=.04)Q.push(p);if((p[2]>=.04)!=(r[2]>=.04))Q.push(p.map((e,k)=>e+(r[k]-e)*(.04-p[2])/(r[2]-p[2])))}P=Q}
let N=new T.Vector3().fromBufferAttribute(n,a).transformDirection(o.matrixWorld),pos=new T.Vector3().fromBufferAttribute(v,a).add(new T.Vector3().fromBufferAttribute(v,b)).add(new T.Vector3().fromBufferAttribute(v,d)).multiplyScalar(1/3).applyMatrix4(o.matrixWorld)
let l=(night?.23:.77)+max(0,N.x*.27+N.y*.43+N.z*.21)*(night?.12:1),warm=0
for(let L of lights)warm+=.34/(.65+L.distanceToSquared(pos))
if(m.isMeshBasicMaterial)l=1

let Q=P.map(p=>[W/2+F*p[0]/p[2],H/2-F*p[1]/p[2],1/p[2],p[3]/p[2],p[4]/p[2]])
for(let r=2;r<Q.length;r++){
let [x0,y0,z0,u0,v0]=Q[0],[x1,y1,z1,u1,v1]=Q[r-1],[x2,y2,z2,u2,v2]=Q[r],dx=x1-x0,dy=y1-y0,sx=x2-x0,sy=y2-y0,D=dx*sy-dy*sx
if(abs(D)<.001)continue
let left=max(0,Math.ceil(min(x0,x1,x2))),right=min(W-1,max(x0,x1,x2)),end=min(H-1,max(y0,y1,y2))
for(let Y=max(0,Math.ceil(min(y0,y1,y2)));Y<=end;Y++){
let B=((left-x0)*sy-(Y-y0)*sx)/D,E=((Y-y0)*dx-(left-x0)*dy)/D
for(let X=left;X<=right;X++,B+=sy/D,E-=dy/D){
let A=1-B-E;if(A<-.00001||B<-.00001||E<-.00001)continue
let ix=Y*W+X,h=A*z0+B*z1+E*z2;if(h<=Z[ix])continue;Z[ix]=h
let offset=data?4*((Math.floor((A*u0+B*u1+E*u2)/h)&1023)+1024*(Math.floor(-(A*v0+B*v1+E*v2)/h)&1023)):0
pixels[ix*4]=(data?data[offset]:col>>16)*(l+warm)
pixels[ix*4+1]=(data?data[offset+1]:col>>8&255)*(l+warm*.73)
pixels[ix*4+2]=(data?data[offset+2]:col&255)*(l+warm*.44)
}}}
}}
ctx.putImageData(img,0,0)}
return {domElement:el,setPixelRatio(){},setSize(w,h){prev='';W=el.width=min(w,880);H=el.height=Math.round(h*W/w);el.style.width='100vw';el.style.height='100vh';img=ctx.createImageData(W,H);Z=new Float32Array(W*H)},render}}
