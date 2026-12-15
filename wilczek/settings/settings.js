import {translate} from './translate.js'
const main=document.querySelector('main'),langs=['pl','en','es','zh','ja']
let en=localStorage.wilczekLang==='en',data,dirty=false,tab=0,current,uploading=false
const t=(pl,eng)=>en?eng:pl
function el(p,tag,text='',cls=''){const a=document.createElement(tag);a.textContent=text;a.className=cls;p.append(a);return a}
function button(p,text,fn,cls){const a=el(p,'button',text,cls);a.type='button';a.onclick=fn;return a}
const say=text=>document.querySelector('output').textContent=text
function change(){dirty=true;say(t('Niezapisane zmiany','Unsaved changes'))}
window.onbeforeunload=e=>{if(dirty||uploading){e.preventDefault();e.returnValue=true}}
window.onunhandledrejection=e=>say(e.reason.message)
async function api(action,body){
 const res=await fetch('../api.php?action='+action,{cache:'no-store',headers:{'X-Wilczek':'settings'},...(body===undefined?{}:{method:'POST',body:body instanceof Blob?body:JSON.stringify(body)})})
 const value=await res.json()
 if(!res.ok)throw Error(res.status===401?t('Zaloguj się ponownie','Please sign in again'):value)
 return value
}
function input(p,label,o,k,type='text',callback){
 const a=el(el(p,'label',label),'input');a.type=type
 if(type==='checkbox')a.checked=o[k];else a.value=o[k]??''
 if(type==='number')a.step='any'
 a.oninput=()=>{o[k]=type==='checkbox'?a.checked:type==='number'?(a.value===''?null:+a.value):a.value;change();callback?.()}
 return a
}
function field(p,label,values,review={}){
 const box=el(p,'div',label,'field'),bar=el(box,'div','','tabs'),a=el(box,'textarea')
 a.setAttribute('aria-label',label)
 let l='pl'
 function refresh(){
 bar.replaceChildren()
 for(const k of langs)button(bar,k.toUpperCase()+(review[k]?' ★':values[k]?.trim()?'':' !'),()=>{l=k;load()},k===l?'on':values[k]?.trim()?'':'missing')
 }
 function load(){refresh();a.value=values[l]||'';a.placeholder=values.pl||''}
 a.oninput=()=>{delete review[l];values[l]=a.value;refresh();change()}
 load()
}
function editor(p){
 const list=el(p,'div','','library')
 button(list,t('+ Nowa praca','+ New work'),()=>{
 const w={id:crypto.randomUUID(),title:{pl:''},description:{pl:''},materials:{pl:''},images:[],year:null,width:null,height:null,depth:null,interactive:true,model:'',scale:1,speed:1,rotation:0,x:0,y:0,published:false}
 data.works.push(w);current=w.id;change();render()
 },'primary')
 for(const w of data.works)button(list,(w.published?'● ':'○ ')+(w.title[en?'en':'pl']||w.title.pl||'…'),()=>{current=w.id;render()},w.id===current?'on':'')
 const o=data.works.find(w=>w.id===current)
 if(!o)return
 const box=el(p,'div','','edit')
 const row=el(box,'div','','controls')
 input(row,t('Opublikowana','Published'),o,'published','checkbox')
 const featured={yes:data.featured.includes(o.id)}
 input(row,t('Na stole','On tabletop'),featured,'yes','checkbox',()=>{data.featured=data.featured.filter(id=>id!==o.id);if(featured.yes)data.featured.push(o.id)})
 el(box,'small',t('Zapis uzupełnia brakujące tłumaczenia z polskiego. ★ Do sprawdzenia.','Saving fills missing translations from Polish. ★ Needs review.'))
 if(Object.values(o.review||{}).some(v=>Object.values(v).some(Boolean)))button(box,t('Zatwierdź tłumaczenia tej pracy','Approve translations for this work'),()=>{o.review={};change();render()})
 field(box,t('Tytuł','Title'),o.title,o.review?.title);field(box,t('Opis','Description'),o.description,o.review?.description)
 el(box,'h3',t('Wymiary w cm','Dimensions in cm'))
 const sizes=el(box,'div','','controls')
 for(const [k,pl,eng] of [['width','Szerokość','Width'],['height','Wysokość','Height'],['depth','Głębokość','Depth']])input(sizes,t(pl,eng),o,k,'number').min=0
 el(box,'small',t('Puste pola nie pokazują liczb.','Leave unknown measurements blank.'))
 input(box,t('Rok','Year'),o,'year','number')
 field(box,t('Materiał','Material'),o.materials,o.review?.materials)
 el(box,'h3',t('Model i zdjęcie','Model and photo'))
 const preview=el(box,'div','','preview')
 async function show(){
 preview.replaceChildren()
 if(o.interactive&&o.model)await (await import('../viewer.js')).show(preview,{...o,model:'../'+o.model},true)
 else if(o.images.length)el(preview,'img').src='../'+o.images[0]
 }
 input(box,t('Pokaż model 3D','Display 3D model'),o,'interactive','checkbox',show)
 for(const model of [true,false]){
 const l=el(box,'label',model?'GLB · max 59 MB':'JPG / PNG / WebP')
 const a=el(l,'input');a.type='file';a.accept=model?'.glb':'image/jpeg,image/png,image/webp'
 el(l,'small',model?o.model:o.images[0]||'')
 a.onchange=async()=>{
 const file=a.files[0];if(!file||uploading)return
 if(file.size>59000000)return say('Max 59 MB')
 if(model!==/\.glb$/i.test(file.name))return say('Format!')
 if(file.size>10000000&&!confirm('> 10 MB. '+t('Kontynuować?','Continue?')))return
 uploading=true;say(t('Wysyłanie…','Uploading…'))
 try{
 const url=await api('upload',file)
 if(model){o.model=url;o.interactive=true}else{o.images[0]=url;if(!o.model)o.interactive=false}
 change();render()
 }finally{uploading=false}
 }
 }
 const settings=el(box,'div','','controls')
 for(const [k,pl,eng] of [['scale','Skala','Scale'],['rotation','Obrót °','Rotation °'],['speed','Prędkość','Speed'],['x','X','X'],['y','Y','Y']])input(settings,t(pl,eng),o,k,'number',show)
 show()
 button(box,t('Usuń pracę','Delete work'),()=>{
 if(!confirm(t('Usunąć pracę?','Delete work?')))return
 data.works=data.works.filter(w=>w!==o);data.featured=data.featured.filter(id=>id!==o.id);current=data.works[0]?.id;change();render()
 })
}
function render(){
 document.documentElement.lang=en?'en':'pl'
 main.replaceChildren()
 const h=el(main,'header');el(h,'h2','Wilczek Studio')
 button(h,en?'PL':'EN',()=>{en=!en;localStorage.wilczekLang=en?'en':'pl';render()})
 if(!data){
 const form=el(main,'form');el(form,'h2',t('Ustawienia','Settings'))
 const pass=el(el(form,'label',t('Hasło','Password')),'input');pass.type='password';pass.required=true;pass.autocomplete='current-password'
 el(form,'button',t('Zaloguj','Sign in'),'primary')
 form.onsubmit=async e=>{e.preventDefault();await api('login',{password:pass.value});await start()}
 return
 }
 const link=el(h,'a',t('Galeria ↗','Gallery ↗'));link.href='../';link.target='_blank'
 button(h,t('Zapisz wszystko','Save all'),async e=>{
 if(uploading)return
 const invalid=data.works.find(w=>!w.title.pl.trim()||!w.description.pl.trim()||!(w.scale>0)||[w.width,w.height,w.depth].some(n=>n!=null&&n<=0)||w.published&&!(w.interactive?w.model:w.images[0]))
 if(invalid){tab=0;current=invalid.id;render();return say(t('Sprawdź tytuł i opis PL, model, skalę oraz wymiary.','Check PL title and description, media, scale and dimensions.'))}
 if(!data.works.some(w=>w.published&&data.featured.includes(w.id)))return say(t('Dodaj opublikowaną pracę na stół.','Add a published work to the tabletop.'))
 if(Object.values(data.site).some(v=>!v.pl.trim()))return say(t('Uzupełnij teksty PL','Fill in Polish site text'))
 e.target.disabled=true
 main.inert=true
 try{
 const {added,left}=await translate(data.works,say,t)
 await api('save',data);dirty=false;render()
 say(left?t('Zapisano. Brak tłumaczeń: ','Saved. Missing translations: ')+left:added?t('Zapisano. Do sprawdzenia: ','Saved. Review translations: ')+added:t('Zapisano','Saved'))
 }finally{e.target.disabled=false;main.inert=false}
 },'primary')
 button(h,t('Wyloguj','Sign out'),async()=>{if(dirty&&!confirm(t('Odrzucić zmiany?','Discard changes?')))return;await api('logout',{});dirty=false;location.reload()})
 const nav=el(main,'nav')
 ;(en?['Works','Tabletop order','Studio & contact','Languages','AI chat','Security']:['Prace','Kolejność na stole','Studio i kontakt','Języki','Asystent AI','Bezpieczeństwo']).forEach((s,i)=>button(nav,s,()=>{tab=i;render()},tab===i?'on':''))
 const p=el(main,'section','',tab===0?'columns':'')
 if(tab===5)security(p)
 if(tab===4)chat(p).catch(e=>say(e.message))
 if(tab===0)editor(p)
 if(tab===1){
 el(p,'p',t('Pierwsza opublikowana praca zajmuje środek.','The first published work takes centre stage.'))
 data.featured.forEach((id,i)=>{
 const w=data.works.find(w=>w.id===id),row=el(p,'div','','row')
 el(row,'span',(i+1)+'　'+w.title.pl+(w.published?'':t(' (szkic)',' (draft)')))
 function move(j){data.featured.splice(j,0,data.featured.splice(i,1)[0]);change();render()}
 row.draggable=true;row.ondragstart=e=>e.dataTransfer.setData('text/plain',id);row.ondragover=e=>e.preventDefault()
 row.ondrop=e=>{e.preventDefault();const j=data.featured.indexOf(e.dataTransfer.getData('text/plain'));if(j>=0)move(j)}
 if(i)button(row,'↑',()=>move(i-1))
 if(i<data.featured.length-1)button(row,'↓',()=>move(i+1))
 })
 }
 if(tab===2)for(const [k,v] of Object.entries(data.site))field(p,({artist:t('Artysta','Artist'),brand:'Studio',email:'Email',shortBio:t('Wstęp','Introduction'),longBio:t('Biogram','Biography'),seoTitle:'SEO',seoDescription:t('Opis SEO','SEO description'),suggestion:t('Wybór języka','Language prompt')})[k],v)
 if(tab===3)for(const l of langs){
 const a=el(el(p,'label',l.toUpperCase()),'input');a.type='checkbox';a.checked=data.enabled.includes(l);a.disabled=l==='pl'
 a.onchange=()=>{data.enabled=langs.filter(k=>k===l?a.checked:data.enabled.includes(k));change()}
 }
}
async function start(){
 try{data=await api('state');current=data.works[0]?.id;say('')}catch{data=null}
 render()
}
start()

