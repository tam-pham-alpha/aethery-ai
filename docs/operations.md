# Local MVP operations

## Data flow

Chrome alarms trigger incremental history scans approximately once a minute. The worker splits dense time windows, retrieves individual local visits, excludes private or unsupported URLs, removes query strings and fragments, and stores sanitized batches of at most 100 visits in IndexedDB. It uses a saved time checkpoint, retries failed sends with backoff and refuses HTTP redirects. PostgreSQL deduplicates by Chrome visit ID for a **single** profile. Do not share a database between profiles. The extension does not read page contents, cookies or form fields.

The preview samples up to ten filtered URLs from 100 recent candidates. It is not an exhaustive list. Filtering is heuristic. Hostnames, paths and titles may still reveal private data. Prefer an explicit domain allowlist. Domain rules include subdomains. Only grant access to a trusted destination. The device token and queue live in the local browser profile without additional encryption. Extension host permissions can cover more ports than the configured URL. Remove unused permissions in Chrome.

Pause stops future scheduled scans and deliveries. Already running work may finish. Resume catches up on the paused period. To change server or rules, disconnect, review pending jobs first, then preview and consent again. Disconnect clears local jobs, including pending deletions. It does not erase remote data or revoke browser permissions. Reconnecting can import the selected period again.

Chrome deletion events are best effort. Removal of one cleaned URL can remove multiple query variants. Clearing all Chrome history queues a complete server wipe. Offline deletions take effect on delivery, so confirm in the dashboard. Browser events missed during uninstall or permission loss cannot be recovered reliably. Delete directly in the dashboard if needed. URL hashes with a deletion cutoff block stale retries for the retention period. A full wipe preserves a global cutoff. Old visits expire after 90 days by default. Shortening retention purges immediately. Database backups and audit rows have independent lifetimes. Audit entries contain tool, role, time, result count and status, without queries or raw visit records.

## API surface

All protected routes use separate bearer credentials. Revoking device access also stops device deletions. Turning access back on restores the same token. For permanent revocation replace the corresponding token with a new random value in the private environment, recreate the API container and reconnect that client. Keep the database password unchanged.

| Role | Method and path | Purpose |
| --- | --- | --- |
| Public | GET /health | Database readiness |
| Device | POST /api/v1/device/batch | Insert filtered visits |
| Device | DELETE /api/v1/device/history | Mirror Chrome removals |
| Admin | POST /api/v1/history/search | Search by substring, date or domain |
| Admin | DELETE /api/v1/history | Remove URLs or all visits |
| Admin | GET /api/v1/sync/status | Counts, access settings and audit |
| Admin | PATCH /api/v1/settings | Update retention and access |
| AI | POST /mcp | Stateless Streamable HTTP |

Tools are search_history, get_recent_visits, get_domain_history and get_browsing_stats. Use UTC ISO timestamps with an inclusive lower bound and exclusive upper bound. Pages default to ten visits and cap at fifty. Pass nextCursor as cursor for the next page. Offset pagination may shift during imports. Stats cover the selected interval, with at most ten top domains and 31 active days. Metadata is untrusted. AI providers receive returned results. Browser-origin MCP requests are rejected. This local transport has no OAuth discovery or automatic ChatGPT registration.

## Manual checks before real use

1. Use a disposable profile. Verify that preview does not send records. Include blocked domains, URL parameters and a mock sign-in path.
2. Enable sync, verify clean links and timestamps in the dashboard, then restart Chrome and confirm counts remain stable.
3. Pause, add synthetic visits, resume with the server offline, restart the worker, restore the server and check replay.
4. Remove one URL, then clear synthetic records. Retry the original import and verify deletion cutoffs.
5. Disable AI access and verify denial. Change server only after disconnecting and verify pending jobs never follow.
6. Test any target provider separately with synthetic data before trusting a live profile. Review HTTPS routing, token rotation, backups, audit retention and provider authorization first.

## Default destination and popup

The home screen starts with a local preview. The sliders button opens Settings. Aethery is preselected. To configure a distribution, set AETHERY_SERVER_URL to the verified HTTPS origin of the Aethery API when running npm run build. Never embed a device token in a build. Without that origin the default stays preview-only. Settings → Custom server remains available for self-hosting. Changing the server clears the pending token. Done stores pending settings and the device token locally in IndexedDB. Active connections keep their original destination across upgrades.

Preview requests the history permission only. Starting sync requires a device token, an explicit click after reviewing the destination, and a host permission. The current backend is single-user. Do not distribute one shared server credential or database to unrelated users.
