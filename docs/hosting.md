# CardGuard v1.2 hosting and verification

## Components

The static app and offline tools use Node 24 for builds. The hosted version also requires a Node function at `api/cardguard.js`, modules under `server/`, the pinned npm dependencies and a **private** Vercel Blob store. Attach the private store to this dedicated project through Vercel. The deployment receives the storage connection through environment variables. Do not expose it in client code. Keep the project and its previews restricted to trusted maintainers. Production uses a separate pathname prefix from previews. For untrusted changes use an entirely separate project and store.

Install with `npm ci`. Run the README tests and build. Deploy the project including `vercel.json`, the function and its imports. A prebuilt deployment may use the same dist assets with a production dependency install and no second build. Forward both GET and POST under /skills/cards. Set the exact permitted origin in the function if deploying on your own domain. All API calls use same-origin JSON POST with no cookies. The offline ZIP runs only the local tools. It has no backend or storage secrets.

## Access and limits

The client holds a random 256-bit key in memory. It uses the existing encrypted backup format for snapshots and derives a separate bearer credential for requests. Possession of this credential grants server access. Do not log it. Provider access secrets use AES-GCM under the bearer with random IVs. Cloud updates check both the user's loaded snapshot revision and the private store's conditional write validator. A stale tab must download the latest version first. Use the storage metadata validator for conditional operations. A compressed HTTP response can have a different ETag.

Free tools require no signup. Pro grants a key-scoped 30-day preview. A server-side operator can optionally extend access by setting CARDGUARD_PRO_GRANTS to a JSON object mapping the plan reference displayed in Cloud sync to a UTC expiry in Unix milliseconds, then redeploying. A reference alone cannot access a wallet. No payment provider is activated. The preview is per key, without verified user identity. It cannot enforce one trial per person. Do not treat it as paid subscription enforcement.

Cap cloud snapshots at 2.1 MB raw, individual previews at 1,500 transactions and 60 USD accounts. In-process throttles are best-effort per instance. Deploy platform-wide rate limits, budget alerts and abuse monitoring before expanding traffic. Set an appropriate retention schedule and complete a privacy and security review before offering paid access.

## Provider behavior

- [SimpleFIN guide](https://beta-bridge.simplefin.org/info/developers) and [protocol](https://www.simplefin.org/protocol.html). One connection can include multiple authorized institutions. Only the HTTPS Bridge and beta Bridge hosts and expected paths are supported. Redirects are rejected. Fetch up to 30 days of posted USD rows, at most hourly per link. Each attempt uses a refresh slot. Quotas, coverage and source delays vary. Allow time for data to appear. Unlink and get a fresh setup token if the old grant stops working. Never ask a user for tokens or passwords over chat.
- Imported rows are unclassified. No inference that an inflow represents an issuer benefit. Stable provider transaction IDs avoid exact repeats. Manually check CSV overlap, relinks, changed provider IDs, corrections, postings outside the window and reversals. Check UTC dates against the issuer statement.
- [Hilton resort list](https://www.hilton.com/en/p/hilton-honors/resort-credit-eligible-hotels/) and [US Gold benefits](https://www.americanexpress.com/en-us/account/get-started/gold/explore-benefits). Retrieve public pages, parse the relevant lists and expose links with timestamps. Missing markers, small lists or source errors return unavailable. Lists may be incomplete or change format. A brand match cannot guarantee a branch, merchant category, rate, channel or credit. The separate 35-rule directory remains a dated local reference.
- [Storage SDK](https://vercel.com/docs/vercel-blob/using-blob-sdk) and [private access](https://vercel.com/docs/vercel-blob/security). Keep access tokens, request bodies and customer data out of logs and source control.

## Release checks

CI uses fixture responses and an in-memory storage double for deterministic provider tests. Live smoke tests should use the provider's fictional demo, two separate browser contexts with a synthetic wallet, and private cloud storage. Verify a second save, stale conflict, downgrade, deletion and rejected access after deletion. Test the two public lists and confirm that local searches are absent from network requests. Do not use real financial records for release tests. Verify both URL forms, all static bytes and the revision file, then verify the published ZIP checksums. Roll back only the dedicated CardGuard deployment if needed. Never roll back other DepthFirst products.
