// Run: node scripts/test-agent.js   (uses a fake model, so it needs no key and costs nothing)
const assert=require('assert'),A=require('../lib/agent.js'),{projects}=require('../data/samples.json');
const P=projects[0],Cc=projects[2],D=projects[3];
const good=P.messages.flatMap((m,i)=>m.expected&&m.expected.type!=='not_a_request'?[{message:i,type:m.expected.type,hours:m.expected.hours||0,quote:m.text,reason:'test'}]:[]);
const scripted=l=>{let n=0;return async()=>l[Math.min(n++,l.length-1)]};

(async()=>{
 // --- Original analyze tests ---
 let r=await A.runAnalyze(P,scripted([{items:good}]));
 assert.ok(r.ok&&r.summary.extraCost===34500,'analyze ok');
 const bad=[{...good[0],quote:'this was never said'},...good.slice(1)];
 r=await A.runAnalyze(P,scripted([{items:bad},{items:good}]));
 assert.ok(r.ok&&r.trace.filter(t=>t.step.startsWith('check')).length===2,'retries once after a bad answer');
 r=await A.runAnalyze(P,scripted([{items:bad}]));
 assert.ok(!r.ok&&r.errors.length,'gives up after 2 bad answers');

 // --- runAnalyze edge cases ---
 // Model returns null, undefined or empty object -> defaults items to [] safely
 r=await A.runAnalyze(P,async()=>null);
 assert.ok(r.ok&&r.items.length===0&&r.summary.extraCost===0,'analyze handles null model response');
 r=await A.runAnalyze(P,async()=>({}));
 assert.ok(r.ok&&r.items.length===0&&r.summary.extraCost===0,'analyze handles empty object model response');
 r=await A.runAnalyze(P,async()=>({items:null}));
 assert.ok(r.ok&&r.items.length===0,'analyze handles items:null');
 r=await A.runAnalyze(P,async()=>({items:[]}));
 assert.ok(r.ok&&r.items.length===0&&r.summary.extraCost===0,'analyze handles empty items array');

 // Retry prompt carries error feedback from first attempt
 let analyzePrompts=[];
 const badFeedbackItem=[{message:0,type:'out_of_scope',hours:5,quote:'invented quote'}];
 r=await A.runAnalyze(P,async(prompt)=>{
  analyzePrompts.push(prompt);
  return analyzePrompts.length===1?{items:badFeedbackItem}:{items:good};
 });
 assert.ok(r.ok&&analyzePrompts.length===2,'retried after invalid item');
 assert.ok(analyzePrompts[1].includes('Your previous answer had these problems. Fix them:'),'retry prompt includes error feedback');
 assert.ok(analyzePrompts[1].includes('quote not found in the message'),'retry prompt mentions quote error');

 // Specific invalid items triggering validation failure
 const makeInvalidAnalyzeTest=async(item,label)=>{
  const res=await A.runAnalyze(P,scripted([{items:[item]}]));
  assert.ok(!res.ok&&res.errors.length,label);
 };
 await makeInvalidAnalyzeTest({message:5,type:'out_of_scope',hours:85,quote:'blog section'},'rejects hours > 80');
 await makeInvalidAnalyzeTest({message:5,type:'out_of_scope',hours:0,quote:'blog section'},'rejects out_of_scope hours <= 0');
 await makeInvalidAnalyzeTest({message:5,type:'out_of_scope',hours:-2,quote:'blog section'},'rejects negative hours');
 await makeInvalidAnalyzeTest({message:2,type:'in_scope',hours:4,quote:'contact page'},'rejects hours on in_scope');
 await makeInvalidAnalyzeTest({message:0,type:'in_scope',hours:0,quote:'As agreed'},'rejects freelancer message as request');
 await makeInvalidAnalyzeTest({message:99,type:'in_scope',hours:0,quote:'nonexistent'},'rejects out of bounds message index');
 await makeInvalidAnalyzeTest({message:'5',type:'out_of_scope',hours:5,quote:'blog section'},'rejects non-integer message index');
 await makeInvalidAnalyzeTest({message:5,type:'unknown_type',hours:0,quote:'blog section'},'rejects unknown item type');

 // Duplicate message in items
 const dupRes=await A.runAnalyze(P,scripted([{items:[good[0],good[0]]}]));
 assert.ok(!dupRes.ok&&dupRes.errors.some(e=>e.includes('message listed twice')),'rejects duplicate message items');

 // --- Original draft tests ---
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

 // --- runDraft edge cases ---
 // Pre-validation: rejects invalid items immediately without invoking model
 d=await A.runDraft({...P,items:[{message:0,type:'out_of_scope',hours:5,quote:'invented'}]},async()=>{throw new Error('model should not be called')});
 assert.ok(!d.ok&&d.errors.length&&d.trace.length===0,'pre-validates items before calling model');

 // Zero extra cost: empty items array skips model call and returns default draft
 d=await A.runDraft({...P,items:[]},async()=>{throw new Error('model should not be called')});
 assert.ok(d.ok&&d.draft.includes('No out-of-scope requests')&&d.summary.extraCost===0,'empty items array skips model call');

 // Model returns null, empty object, or empty draft on attempt 1, retries and succeeds on attempt 2
 d=await A.runDraft({...P,items:good},scripted([null,{draft:goodDraft}]));
 assert.ok(d.ok&&d.trace.filter(t=>t.step.startsWith('check')).length===2,'handles null model output on attempt 1');
 d=await A.runDraft({...P,items:good},scripted([{},{draft:goodDraft}]));
 assert.ok(d.ok&&d.trace.filter(t=>t.step.startsWith('check')).length===2,'handles empty model output on attempt 1');
 d=await A.runDraft({...P,items:good},scripted([{draft:''},{draft:goodDraft}]));
 assert.ok(d.ok&&d.trace.filter(t=>t.step.startsWith('check')).length===2,'handles empty string draft on attempt 1');

 // Draft length bounds: too short (< 30 chars) and too long (> 1500 chars)
 d=await A.runDraft({...P,items:good},scripted([{draft:'Rs 34,500 extra'}]));
 assert.ok(!d.ok&&d.errors.some(e=>e.includes('too short')),'rejects draft shorter than 30 chars');
 const longDraft='Hi! '+'The extra cost is Rs 34,500. '.repeat(60);
 d=await A.runDraft({...P,items:good},scripted([{draft:longDraft}]));
 assert.ok(!d.ok&&d.errors.some(e=>e.includes('too long')),'rejects draft longer than 1500 chars');

 // Draft mentioning multiple valid allowed amounts (hourlyRate, price, extraCost, newTotal)
 const fullAmountsDraft='Hi! The extra work adds up to Rs 34,500 at our rate of Rs 1,500/hr. Added to the contract price of Rs 40,000, the new total will be Rs 74,500. Shall I send an updated quote?';
 d=await A.runDraft({...P,items:good},scripted([{draft:fullAmountsDraft}]));
 assert.ok(d.ok&&d.summary.newTotal===74500,'accepts draft with allowed amounts (hourlyRate, price, extraCost, newTotal)');

 // Draft omitting required extra cost
 const missingCostDraft='Hi! The blog and logo design are outside our agreement at Rs 1,500 per hour. Shall I send an updated quote?';
 d=await A.runDraft({...P,items:good},scripted([{draft:missingCostDraft}]));
 assert.ok(!d.ok&&d.errors.some(e=>e.includes('must state the extra cost')),'rejects draft missing extra cost');

 // Draft retry carries previous error feedback in prompt
 let draftPrompts=[];
 d=await A.runDraft({...P,items:good},async(prompt)=>{
  draftPrompts.push(prompt);
  return draftPrompts.length===1?{draft:'Too short'}:{draft:goodDraft};
 });
 assert.ok(d.ok&&draftPrompts.length===2,'draft retried once');
 assert.ok(draftPrompts[1].includes('Your previous draft had these problems. Fix them:'),'draft retry prompt contains feedback');
 assert.ok(draftPrompts[1].includes('Draft is empty or too short'),'draft retry prompt specifies the error');

 // --- checkInput edge cases ---
 assert.ok(A.checkInput(P)===null,'valid input');
 assert.ok(A.checkInput({contract:P.contract,messages:[{from:'client',date:'x',text:'a'.repeat(2000)}]}),'rejects very long messages');
 assert.ok(A.checkInput({contract:{},messages:[]}),'rejects bad contract');

 // Non-object / falsy inputs
 assert.strictEqual(A.checkInput(null),'Send JSON','rejects null');
 assert.strictEqual(A.checkInput(undefined),'Send JSON','rejects undefined');
 assert.strictEqual(A.checkInput('not json'),'Send JSON','rejects string input');
 assert.strictEqual(A.checkInput(42),'Send JSON','rejects number input');

 // Contract field validation
 const validMsg=[{from:'client',date:'2026-01-01',text:'Hello'}];
 assert.ok(A.checkInput({messages:validMsg}),'rejects missing contract');
 assert.ok(A.checkInput({contract:{...P.contract,price:0},messages:validMsg}),'rejects price = 0');
 assert.ok(A.checkInput({contract:{...P.contract,price:-1000},messages:validMsg}),'rejects negative price');
 assert.ok(A.checkInput({contract:{...P.contract,price:'free'},messages:validMsg}),'rejects non-number price');
 assert.ok(A.checkInput({contract:{...P.contract,hourlyRate:0},messages:validMsg}),'rejects hourlyRate = 0');
 assert.ok(A.checkInput({contract:{...P.contract,hourlyRate:-500},messages:validMsg}),'rejects negative hourlyRate');
 assert.ok(A.checkInput({contract:{...P.contract,revisionRounds:NaN},messages:validMsg}),'rejects NaN revisionRounds');
 assert.ok(A.checkInput({contract:{...P.contract,revisionRounds:'none'},messages:validMsg}),'rejects non-numeric revisionRounds');
 assert.strictEqual(A.checkInput({contract:{...P.contract,revisionRounds:0},messages:validMsg}),null,'accepts revisionRounds = 0');
 assert.ok(A.checkInput({contract:{...P.contract,deliverables:[]},messages:validMsg}),'rejects empty deliverables');
 assert.ok(A.checkInput({contract:{...P.contract,deliverables:'website'},messages:validMsg}),'rejects non-array deliverables');

 // Messages list validation
 assert.ok(A.checkInput({contract:P.contract,messages:null}),'rejects null messages');
 assert.ok(A.checkInput({contract:P.contract,messages:'hello'}),'rejects non-array messages');
 assert.ok(A.checkInput({contract:P.contract,messages:[]}),'rejects empty messages list');
 const msg60=Array(60).fill(validMsg[0]);
 assert.strictEqual(A.checkInput({contract:P.contract,messages:msg60}),null,'accepts boundary of 60 messages');
 const msg61=Array(61).fill(validMsg[0]);
 assert.ok(A.checkInput({contract:P.contract,messages:msg61}),'rejects > 60 messages');

 // Message content validation
 assert.ok(A.checkInput({contract:P.contract,messages:[null]}),'rejects null message element');
 assert.ok(A.checkInput({contract:P.contract,messages:[{from:'client',date:'2026-01-01'}]}),'rejects missing text');
 assert.ok(A.checkInput({contract:P.contract,messages:[{from:'client',date:'2026-01-01',text:123}]}),'rejects non-string text');
 assert.strictEqual(A.checkInput({contract:P.contract,messages:[{from:'client',date:'2026-01-01',text:'a'.repeat(1000)}]}),null,'accepts text length exactly 1000');
 assert.ok(A.checkInput({contract:P.contract,messages:[{from:'client',date:'2026-01-01',text:'a'.repeat(1001)}]}),'rejects text length > 1000');
 assert.strictEqual(A.checkInput({contract:P.contract,messages:[{from:'freelancer',date:'2026-01-01',text:'Acknowledged'}]}),null,'accepts freelancer as sender');
 assert.ok(A.checkInput({contract:P.contract,messages:[{from:'bot',date:'2026-01-01',text:'hi'}]}),'rejects invalid sender');
 assert.ok(A.checkInput({contract:P.contract,messages:[{from:'client',date:'',text:'hi'}]}),'rejects empty date');
 assert.ok(A.checkInput({contract:P.contract,messages:[{from:'client',text:'hi'}]}),'rejects missing date');

 // Language field validation
 assert.strictEqual(A.checkInput({...P, language:'en'}), null, 'accepts language: en');
 assert.strictEqual(A.checkInput({...P, language:'roman-ur'}), null, 'accepts language: roman-ur');
 assert.ok(A.checkInput({...P, language:'ur'}), 'rejects unsupported language: ur');
 assert.ok(A.checkInput({...P, language:'fr'}), 'rejects unsupported language: fr');
 assert.ok(A.checkInput({...P, language:123}), 'rejects non-string language');

 // --- Project D (Roman Urdu chat) fake-model tests ---
 assert.ok(D && D.id === 'D', 'Project D exists in samples.json');
 const goodD = D.messages.flatMap((m,i)=>m.expected&&m.expected.type!=='not_a_request'?[{message:i,type:m.expected.type,hours:m.expected.hours||0,quote:m.text,reason:'test'}]:[]);
 assert.strictEqual(goodD.length, 5, 'Project D has 5 actionable requests');

 // Analyze Project D
 let resD = await A.runAnalyze(D, scripted([{items: goodD}]));
 assert.ok(resD.ok, 'Project D analyze succeeded');
 assert.strictEqual(resD.summary.extraCost, 70000, 'Project D extra cost calculated as Rs 70,000');
 assert.strictEqual(resD.summary.revisionRounds, 2, 'Project D revision rounds counted as 2');
 assert.strictEqual(resD.summary.overRevisionsBy, 0, 'Project D over revisions is 0');

 // Draft Project D in Roman Urdu
 const goodDraftUrdu = 'Salam! Kaam ke updates ka shukriya. Payment gateway integration aur mobile app agreed scope se baahir hain. Inka total Rs 70,000 banta hai 35 ghantay ke hisaab se Rs 2,000 per hour par. Revision rounds 2 of 2 mukammal ho chuke hain. Kya main updated quote bhej doon?';
 let capturedPrompt = '';
 let draftD = await A.runDraft({...D, items: goodD, language: 'roman-ur'}, async (prompt) => {
  capturedPrompt = prompt;
  return { draft: goodDraftUrdu };
 });
 assert.ok(draftD.ok, 'Project D Roman Urdu draft succeeded');
 assert.strictEqual(draftD.summary.extraCost, 70000, 'Project D draft summary extraCost is 70000');
 assert.ok(capturedPrompt.includes('Roman Urdu'), 'draft prompt includes Roman Urdu instruction');
 assert.ok(capturedPrompt.includes('Rs 34,500') || capturedPrompt.includes('Latin digits'), 'draft prompt instructs Latin digits for money');

 // Verify that an invalid Roman Urdu draft omitting 'Rs' or with uncalculated numbers fails checkDraft
 const badDraftUrdu = 'Salam! Kaam ke updates ka shukriya. Payment gateway aur mobile app ke 70000 rupay banengay. Kya main quote bhej doon?';
 let badDraftRes = await A.runDraft({...D, items: goodD, language: 'roman-ur'}, scripted([{ draft: badDraftUrdu }]));
 assert.ok(!badDraftRes.ok, 'rejects Roman Urdu draft without properly formatted Rs amount');

 console.log('All agent tests passed.');
})().catch(e=>{console.error(e);process.exit(1)});
