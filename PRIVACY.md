# How CardGuard uses data

**Saving a wallet, linking a bank and enabling daily checks are three separate choices.** Only the wallet snapshot is encrypted with your private sync key. With daily checks enabled, the CardGuard service can read your linked feed while your browser is closed. Family plans and merchant reports also use server-readable records.

## Free local tools

The ten calculators, ledger, CSV import, casebook, document review, recovery tracking and cost comparison work without an account. Your wallet stays in this tab until you refresh, close it or clear the workspace. Save an encrypted backup before leaving. The offline app and CLI need no cloud account.

Use aliases. Exclude card numbers, account IDs, passwords and sensitive notes. The app has no advertising tracker or analytics SDK. The web host receives ordinary request metadata. External links open the named provider.

- **Documents** reads pasted lines and supported files locally. CardGuard does not upload the source or call a remote OCR service. Review line numbers, categories, dates and amounts before accepting rows. Changing sections clears the review. Imported activity can be included in your next wallet save. The optional offline helper prints raw text to your terminal. Protect its scrollback.
- **Activity** discards CSV descriptions. Imported bank rows retain an internal matching ID, date, amount, direction, account and holder. If you approve a match, the wallet can also retain a benefit, group and transaction type. Check duplicate entries when using several sources.
- **Recovery** stores linked activity IDs, amounts, follow-up dates, decision status, confirmation method and any service cost you enter. It does not contact your issuer or collect the original decision letter. Stopping tracking leaves the transactions.
- **Alerts** appear in the app. Optional browser notifications use a generic message while the app is open. Others can see that CardGuard sent a notification. Disable alerts in the app or revoke site permission in your browser. Calendar exports may sync through your calendar provider.
- **Files and exports** use different protections. Wallet backups use Web Crypto with fresh salt and IV, PBKDF2-SHA256 at 600,000 iterations and AES-256-GCM. Choose a long unique passphrase. There is no passphrase reset. Saved scenarios include labels, dates, inputs and activity links. Edited drafts are omitted from backups. Comparison exports can include the current draft. Treat document summaries, recovery reports, downloaded drafts, calendars, clipboard contents and CLI files as sensitive plain text.

## Optional online features

| Action | What the service can read | Storage and retention |
| --- | --- | --- |
| Check a partner list or load the bank demo | Selected program or demo request. The issuer list search stays in the browser. | Public lists and fictional demo data can be cached in memory for 15 minutes. Demo import is disabled. |
| Create or unlock a key | A derived access credential sent over HTTPS. The original sync key stays in your tab and wherever you save it. | Private Vercel Blob storage holds the account record, plan state and timestamps until deletion. |
| Save to cloud | The browser encrypts the wallet including aliases, dates, activity, scenarios, recovery records and change history. The server sees the encrypted file, revision and update time. | One current snapshot per key. An explicit save replaces it. Other online features have their own storage described below. |
| Link SimpleFIN and fetch manually | A one-use setup token is exchanged for a read-only connection. Raw provider responses may include balances, names, holdings and descriptions. The service returns a limited preview with warnings. | Stores the encrypted access URL and last fetch time. Manual fetches process the response in memory. Leaving Bank feed clears the browser preview. |
| Start daily checks | With separate consent the server can access SimpleFIN without your key. It reads posted USD activity from the linked accounts. | A server key encrypts a second access URL copy and the latest successful preview, including account and transaction labels, matching IDs, dates, directions, amounts, available category codes and warnings. The service also records a job reference, timing, counts and status. A failed check leaves the last successful preview. Reviewing it does not erase it. |
| Use Family | Both adults see one category, allowance, estimates, assignment and follow-up status. No private wallets or account aliases are shared. | The organizer's record stores the board, membership, revision and invitation digest. The second record holds a membership reference. Invitations expire after 24 hours or first use. Ending the plan clears the board. A detached reference can remain until the next Family check. |
| Look up or contribute a merchant outcome | Lookup sends an authenticated hash of the benefit, version, merchant, branch and channel. A contribution adds consent and a posted or declined result. A guessed merchant can be matched to the hash. | Group-specific identifiers and report times support one result per key per group. Up to 40 groups are linked to a key. Reports count for 90 days. Older data may remain until another contribution rewrites the group or you withdraw. Results require 20 current keys. |
| Use Plans | Public previews require no payment details and never auto-renew. Production checkout is disabled. | In an isolated billing sandbox only, the test provider receives identifiers and the selected plan. The test record stores subscription state, dates and recent event IDs. See the [billing guide](https://github.com/shafics/credit-card-benefits-tracker/blob/main/docs/billing.md). |

With daily checks enabled, a visible unlocked tab checks status every five minutes. An open, visible Family planner checks for changes every 45 seconds and when you return. Neither action saves the wallet.

## Controls and deletion

1. **Lock** forgets this tab's connection key. **Privacy → Clear workspace** clears its wallet, undo history and session. These actions leave other tabs, downloads, online records and daily checks unchanged.
2. **Stop daily checks** removes scheduled access and the stored preview. **Disconnect** also removes the ordinary bank link. Revoke the grant separately [at SimpleFIN](https://bridge.simplefin.org/). Imported rows remain in wallets and backups.
3. **End preview** removes bank access and daily checks immediately. Natural expiry blocks new bank reads and cloud saves. The worker removes expired schedules when next processed. The original link can remain until disconnected. An organizer's expired Family plan pauses. Either adult can still leave. Snapshots remain available for download or deletion.
4. Use **Withdraw my reports** to remove contributions. Leave or revoke a Family plan to end shared access. A previously opened tab can display old details until refreshed.
5. **Cloud sync → Delete cloud data** removes the CardGuard account, snapshot, bank access, daily feed and contributions. It ends the shared plan without deleting the other adult's account. Keep the key until deletion succeeds. Copies already saved by others and external provider records remain under their control.

Anyone with your private sync key can access the snapshot, use the connection or delete the account. Keep it in a password manager. CardGuard cannot recover it. Share only invitation codes with the intended partner. Anyone with an unused valid code can claim the second seat. Never post keys, invitation codes, bank tokens or real statements in support requests.

The service requests no caching of private API responses and does not log request bodies in application code. Hosting and service providers have their own operational retention policies. A compromised host, browser extension or unlocked device can expose data. For maximum isolation, use the offline release.
