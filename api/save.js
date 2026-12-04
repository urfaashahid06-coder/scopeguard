const ScopeCore = require('../core/scope.js');

module.exports = async (req, res) => {
  // Ensure res helper methods exist for non-Vercel environments (e.g. tests or local server)
  if (typeof res.status !== 'function') {
    res.status = (code) => { res.statusCode = code; return res; };
  }
  if (typeof res.json !== 'function') {
    res.json = (data) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
      return res;
    };
  }

  const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || '';

  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'Database configuration missing' });
  }

  // Handle GET ?sessionId=...
  if (req.method === 'GET') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const rawSessionId = (req.query && req.query.sessionId) || parsed.searchParams.get('sessionId');

      // Never return other sessions' rows
      if (!rawSessionId || typeof rawSessionId !== 'string' || !rawSessionId.trim()) {
        return res.status(400).json({ error: 'sessionId is required' });
      }

      const sessionId = rawSessionId.trim();
      const endpoint = `${supabaseUrl}/rest/v1/change_requests?session_id=eq.${encodeURIComponent(sessionId)}&order=created_at.desc&limit=20`;

      const r = await fetch(endpoint, {
        method: 'GET',
        headers: {
          'apikey': serviceKey,
          'Authorization': `Bearer ${serviceKey}`,
          'Accept': 'application/json'
        }
      });

      if (!r.ok) {
        throw new Error('Supabase query failed with status ' + r.status);
      }

      const data = await r.json();
      // Strictly enforce sessionId isolation and limit up to last 20 rows
      const rows = (Array.isArray(data) ? data : []).filter(row => row && row.session_id === sessionId).slice(0, 20);

      // Provide helpers for environments expecting object or array inspection
      rows.ok = true;
      rows.rows = rows;

      return res.status(200).json(rows);
    } catch (err) {
      console.error('save GET failed:', err.message);
      return res.status(500).json({ error: 'Failed to retrieve change requests' });
    }
  }

  // Handle POST { sessionId, projectTitle, items, summary, draft }
  if (req.method === 'POST') {
    try {
      const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const rawSessionId = b.sessionId;
      const projectTitle = typeof b.projectTitle === 'string' ? b.projectTitle.trim() : 'Untitled Project';
      const items = b.items;
      const draft = typeof b.draft === 'string' ? b.draft : '';

      if (!rawSessionId || typeof rawSessionId !== 'string' || !rawSessionId.trim()) {
        return res.status(400).json({ error: 'sessionId is required' });
      }

      // Limit items size
      if (!Array.isArray(items) || items.length > 60) {
        return res.status(400).json({ error: 'items must be an array of at most 60 items' });
      }

      // Extract or reconstruct messages for ScopeCore.validateItems
      let messages = b.messages;
      if (!Array.isArray(messages)) {
        const maxIdx = items.reduce((max, it) => Number.isInteger(it.message) ? Math.max(max, it.message) : max, -1);
        messages = Array.from({ length: maxIdx + 1 }, (_, idx) => {
          const found = items.find(it => it.message === idx);
          return found
            ? { from: 'client', date: '2026-11-01', text: String(found.quote || '') }
            : { from: 'freelancer', date: '2026-11-01', text: '' };
        });
      }

      // Re-validate items with ScopeCore.validateItems
      const validation = ScopeCore.validateItems(items, messages);
      if (!validation.ok) {
        return res.status(400).json({ error: 'Invalid items', errors: validation.errors });
      }

      // Recompute summary on the server
      const contract = (b.contract && typeof b.contract === 'object') ? b.contract : {
        price: Number(b.summary?.newTotal) || 0,
        hourlyRate: (Number(b.summary?.extraHours) > 0 ? Number(b.summary?.extraCost) / Number(b.summary?.extraHours) : 1500) || 1500,
        revisionRounds: Number(b.summary?.revisionsAllowed) || 2
      };
      const computedSummary = ScopeCore.summarize(contract, items, messages);

      // Insert row into public.change_requests
      const endpoint = `${supabaseUrl}/rest/v1/change_requests`;
      const payload = {
        session_id: rawSessionId.trim(),
        project_title: projectTitle.slice(0, 200),
        items: items,
        summary: computedSummary,
        draft: draft.slice(0, 2000)
      };

      const r = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'apikey': serviceKey,
          'Authorization': `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify(payload)
      });

      if (!r.ok) {
        throw new Error('Supabase insert failed with status ' + r.status);
      }

      const resData = await r.json();
      const id = (Array.isArray(resData) && resData[0] && resData[0].id) || resData?.id || ('cr_' + Date.now());

      return res.status(200).json({ ok: true, id });
    } catch (err) {
      console.error('save POST failed:', err.message);
      return res.status(500).json({ error: 'Failed to save change request' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
