const T=THREE,S=new T.Scene,C=new T.PerspectiveCamera(69,1,.025,90),R=renderer(),pi=Math.PI,q=pi/4,O=4.157,I=2.4,k=Math.tan(q/2),{sin,cos,abs,min,max}=Math;
document.body.append(R.domElement);R.setPixelRatio(min(devicePixelRatio,1.65));onresize=()=>{R.setSize(innerWidth,innerHeight);C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix()};onresize()
let seed=23,rand=()=>((seed=seed*16807%2147483647)/2147483647)
// Keep geometry deterministic independently of material loading.
seed=1689112384
function texture(color){
 let c=document.createElement('canvas');c.width=c.height=1024
 let ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,1024,1024)
 let map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 return new T.MeshStandardMaterial({map,side:T.DoubleSide})
}
let brick=texture('#975745'),oak=texture('#815132'),stone=texture('#847b73'),tile=texture('#914a33'),iron=0x252326,cream=0xe5d5b9,brass=0xb4894c,cache={}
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
light.onclick=()=>{night=!night;daylight();changeMap()};daylight()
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
B(street,stone,0,-.16,6,78,.21,14)
const glow=new T.MeshBasicMaterial({color:0xffe6af}),slate=0x383c40
function town(p,w,h,tint,timber=false){
 B(p,tint,0,h/2,-2.62,w,h,5.2)
 B(p,0x948779,0,.24,.01,w,.48,.12)
 for(let y=1.6;y<h-.55;y+=2.95){
  B(p,cream,0,y-1.11,.05,w,.13,.21)
  for(let x of [-w*.31,0,w*.31]){
   let entry=y<2&&x===0
   if(entry){
    B(p,0x473a32,x,1.3,.085,1.42,2.6,.18)
    for(let i of [-1,1])for(let t of [.72,1.73])B(p,0x584940,x+i*.29,t,.19,.51,.86,.06)
    B(p,brass,.39,1.26,.24,.045,.24,.045)
    for(let i=0;i<2;i++)B(p,0x9d9890,x,i*.13,.26,1.68,.22,.85-i*.38)
    continue
   }
   B(p,0x4b423b,x,y,.04,1.2,1.84,.11)
   B(p,rand()<.13?0xc79962:0x43515a,x,y,.11,1.06,1.68,.035)
   for(let u of [-.56,0,.56])B(p,cream,x+u,y,.15,.062,1.82,.07)
   for(let v of [-.88,.28,.88])B(p,cream,x,y+v,.16,1.24,.083,.11)
   B(p,cream,x,y-.98,.18,1.41,.11,.34)
   if(y<2)for(let s of [-1,1]){B(p,0x39413d,x+s*.84,y,.08,.42,1.83,.1);for(let z of [-.69,0,.69])B(p,0x272d2c,x+s*.84,y+z,.14,.42,.055,.04)}
  }
 }
 for(let s of [-1,1]){
  B(p,tile,0,h+.76,-2.65+s*1.48,w+.18,.15,3.54).rotation.x=s*.51
  B(p,cream,0,h-.13,.06,w+.14,.26,.38)
  B(p,slate,s*(w/2-.14),h*.5,.14,.085,h,.085)
 }
 B(p,brick,1,h+1.66,-2,.54,1.84,.62)
 B(p,slate,1,h+2.6,-2,.68,.14,.74)
 if(timber){
  for(let a=-3;a<=3;a++)B(p,0x432d24,a*w/6,h/2,.21,.115,h,.11)
  for(let b=0;b<h;b+=1.46)B(p,0x432d24,0,b,.22,w,.12,.12)
  let tri=new T.Shape();tri.moveTo(-w/2,0);tri.lineTo(w/2,0);tri.lineTo(0,3.8);tri.closePath()
  put(p,new T.ShapeGeometry(tri),cream,0,h-.05,.3)
  for(let s of [-1,1]){rod(p,0x432d24,[0,h+3.8,.36],[s*w/2,h,.36],.105);B(p,tile,s*w/4,h+1.86,-2.38,Math.hypot(w/2,3.8)+.3,.15,5.8).rotation.z=-s*Math.atan2(3.8,w/2)}
  B(p,0x432d24,0,h+1.8,.35,.13,3.6,.12);B(p,0x432d24,0,h+1.32,.35,w*.68,.13,.12)
 }
}
for(let s of [-1,1]){
 B(street,brick,s*7.9,1.64,1.62,10,3.28,.62);B(street,0x64514a,s*7.9,3.32,1.62,10,.14,.8)
 for(let i=0;i<43;i++){let x=s*(i*.8+.4);B(street,0xa9a39a,x,-.06,4.63,.795,.12,1.16);B(street,0x817971,x,-.06,5.28,.796,.14,.15)}
 B(street,0xafa79c,s*19,-.08,3,31,.14,2.1)
 B(street,0xaaa19b,s*17,-.07,10.48,34,.14,1.45)
 for(let i=0;i<5;i++){
  let a=s*(3.45+i*6.9)
  town(group(street,a,0,11.54,pi),6.9,6.1+2.95*((i+1)%3),[0xe9dcc9,brick,0xc9b396,0xf6e8ce,0xbd9078][i])
  if(i%2==0){
   let p=group(street,a+1.2,0,11.2)
   rod(p,iron,[0,3.4,0],[0,3.4,-1.02],.039);rod(p,iron,[0,3,0],[0,3.4,-.69],.033)
   cyl(p,glow,0,3.69,-.93,.13,.52,.21,5);cyl(p,iron,0,4.04,-.93,.29,.2,.03,5)
   for(let n=0;n<5;n++)rod(p,iron,[.13*cos(n*2*pi/5),3.43,-.93+.13*sin(n*2*pi/5)],[.21*cos(n*2*pi/5),3.95,-.93+.21*sin(n*2*pi/5)],.018)
  }
 }
 for(let i=0;i<3;i++)town(group(street,s*(16.45+7*i),0,2.18),7,i?6.2:3.38,s<0?0xe0d5bf:0xf2e5ce)
 town(group(street,s*31,0,7,-s*pi/2),10,9.12,s<0?cream:brick,true)
 for(let t=0;t<3;t++){let x=s*(7.4+t*2.35);cyl(street,0x514031,x,3,-.48,.24,6,.12,8)
 for(let a=0;a<37;a++)put(street,new T.IcosahedronGeometry(.47+rand()*1.23),[0x536835,0x74843a,0x395332,0x829748][a%4],x+rand()*4-2,4+rand()*4,rand()*3-1.9)}
}
town(group(street,-18,0,-1.6,pi/2),7,9.1,cream,true)
for(let x of [-12,-10,-8,-6,-5]){cyl(street,iron,x,.42,3.65,.048,.84,.05,8);cyl(street,iron,x,.81,3.65,.068,.07,.07,8)}
for(let x of [-5.5,9.9]){
 B(street,0x342b28,x,1.17,1.96,1.53,2.34,.1)
 for(let t=0;t<13;t++)B(street,oak,x-.72+t*.12,1.07,2.03,.115,2.14,.07)
 for(let i=-6;i<=6;i++)B(street,brick,x+i*.136,2.36-i*i*.006,2.06,.132,.24,.16).rotation.z=-i*.088
 if(x<0)for(let i=-3;i<=3;i++)cyl(street,iron,x+i*.18,1.12,2.13,.023,2.2,.023,6)
}
for(let i=0;i<30;i++)cyl(street,glow,3.5+i*.307,3.07-.14*abs(sin(i*.32)),2.06,.038,.075,.04,6)
for(let u of [4.88,7.44,11.65]){
 let p=group(street,u,0,2.94)
 cyl(p,iron,0,.72,0,.405,.055);cyl(p,iron,0,.36,0,.052,.7);cyl(p,iron,0,.04,0,.26,.06)
 for(let s of [-1,1]){
 cyl(p,iron,s*.69,.42,0,.22,.045,.22,12)
 for(let t of [-1,1]){rod(p,iron,[s*.88,0,.15*t],[s*.88,.87,.15*t],.018);rod(p,iron,[s*.56,0,.15*t],[s*.56,.42,.15*t],.018)}
 B(p,iron,s*.88,.8,0,.035,.16,.37)
 }
 cyl(p,oak,0,.24,-.65,.21,.48,.29,8);cyl(p,0x3e552b,0,1.04,-.65,.33,1.28,.05,9)
}
function cushion(p,m,x,y,z,w,h,d){
 let r=min(w,h,d)*.29,g=new T.BoxGeometry(w,h,d,6,6,6),v=g.attributes.position
 for(let i=0;i<v.count;i++){
 let P=new T.Vector3().fromBufferAttribute(v,i),E=new T.Vector3(w/2-r,h/2-r,d/2-r),K=P.clone().clamp(E.clone().negate(),E)
 let D=P.clone().sub(K).normalize()
 P.copy(K).addScaledVector(D,r+.009*cos(P.x/w*pi)*cos(P.z/d*pi))
 v.setXYZ(i,P.x,P.y,P.z)
 }
 g.computeVertexNormals();return put(p,g,m,x,y,z)
}
let furniture=[]
function table(p,x,z,w,d,h){B(p,oak,x,h,z,w,.09,d);for(let i of [-1,1])for(let t of [-1,1])B(p,iron,x+i*(w/2-.078),h/2,z+t*(d/2-.07),.055,h,.055)}
function books(p,x,y,z){for(let i=0;i<3;i++){B(p,[0x71412f,cream,0x414f42][i],x,y+i*.055,z,.31,.05,.22).rotation.y=i*.17}}
for(let j=0;j<5;j++){
let p=group(S,0,H[j],0);furniture[j]=p
if(j==0){for(let i=0;i<9;i++){let a=group(p,0,0,0,i*.21-.8);for(let y of [.4,1.16]){cyl(a,oak,0,y,1.96,.2,.72);for(let t of [-.23,.23])cyl(a,iron,0,y+t,1.96,.207,.04)}}}
if(j==1){let a=group(p,-1.69,0,.32,pi/2);table(a,0,0,1.5,.57,.84);books(a,.43,.915,0);cyl(a,0x829184,-.42,1.04,0,.12,.32,.067);for(let t=0;t<6;t++)rod(a,0x687340,[-.42,1.15,0],[-.65+rand()*.45,1.55+rand()*.3,rand()*.24],.014)
B(p,0x7d4230,0,.012,.72,1.1,.024,2.52);for(let x of [-.48,.48])B(p,0xc29866,x,.027,.72,.034,.01,2.4)}
if(j==2){
let frame=group(p,-1.634,1.43,1.634,-q)
B(frame,0x50321a,0,0,0,1.27,.49,.055)
B(frame,brass,0,0,-.035,1.24,.46,.02)
B(frame,0x5d5a40,0,0,-.055,1.2,.425,.025)
B(p,0x985139,-.16,.016,.59,2.32,.03,1.85)
for(let x of [-1.23,.91])B(p,cream,x,.034,.59,.023,.01,1.73)
let a=group(p,-1.45,0,.52,pi/2);B(a,oak,0,.18,0,1.84,.22,.78)
for(let x of [-.45,.45]){cushion(a,cream,x,.39,0,.88,.22,.79);cushion(a,cream,x,.66,-.32,.89,.53,.2).rotation.x=-.14;cushion(a,0x637360,x,.65,-.13,.37,.38,.16).rotation.x=-.23}
for(let x of [-.93,.93])cushion(a,cream,x,.44,0,.14,.49,.79)
cyl(p,oak,-.09,.39,.61,.47,.075);cyl(p,iron,-.09,.21,.61,.13,.4);books(p,-.13,.46,.54)
cyl(p,0x415748,.17,.51,.73,.067,.16)}
if(j==3){B(p,oak,-1.04,.23,.53,2.09,.37,1.45);cushion(p,cream,-1.04,.49,.53,2.02,.23,1.4);cushion(p,0x849080,-.65,.64,.53,1.26,.11,1.45);for(let z of [.2,.88])cushion(p,0xffeee0,-1.75,.69,z,.42,.18,.59);B(p,oak,-2.05,.56,.53,.09,1.1,1.45)}
if(j==4){table(p,0,1.16,1.4,.64,.75);books(p,-.35,.83,1.13);cyl(p,oak,0,.43,.48,.26,.1);cyl(p,iron,0,.22,.48,.065,.43)}
}
// Allocate independent UV charts for the static masonry, paving and joinery.
const charts=[],surfaces=[],resolution=2048
S.updateMatrixWorld()
S.traverse(o=>{
 if(!o.isMesh||o.material.transparent||o.parent===door)return
 surfaces.push(o)
 let g=o.geometry
 if(g.type!=="BoxGeometry"||g.attributes.position.count!==24)return
 let v=g.attributes.position,u=new T.BufferAttribute(new Float32Array(v.count*2),2)
 g.setAttribute('uv1',u)
 for(let i=0;i<24;i+=4){
 charts.push({u,i})
 }
})
function applyLayout(buffer){
 let dims=new Uint16Array(buffer)
 if(dims.length!==charts.length*2)throw Error('Lighting layout mismatch')
 charts.forEach((f,i)=>{f.w=dims[i*2];f.h=dims[i*2+1]})
charts.sort((a,b)=>b.h-a.h)
let col=0,row=0,rh=0
for(let f of charts){
 if(col+f.w+4>resolution){row+=rh;col=rh=0}
 f.x=col+2;f.y=row+2;rh=max(rh,f.h+4);col+=f.w+4
 for(let l=0;l<4;l++)f.u.setXY(f.i+l,(f.x+.5+l%2*(f.w-1))/resolution,1-(f.y+.5+(l>>1)*(f.h-1))/resolution)
}

charts.length=0
}
// Small, locally drawn textures for the framed landscape and the lime trees.
function detail(paint){
 const c=document.createElement('canvas');c.width=c.height=1024
 let g=c.getContext('2d');paint(g)
 let map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping
 return new T.MeshLambertMaterial({map,side:T.DoubleSide})
}
const landscape=detail(g=>{
 let sky=g.createLinearGradient(0,0,0,1024)
 ;['#6a7471','#c4ae80','#ffdda3','#826c40','#383727'].forEach((c,i)=>sky.addColorStop(i/4,c))
 g.fillStyle=sky;g.fillRect(0,0,1024,1024)
 for(let i=0;i<5;i++){
 g.fillStyle=['#a0865f','#7d7756','#676746','#404634','#2d3021'][i]
 for(let x=0;x<1024;x++){
 let h=490+i*96+55*sin(x/110+i)+40*cos(x/246+i)+rand()*25
 g.fillRect(x,h,1,1024-h)
 if(i==3&&x>730){g.beginPath();g.ellipse(x,h-50,11,45+rand()*195,0,0,pi*2);g.fill()}
 }}
 for(let i=0;i<27000;i++){g.fillStyle=rand()<.5?'#ffeda515':'#15090119';g.fillRect(rand()*1024,rand()*1024,rand()*15,rand()*6)}
})
const crown=detail(g=>{
 g.fillStyle='#243722';g.fillRect(0,0,1024,1024)
 for(let i=0;i<280;i++){
 let x=rand()*1024,y=rand()*1024,t=rand()*19
 for(let j=0;j<90;j++){g.fillStyle='hsl('+(74+rand()*26)+' 43% '+(14+t+rand()*18)+'%)';g.beginPath();g.ellipse(x+rand()*135-67,y+rand()*140-70,4+rand()*11,3+rand()*5,rand()*pi,0,pi*2);g.fill()}
 }
})
for(let o of surfaces){
 let g=o.geometry
 if(g.type==='IcosahedronGeometry'){
 o.material=crown
 let v=g.attributes.position
 for(let i=0;i<v.count;i++){let p=new T.Vector3().fromBufferAttribute(v,i);p.multiplyScalar(1+.108*sin(p.x*11+p.z*6)*cos(p.y*9));v.setXYZ(i,p.x,p.y,p.z)}
 g.computeVertexNormals()
 }
 if(o.material.color.getHex()===0x5d5a40){
 o.material=landscape
 let v=g.attributes.position
 for(let i=0;i<v.count;i++)g.attributes.uv.setXY(i,.5-v.getX(i)/1.21,.5+v.getY(i)/.43)
 }
}

