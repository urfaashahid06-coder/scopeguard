# ScopeGuard rules

- Plain Node on Vercel. No frameworks.
- Do NOT change core/scope.js. Use its functions for all checks and arithmetic.
- The AI classifies and drafts. Code validates and calculates. A human approves.
- Nothing is saved or sent before the user clicks Approve.
- Keys only from environment variables. Never print or commit them.
- Run `node scripts/test-core.js` after every change.
- Use clear commit messages: feat:, fix:, docs:.