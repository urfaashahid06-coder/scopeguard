// Deterministic part of ScopeGuard. No AI here: same input always gives the same output.
// The AI classifies messages; this code checks the AI's work and does all the arithmetic.
(function(root,make){const m=make();if(typeof module==='object'&&module.exports)module.exports=m;else root.ScopeCore=m})(this,function(){
 const TYPES=['in_scope','revision','out_of_scope','unclear'];
 const norm=s=>String(s||'').toLowerCase().replace(/\s+/g,' ').trim();
 const money=n=>'Rs '+Number(n).toLocaleString('en-US');

 // Checks the AI's classification. Catches invented quotes, wrong message numbers, silly hours.
 function validateItems(items,messages){
  const e=[],seen=new Set();
  if(!Array.isArray(items))return {ok:false,errors:['items must be a list']};
  items.forEach((it,k)=>{
   const tag='Item '+(k+1)+': ',m=messages[it.message];
   if(!Number.isInteger(it.message)||!m){e.push(tag+'message number does not exist');return}
   if(m.from!=='client')e.push(tag+'only client messages can be requests');
   if(seen.has(it.message))e.push(tag+'message listed twice');
   seen.add(it.message);
   if(!TYPES.includes(it.type))e.push(tag+'unknown type '+it.type);
   if(!it.quote||!norm(m.text).includes(norm(it.quote)))e.push(tag+'quote not found in the message');
   const h=Number(it.hours||0);
   if(it.type==='out_of_scope'){if(!(h>0&&h<=80))e.push(tag+'hours must be between 0 and 80')}
   else if(h!==0)e.push(tag+'only out-of-scope items can have hours');
  });
  return {ok:!e.length,errors:e};
 }

 // Does all the counting. One revision round = one day of client feedback.
 function summarize(contract,items,messages){
  const oos=items.filter(i=>i.type==='out_of_scope'),rev=items.filter(i=>i.type==='revision');
  const rounds=new Set(rev.map(i=>messages[i.message].date)).size;
  const extraHours=oos.reduce((t,i)=>t+Number(i.hours),0),extraCost=extraHours*contract.hourlyRate;
  const overRevisionsBy=Math.max(0,rounds-contract.revisionRounds),flags=[];
  if(oos.length)flags.push(oos.length+' request(s) outside the agreed scope: '+extraHours+' extra hours, '+money(extraCost));
  if(overRevisionsBy)flags.push('Revision rounds used: '+rounds+' of '+contract.revisionRounds+' allowed');
  return {revisionRounds:rounds,revisionsAllowed:contract.revisionRounds,overRevisionsBy,extraHours,extraCost,
   outOfScope:oos.map(i=>({message:i.message,hours:Number(i.hours),cost:Number(i.hours)*contract.hourlyRate})),
   newTotal:contract.price+extraCost,flags};
 }

 // Checks the AI's drafted message: it must state the real extra cost and must not invent other amounts.
 function amountsIn(t){const out=[],re=/(?:rs\.?|pkr)\s*([\d,]+)|([\d,]+)\s*(?:rs\b|pkr\b)/gi;let m;
  while((m=re.exec(t))){const n=Number((m[1]||m[2]).replace(/,/g,''));if(n)out.push(n)}return out}
 function checkDraft(draft,contract,summary){
  const e=[],d=String(draft||''),found=amountsIn(d);
  if(d.trim().length<30)e.push('Draft is empty or too short');
  if(d.length>1500)e.push('Draft is too long');
  const allowed=new Set([summary.extraCost,contract.hourlyRate,contract.price,summary.newTotal,...summary.outOfScope.map(o=>o.cost)]);
  if(summary.extraCost>0&&!found.includes(summary.extraCost))e.push('Draft must state the extra cost: '+money(summary.extraCost));
  found.filter(a=>!allowed.has(a)).forEach(a=>e.push('Draft contains an amount that was not calculated: '+money(a)));
  return {ok:!e.length,errors:e};
 }
 return {TYPES,money,validateItems,summarize,checkDraft};
});