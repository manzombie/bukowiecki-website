const text={
pl:['O mnie','Kontakt','Przesuń · przewiń, by przybliżyć','Rysuj ponownie','Zamknij','Wstecz','Dalej'],
en:['About me','Contact','Drag to pan · Scroll to zoom','Draw again','Close','Previous','Next'],
es:['Sobre mí','Contacto','Arrastra · Rueda para acercar','Volver a dibujar','Cerrar','Anterior','Siguiente'],
zh:['关于我','联系','拖动平移 · 滚轮缩放','重新绘制','关闭','上一个','下一个'],
ja:['私について','お問い合わせ','ドラッグで移動 · スクロールで拡大','もう一度描く','閉じる','前へ','次へ']}
export function tabletop(d,l,links,items,raw){
const [about,contact,drag,again,close,prev,next]=text[l]
const data=items.map(({width,height,depth,year,materials,model,images,title,description,scale,rotation,x,y,speed,interactive})=>({width,height,depth,year,material:materials[l]||materials.pl,model:interactive?model:'',photo:images[0],title:title[l]||title.pl,desc:description[l]||description.pl,scale,rotation,x,y,speed}))
const star='<svg viewBox="0 0 40 40" width="40" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20 1Q21 19 38 20Q20 21 20 39Q19 21 2 20Q19 19 20 1Z"/></svg>'
const arrows=(id)=>`<button class="prev" aria-label="${prev}" data-action="${id}">←</button><button class="next" aria-label="${next}" data-action="${id}">→</button>`
return `<main id="desk" data-items="${raw({pl:JSON.stringify(data)})}">
<div id="paper"></div><canvas id="world"></canvas>
<div id="labels"></div>
<header><h1><button id="home">${raw(d.site.brand).replace(' ','<br>')}${star}</button></h1>
<nav>${links}</nav><button id="bio"><img src="daniel.png" alt="">${about}</button></header>
<footer><button id="replay"><span>↻</span> ${again}</button><div class="turn">${arrows('turn')}<span>${drag}</span><button id="reset" title="${({pl:"Resetuj widok",en:"Reset view",es:"Restablecer vista",zh:"重置视图",ja:"視点を戻す"})[l]} (0)">⌖</button></div>
<a id="mail" href="mailto:${raw(d.site.email)}"><svg viewBox="0 0 58 40" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M3 4L54 3L55 36L2 37Z M3 5L28 24L54 4M3 36L21 19M54 35L36 19"/></svg>${contact}</a></footer>
<div id="pen"><svg viewBox="0 0 282 24"><path fill="#20286d" d="M0 12L19 6V18Z"/><path fill="#edd5b2" d="M12 8L43 1V23L12 16Z"/><rect x="41" y="1" width="230" height="22" fill="#1732cb" rx="3"/><path fill="#476fff" d="M42 2H266V8H42Z"/><path fill="#111984" d="M42 17H268V23H42Z"/><path fill="#f62e84" d="M260 1H277Q282 1 282 12T277 23H260Z"/><rect x="251" y="1" width="12" height="22" fill="#ffc145"/></svg></div>
<dialog id="about"><div class="grip" tabindex="0">⠿　${about}<button aria-label="${close}">×</button></div><h2>${raw(d.site.artist)}</h2><p>${raw(d.site.shortBio)}</p><p>${raw(d.site.longBio)}</p></dialog>
<div id="detail" hidden><button class="exit" aria-label="${close}">×</button><small></small><h2></h2><p></p><div>${arrows('detail')}</div></div>
</main>`
}
