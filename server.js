const http = require('http');
const fs = require('fs');
const path = require('path');

// Load environment variables from .env.local if present
const envPath = path.join(__dirname, '.env.local');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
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

// Statically require handlers so Vercel's bundler (@vercel/nft) traces and includes them in the deployment
function loadModule(loader, name) {
  try {
    return { fn: loader(), error: null };
  } catch (err) {
    console.error(`Failed loading ${name}:`, err.message);
    return { fn: null, error: err };
  }
}

const analyzeMod = loadModule(() => require('./api/analyze.js'), './api/analyze.js');
const draftMod = loadModule(() => require('./api/draft.js'), './api/draft.js');
const saveMod = loadModule(() => require('./api/save.js'), './api/save.js');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

async function runApiHandler(mod, req, res) {
  if (!mod.fn) {
    return res.status(500).json({
      error: 'API module failed to initialize',
      details: mod.error ? mod.error.message : 'Unknown error'
    });
  }
  try {
    await mod.fn(req, res);
  } catch (err) {
    console.error('API handler error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: err.message || 'Internal handler error' });
    }
  }
}

const handler = async (req, res) => {
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    const pathname = parsed.pathname;
    const query = Object.fromEntries(parsed.searchParams.entries());

    if (typeof res.status !== 'function') {
      res.status = (code) => {
        res.statusCode = code;
        return res;
      };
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
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      return res.end();
    }

    if (pathname === '/api/health' && req.method === 'GET') {
      return res.status(200).json({
        ok: true,
        model: process.env.GEMINI_MODEL || 'Not Set',
        hasKey: !!process.env.GEMINI_API_KEY
      });
    }

    if (pathname === '/api/samples' && req.method === 'GET') {
      const samplesPath = path.join(__dirname, 'data', 'samples.json');
      if (fs.existsSync(samplesPath)) {
        return res.status(200).json(JSON.parse(fs.readFileSync(samplesPath, 'utf8')));
      }
      return res.status(404).json({ error: 'samples.json not found' });
    }

    const targetMod =
      pathname === '/api/analyze' ? analyzeMod :
      pathname === '/api/draft' ? draftMod :
      pathname === '/api/save' ? saveMod : null;

    if (targetMod) {
      req.query = req.query || query;

      if (req.method === 'GET') {
        return await runApiHandler(targetMod, req, res);
      }

      if (req.body !== undefined && req.body !== null && typeof req.body === 'object') {
        return await runApiHandler(targetMod, req, res);
      }

      await new Promise((resolve) => {
        let rawBody = '';
        req.on('data', (chunk) => {
          rawBody += chunk;
          if (rawBody.length > 1e6) {
            req.destroy();
          }
        });
        req.on('end', async () => {
          try {
            req.body = rawBody ? JSON.parse(rawBody) : {};
          } catch (e) {
            req.body = rawBody;
          }
          await runApiHandler(targetMod, req, res);
          resolve();
        });
        req.on('error', resolve);
      });
      return;
    }

    let filePath = '';
    if (pathname === '/' || pathname === '/index.html') {
      filePath = path.join(__dirname, 'public', 'index.html');
    } else if (pathname.startsWith('/public/')) {
      filePath = path.join(__dirname, 'public', pathname.replace(/^\/public\//, ''));
    } else if (pathname.startsWith('/core/') || pathname.startsWith('/data/')) {
      filePath = path.join(__dirname, pathname);
    } else {
      filePath = path.join(__dirname, 'public', pathname);
    }

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        if (!res.headersSent) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain');
        }
        return res.end('404 Not Found');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      if (!res.headersSent) {
        res.setHeader('Content-Type', contentType);
      }

      const stream = fs.createReadStream(filePath);
      stream.on('error', (streamErr) => {
        console.error('Static stream error:', streamErr);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.end('Error reading file');
        }
      });
      stream.pipe(res);
    });
  } catch (err) {
    console.error('Unhandled handler error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
    }
  }
};

if (require.main === module && !process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  const server = http.createServer(handler);
  server.listen(PORT, () => {
    console.log(`================================================`);
    console.log(` ScopeGuard server active at http://localhost:${PORT}`);
    console.log(` Plain Node.js • Model: ${process.env.GEMINI_MODEL || 'Not Set'}`);
    console.log(` API key detected: ${process.env.GEMINI_API_KEY ? 'Yes' : 'No'}`);
    console.log(`================================================`);
  });
}

module.exports = handler;
module.exports.handler = handler;
module.exports.app = handler;