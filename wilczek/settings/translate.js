const languages=['en','es','zh','ja']
const keys=['title','description','materials']
export function missing(works){
 const jobs=[]
 for(const work of works)for(const key of keys){
 const field=work[key],text=field?.pl?.trim()
 if(!text||text==='—')continue
 for(const lang of languages)if(!field[lang]?.trim())jobs.push({work,key,field,text,lang})
 }
 return jobs
}
function accept(job,value){
 const {work,key,field,text,lang}=job
 if(!value?.trim()||field[lang]?.trim()||field.pl.trim()!==text)return
 field[lang]=value.trim()
 work.review??={}
 work.review[key]??={}
 work.review[key][lang]=true
}
async function native(jobs){
 if(!globalThis.Translator)return
 // Launch all required language packs during the user's save gesture.
 await Promise.all(languages.map(async lang=>{
 const batch=jobs.filter(j=>j.lang===lang)
 if(!batch.length)return
 let translator
 try{
 translator=await Translator.create({sourceLanguage:'pl',targetLanguage:lang==='zh'?'zh-Hans':lang,signal:AbortSignal.timeout(90000)})
 for(const job of batch)accept(job,await translator.translate(job.text,{signal:AbortSignal.timeout(20000)}))
 }catch{/* Missing packs can be handled by the fallback below. */}
 finally{translator?.destroy?.()}
 }))
}
function fallback(jobs,status,t){
 return new Promise(resolve=>{
 const worker=new Worker(new URL('./model-worker.js',import.meta.url),{type:'module'})
 const finish=()=>{clearTimeout(timer);worker.terminate();resolve()}
 const timer=setTimeout(finish,360000)
 worker.onerror=finish
 worker.onmessage=({data})=>{
 if(data.done||data.error)return finish()
 if(data.progress!=null){status(t('Pobieranie modelu','Downloading model')+' '+data.progress+'%');return}
 accept(jobs[data.id],data.value)
 status(t('Tłumaczenie','Translating')+' '+(data.id+1)+' / '+jobs.length)
 }
 worker.postMessage({jobs:jobs.map(({text,lang})=>({text,lang}))})
 })
}
export async function translate(works,status,t){
 const jobs=missing(works)
 if(!jobs.length)return {added:0,left:0}
 status(t('Tłumaczenie…','Translating…'))
 await native(jobs)
 const rest=missing(works)
 if(rest.length){
 const allowed=localStorage.modelDownload==='yes'||confirm(t('Brakuje pakietów językowych. Pobrać model tłumaczeń na to urządzenie (ok. 600 MB)? Anuluj, aby zapisać z polskim tekstem.','Language packs unavailable. Download an on-device translation model (about 600 MB)? Cancel to save with Polish fallback.'))
 if(allowed){
 localStorage.modelDownload='yes'
 try{await fallback(rest,status,t)}catch{/* Keep the Polish original. */}
 }
 }
 const left=missing(works).length
 return {added:jobs.length-left,left}
}