const historyAI=[]
let draft=null,waiting=false
function propose(edits){
 const copy=structuredClone(data),lines=[]
 const invalid=()=>{throw Error(t('Nie można zastosować tej propozycji.','Unsupported proposal.'))}
 for(const {id,field,lang,value} of edits){
  const site=id==='site',o=site?copy.site:copy.works.find(w=>w.id===id)
  if(!o)invalid()
  const name=site?'Studio':o.title.pl
  let old
  if((site?['shortBio','longBio','seoTitle','seoDescription']:['title','description','materials']).includes(field)){
   if(!langs.includes(lang)||typeof value!=='string'||!value.trim()||value.length>4000||/[<>]/.test(value))invalid()
   old=o[field][lang];o[field][lang]=value
   if(!site&&lang!=='pl'){
    o.review??={};o.review[field]??={};o.review[field][lang]=true
   }
  }else{
   if(site||!Number.isFinite(value)||value<=0||value>100000)invalid()
   if(field==='position'){
    const ids=copy.featured.filter(i=>copy.works.some(w=>w.id===i&&w.published))
    old=ids.indexOf(id)+1
    if(!old||!Number.isInteger(value)||value>ids.length)invalid()
    ids.splice(value-1,0,ids.splice(old-1,1)[0])
    const visible=new Set(ids);copy.featured=copy.featured.map(i=>visible.has(i)?ids.shift():i)
   }else{
    if(!['width','height','depth','year'].includes(field)||field==='year'&&(!Number.isInteger(value)||value>9999))invalid()
    old=o[field];o[field]=value
   }
  }
  const pl={position:'Pozycja',title:'Tytuł',description:'Opis',materials:'Materiał',width:'Szerokość',height:'Wysokość',depth:'Głębokość',year:'Rok',shortBio:'Wstęp',longBio:'Biogram',seoDescription:'Opis SEO',seoTitle:'Tytuł SEO'}
  lines.push(name+' · '+(en?field:pl[field])+' '+(lang||'')+'\n'+(old??'—')+' → '+value)
 }
 return {copy,lines,before:JSON.stringify(data)}
}
async function chat(p){
 p.className='assistant'
 el(p,'h3','Claude Haiku')
 if(!await api('configured',{})){
  el(p,'p',t('Jednorazowe połączenie z Anthropic. Klucz pozostaje na serwerze.','Connect Anthropic once. The key stays on the server.'))
  const key=el(el(p,'label','Anthropic API key'),'input')
  key.type='password';key.autocomplete='off'
  button(p,t('Połącz','Connect'),async e=>{
   e.target.disabled=true
   try{await api('connect',{key:key.value});say('');render()}finally{key.value='';e.target.disabled=false}
  },'primary')
  return
 }
 el(p,'small',t('Wiadomości i teksty galerii trafiają do Anthropic. Po sprawdzeniu zmian wybierz „Zastosuj”, a potem „Zapisz wszystko”.','Messages and gallery text go to Anthropic. Review changes, then choose Apply and Save all.'))
 const log=el(p,'div','','messages');log.setAttribute('role','log')
 for(const m of historyAI)el(log,'p',m.text,m.role)
 if(draft&&draft.before!==JSON.stringify(data))draft=null
 if(draft){
  for(const line of draft.lines)el(log,'pre',line)
  button(log,t('Zastosuj','Apply'),()=>{data=draft.copy;draft=null;change();render()},'primary')
  button(log,t('Odrzuć','Discard'),()=>{draft=null;render()})
 }
 log.scrollTop=log.scrollHeight
 const a=el(p,'textarea');a.maxLength=1500
 a.placeholder=t('Np. Ustaw Lampę na środku stołu.','Try moving Lampa to the centre.')
 a.setAttribute('aria-label',t('Wiadomość','Message'))
 const send=button(p,waiting?'…':t('Wyślij','Send'),async()=>{
  const message=a.value.trim()
  if(!message||waiting)return
  const works=data.works.map(({id,title,description,materials,width,height,depth,year})=>({id,title,description,materials,width,height,depth,year}))
  const order=data.featured.filter(id=>data.works.some(w=>w.id===id&&w.published))
  const {shortBio,longBio,seoTitle,seoDescription}=data.site
  const body={works,order,site:{shortBio,longBio,seoTitle,seoDescription},history:historyAI.slice(-6),message}
  const before=JSON.stringify(data)
  waiting=true;draft=null;historyAI.push({role:'user',text:message});render()
  try{
   const {answer,edits}=await api('chat',body)
   if(before!==JSON.stringify(data))throw Error(t('Galeria zmieniona. Spróbuj ponownie.','Gallery changed. Try again.'))
   if(edits.length)draft=propose(edits)
   historyAI.push({role:'reply',text:answer})
  }catch(e){historyAI.push({role:'reply',text:e.message})}
  finally{waiting=false;render()}
 },'primary')
 send.disabled=a.disabled=waiting
 a.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send.click()}}
 button(p,t('Wyczyść rozmowę','Clear chat'),()=>{historyAI.length=0;draft=null;render()}).disabled=waiting
}

