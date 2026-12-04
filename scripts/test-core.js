// Run: node scripts/test-core.js
const assert=require('assert'),C=require('../core/scope.js'),{projects}=require('../data/samples.json');
const itemsFrom=p=>p.messages.flatMap((m,i)=>m.expected&&m.expected.type!=='not_a_request'?[{message:i,type:m.expected.type,hours:m.expected.hours||0,quote:m.text}]:[]);
for(const p of projects){
 const items=itemsFrom(p),v=C.validateItems(items,p.messages);
 assert.ok(v.ok,p.id+' valid: '+v.errors);
 const s=C.summarize(p.contract,items,p.messages),x=p.expectedSummary;
 assert.strictEqual(s.extraCost,x.extraCost,p.id+' extraCost');assert.strictEqual(s.revisionRounds,x.revisionRounds,p.id+' rounds');assert.strictEqual(s.overRevisionsBy,x.overRevisionsBy,p.id+' over');
 console.log(p.id,'ok:',C.money(s.extraCost),'extra,',s.revisionRounds+'/'+s.revisionsAllowed,'revision rounds');
}
const A=projects[0],it=itemsFrom(A),s=C.summarize(A.contract,it,A.messages);
// the AI's output is checked: invented quote, wrong sender, wrong hours, duplicate
assert.ok(!C.validateItems([{message:5,type:'out_of_scope',hours:8,quote:'Please add a video'}],A.messages).ok,'invented quote');
assert.ok(!C.validateItems([{message:0,type:'in_scope',hours:0,quote:'As agreed'}],A.messages).ok,'freelancer message');
assert.ok(!C.validateItems([{message:5,type:'out_of_scope',hours:200,quote:'blog section'}],A.messages).ok,'hours too high');
assert.ok(!C.validateItems([{message:2,type:'in_scope',hours:3,quote:'contact page'}],A.messages).ok,'hours on in-scope');
assert.ok(!C.validateItems([...it,it[0]],A.messages).ok,'duplicate message');
assert.ok(!C.validateItems([{message:99,type:'in_scope',quote:'x'}],A.messages).ok,'missing message');
// the AI's drafted message is checked
const good='Hi! Thanks for the updates. The blog, logo and online payment are outside our agreement. They add up to Rs 34,500 at Rs 1,500 per hour. Shall I send an updated quote?';
assert.ok(C.checkDraft(good,A.contract,s).ok,'good draft');
assert.ok(!C.checkDraft(good.replace('34,500','50,000'),A.contract,s).ok,'wrong amount');
assert.ok(!C.checkDraft('Hi! The extra work is outside our agreement, shall I send a new quote?',A.contract,s).ok,'missing amount');
console.log('All tests passed.');