// The freestanding fit-out is separate from the baked shell so it can be revised independently.
const fit=group(S,0,0,0),bath=group(fit,0,0,0),porcelain=0xf5f2e9,sage=0x51665d,clay=0xc9bb9e,metal=0xa58651
const oldConsole=furniture[1].children[0]
oldConsole.traverse(o=>{let i=surfaces.indexOf(o);if(i>=0)surfaces.splice(i,1)})
oldConsole.removeFromParent()
// Clear the old hall sconces where the new cabinets and shower lining stand.
for(let o of [...lamps[2].parent.children]){
 if(!o.isMesh||Math.abs(o.position.x)<2||o.position.y<1.38||o.position.y>1.92)continue
 let i=surfaces.indexOf(o);if(i>=0)surfaces.splice(i,1)
 o.removeFromParent()
}
lamps[2].position.set(-1.41,2.1,.94);lamps[2].intensity=2.1
lamps[3].position.set(1.23,1.96,.28);lamps[3].intensity=2.2
function tap(p,x,y,z,h,reach){
 rod(p,metal,[x,y,z],[x,y+h,z],.017)
 rod(p,metal,[x,y+h,z],[x,y+h,z+reach],.016)
 rod(p,metal,[x,y+h,z+reach],[x,y+h-.054,z+reach],.017)
 cyl(p,metal,x,y+.015,z,.032,.03)
}
function bowl(p,x,y,z,w,d){
 B(p,porcelain,x,y-.048,z,w,.085,d)
 for(let s of [-1,1]){
 B(p,porcelain,x+s*(w/2-.014),y+.025,z,.028,.065,d)
 B(p,porcelain,x,y+.025,z+s*(d/2-.014),w,.065,.028)
 }
 B(p,0xc0c6c3,x,y-.002,z,w-.054,.012,d-.054)
 cyl(p,slate,x,y+.009,z,.023,.009)
}
// 1.8 m single run. Local positive Z faces into the room.
let galley=group(fit,2.09,0,.32,-pi/2)
for(let s of [-1,1])B(galley,sage,s*.886,.465,-.101,.027,.88,.247)
B(galley,clay,0,.89,-.113,1.8,.055,.23)
B(galley,0x302a25,0,.08,.28,1.73,.16,.47)
B(galley,oak,0,.5,.28,1.78,.74,.55)
B(galley,clay,0,.89,.3,1.8,.055,.61)
B(galley,clay,0,1.135,.018,1.8,.45,.04)
for(let x of [-.6,0,.6]){
 B(galley,x===0?0x394040:sage,x,.49,.566,.586,.77,.033)
 B(galley,metal,x,.802,.601,.28,.018,.034)
}
for(let y of [.377,.61])B(galley,0x243b31,-.6,y,.587,.58,.009,.01)
for(let i=0;i<14;i++)B(galley,iron,-.23+.035*i,.147,.588,.014,.056,.008)
B(galley,0xb5b7aa,.223,.726,.59,.071,.022,.01)
B(galley,0x161b1f,-.57,.93,.307,.33,.023,.49)
for(let z of [.2,.404]){
 put(galley,new T.TorusGeometry(.09,.004,6,40),0xa2a099,-.57,.944,z).rotation.x=pi/2
}
for(let i=0;i<4;i++)cyl(galley,i===0?0xb54a25:0x9ca29e,-.645+i*.05,.945,.521,.009,.003)
B(galley,sage,-.57,1.742,.184,.56,.165,.37)
B(galley,iron,-.57,1.65,.18,.52,.025,.32)
B(galley,glow,-.57,1.632,.29,.444,.012,.021)
B(galley,oak,-.57,2.04,.11,.265,.44,.2)
bowl(galley,.59,.939,.347,.44,.375);tap(galley,.59,.918,.105,.32,.184)
B(galley,oak,.36,1.89,.116,1.01,.045,.23)
for(let x of [.1,.25,.4]){cyl(galley,cream,x,1.973,.13,.048,.12);put(galley,new T.TorusGeometry(.027,.008,6,12),cream,x+.053,1.978,.13)}
// Clipped corner follows the octagon. Thin internal linings keep fittings off the masonry.
const outline=[[-2.31,.1],[-.56,.1],[-.56,2],[-1.28,2],[-2.31,.97]]
function panel(a,b,h,y,m,depth=.07){
 let dx=b[0]-a[0],dz=b[1]-a[1]
 B(bath,m,(a[0]+b[0])/2,y,(a[1]+b[1])/2,Math.hypot(dx,dz)+.035,h,depth).rotation.y=-Math.atan2(dz,dx)
}
for(let i of [0,2,3,4])panel(outline[i],outline[(i+1)%5],2.35,1.175,clay)
for(let h of [.035,2.35]){
 let shape=new T.Shape(outline.map(([x,z])=>new T.Vector2(x,z)))
 let surface=put(bath,new T.ShapeGeometry(shape),h<1?0x908679:cream,0,h,0)
 surface.rotation.x=pi/2
}
for(let [z,d] of [[.33,.46],[1.68,.64]]){
 B(bath,sage,-.56,1.175,z,.08,2.35,d)
 for(let s=0;s<d-.02;s+=.046)B(bath,oak,-.507,1.16,z-d/2+.025+s,.024,2.3,.032)
}
B(bath,sage,-.56,2.231,.976,.08,.238,.91)
B(bath,metal,-.48,2.14,1.048,.035,.038,1.92)
let slider=group(S,-.461,0,.96),opened=true
B(slider,oak,0,1.075,0,.045,2.1,.84)
for(let s of [-1,1])B(slider,metal,s*.036,1,-.35,.034,.235,.026)
slider.position.z=1.79
// Shower, linear drain, controls and clear splash screen
for(let i=0;i<8;i++){let y=.21+i*.267;B(bath,0x9b8c76,-1.43,y,.137,1.66,.009,.006);B(bath,0x9b8c76,-1.767,y,1.459,1.42,.009,.012).rotation.y=-q}
B(bath,0xada99c,-1.815,.047,.59,.88,.022,.88)
B(bath,slate,-2.16,.061,.59,.05,.007,.64)
for(let z=.2;z<1.01;z+=.1)B(bath,0x657a70,-2.262,1.165,z,.036,2.26,.096)
rod(bath,metal,[-2.204,.94,.62],[-2.204,2.1,.62],.016)
rod(bath,metal,[-2.204,2.1,.62],[-1.86,2.1,.62],.015)
cyl(bath,metal,-1.86,2.07,.62,.116,.044)
rod(bath,metal,[-2.174,1.05,.47],[-2.174,1.05,.77],.036)
rod(bath,metal,[-1.37,.06,.65],[-1.37,2,.65],.012)
rod(bath,metal,[-1.37,2,.15],[-1.37,2,.65],.011)
B(bath,new T.MeshStandardMaterial({color:0xb5d8d1,transparent:true,opacity:.18,depthWrite:false}),-1.37,1.03,.4,.012,1.94,.5)
// Basin, illuminated mirror, towel loop
B(bath,sage,-.985,.63,.286,.53,.355,.28)
bowl(bath,-.985,.839,.335,.54,.30);tap(bath,-1.09,.815,.156,.25,.152)
B(bath,metal,-.985,1.507,.152,.532,.773,.035)
B(bath,0x9eafb0,-.985,1.507,.177,.494,.735,.019)
B(bath,glow,-.985,1.94,.191,.48,.034,.059)
cyl(bath,glow,-1.415,2.317,.933,.16,.027)
// WC faces the basin
B(bath,sage,-.96,.575,1.881,.657,1.11,.16)
B(bath,clay,-.96,1.14,1.88,.69,.038,.2)
B(bath,metal,-.96,.87,1.79,.214,.13,.02)
for(let x of [-1,-.921])cyl(bath,cream,x,.87,1.77,.029,.022).rotation.x=pi/2
cyl(bath,porcelain,-.96,.295,1.562,.14,.25,.199).scale.z=1.37
cyl(bath,0x666762,-.96,.428,1.562,.16,.015).scale.z=1.35
put(bath,new T.TorusGeometry(.165,.033,8,36),porcelain,-.96,.45,1.562).rotation.x=pi/2
bath.children.at(-1).scale.y=1.37
B(bath,porcelain,-.96,.414,1.746,.35,.069,.118)
let rail=group(bath,-1.66,0,1.537,-q)
rod(rail,metal,[-.21,1.38,0],[.21,1.38,0],.014);B(rail,cream,0,1.15,0,.32,.47,.045)
// Guest spaces sit inside the existing structural shell.
const tasting=group(fit,0,H[0],0),loft=group(fit,0,H[4],0)
for(const barrel of [...furniture[0].children].slice(1,8)){
 barrel.traverse(o=>{const i=surfaces.indexOf(o);if(i>=0)surfaces.splice(i,1)})
 barrel.removeFromParent()
}
const claret=0x67232c,bottleGreen=0x193229,linen=0xeedec3
function vintage(p,x,z,foil){
 const a=group(p,x,.79,z)
 cyl(a,bottleGreen,0,.097,0,.043,.194,.043,18)
 cyl(a,bottleGreen,0,.215,0,.043,.045,.016,18)
 cyl(a,bottleGreen,0,.26,0,.016,.06,.016,14)
 cyl(a,foil,0,.294,0,.018,.054,.018,14)
 cyl(a,linen,0,.108,0,.044,.094,.044,18)
 cyl(a,foil,0,.083,0,.0445,.009,.0445,18)
 cyl(a,metal,0,.129,0,.0445,.009,.0445,18)
}
for(let s of [-1,1]){
 B(tasting,oak,.88*s,1.04,2.1,.08,2.08,.38)
 B(tasting,metal,.88*s,1.06,1.9,.012,1.94,.014)
}
B(tasting,0x38241e,0,1.04,2.294,1.77,2.05,.04)
for(let i=0;i<6;i++)B(tasting,oak,0,.14+i*.375,1.992,1.75,.058,.24)
for(let i=0;i<5;i++){
 let h=.24+i*.375
 B(tasting,glow,0,h+.215,2.024,1.55,.012,.02)
 for(let n=-5;n<=5;n++){
 if((i*3+n)%7===0)continue
 let x=n*.15
 rod(tasting,bottleGreen,[x,h,2.24],[x,h,2.023],.054)
 rod(tasting,i%2?claret:metal,[x,h,2.03],[x,h,1.871],.023)
 }
}
B(tasting,0x733a30,0,.018,.69,2.5,.034,1.49)
for(let z of [.02,1.36])B(tasting,0xc59865,0,.039,z,2.34,.008,.019)
cyl(tasting,oak,0,.754,.67,.475,.07,.475,48)
cyl(tasting,iron,0,.39,.67,.091,.68)
cyl(tasting,iron,0,.065,.67,.296,.055)
cyl(tasting,metal,0,.711,.67,.461,.014)
vintage(tasting,-.093,.864,claret);vintage(tasting,.075,.831,brass)
for(let s of [-1,1]){
 let a=group(tasting,s*.804,0,.676,-s*pi/2)
 for(let dx of [-.176,.176])for(let dz of [-.165,.165])B(a,oak,dx,.245,dz,.041,.43,.041)
 cushion(a,sage,0,.49,0,.464,.118,.433)
 B(a,oak,0,.68,-.215,.41,.5,.062)
 cushion(a,sage,0,.822,-.178,.446,.304,.091)
 let x=s*.252
 cyl(tasting,0xb6b8ad,x,.795,.591,.039,.008)
 cyl(tasting,0xd1d2c7,x,.851,.591,.005,.112)
 cyl(tasting,0xaabdc0,x,.934,.591,.021,.065,.057)
 cyl(tasting,0xd6e0d9,x,.995,.591,.057,.06,.042)
 cyl(tasting,0x7d8c88,x,1.026,.591,.039,.004)
}
B(tasting,linen,0,.798,.434,.208,.012,.142)
for(let i=0;i<4;i++)B(tasting,i?0x63554a:claret,0,.805,.478-i*.024,i?.111:.163,.002,i?.004:.01)
rod(tasting,iron,[0,2.41,.7],[0,1.97,.7],.009)
cyl(tasting,metal,0,1.935,.7,.208,.14,.04)
cyl(tasting,glow,0,1.863,.7,.166,.012)
let pendant=new T.PointLight(0xffcf90,2.45,3.3)
pendant.position.set(0,1.776,.7);tasting.add(pendant)
// Full-length single bed and a separate writing desk.
let bed=group(loft,-1.29,0,.565)
B(bed,oak,0,.236,0,.958,.33,2.065)
for(let z of [-.49,.49]){
 B(bed,0x724729,.484,.247,z,.025,.253,.933)
 B(bed,metal,.507,.28,z,.025,.026,.153)
}
B(bed,oak,0,.586,1.019,.972,1.052,.083)
cushion(bed,0x7e8a77,0,.772,.956,.881,.568,.091)
cushion(bed,porcelain,0,.487,0,.9,.204,2)
cushion(bed,linen,0,.62,-.166,.93,.134,1.498)
cushion(bed,0xf6ebd9,0,.738,.714,.697,.217,.409).rotation.x=-.19
cushion(bed,sage,0,.718,-.235,.957,.061,.419)
for(let z of [-.395,-.075]) B(bed,0xc5b58c,0,.75,z,.853,.005,.014)
B(loft,0x86412d,-.405,.012,.147,.604,.019,1.39)
for(let x of [-.655,-.155])B(loft,linen,x,.025,.147,.015,.006,1.34)
cyl(loft,metal,1.061,.829,1.19,.105,.038)
rod(loft,metal,[1.061,.84,1.19],[1.061,1.24,1.19],.015)
cyl(loft,glow,1.061,1.224,1.19,.138,.202,.091,24)
for(let i=0;i<8;i++){
 let b=group(loft,0,0,0,i*q)
 B(b,oak,0,.355,2.413,2.03,.709,.072)
 B(b,0x573720,0,.733,2.406,2.03,.061,.12)
}
// Leave the eastern landing open. Protect the two long sides and low end of the opening.
for(let z of [-1.62,-.69]){
 B(loft,oak,0,1.04,z,2.38,.074,.067)
 for(let i=0;i<20;i++)B(loft,iron,-1.16+i*2.32/19,.512,z,.019,1.024,.019)
}
B(loft,oak,-1.16,1.04,-1.155,.067,.074,.935)
for(let i=0;i<7;i++)B(loft,iron,-1.16,.52,-1.5+i*.114,.021,1.04,.021)
furniture[4].position.x=.63