function security(p){
 const form=el(p,'form')
 form.style.margin='2rem auto'
 el(form,'h3',t('Zmiana hasła','Change password'))
 el(form,'p',t('Hasło jest wspólne dla całego panelu. Po zmianie inne sesje wygasną.','This panel uses one shared password. Changing it signs out other sessions.'))
 function password(label,auto){
  const input=el(el(form,'label',label),'input')
  input.type='password';input.autocomplete=auto;input.required=true
  return input
 }
 const old=password(t('Obecne hasło','Current password'),'current-password')
 const next=password(t('Nowe hasło','New password'),'new-password')
 const confirm=password(t('Powtórz nowe hasło','Confirm new password'),'new-password')
 el(form,'small',t('Minimum 12 znaków. Możesz użyć kilku słów.','Use at least 12 characters. A short phrase works well.'))
 const status=el(form,'p')
 status.setAttribute('role','status')
 const submit=el(form,'button',t('Zapisz hasło','Save password'),'primary')
 form.onsubmit=async e=>{
  e.preventDefault()
  if(submit.disabled)return
  if(!next.value.trim()||[...next.value].length<12)return status.textContent=t('Wpisz minimum 12 znaków.','Enter at least 12 characters.')
  if(next.value!==confirm.value)return status.textContent=t('Nowe hasła nie są identyczne.','New passwords do not match.')
  if(old.value===next.value)return status.textContent=t('Wybierz inne hasło.','Choose a different password.')
  submit.disabled=true
  status.textContent=t('Zapisywanie…','Saving…')
  try{
   await api('password',{current:old.value,next:next.value,confirm:confirm.value})
   form.reset()
   status.textContent=t('Hasło zmienione.','Password changed.')
  }catch(err){
   status.textContent=err.message==='Incorrect password'?t('Obecne hasło jest nieprawidłowe.','Current password is incorrect.'):err.message
  }finally{submit.disabled=false}
 }
}
