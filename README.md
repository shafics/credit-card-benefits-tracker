# Credit Card Benefits Tracker

**A $100 credit saved this household $12.** Dinner cost $128, the issuer credited $100, and the couple would otherwise have spent $40. Their out-of-pocket cost was $28.

[Open the tracker](https://depthfirst.dev/skills/cards) · [Change the example](https://depthfirst.dev/skills/cards#demo) · [Offline app, CLI and agent skill](https://github.com/shafics/credit-card-benefits-tracker/releases/tag/v1.0.0)

![Card Benefits showing a $128 dinner, $100 credit and $12 in savings](docs/preview.png)

## Try it in a minute

1. Choose **Try the example** and move the dinner slider to $20. The dinner became $8 more expensive than the alternative. Undo the change.
2. Select **Streaming**. Of the expected $25 only $15 posted. The fictional issuer's 14 days have passed. Review the timeline and download a draft. Record the remaining $10 to see the follow-up disappear.
3. In **Wallet**, review the shared account, its two cardholders and statement dates. Use **Exit example** before entering your own data.

The fixture has $315 gross credits, a $200 reversal and $88 in extra spending. This leaves $27 in estimated savings, or −$68 after a $95 annual fee. It is a deliberately incomplete view of potential card value. Excludes unsourced noncash valuations. No messages are sent.

## Build a personal wallet

- **Check my cards** adds a US account. Use a nickname and comma-separated holder aliases for people who share an allowance. Use different nicknames for separate accounts. Add a custom card if yours is absent. Current catalog covers 35 selected benefits for eight cards. Review [the source register](catalog.json) or open Issuer sources in the app. Verify effective dates and enrollment with your issuer.
- **Wallet** lets you confirm dates, annual reset, posting window and activation or add custom rules. Record only continuous coverage you have checked. Verify that rules still apply before every purchase. Newer catalog terms do not replace rules embedded in your encrypted backup. Historical changes can be tracked with distinct, dated custom rules.
- **Activity** records purchases, statement credits, merchant refunds, clawbacks, fees and certificates. Reuse a short group label such as Dinner for related entries on one benefit. Give a new label to the next meal. Specify the planned alternative once per group. A blank means unknown, zero means you would skip it. Split a row to allocate part to another group. Use an ignored entry for unrelated spend. Never record the same transaction both manually and through an import.
- **Today** separates amounts to check from retained credits. A posting window runs from the last applicable purchase date entered. Review unknown windows manually. A statement associated with unclassified rows can hold a follow-up for review. Use **Renewal** for a like-for-like forward estimate. [Methods and limitations](docs/methods.md)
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
node dist/cli/cards.cjs report --wallet examples/household.json --csv examples/activity.csv --case 3 > follow-up.html
node dist/cli/cards.cjs validate catalog.json
```

Read the [CSV guide](docs/import.md) before using your own export. Source checkouts use `dist/cli/cards.cjs` and release ZIPs use `cards.cjs`. The CLI reads plain local JSON, not the encrypted browser backup.

No accounts, automatic issuer connection, affiliate links or card applications. No affiliation with issuers. US English, USD only. MIT for original code. Product names are used for identification. Third-party licenses are bundled.
