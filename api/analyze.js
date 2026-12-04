// System instructions are prepended directly to the user prompt string (no systemInstruction in Gemini API payload).
const { callModel } = require('./_model.js');
const { checkInput, runAnalyze } = require('../lib/agent.js');

module.exports = async (req, res) => {
  if (typeof res.status !== 'function') {
    res.status = (code) => { res.statusCode = code; return res; };
  }
  if (typeof res.json !== 'function') {
    res.json = (data) => {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json');
      }
      res.end(JSON.stringify(data));
      return res;
    };
  }

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST only' });
  }

  try {
    let b = req.body;
    if (typeof b === 'string') {
      try { b = JSON.parse(b); } catch (e) { b = {}; }
    } else if (!b && typeof req.on === 'function') {
      b = await new Promise((resolve) => {
        let raw = '';
        req.on('data', chunk => { raw += chunk; });
        req.on('end', () => {
          try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { resolve({}); }
        });
        req.on('error', () => resolve({}));
      });
    }

    const bad = checkInput(b);
    if (bad) return res.status(400).json({ error: bad });

    const result = await runAnalyze(b, callModel);
    return res.status(200).json(result);
  } catch (err) {
    console.error('analyze failed:', err.message);
    return res.status(500).json({ error: err.message || 'Something went wrong. Please try again.' });
  }
};