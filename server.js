// Zero-dependency local development server for ScopeGuard
// Serves static files and routes /api/analyze and /api/draft to existing Vercel-compatible endpoints.
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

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

// Handlers
const analyzeHandler = require('./api/analyze.js');
const draftHandler = require('./api/draft.js');
const saveHandler = require('./api/save.js');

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

const handler = async (req, res) => {
  const parsed = new URL(req.url, 'http://localhost');
  const pathname = parsed.pathname;
  const query = Object.fromEntries(parsed.searchParams.entries());

  // Enhance res with Vercel serverless helper methods if missing
  if (typeof res.status !== 'function') {
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
  }
  if (typeof res.json !== 'function') {
    res.json = (data) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
      return res;
    };
  }

  // Enable CORS for easy local and cross-origin testing
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  // Health check
  if (pathname === '/api/health' && req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      model: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
      hasKey: !!process.env.GEMINI_API_KEY
    });
  }

  // Samples endpoint
  if (pathname === '/api/samples' && req.method === 'GET') {
    const samplesPath = path.join(__dirname, 'data', 'samples.json');
    if (fs.existsSync(samplesPath)) {
      return res.status(200).json(JSON.parse(fs.readFileSync(samplesPath, 'utf8')));
    }
    return res.status(404).json({ error: 'samples.json not found' });
  }

  // API endpoints
  if (pathname === '/api/save' && req.method === 'GET') {
    req.query = req.query || query;
    return saveHandler(req, res);
  }

  if (pathname === '/api/analyze' || pathname === '/api/draft' || pathname === '/api/save') {
    // If req.body is already present (e.g. pre-parsed by Vercel serverless runtime)
    if (req.body !== undefined && req.body !== null && typeof req.body === 'object') {
      req.query = req.query || query;
      if (pathname === '/api/analyze') return analyzeHandler(req, res);
      if (pathname === '/api/draft') return draftHandler(req, res);
      if (pathname === '/api/save') return saveHandler(req, res);
    }

    let rawBody = '';
    req.on('data', chunk => {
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

      req.query = req.query || query;
      if (pathname === '/api/analyze') {
        return analyzeHandler(req, res);
      }
      if (pathname === '/api/draft') {
        return draftHandler(req, res);
      }
      if (pathname === '/api/save') {
        return saveHandler(req, res);
      }
    });
    return;
  }

  // Static file routing: make sure public/ static files resolve using path.join(__dirname, 'public')
  const publicDir = path.join(__dirname, 'public');
  let filePath = '';
  if (pathname === '/' || pathname === '/index.html') {
    filePath = path.join(__dirname, 'public', 'index.html');
  } else if (pathname.startsWith('/public/')) {
    filePath = path.join(__dirname, 'public', pathname.replace(/^\/public\//, ''));
  } else if (pathname.startsWith('/core/')) {
    filePath = path.join(__dirname, pathname);
  } else if (pathname.startsWith('/data/')) {
    filePath = path.join(__dirname, pathname);
  } else {
    filePath = path.join(__dirname, 'public', pathname);
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain');
      return res.end('404 Not Found');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
};

// Only call .listen(...) when running locally (if (require.main === module) or if (!process.env.VERCEL))
if (require.main === module) {
  if (!process.env.VERCEL) {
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
}

// Export the HTTP request handler for Vercel serverless deployment (module.exports = handler or module.exports = app)
module.exports = handler;
module.exports.handler = handler;
module.exports.app = handler;
