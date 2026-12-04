// Run: node scripts/test-agent.js   (uses a fake model, so it needs no key and costs nothing)
const assert=require('assert'),A=require('../lib/agent.js'),{projects}=require('../data/samples.json');
const P=projects[0],Cc=projects[2];
const good=P.messages.flatMap((m,i)=>m.expected&&m.expected.type!=='not_a_request'?[{message:i,type:m.expected.type,hours:m.expected.hours||0,quote:m.text,reason:'test'}]:[]);
const scripted=l=>{let n=0;return async()=>l[Math.min(n++,l.length-1)]};
(async()=>{
 let r=await A.runAnalyze(P,scripted([{items:good}]));
 assert.ok(r.ok&&r.summary.extraCost===34500,'analyze ok');
 const bad=[{...good[0],quote:'this was never said'},...good.slice(1)];
 r=await A.runAnalyze(P,scripted([{items:bad},{items:good}]));
 assert.ok(r.ok&&r.trace.filter(t=>t.step.startsWith('check')).length===2,'retries once after a bad answer');
 r=await A.runAnalyze(P,scripted([{items:bad}]));
 assert.ok(!r.ok&&r.errors.length,'gives up after 2 bad answers');
 const goodDraft='Hi! Thanks for the updates. The blog, logo and online payment are outside our agreement. Together they add up to Rs 34,500 at Rs 1,500 per hour. Shall I send an updated quote?';
 let d=await A.runDraft({...P,items:good},scripted([{draft:goodDraft}]));
 assert.ok(d.ok&&d.summary.extraCost===34500,'draft ok');
 d=await A.runDraft({...P,items:good},scripted([{draft:goodDraft.replace('34,500','50,000')},{draft:goodDraft}]));
 assert.ok(d.ok&&d.trace.filter(t=>t.step.startsWith('check')).length===2,'draft retried after a wrong amount');
 d=await A.runDraft({...P,items:good},scripted([{draft:'Please pay Rs 99,999 now for all the extra things you asked for.'}]));
 assert.ok(!d.ok,'bad drafts are never returned');
 const cItems=Cc.messages.flatMap((m,i)=>m.expected&&m.expected.type!=='not_a_request'?[{message:i,type:m.expected.type,hours:0,quote:m.text}]:[]);
 d=await A.runDraft({...Cc,items:cItems},async()=>{throw new Error('model should not be called')});
 assert.ok(d.ok&&d.summary.extraCost===0,'no extra work means no model call');
 assert.ok(A.checkInput(P)===null,'valid input');
 assert.ok(A.checkInput({contract:P.contract,messages:[{from:'client',date:'x',text:'a'.repeat(2000)}]}),'rejects very long messages');
 assert.ok(A.checkInput({contract:{},messages:[]}),'rejects bad contract');
 console.log('All agent tests passed.');
})().catch(e=>{console.error(e);process.exit(1)});