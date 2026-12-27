# Merchant outcomes

Open Connect → Merchants. The issuer's directory and the reports answer different questions. The directory summarizes stated eligibility. Reports show how often other key holders said their credit posted.

1. Choose a catalog statement benefit. Review enrollment, purchase conditions, posting window and the issuer link.
2. Enter a public merchant name, a branch with city or a shop domain and the payment channel. Keep personal details out. Unlock a key in Plans, then select **Look up reported outcomes**. Editing the fields alone sends no request.
3. To contribute, identify the corresponding statement group and confirm that its location and channel match. Choose **Contribute this result**. Consent applies to this submission only.
4. Submit a correction for the same group to replace your earlier result. **Withdraw my reports** removes all of this key’s contributions after confirmation. Account deletion also removes them.

## What counts

The client checks the local wallet against the selected catalog rule and version. It requires one eligible imported purchase within the past 90 days, active coverage, and a full posted credit or an explicit issuer decline recorded in recovery after the posting deadline. Examples, manual entries, unresolved purchases, partial credits, reversals and uncertain matches stay local. A user identifies the branch and payment channel because the ledger does not store these details.

The percentage is full credits divided by resolved reports, rounded to one decimal. Each authenticated key counts once per group. Reports age out 90 days after submission. Below 20 current keys, the service returns no percentage or sample size. The fictional example never contributes. Keys are not verified people. Self-selection, inconsistent naming, delayed postings, fabricated data and changes to issuer rules can skew results. A reported rate cannot establish an individual’s eligibility.

## Privacy

The browser hashes a JSON array of scope, benefit ID, version, normalized merchant name, normalized branch and payment channel with SHA-256. Text normalization uses Unicode NFKC, lowercase, punctuation replaced with spaces and trimmed whitespace. A lookup sends the group hash with the account credential. A contribution adds explicit consent and a posted or declined flag. No merchant name, statement line, purchase amount, date, recovery note or receipt is sent in that request.

The hash is pseudonymous. Someone who knows possible inputs can infer a merchant by trying combinations. The service records a group-specific identifier and submission time and links up to 40 contributed groups to each key for withdrawal. The 90-day reporting period limits the aggregate. Older records can persist until another contribution rewrites the group or the user withdraws.

## Verification

Run the usual build first, then `node --test tests/outcomes.test.mjs` and `npx playwright test tests/outcomes.spec.mjs tests/connect.spec.mjs`. Tests use synthetic encrypted backups, local service fixtures and a 20,000-key benchmark.
