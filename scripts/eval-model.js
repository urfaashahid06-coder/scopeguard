// Run: node scripts/eval-model.js
// Evaluates Gemini model with system instructions prepended to user prompt directly (no systemInstruction in Gemini API payload).
const fs = require('fs'), path = require('path');
const envPath = path.join(__dirname, '..', '.env.local');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx !== -1) {
      const k = trimmed.slice(0, idx).trim();
      const v = trimmed.slice(idx + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const { callModel } = require('../api/_model.js');
const { runAnalyze } = require('../lib/agent.js');
const { projects } = require('../data/samples.json');

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  console.log('Evaluating Gemini model against sample projects...\n');
  for (const p of projects) {
    console.log(`=== Project ${p.id}: ${p.title} ===`);
    try {
      let res;
      for (let retries = 0; retries < 4; retries++) {
        try {
          res = await runAnalyze(p, callModel);
          break;
        } catch (e) {
          if ((e.message && (e.message.includes('429') || e.message.includes('503'))) && retries < 3) {
            const delay = (retries + 1) * 4000;
            console.log(`Transient model status (${e.message.slice(0, 40)}...), waiting ${delay / 1000}s before retry...`);
            await sleep(delay);
            continue;
          }
          throw e;
        }
      }
      if (!res || !res.ok) {
        console.error(`Analysis failed for Project ${p.id}:`, res ? res.errors : 'No response');
        continue;
      }
      const itemMap = new Map((res.items || []).map(i => [i.message, i]));
      p.messages.forEach((m, idx) => {
        if (m.from !== 'client') return;
        const item = itemMap.get(idx);
        const exp = m.expected ? m.expected.type : '(none)';
        const got = item ? item.type : (m.expected && m.expected.type === 'not_a_request' ? 'not_a_request' : 'missed');
        const match = (got === exp) || (exp === '(none)' && !item);
        console.log(`Msg ${idx} [${match ? 'MATCH' : 'MISMATCH'}]: "${m.text}"`);
        console.log(`  Expected: ${exp}${m.expected && m.expected.hours ? ` (${m.expected.hours}h)` : ''}`);
        console.log(`  Got:      ${got}${item && item.hours ? ` (${item.hours}h)` : ''}${item && item.reason ? ` - ${item.reason}` : ''}`);
      });
      console.log(`Summary extraCost: got ${res.summary.extraCost} (expected ${p.expectedSummary.extraCost})\n`);
    } catch (err) {
      console.error(`Error evaluating project ${p.id}:`, err.message);
    }
    await sleep(2500);
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
