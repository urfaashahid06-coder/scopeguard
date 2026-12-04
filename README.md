# ScopeGuard

An AI agent that helps freelancers catch **scope creep**: client requests that go beyond what was agreed, before they become unpaid work.

You paste the agreed scope and the client chat. ScopeGuard finds the requests outside the agreement, counts the revision rounds used, calculates the extra cost, and drafts a polite change-request message. **Nothing is sent or saved until you approve it.**

## How the agent works
1. **LLM (Gemini):** reads the chat (English or Roman Urdu) and classifies each client request as in scope, revision, out of scope or unclear, with an exact quote and an hours estimate.
2. **Code:** checks the AI's work. Every quote must exist in the chat, and the hours must be sensible. Code counts revision rounds and calculates the cost.
3. **LLM:** drafts the message from the verified numbers.
4. **Code:** checks the draft states the real extra cost and invents no other amounts. If a check fails, the agent tries again once.
5. **Human gate:** you approve, edit or reject. Approved change requests are saved to a log.

## Status
Work in progress for the DevFest Pakistan 2026 Buildathon. Done: the deterministic checks (`core/scope.js`) with tests. Next: the Gemini endpoint, the approval screen and the database.

## Run the tests
```bash
node scripts/test-core.js
```

## Data
`data/samples.json` holds **synthetic** sample projects written for testing. They are not real clients.

## License
MIT