// The only place that talks to Gemini. Returns parsed JSON.
// Env: GEMINI_API_KEY, GEMINI_MODEL (copy the model id from AI Studio's sample code).
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function callModel(prompt, { system } = {}) {
  const key = process.env.GEMINI_API_KEY;
  const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  if (!key) throw new Error('Set GEMINI_API_KEY');

  const userPrompt = system ? (system + '\n\n' + prompt) : prompt;
  const candidateModels = [primaryModel];
  if (!candidateModels.includes('gemini-3.5-flash-lite')) candidateModels.push('gemini-3.5-flash-lite');
  if (!candidateModels.includes('gemini-3.5-flash')) candidateModels.push('gemini-3.5-flash');

  let lastError = null;

  for (const model of candidateModels) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0 }
          })
        });

        if (r.ok) {
          const j = await r.json();
          const t = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(p => p.text || '').join('');
          return JSON.parse(t.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim());
        }

        const errText = (await r.text()).slice(0, 300);
        lastError = new Error(`Model error ${r.status} (${model}): ${errText}`);

        // If transient rate-limit (429) or server unavailable (503), wait with exponential backoff before retry
        if ((r.status === 429 || r.status === 503) && attempt < 2) {
          await sleep((attempt + 1) * 2000);
          continue;
        }

        // If quota exhausted (429) or model incompatibility/not found (404/400), try fallback model
        break;
      } catch (err) {
        lastError = err;
        if (attempt < 2) {
          await sleep((attempt + 1) * 1500);
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error('All model attempts failed');
}

module.exports = { callModel };