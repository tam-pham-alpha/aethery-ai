# Design notes

## Choosing a server

One extension supports a configurable Server URL. Start with a single-user, self-hosted backend. A user can run it on a home server, NAS or VPS. No automatic upload to the project maintainers. Show the destination before pairing. Changing servers should require fresh consent and must never redirect queued records silently.

A local development instance can use localhost. A remote AI client still needs a secure route to that instance. An always-on server can answer queries while the browser is offline, up to the last successful sync. A managed cloud service is a future option only.

## What the AI receives

1. The extension filters visits locally before queueing them. Preview the import, exclude sensitive domains, strip query strings and fragments, and check titles and paths for sensitive values.
2. Send bounded batches to the selected server over authenticated HTTPS. Use separate device credentials and revocable AI client grants.
3. The assistant calls a read-only MCP tool on demand. Return only relevant, limited results. Self-hosting still shares those results with the requesting AI provider. Treat all retrieved metadata as untrusted.
4. Log client, tool, time, status and count without raw browsing records. Test pause, deletion and prevention of accidental reimports.

## Proposed delivery order

- Test ChatGPT connectivity with synthetic visits first. Check account eligibility, OAuth renewal and HTTPS or Secure MCP Tunnel availability.
- Build a vertical slice with WXT, TypeScript, Fastify, PostgreSQL and the official MCP SDK. Keep core logic independent of browser and AI provider. Start with Docker Compose and database search.
- Persist the queue in IndexedDB. Resume with Chrome Alarms, reconcile missed events and deduplicate by source and visit ID. Test worker shutdown, offline replay and partial deletion.
- Add dashboard controls, audit review and documented setup before expanding to bookmarks or additional clients.

## Open decisions

License (Apache-2.0 or AGPL-3.0), hosted offering, per-client scopes and multi-user support remain undecided. The original brief is a proposal, not a record of shipped features.

## References

- [Chrome history events](https://developer.chrome.com/docs/extensions/reference/api/history)
- [Extension worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- [Chrome Web Store data use](https://developer.chrome.com/docs/webstore/program-policies/limited-use)
- [ChatGPT MCP connections](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
