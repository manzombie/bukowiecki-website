// All inference runs in this worker. The network only supplies model and runtime assets.
import {pipeline,env} from './transformers.min.js'
env.allowLocalModels=false
env.backends.onnx.wasm.numThreads=1
let engine
self.onmessage=async({data:{jobs}})=>{
 try{
 engine??=await pipeline('translation','Xenova/m2m100_418M',{
 revision:'9c374f0b7aca709787cea97b047bfbbd1559d177',dtype:'q8',device:'wasm',
 progress_callback:event=>{
 if(event.status==='progress')postMessage({progress:Math.round(event.progress)})
 }})
 const english=new Map()
 for(const [id,{text,lang}] of jobs.entries()){
 // Use the stronger English pivot for short, ambiguous Spanish titles.
 const pivot=lang==='es'&&text.length<80
 if(pivot&&!english.has(text))english.set(text,(await engine(text,{src_lang:'pl',tgt_lang:'en',max_new_tokens:100}))[0].translation_text)
 const result=await engine(pivot?english.get(text):text,{src_lang:pivot?'en':'pl',tgt_lang:lang,max_new_tokens:384})
 if(lang==='en')english.set(text,result[0].translation_text)
 postMessage({id,value:result[0].translation_text})
 }
 postMessage({done:true})
 }catch{postMessage({error:true})}
}
