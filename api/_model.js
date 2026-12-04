// The only place that talks to Gemini. Returns parsed JSON.
// Env: GEMINI_API_KEY, GEMINI_MODEL (copy the model id from AI Studio's sample code).
async function callModel(prompt,{system}={}){
 const key=process.env.GEMINI_API_KEY,model=process.env.GEMINI_MODEL;
 if(!key||!model)throw new Error('Set GEMINI_API_KEY and GEMINI_MODEL');
 const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
  method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
  body:JSON.stringify({
   systemInstruction:system?{parts:[{text:system}]}:undefined,
   contents:[{role:'user',parts:[{text:prompt}]}],
   generationConfig:{responseMimeType:'application/json',temperature:0}})});
 if(!r.ok)throw new Error('Model error '+r.status+': '+(await r.text()).slice(0,200));
 const j=await r.json(),t=((j.candidates&&j.candidates[0]&&j.candidates[0].content&&j.candidates[0].content.parts)||[]).map(p=>p.text||'').join('');
 return JSON.parse(t.replace(/^\s*```(?:json)?/i,'').replace(/```\s*$/,'').trim());
}
module.exports={callModel};