fit.updateMatrixWorld(true)
fit.traverse(o=>{if(o.isMesh&&!o.material.transparent)surfaces.push(o)})
const privacy=document.getElementById('privacy')
function setPrivacy(v){
 if(!v&&abs(x+.46)<.18&&z>.39&&z<2.24){privacy.textContent='Step clear of door';return}
 opened=v;privacy.textContent=opened?'Close bathroom':'Open bathroom'
}
privacy.onclick=()=>setPrivacy(!opened)
function blocked(X,Z){
 if(X>1.33&&Z>-.72&&Z<1.35)return true
 if(X<-.39&&Z>-.047&&Z<.243)return true
 if(X<-.39&&Z>1.85)return true
 if(X>-.71&&X<-.31&&Z>.1&&(Z<.68||Z>1.24||slider.position.z<1.73))return true
 if(X<-.7&&Z>.24){
 if(X< -2.13||Z-X>3.105)return true
 if(X> -1.37&&(Z<.605||Z>1.19))return true
 if(abs(X+1.37)<.11&&Z<.76)return true
 }
 return false
}

// Only illuminate the current chamber
let all=[];S.traverse(a=>{if(a.isPointLight)all.push(a)})
let names=['Wine cellar','Entrance hall','Sitting room','Main bedroom','Attic bedroom','Podmurna'],keys={},x,z,y,yaw,pitch,j,auto=false,stairs=false,last=-1,drag,angle=0
names.forEach((v,i)=>levels.add(new Option(v,i)))
levels.add(new Option('Street · Café',6))
levels.add(new Option('Street · Garden wall',7))
function jump(i){setPrivacy(true);slider.position.z=1.79;auto=stairs=false;j=i;[x,z,yaw,pitch]=i==5?[-2,12.5,-.23,.38]:i==0?[.47,-.52,2.82,-.397]:i==4?[1.56,-.52,2.265,-.336]:i==1?[0,1.94,0,-.12]:i==2?[1.46,-.59,2.37,-.19]:[.53,-.42,2.77,-.32];y=i==5?0:H[i];C.fov=i===0||i===4?82:69;C.updateProjectionMatrix();last=-1;update()}
levels.add(new Option('Kitchenette',8))
levels.add(new Option('Shower room',9))
levels.add(new Option('WC & basin',10))
levels.onchange=()=>{
 const view=+levels.value
 if(view>=8){
 jump(1);levels.value=view
 ;[x,z,yaw,pitch]=view===8?[-.194,.47,-1.49,-.29]:view===9?[-.115,.976,1.77,-.27]:[-1.895,.746,-1.83,-.43]
 if(view===10){setPrivacy(false);slider.position.z=.96}
 C.fov=83;C.updateProjectionMatrix()
}
else if(view<6)jump(view)
 else{
 jump(5)
 let dir=view===6?1:-1
 x=(dir*4.4+6.6)*Math.SQRT1_2;z=(6.6-dir*4.4)*Math.SQRT1_2
 yaw=dir>0?-.38:1.98;pitch=.12;levels.value=view
 }
 levels.blur()
}
function update(){
privacy.hidden=j!==1||stairs
if(j!=last){last=j;levels.value=j;room.textContent=names[j];go.textContent=auto?'Stop walk':j==5?'Walk inside →':'Back to street';all.forEach(a=>a.visible=a.parent.parent===S?abs(a.parent.position.y-y)<1:a.parent.parent.position.y===y)
let f=j==5?1:j
let poly=r=>Array.from({length:8},(_,i)=>[r*sin(i*q+q/2)/cos(q/2),r*cos(i*q+q/2)/cos(q/2)].join()).join(' ')
let shapes=[[[-.92,1.89,1.84,.42],[-1.035,.445,.464,.45],[.571,.445,.464,.45]],[[1.49,-.58,.6,1.8]],[[-1.84,-.43,.79,1.9],[-.56,.14,.94,.94]],[[-2.08,-.2,2.09,1.45]],[[-.07,.84,1.4,.64],[-1.77,-.47,.96,2.07]]][f].map(v=>'<rect x="'+v[0]+'" y="'+v[1]+'" width="'+v[2]+'" height="'+v[3]+'" fill="#d2c4ac" stroke="#958571" stroke-width=".025" rx=".08"/>').join('')
if(f===0)shapes+='<circle cx="0" cy=".67" r=".475" fill="#94613f"/><text x="0" y="2.16" text-anchor="middle" font-size=".18">Wine rack</text>'
if(f===4)shapes+='<rect x="-1.64" y="1.11" width=".7" height=".36" rx=".06" fill="white"/><text x=".63" y="1.22" font-size=".21" text-anchor="middle">Desk</text><text x="-1.29" y=".53" font-size=".19" text-anchor="middle">Single</text>'
if(f===1)shapes+='<g stroke="#34564c" stroke-width=".038" fill="#dbe4db"><path d="M-.56 .56V.1H-2.31V.97L-1.28 2H-.56V1.36" /><rect x="-2.25" y=".16" width=".86" height=".86" fill="#9ec9cb"/><rect x="-1.25" y=".17" width=".54" height=".3" fill="white"/><ellipse cx="-.96" cy="1.59" rx=".2" ry=".29" fill="white"/><circle cx="1.8" cy="-.38" r=".093"/><circle cx="1.8" cy="-.18" r=".093"/><rect x="1.55" y=".71" width=".36" height=".42" fill="#9ec9cb"/></g><g font-size=".18" fill="#193832" text-anchor="middle"><text x="-1.82" y=".64">Shower</text><text x="-.96" y="1.65">WC</text><text x="-.98" y=".38">Basin</text><text x="1.8" y=".37">Fridge</text><text x="1.8" y=".97">Sink</text></g>'
drawing.innerHTML='<svg viewBox="-5 -5 10 11"><polygon fill="#94513d" points="'+poly(O)+'"/><polygon fill="#fffdf3" points="'+poly(I)+'"/>'+ (f==1?'<rect x="-.565" y="2.38" width="1.13" height="1.81" fill="#fffdf3"/><text y="4.65" text-anchor="middle" font-size=".33">Street door</text>':'')+windows[f].map(a=>'<rect transform="rotate('+(-45*a)+')" x="-.42" y="2.38" width=".84" height="1.82" fill="#b5d5da"/>').join('')+shapes+Array.from({length:15},(_,i)=>'<rect x="'+(-1.16+i*.155)+'" y="-1.6" width=".15" height=".9" fill="#b68e64" stroke="white" stroke-width=".017"/>').join('')+'<path d="M-1 -1.15H1l-.25 -.16m.25 .16l-.25 .16" stroke="#382617" fill="none" stroke-width=".045"/><path id=dot fill="#036e78" d="M0 -.32L.19 .19 0 .11 -.19 .19Z"/><path d="M-1 5.2h2" stroke="black" stroke-width=".08"/><text y="5.65" font-size=".31" text-anchor="middle">2 m</text></svg>'
notes.textContent=['Private tasting for two. Proposed welcome selection — one Polish red and one Polish white, with a tasting card and two glasses. The rack holds reserve bottles.','Proposed fit-out · Left on entry, an enclosed shower room with WC and hand basin. Opposite, a 1.8 m kitchen with a two-zone induction hob, prep space over a compact fridge and a sink. Plumbing and extraction routes need a site survey.','Three street-facing windows.','Wider upper openings.','Proposed single guest bedroom with a 90 × 200 cm bed, under-bed storage and a desk. Roof clearance, ventilation and escape route require assessment before sleeping use.','Follow the dark door into the hall.'][j]+' Stairs rise from left to right.'}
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
let pressure=0,previousFrame=0,restTimer,clock=new T.Clock()
function move(X,Z){
let r=max(abs(X),abs(Z),(abs(X)+abs(Z))/Math.SQRT2)
if(j==5||j==1){
let passage=abs(X)<.415&&Z>2
if(!passage&&r>I-.14&&r<O+.14)return
if(r>O&&((X+Z)*.707<2.34||(X+Z)*.707>10.9||abs(X-Z)>39 || ((X+Z)*.707<3.52 && [4.88,7.44,11.65].some(u=>abs((X-Z)*.707-u)<1.07))))return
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
if(!stairs&&((j==1&&blocked(X,Z))||(j==2&&((X<-.9&&abs(Z-.52)<1.14)||Math.hypot(X+.09,Z-.61)<.58))||(j==3&&X<.14&&Z>-.32&&Z<1.38)||(j==4&&((abs(X-.63)<.79&&Z>.72&&Z<1.61)||Math.hypot(X-.63,Z-.48)<.362||(X> -1.9&&X<-.68&&Z>-.58&&Z<1.73)))||(j==0&&((Z>1.05&&Math.hypot(X,Z)>1.59)||Math.hypot(X,Z-.67)<.62||(abs(abs(X)-.804)<.36&&abs(Z-.676)<.35)))))return
}
x=X;z=Z
}
function tick(){
let dt=min(clock.getDelta(),R.isWebGLRenderer ? .085 : .14),v=dt*1.72,F=(keys.w||keys.arrowup||0)-(keys.s||keys.arrowdown||0),A=(keys.d||0)-(keys.a||0)
yaw+=dt*1.7*((keys.arrowleft||0)-(keys.arrowright||0))
if(F||A){if(auto){auto=false;last=-1}move(x+v*(A*cos(yaw)-F*sin(yaw)),z);move(x,z-v*(F*cos(yaw)+A*sin(yaw)))}
if(auto){let X=0,Z=z>5.38?5.36:.52,L=Math.hypot(X-x,Z-z);if(L<v&&Z==.52){auto=false;last=-1}else{move(x+(X-x)*min(1,v/L),z+(Z-z)*min(1,v/L));yaw+=(Math.atan2(x,max(.01,z-4.9))-yaw)*dt*4;pitch+=(-.1-pitch)*dt*1.4}}
angle+=((abs(x)<1.7&&abs(z-O)<2.05?1.57:0)-angle)*min(1,dt*6);door.rotation.y=angle
slider.position.z+=((opened?1.79:.96)-slider.position.z)*min(1,dt*11)
C.position.set(x,y+1.59,z);C.rotation.set(pitch,yaw,0,'YXZ');let stamp=[x,y,z,pitch,yaw,C.fov,night,angle.toFixed(3),slider.position.z.toFixed(3),innerWidth,innerHeight,revision].join()
if(stamp!==previous){
 previous=stamp;update()
 if(R.isWebGLRenderer){
 // Reduce pixel load on slow devices during sustained motion.
 if(dt>.032&&dt<.085)pressure++
 else pressure=max(0,pressure-1)
 if(pressure>=14&&R.getPixelRatio()>.93){R.setPixelRatio(max(.93,R.getPixelRatio()*.84));pressure=0}
 }
 if(!R.isWebGLRenderer){
  clearTimeout(restTimer)
  if(previousFrame&&performance.now()-previousFrame<500)R.setMotion(true)
  previousFrame=performance.now()
  restTimer=setTimeout(()=>{if(R.setMotion(false))R.render(S,C)},235)
 }
 R.render(S,C)
}
requestAnimationFrame(tick)}
// Each map uses the same charts. Day and dusk share a single texture slot.
const bakedMaterials=[],lightMaps=[],images=['red_brick_03','wood_floor_worn','cobblestone_floor_08','roof_tiles_14','sun','dusk']
let revision=0,previous='',softwareLight
function changeMap(){
 const map=lightMaps[+night]
 if(!map)return
 for(let m of bakedMaterials)m.lightMap=map
 if(!R.isWebGLRenderer)softwareLight=map.image.getContext('2d').getImageData(0,0,2048,2048).data
 revision++
}
// Batch by material and location so entire groups can be culled together.
function batch(){
 let groups=new Map()
 for(let o of surfaces){
  if(o.material.isMeshBasicMaterial)continue
  let g=o.geometry,lit=g.attributes.position.count==24&&!!g.attributes.uv1,pos=o.getWorldPosition(new T.Vector3())
  let zone=Math.hypot(pos.x,pos.z)<4.5?'floor'+Math.floor(pos.y/3):'block'+Math.floor((pos.x-pos.z)/12)
  let key=zone+'_'+lit+'_'+(o.material.map?.uuid||'flat')
  if(!groups.has(key))groups.set(key,{lit,map:o.material.map,items:[]})
  groups.get(key).items.push(o)
 }
 for(let {items,lit,map} of groups.values()){
  let attrs={position:[],normal:[],color:[],uv:[],uv1:[]},idx=[]
  for(let o of items){
   let g=o.geometry.clone().applyMatrix4(o.matrixWorld),start=attrs.position.length/3
   for(let id of ['position','normal','uv','uv1'])if(g.attributes[id]&&(lit||id!="uv1"))attrs[id].push(...g.attributes[id].array)
   for(let i=0;i<g.attributes.position.count;i++)attrs.color.push(...o.material.color.toArray())
   if(g.index)for(let v of g.index.array)idx.push(v+start)
   else for(let i=0;i<g.attributes.position.count;i++)idx.push(start+i)
   o.removeFromParent()
  }
  let g=new T.BufferGeometry()
  for(let [key,value] of Object.entries(attrs))if(value.length)g.setAttribute(key,new T.Float32BufferAttribute(value,key.startsWith('uv')?2:3))
  g.setIndex(idx)
  let opt={map,vertexColors:true,side:T.DoubleSide}
  let m=lit?new T.MeshBasicMaterial({...opt,lightMap:lightMaps[+night],lightMapIntensity:pi*3.4}):new T.MeshLambertMaterial(opt)
  if(lit)bakedMaterials.push(m)
  put(S,g,m,0,0,0)
 }
 S.updateMatrixWorld()
}
async function start(){
 try{
 let layout=fetchLayout();let textures=await Promise.all(images.map(async(name,i)=>{
  let img=await fetchImage(name+'.webp')
  let el=document.createElement('canvas');el.width=el.height=i<4?1024:2048
  el.getContext('2d').drawImage(img,0,0,el.width,el.height)
  let t=new T.CanvasTexture(el);t.colorSpace=T.SRGBColorSpace
  if(i<4){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(1/[1.68,2.1,1.36,1.62][i]);t.anisotropy=4}
  else {t.channel=1;t.generateMipmaps=false;t.minFilter=T.LinearFilter}
  return t
 }))
 applyLayout(await layout)
 ;[brick,oak,stone,tile].forEach((m,i)=>{m.map.dispose();m.map=textures[i];m.bumpMap=null;m.needsUpdate=true})
 lightMaps.push(...textures.slice(4))
 if(R.isWebGLRenderer){
 batch()
 // Static batches retain world-space vertices. Update only the door and camera.
 for(let o of surfaces)if(o.parent&&o.material.isMeshBasicMaterial)o.matrixAutoUpdate=false
}
 changeMap()
 }catch(err){console.warn('Using local procedural materials',err)}
 document.getElementById('loading')?.remove()
 tick()
}
async function fetchLayout(){return (await fetch("charts.bin")).arrayBuffer()}
async function fetchImage(path){let img=new Image();img.src=path;await img.decode();return img}
start()

function renderer(){
let el=document.createElement('canvas')
if(el.getContext('webgl2',{antialias:true})||el.getContext('webgl',{antialias:true}))return new T.WebGLRenderer({canvas:el,antialias:true})
let ctx=el.getContext('2d'),W,H,img,Z,prev='',meshes=[],cache=new Map()
function render(s,c){
let key=[revision,slider.position.z.toFixed(3),...c.position.toArray(),...c.rotation.toArray(),c.fov,night,door.rotation.y.toFixed(3)].join()
if(key==prev)return;prev=key
c.updateMatrixWorld();s.updateMatrixWorld()
let pixels=img.data,F=H*.5/Math.tan(c.fov*pi/360),bg=s.background.getHex()
Z.fill(0);new Uint32Array(pixels.buffer).fill(0xff000000|(bg>>16)|(bg&65280)|((bg&255)<<16))
if(!meshes.length)s.traverse(o=>{if(o.isMesh&&!o.material.transparent){meshes.push(o);o.geometry.computeBoundingSphere()
o.userData.bounds=o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld)}})
let fr=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse))
let lights=all.filter(l=>l.visible).map(l=>l.getWorldPosition(new T.Vector3()))
for(let o of meshes){
if(!fr.intersectsObject(o))continue
let {center, radius}=o.userData.bounds
let rad=Math.hypot(center.x,center.z)
if(j===5 && rad+radius<2.35)continue
if(j!==5&&!stairs&&rad<4.2&&(center.y+radius<H[j]-.25||center.y-radius>H[j+1]+.3))continue
if(j!==5&&rad>6){
 if((j===0||j===4)&&!stairs)continue
 if(center.y-radius>H[j+1]+3||center.y+radius<H[j]-3)continue
 if(radius<.42||o.geometry.type==='IcosahedronGeometry'||moving&&radius<2)continue
}
if(moving&&rad>6&&radius<.5&&center.distanceToSquared(c.position)>49)continue
if(moving&&rad>6&&radius<1.6&&center.distanceToSquared(c.position)>240)continue
if(j===5&&rad<3.6&&radius<1.1&&center.distanceToSquared(c.position)>28)continue
if(rad>9&&radius<.14&&center.distanceToSquared(c.position)>150)continue
let g=o.geometry,idx=g.index?.array,{position:v,uv:u,normal:n}=g.attributes,m=o.material,t=m.map,data,col=m.color.getHex()
if(t){if(!cache.has(t))cache.set(t,t.image.getContext('2d').getImageData(0,0,1024,1024).data);data=cache.get(t)}
let uv2=v.count==24&&g.attributes.uv1,lit=uv2&&softwareLight;let A=new T.Matrix4().multiplyMatrices(c.matrixWorldInverse,o.matrixWorld),pts=[]
for(let i=0;i<v.count;i++){let p=new T.Vector3().fromBufferAttribute(v,i).applyMatrix4(A);pts.push([p.x,p.y,-p.z,u.getX(i)*(t?t.repeat.x:1)*1024,u.getY(i)*(t?t.repeat.y:1)*1024,lit?uv2.getX(i)*2048:0,lit?(1-uv2.getY(i))*2048:0])}
for(let i=0;i<(idx?idx.length:v.count);i+=3){
let a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,d=idx?idx[i+2]:i+2,P=[pts[a],pts[b],pts[d]]
if(P.every(p=>p[2]<.04)||P.every(p=>p[0]*F>W*.5*p[2])||P.every(p=>p[0]*F< -W*.5*p[2])||P.every(p=>p[1]*F>H*.5*p[2])||P.every(p=>p[1]*F< -H*.5*p[2]))continue
if(P.some(p=>p[2]<.04)){let Q=[];for(let l=0;l<3;l++){let p=P[l],r=P[(l+1)%3];if(p[2]>=.04)Q.push(p);if((p[2]>=.04)!=(r[2]>=.04))Q.push(p.map((e,k)=>e+(r[k]-e)*(.04-p[2])/(r[2]-p[2])))}P=Q}
let l=1,warm=0;if(!lit){let N=new T.Vector3().fromBufferAttribute(n,a).transformDirection(o.matrixWorld),pos=new T.Vector3().fromBufferAttribute(v,a).add(new T.Vector3().fromBufferAttribute(v,b)).add(new T.Vector3().fromBufferAttribute(v,d)).multiplyScalar(1/3).applyMatrix4(o.matrixWorld)
l=(night?.25:.66)+max(0,N.x*.27+N.y*.43+N.z*.21)*(night?.12:1),warm=0
for(let L of lights)warm+=.21/(.65+L.distanceToSquared(pos))
if(m.isMeshBasicMaterial)l=1;else if(g.type==='BoxGeometry'&&v.count>24){l*=.87;warm*=.6}}

let Q=P.map(p=>[W/2+F*p[0]/p[2],H/2-F*p[1]/p[2],1/p[2],p[3]/p[2],p[4]/p[2],p[5]/p[2],p[6]/p[2]])
for(let r=2;r<Q.length;r++){
let [x0,y0,z0,u0,v0,s0,t0]=Q[0],[x1,y1,z1,u1,v1,s1,t1]=Q[r-1],[x2,y2,z2,u2,v2,s2,t2]=Q[r],dx=x1-x0,dy=y1-y0,sx=x2-x0,sy=y2-y0,D=dx*sy-dy*sx
if(abs(D)<.001||D>0&&g.type!=="ConeGeometry"&&g.type!=="ShapeGeometry")continue
let left=max(0,Math.ceil(min(x0,x1,x2))),right=min(W-1,max(x0,x1,x2)),end=min(H-1,max(y0,y1,y2))
for(let Y=max(0,Math.ceil(min(y0,y1,y2)));Y<=end;Y++){
let B=((left-x0)*sy-(Y-y0)*sx)/D,E=((Y-y0)*dx-(left-x0)*dy)/D
for(let X=left;X<=right;X++,B+=sy/D,E-=dy/D){
let A=1-B-E;if(A<-.00001||B<-.00001||E<-.00001)continue
let ix=Y*W+X,h=A*z0+B*z1+E*z2;if(h<=Z[ix])continue;Z[ix]=h
let offset=data?4*((Math.floor((A*u0+B*u1+E*u2)/h)&1023)+1024*(Math.floor(-(A*v0+B*v1+E*v2)/h)&1023)):0
if(lit){
let uv=4*(Math.floor((A*s0+B*s1+E*s2)/h)+2048*Math.floor((A*t0+B*t1+E*t2)/h))
pixels[ix*4]=(data?data[offset]:col>>16)*lit[uv]/142
pixels[ix*4+1]=(data?data[offset+1]:col>>8&255)*lit[uv+1]/142
pixels[ix*4+2]=(data?data[offset+2]:col&255)*lit[uv+2]/142
continue}
pixels[ix*4]=(data?data[offset]:col>>16)*(l+warm)
pixels[ix*4+1]=(data?data[offset+1]:col>>8&255)*(l+warm*.73)
pixels[ix*4+2]=(data?data[offset+2]:col&255)*(l+warm*.44)
}}}
}}
ctx.putImageData(img,0,0)}
let moving=false;return {domElement:el,setPixelRatio(){},setMotion(v){if(moving===v)return false;moving=v;this.setSize(innerWidth,innerHeight);return true},setSize(w,h){prev='';W=el.width=min(w,moving?390:880);H=el.height=Math.round(h*W/w);el.style.width='100vw';el.style.height='100vh';img=ctx.createImageData(W,H);Z=new Float32Array(W*H)},render}}
