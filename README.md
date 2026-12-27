# CardGuard · Credit Card Benefits Tracker

**Could an $80 price drop cost you $220?** A fictional $600 prepaid stay received a $300 credit. The same room is now $520. If canceling reverses the old credit and the replacement earns nothing, you'd pay $520 instead of $300. If a fresh $300 credit applies, you'd pay $220 and save $80.

[Try the calculator](https://depthfirst.dev/skills/cards) · [Explore a household](https://depthfirst.dev/skills/cards#demo) · [Download the offline app, CLI and agent skill](https://github.com/shafics/credit-card-benefits-tracker/releases/tag/v2.0.0)

![CardGuard with an editable hotel price and credit comparison](docs/preview.png)

## CardGuard v2.0

[Follow a $10 correction](https://depthfirst.dev/skills/cards#recovery-demo) · [Review a document](https://depthfirst.dev/skills/cards#documents) · [Merchant checks](https://depthfirst.dev/skills/cards#verify) · [Bank demo](https://depthfirst.dev/skills/cards#bank) · [Plans](https://depthfirst.dev/skills/cards#plans)

Try **Track missing credit → I contacted the issuer → Simulate $10 posting** in the fictional example. The dashboard still shows $0 in documented corrections. Confirm the secure message to see $10, then simulate a reversal. The case reopens and the total returns to $0.

| What you can do | Free | Pro | Family |
| --- | --- | --- | --- |
| All ten calculators, wallet, CSV import, backups and saved decisions | Yes | Yes | Yes |
| [Local review of a receipt, statement or hotel bill](docs/documents.md) | Yes | Yes | Yes |
| Missing credit tracking, ordinary postings, documented corrections and downloadable monthly summary | Yes | Yes | Yes |
| In-app reminders and optional browser alerts while open | Yes | Yes | Yes |
| Issuer directory checks and live fictional SimpleFIN demo | Yes | Yes | Yes |
| [Opt-in merchant outcomes](docs/outcomes.md) | With a key | Yes | Yes |
| Bank link, scheduled feed, match suggestions and encrypted cloud snapshot | — | Yes | Yes |
| [Two-person shared offer planner](docs/family.md) | Join by invitation | Join by invitation | Host or join |

Pro and Family are included in the 30-day preview. Planned annual prices are $49 and $79 respectively. The public app has **no paid checkout or automatic renewal**. [Stripe test setup](docs/billing.md) is limited to separately configured test environments. SimpleFIN is a separate provider and can have its own fee.

**What counts as recovered?** A new statement credit must be linked to the case after recorded contact. You must attest to the issuer’s written correction. CardGuard cannot independently validate the correspondence. The documented amount is already in net posted credits. Never add the two totals. Reversals or changed evidence can remove it. Compare documented amounts with your actual service cost in Recovery. For reliable results update the statement coverage and reporting date, and save a backup before closing your tab.

**Optional monitoring.** In Bank feed, grant daily access separately. A scheduled check keeps the latest encrypted feed on the server. You decide which entries to import. Approving matching applies only unambiguous candidates. Other rows need review. The background check never edits a wallet. Keep CardGuard open to receive browser alerts or export a calendar reminder for use outside the app. In Merchants, reported outcomes require at least 20 distinct reporting keys within 90 days. They are self-reports and do not determine eligibility.

### Connect only what you need

1. In **Connect → Merchants**, choose the benefit, enter a property such as Conrad Orlando, and check the list. The dated link shows the source. Your search stays in your browser. Confirm the actual rate, location, billing channel and eligibility separately.
2. In **Connect → Bank feed**, load the provider demo. To use personal data, exit any wallet example and add your destination card under **Wallet**.
3. Open **Connect → Plans** and save the generated private sync key in your password manager. Activate Pro. This creates a record only. Anyone with the key can access the connection, so never paste it in chat or a support ticket. There is no key recovery.
4. To connect a bank, authorize only the needed accounts at [SimpleFIN Bridge](https://bridge.simplefin.org/simplefin/create). Enter the one-time token only in **Bank feed** on the hosted site. Review consent and link. Fetch transactions, choose a source and destination and select rows. Selected rows enter **Activity** unclassified unless you explicitly approve a unique suggested match. Reconcile earlier CSV and manual activity before import.
5. Use **Cloud sync → Save to cloud** to send an encrypted snapshot. On another device, unlock with your key under **Plans**, then **Load preview → Replace local wallet**. Back up any local changes first. An old tab cannot overwrite a newer snapshot. There is no background merge.
6. Use **Bank feed → Disconnect** and revoke the external grant in SimpleFIN. **Cloud sync → Delete cloud data** deletes CardGuard's hosted record and link. **Privacy → Clear workspace** clears this tab.

[Deployment and operator guide](docs/hosting.md) · [Privacy, limits and retention](PRIVACY.md)


## Pick a decision

Change **New $300 credit** from **Ineligible** to **Qualifies** in the live example. Choose **Check all assumptions** to include cancellation fees or compare uncertain outcomes. Choose **Start blank** to enter your own figures.

| Question | What to check |
| --- | --- |
| [Should I rebook?](https://depthfirst.dev/skills/cards#rebook) | Compare full prices, fees and the fate of each credit. |
| [What if I return this?](https://depthfirst.dev/skills/cards#refund) | See whether you cross a minimum and how much is at risk after return fees. |
| [Where is my credit?](https://depthfirst.dev/skills/cards#missing) | Test split purchases, partial credits, statement coverage and posting dates. |
| [Did the hotel apply everything?](https://depthfirst.dev/skills/cards#folio) | Distinguish an unused allowance from an omitted credit. Check breakfast separately. |
| [Did I meet the bonus target?](https://depthfirst.dev/skills/cards#bonus) | Deduct excluded fees and refunds. See pending and planned purchases separately. |
| [What could I lose by closing?](https://depthfirst.dev/skills/cards#close) | Compare possible fee refunds, lost benefits, points and a downgrade. |
| [Who should use our shared offer?](https://depthfirst.dev/skills/cards#household) | Compare two planned purchases with a shared offer and a second, restricted one. |
| [What if I leave $1 unpaid?](https://depthfirst.dev/skills/cards#interest) | Model one payment under deferred interest or a true 0% promotion. |
| [Can I ask for a price adjustment?](https://depthfirst.dev/skills/cards#price) | Check prior refunds, matching terms and the filing window. |
| [Is a retention offer worth it?](https://depthfirst.dev/skills/cards#retain) | Subtract forgone rewards and test the spending target against existing plans. |
| [Does this partner appear in the terms?](https://depthfirst.dev/skills/cards#directory) | Search 35 selected rules across eight US products. Prior results cannot verify a new purchase. |

**Cases** stores up to 100 comparisons in the current tab. Review open statement items alongside simulations. An Activity group can supply actual purchase and credit amounts. Its saved scenario is a snapshot with a link to the current group. Edited assumptions never change your ledger. Export a calendar reminder or review a draft before sharing it yourself. **Save backup** before closing or reloading. The new app reads v1.0 backups.

## Try the statement audit

**A $100 credit saved this household $12.** Dinner cost $128. The couple paid $28 after the credit and otherwise would have spent $40.


1. Choose **Try the example** and move the dinner slider to $20. The dinner became $8 more expensive than the alternative. Undo the change.
2. Select **Streaming**. Of the expected $25 only $15 posted. The fictional issuer's 14 days have passed. Review the timeline and download a draft. Record the remaining $10 to see the follow-up disappear.
3. In **Wallet**, review the shared account, its two cardholders and statement dates. Use **Exit example** before entering your own data.

The fixture has $315 gross credits, a $200 reversal and $88 in extra spending. This leaves $27 in estimated savings, or −$68 after a $95 annual fee. It is a deliberately incomplete view of potential card value. Excludes unsourced noncash valuations. No messages are sent.

## Build a personal wallet

- **Check my cards** adds a US account. Use a nickname and comma-separated holder aliases for people who share an allowance. Use different nicknames for separate accounts. Add a custom card if yours is absent. Current catalog covers 35 selected benefits for eight cards. Review [the source register](catalog.json) or open Issuer sources in the app. Verify effective dates and enrollment with your issuer.
- **Wallet** lets you confirm dates, annual reset, posting window and activation or add custom rules. Record only continuous coverage you have checked. Verify that rules still apply before every purchase. Newer catalog terms do not replace rules embedded in your encrypted backup. Historical changes can be tracked with distinct, dated custom rules.
- **Activity** records purchases, statement credits, merchant refunds, clawbacks, fees and certificates. Reuse a short group label such as Dinner for related entries on one benefit. Give a new label to the next meal. Specify the planned alternative once per group. A blank means unknown, zero means you would skip it. Split a row to allocate part to another group. Use an ignored entry for unrelated spend. Never record the same transaction both manually and through an import.
- **Today** separates amounts to check from retained credits. A posting window runs from the last applicable purchase date entered or a custom offer’s expiry. Review unknown windows manually. A statement associated with unclassified rows can hold a follow-up for review. Use **Renewal** for a like-for-like forward estimate. [Methods and limitations](docs/methods.md)
- **Privacy** saves or restores encrypted backups. Save before refreshing. Downloads, shared computers and browser extensions carry risks. [Read privacy notes](PRIVACY.md)

## Local and offline use

Use Node.js 24. Verify downloaded files against SHA256SUMS.txt from the release. On Linux use `sha256sum --check --ignore-missing SHA256SUMS.txt`. On macOS compare `shasum -a 256 cards-offline.zip`, or on Windows `Get-FileHash cards-offline.zip`. Extract into a fresh directory.

| Download | Use |
| --- | --- |
| cards-offline.zip | Run `node scripts/serve.mjs` from the extracted directory and open http://127.0.0.1:4328/skills/cards. Stop with Ctrl+C. |
| cards-cli.zip | Run `node cards.cjs demo --json`. No dependencies to install. |
| credit-card-benefits-tracker-skill.zip | Extract the complete credit-card-benefits-tracker folder to the skills directory supported by your local agent. Read SKILL.md. In that folder run `node scripts/cards.cjs demo`. |
| examples.zip | Contains the synthetic household, transaction file, blank template and catalog. |

### Development

```sh
npm ci
npm run build
npm run typecheck
npm run lint
npm test
npm run benchmark
npm run verify:catalog
npm run verify
npx playwright install --with-deps chromium firefox webkit
npm run test:e2e
npm run dev
```

Use `npm run package` to regenerate the release artifacts. [Verification notes](docs/verification.md) · [Contribute](CONTRIBUTING.md) · [Release notes](CHANGELOG.md)

### CLI

```sh
node dist/cli/cards.cjs demo --as-of 2026-12-26 --json
node dist/cli/cards.cjs audit --wallet examples/household.json --csv examples/activity.csv --json
node dist/cli/cards.cjs recovery --wallet examples/household.json --csv examples/activity.csv
node dist/cli/cards.cjs report --wallet examples/household.json --csv examples/activity.csv --case 3 > follow-up.html
node dist/cli/cards.cjs validate catalog.json
node dist/cli/cards.cjs tools
node dist/cli/cards.cjs scenario rebook
node dist/cli/cards.cjs tools | node -e 'let t=JSON.parse(require("fs").readFileSync(0,"utf8"))[0]; console.log(JSON.stringify({...t.example,eligible:"Qualifies"}))' > replacement.json
node dist/cli/cards.cjs scenario rebook --input replacement.json
```

Scenario input is a single complete JSON object. Use the exact strings shown by the tools command. Monetary fields in scenarios are in dollars, while ledger JSON stores integer cents.

Read the [CSV guide](docs/import.md) before using your own export. Source checkouts use `dist/cli/cards.cjs` and release ZIPs use `cards.cjs`. The CLI reads plain local JSON, not the encrypted browser backup.

No automatic claims, payments, affiliate links or card applications. Hosted services are opt-in. The offline ZIP cannot access them. No affiliation with issuers. US English, USD only. MIT for original code. Product names are used for identification. Third-party licenses are bundled.
