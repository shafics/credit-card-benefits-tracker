# Hosting CardGuard v2.0

The ten calculators, ledger, [document review](documents.md), recovery cases, reminders and cost comparison work locally. The static offline ZIP contains no backend credentials. A hosted installation adds provider lookups, sync, bank access, [Family](family.md), [merchant outcomes](outcomes.md) and optional daily checks.

## Deploy the dedicated project

1. Use Node 24 and `npm ci`. Run the [verification steps](verification.md) from a clean checkout. The build outputs static assets to `dist/` and archives to `release/`. Set the build revision through the deployment's commit metadata so `revision.txt` identifies the tested commit.
2. Attach a **private** Vercel Blob store to this project. Production uses the `live/` prefix and other environments use `test/`. Prefixes share a trust boundary under one token. Restrict deployments and previews to trusted maintainers. Use separate projects, storage and secrets for untrusted code or billing tests.
3. Deploy the static assets, `vercel.json`, `api/`, `server/` and locked production dependencies together. Preserve security headers and rule order. A prebuilt deployment still needs the server functions and cron configuration.
4. Route only `/skills/cards` and its descendants on depthfirst.dev to this project. Preserve paths, POST bodies, content type and the browser's Origin header. Allow the intended HTTPS origin in `api/cardguard.js`. Its defaults include the public site and the current deployment URL. Keep application, provider and scheduler credentials out of client code, build output and logs.

| Entry point | Purpose |
| --- | --- |
| `/skills/cards` and `/skills/cards/` | Static app and assets. Fragment routes such as `#documents` remain in the browser. |
| `POST /skills/cards/api` | Same-origin JSON requests to `api/cardguard.js`. Uses explicit credentials without cookies. Private responses request no caching. |
| `GET /api/monitor` | The dedicated project's authenticated server-side cron target. It does not need a public DepthFirst rewrite. |
| `POST /skills/cards/billing/webhook` | Signed raw test events for `api/billing.js` in a separately configured sandbox. Production billing is disabled. |

## Production configuration

Production has the following server variable names configured. Verify presence without revealing values. Configuration alone does not establish that a scheduled run or provider call succeeded.

| Variable | Role |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Private storage access for the functions. |
| `CARDGUARD_SCHEDULE_KEY` | Independent 32-byte key encoded as 64 lowercase hexadecimal characters. Encrypts scheduled provider access and the latest normalized feed. |
| `CRON_SECRET` | Independent bearer secret for authenticated scheduler requests. |

No Stripe credentials are configured in production. Public access starts with an optional 30-day Pro preview per private key, including Family. There is no payment, automatic renewal or verified one-trial-per-person enforcement. The optional `CARDGUARD_PRO_GRANTS` JSON object maps a plan reference to a later expiry in Unix milliseconds. It can extend Pro without extending Family beyond the initial preview. A reference alone cannot unlock a wallet. See [sandbox billing](billing.md) for the isolated test adapter. Live keys are rejected.

## Access, retention and limits

- The tab holds a random 256-bit sync key. Wallet encryption happens in the browser. A separate derived bearer authorizes server calls. Keep both private. Server-managed data is described in [Privacy](../PRIVACY.md).
- Store one encrypted snapshot per key, up to 2.1 MB raw. Cloud updates check the loaded snapshot revision and storage validator. On conflict, preserve the local wallet first, load the latest copy and reconcile. The [private store](https://vercel.com/docs/vercel-blob/security) uses the metadata ETag for conditional writes and deletes. A transformed HTTP response can have a different validator.
- The ordinary bank URL is sealed using the request credential with AES-GCM and a fresh IV. Daily checks create a separately encrypted copy. Protect the scheduler key across deployments. Changing it without migrating or disabling previous enrollments leaves those schedules unreadable. Stop and re-enroll affected links after a planned change.
- Family records and merchant outcomes are outside the encrypted snapshot. Restrict administrator access. Confirm withdrawal, board revocation, membership cleanup and cloud deletion. Natural expiry alone leaves the snapshot and ordinary bank link in place.
- Per-instance request limits are best effort. Monitor traffic and storage costs, apply platform-wide abuse controls and review retention before expanding access. Avoid request-body logging, including at proxies.

## Daily bank worker

The configured schedule is 10:15 UTC daily. Enrollment requires a linked account, current Pro access, both scheduler variables and separate consent. Missing authorization returns HTTP 403. The worker lists job references in batches of 12 and conditionally reserves a refresh before reaching SimpleFIN. Each attempt uses the hourly refresh slot shared with manual requests. A recent manual refresh can cause that day's check to be skipped.

A successful run replaces the previous preview. A failed provider request preserves the previous successful preview and marks the latest attempt failed. The worker never writes ledger activity. The user reviews rows before import. Stopping daily checks, unlinking, ending the preview or deleting the key removes scheduled access. A worker run clears expired schedules before fetching.

Monitor aggregate counts for checked, failed, expired, skipped and removed jobs. HTTP 503 signals failed or incomplete processing. The function has a 60-second limit and stops paging after about 48 seconds. A later invocation starts at the beginning. Investigate repeated failures and unprocessed jobs before scaling. Never include transaction details in alerts. A visible unlocked tab checks enabled monitor status every five minutes. Optional browser alerts require an open app.

## Provider behavior

- [SimpleFIN guide](https://beta-bridge.simplefin.org/info/developers) and [protocol](https://www.simplefin.org/protocol.html). Only supported HTTPS Bridge hosts and paths are accepted. Redirects are rejected. Request 30 days of posted USD transactions, up to 60 accounts and 1,500 rows per preview. Provider delays, quotas and incomplete responses can affect results. Check warnings and UTC dates against statements. Request a fresh setup token if needed and revoke old grants separately through SimpleFIN.
- Imported rows enter review unless the user approves a unique supported benefit match. Check reversals, ambiguous inflows, CSV overlap, relinks and provider ID changes. The scheduled change count compares the latest two previews. It does not establish a missed credit.
- [Hilton resort list](https://www.hilton.com/en/p/hilton-honors/resort-credit-eligible-hotels/) and [US Gold benefits](https://www.americanexpress.com/en-us/account/get-started/gold/explore-benefits). Public responses and fictional bank demos may be cached for 15 minutes. Missing list markers or source errors return unavailable. Check the listed location, billing channel and current issuer terms independently. The dated 35-rule directory and self-reported merchant outcomes are separate sources.

Follow the [release checks and rollback procedure](verification.md) before promoting the dedicated deployment.
