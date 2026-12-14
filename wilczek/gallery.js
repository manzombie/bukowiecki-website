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
const works=d.featured.map(id=>d.works.find(w=>w.id===id)).filter(Boolean)
document.querySelector('#mount').innerHTML=tabletop(d,l,links,works,raw)
await import('./language.js')
await import('./desk.js?v=tilt2')
