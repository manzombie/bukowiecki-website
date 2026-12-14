const lang=document.documentElement.lang.split('-')[0]
const remember=l=>localStorage.setItem('locale',l)
document.querySelectorAll('[data-lang]').forEach(a=>a.onclick=()=>remember(a.dataset.lang))
const preferred=localStorage.locale||navigator.language.split('-')[0]
const link=Array.from(document.querySelectorAll('header [data-lang]')).find(a=>a.dataset.lang===preferred)
if(link&&preferred!==lang){
 const prompt=document.createElement('aside')
 prompt.append(link.cloneNode(true),document.createElement('button'))
 prompt.firstChild.textContent=link.dataset.suggestion
 prompt.firstChild.onclick=()=>remember(preferred)
 prompt.lastChild.textContent='×'
 prompt.lastChild.onclick=()=>{remember(lang);prompt.remove()}
 document.body.append(prompt)
}
