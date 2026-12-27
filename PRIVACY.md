# How CardGuard uses data

## Free local tools

The calculator, personal ledger, CSV importer, offline CLI and casebook run locally. No analytics SDK or advertising tracker. Your in-tab wallet is lost on reload unless you save an encrypted file or choose cloud sync. The web host receives ordinary request metadata. External links open the named provider. Use only aliases. Exclude card numbers, account IDs, passwords and sensitive notes. CSV descriptions are discarded from the ledger. Duplicate detection identifiers are internal matching aids.

Encrypted files use Web Crypto with a fresh salt and IV, PBKDF2-SHA256 at 600,000 iterations and AES-256-GCM. Use a long unique passphrase. CardGuard cannot recover a lost passphrase. Saved scenarios include labels, dates, inputs and links to ledger events. A comparison export includes the current draft in plain text. Draft edits are omitted from backups. Other downloads, calendar files, clipboard entries, local CLI files and shared devices need your own protection.

## Optional online features

| Action | Data sent or processed | Retention |
| --- | --- | --- |
| Check live list | Program selection to CardGuard. The service retrieves the issuer or brand list. Matching is local. | Public results can be cached in memory for 15 minutes. |
| Load bank demo | The server uses SimpleFIN's published demo. | Only fictional data, cached in memory for up to 15 minutes. Import is disabled. |
| Create or unlock | A derived access credential is sent over HTTPS. The browser generates a high-entropy sync key and does not send the original key. | A private Vercel Blob record in the US contains plan timestamps and state. The key stays in tab memory and wherever you choose to save it. |
| Save to cloud | Wallet encrypted in the browser. Includes aliases, dates, activity, scenarios and change history. | One current snapshot per key, replaced on explicit save. No automatic upload. |
| Link a bank | An optional one-use SimpleFIN Bridge token goes to the server, which exchanges it for read-only access. Never enter bank credentials. | A separate encrypted access URL and last fetch time are stored with the record. The server can decrypt the provider URL during an authorized request. Bank linking is separate from wallet encryption. |
| Fetch transactions | The service processes provider data in memory, potentially including balances, names, holdings, descriptions and transactions. It returns account labels, limited transaction details and provider warnings. | The server does not archive responses from personal feeds. Preview clears when leaving Bank feed. Selected rows enter the local wallet as date, direction, amount, internal matching ID, account and holder. Labels and category codes are preview only. |

Anyone with the private sync key can access or delete the snapshot and use the connection. Save the key in a password manager. The app cannot reset it. An unlocked device, a compromised host or a malicious extension can expose data. For maximum isolation use the offline release and avoid online features. The server returns no-store headers and the application has no request-body logging. Hosting and service providers have their own operational retention policies.

## Controls and deletion

- **Lock** forgets the active key in this tab. Use **Privacy → Clear workspace** to discard this tab's wallet, undo history and session. This cannot erase files or other open tabs.
- **Disconnect** removes the stored bank link. Also disable the grant [at SimpleFIN](https://bridge.simplefin.org/). Imported rows and snapshots remain until removed or replaced.
- **End preview** drops the link and ends Pro immediately. Natural expiry blocks new bank fetches, new links and cloud writes. You can still unlock, retrieve the snapshot, disconnect or delete. Expiry alone does not delete data.
- **Delete cloud data** removes the CardGuard record including the encrypted wallet and bank link. It does not revoke access at the provider. Records persist until deleted. Keep the key until deletion is confirmed. No remote deletion of existing downloads or offline copies.
- Avoid entering personal activity into the demo. Never include private files, tokens, keys or real statements in GitHub issues.
