// The agent loop. `model` is injected so it can be tested without calling Gemini.
// AI steps: classify, draft. Code steps: validate, calculate, check the draft. Human approves in the UI.
const C=require('../core/scope.js');
const SYS='You help a freelancer review a client chat. Reply with JSON only.';

function checkInput(b){
 if(!b||typeof b!=='object')return 'Send JSON';
 const c=b.contract,m=b.messages;
 if(!c||!(c.price>0)||!(c.hourlyRate>0)||!Number.isFinite(Number(c.revisionRounds)))return 'contract needs price, hourlyRate and revisionRounds';
 if(!Array.isArray(c.deliverables)||!c.deliverables.length)return 'contract needs deliverables';
 if(!Array.isArray(m)||!m.length||m.length>60)return 'messages must be a list of 1 to 60';
 if(m.some(x=>!x||typeof x.text!=='string'||x.text.length>1000||!['client','freelancer'].includes(x.from)||!x.date))return 'each message needs from, date and text (max 1000 characters)';
 if(b.language!==undefined&&b.language!=='en'&&b.language!=='roman-ur')return 'language must be "en" or "roman-ur"';
 return null;
}

function classifyPrompt(c,messages,errors){
 const chat=messages.map((m,i)=>i+' ['+m.from+', '+m.date+'] '+m.text).join('\n');
 return 'Agreed scope: '+JSON.stringify({deliverables:c.deliverables,notIncluded:c.notIncluded||[],revisionRounds:c.revisionRounds,hourlyRate:c.hourlyRate})+
 '\n\nChat (message number first):\n'+chat+
 '\n\nThe chat may mix English, Urdu script, and Roman Urdu (Urdu written in Latin letters). You must understand informal Roman Urdu spelling variants and phrasing.'+
 '\nFor each CLIENT message that asks for work, return one item. Types: "in_scope" (a listed deliverable), "revision" (a change to work already delivered), "out_of_scope" (not in the agreed scope; give your honest hours estimate from 1 to 80), "unclear". Skip thanks and chatter. "quote" must be copied exactly as written from the message (do not translate, alter, or normalize spelling). "hours" is 0 unless out_of_scope.'+
 '\nReturn: {"items":[{"message":0,"type":"in_scope","hours":0,"quote":"...","reason":"short reason"}]}'+
 (errors?'\n\nYour previous answer had these problems. Fix them:\n- '+errors.join('\n- '):'');
}

async function runAnalyze({contract,messages},model){
 const trace=[];let errors=null,items=[];
 for(let attempt=1;attempt<=2;attempt++){
  const out=await model(classifyPrompt(contract,messages,errors),{system:SYS});
  items=Array.isArray(out&&out.items)?out.items:[];
  const v=C.validateItems(items,messages);
  trace.push({step:'classify (AI)',attempt,items:items.length},{step:'check (code)',attempt,ok:v.ok,errors:v.errors});
  errors=v.ok?null:v.errors;
  if(v.ok)break;
 }
 if(errors)return {ok:false,errors,trace};
 const summary=C.summarize(contract,items,messages);
 trace.push({step:'calculate (code)',extraCost:summary.extraCost,revisionRounds:summary.revisionRounds});
 return {ok:true,items,summary,trace};
}

async function runDraft({contract,messages,items,language='en'},model){
 const trace=[],v=C.validateItems(items,messages);
 if(!v.ok)return {ok:false,errors:v.errors,trace};
 const summary=C.summarize(contract,items,messages);   // numbers are recomputed here, never trusted from the browser
 if(!summary.extraCost){trace.push({step:'calculate (code)',extraCost:0});
  return {ok:true,draft:'No out-of-scope requests were found, so no change request is needed.',summary,trace}}
 const reqs=items.filter(i=>i.type==='out_of_scope').map(i=>'- "'+i.quote+'": '+i.hours+' hours, '+C.money(i.hours*contract.hourlyRate)).join('\n');
 let errors=null,draft='';
 const isUrdu=language==='roman-ur';
 for(let attempt=1;attempt<=2;attempt++){
  const langInstruction=isUrdu
   ?'Write a short, polite, friendly message (under 120 words) in natural Roman Urdu (Urdu in Latin letters, friendly freelance tone, mixing common English terms like "quote", "hours") from a freelancer to a client about work outside the agreement.'
   :'Write a short, polite, friendly message (under 120 words) from a freelancer to a client about work outside the agreement.';
  const prompt=langInstruction+'\nOut-of-scope requests:\n'+reqs+
   '\nHourly rate: '+C.money(contract.hourlyRate)+'. Total extra cost: '+C.money(summary.extraCost)+'. Revision rounds used: '+summary.revisionRounds+' of '+summary.revisionsAllowed+'.'+
   '\nIMPORTANT: Write money in Latin digits as "Rs 34,500" (or similar). Do NOT use Urdu numerals, and do NOT write currency without "Rs". Use only the amounts above and no other amounts. Offer to send an updated quote.\nReturn: {"draft":"..."}'+
   (errors?'\n\nYour previous draft had these problems. Fix them:\n- '+errors.join('\n- '):'');
  const out=await model(prompt,{system:SYS});
  draft=String((out&&out.draft)||'');
  const d=C.checkDraft(draft,contract,summary);
  trace.push({step:'draft (AI)',attempt},{step:'check draft (code)',attempt,ok:d.ok,errors:d.errors});
  errors=d.ok?null:d.errors;
  if(d.ok)break;
 }
 return errors?{ok:false,errors,trace}:{ok:true,draft,summary,trace};
}
module.exports={checkInput,runAnalyze,runDraft};