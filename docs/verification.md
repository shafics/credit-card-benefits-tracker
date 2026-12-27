# CardGuard v2.0 verification and rollout

Use fictional data only. Keep secrets, tokens, private keys, financial records and screenshots of real accounts out of test reports. The steps below define release checks. Record the actual commit, environment, results and any skipped work separately.

## Clean checkout

Use Node 24 with port 4328 free. Install the browser versions matching the Playwright lockfile if the runner does not already include them. The repository workflow uses a pinned browser image.

```sh
npm ci
npm run typecheck
npm run lint
npm run build
npm run verify:catalog
npm test
npm run benchmark
npm run verify
npx playwright install chromium firefox webkit
npm run test:e2e
```

Run the installation step only where browser binaries are missing. Omit `TEST_ORIGIN` to use the local test server. The browser suite targets Chromium, Firefox and WebKit. Running `npm run test:e2e -- --project=chromium` covers only Chromium. For each engine, record pass, failure or unavailable. Automated accessibility checks cover selected views. Also test keyboard navigation, focus, screen readers, text scaling and narrow screens manually.

The hosted test harness uses provider fixtures and isolated storage. Passing these tests does not establish live provider availability, cron delivery, production persistence, Stripe operation or real-world parser accuracy.

## Regression checks

- Without an account, open all ten calculators. Change the replacement credit in the rebooking example and check that $220 worse becomes $80 better. Verify saved scenarios, undo, calendar export and restore. Compare CLI examples with the interactive engine. Check that local navigation and calculations make no additional requests after initial loading.
- Validate the catalog and wallet structure against the versioned schema. Check runtime dates, holder membership and identifiers. Restore the encrypted fictional v1.0 fixture with its public test passphrase and compare serialized content and totals. Check rejection of corrupted backups.
- Confirm the sample audit shows $315 gross credits, a $200 reversal, $88 extra spending, −$68 after the annual fee and $10 to check. Verify incomplete coverage, duplicate imports, conflicting events and unclassified rows.
- With two browser contexts and a synthetic wallet, test encrypted upload, retrieval, stale save rejection and reconciliation. Confirm read and delete access after downgrade, then confirm the deleted key is rejected. Verify browser requests omit the original sync key.

## Eight v2.0 checks

| Area | Scenario and expected behavior |
| --- | --- |
| 1. Bank monitoring and matching | Use the monitor and watch fixtures. Linking alone creates no schedule. Confirm separate consent, one daily attempt, the shared hourly cooldown, failed fetch recovery and safe handling of a stop during a fetch. Approve a unique credit match once. Ambiguous rows stay in review. Stop and verify the saved feed and job are removed. |
| 2. Timed alerts | Check follow-up dates, missing coverage and upcoming saved decisions. Confirm a posted correction updates the queue. Manually deny browser notifications and verify in-app alerts still appear. Enable permission on a supported browser with fictional activity and verify only a generic message appears while open. |
| 3. Credit recovery | Open `#recovery-demo`, track the $10 gap and record contact. Simulate a posting. The documented amount remains $0 until confirming the written issuer decision. Check a reversal reopens the case and removes the amount. Undo and compare. Repeat without contact to verify an ordinary posting adds no documented correction. |
| 4. Monthly report and service cost | With a $10 confirmed correction and $5 fictional cost, expect $5 net and 100% return. Test the month filter and downloaded summary. Confirm the cost comparison covers all recorded periods and does not double-count corrections already in posted credits. |
| 5. [Document review](documents.md) | Paste a hotel bill with an $80 eligible purchase, $100 allowance and $60 applied. Verify $20 to check. Correct the credit to $50 and verify $30. Test CSV and simple PDF uploads, unsupported files, redacted export, calculator handoff and duplicate protection. Check that reading the file creates no network requests. Exercise optional image recognition separately with a fictional receipt. |
| 6. [Merchant outcomes](outcomes.md) | Use isolated fixtures. Confirm suppression at 19 current keys and publication at 20. Test the 90-day boundary, updates, concurrent withdrawal, group isolation and deletion. Inspect the request for raw names and statement fields. Do not submit synthetic reports to the public service. |
| 7. [Family](family.md) | Use two independent keys. Check consent, invitation expiry, single use, competing reservations, assigned use and follow-up. Confirm revocation and expiry restrict access while keeping wallets separate. |
| 8. [Plans and billing](billing.md) | Verify that production and live Stripe keys cannot start checkout. Use the simulator for signed events, replay, changed event order, plan changes, failed renewals, refunds and cancellation. A separate protected sandbox is needed to test actual provider delivery. Never use a real card. |

## Benchmark

`npm run benchmark` evaluates 30 labeled credit rows with rule and group plus 30 negative or ambiguous rows. The acceptance checks require zero incorrect acceptances, at least 90% recall and review of every negative or ambiguous row. The script also times import and audit of 10,000 synthetic rows and reports process RSS. Record measurements with Node version, OS and architecture. These figures apply to scripted CSV labels. They cannot estimate recognition accuracy for unseen bank feeds or documents.

## Deployment and rollback

1. Follow the [hosting guide](hosting.md). Confirm the private store and scheduler configuration by name only. Inspect the deployed function routes and schedule. An unauthenticated request to the monitor must return 403. Use deployment records to verify authenticated execution. A successful run with no enrolled users only checks job discovery.
2. Check both `/skills/cards` URL forms, the app script, worker, font, CSS, notices and `revision.txt` against the build. Verify the public demo and both partner lists. Confirm typed search terms stay local. Use an isolated deployment and fictional records for cloud lifecycle checks. The public SimpleFIN demo must never be imported or scheduled.
3. Check the release tag points to the tested commit. Compare the published ZIP files to `SHA256SUMS.txt`. Extract each into a fresh directory. Check the CLI, agent skill, offline launch and sample inputs. Run the optional local extraction helper only with trusted synthetic documents and locally installed tools.
4. Check unrelated DepthFirst routes before and after promotion. If a rollback is necessary, restore only the dedicated CardGuard deployment or remove only its rewrite. Review scheduled jobs and stored data compatibility first. Rolling back code does not remove cloud data.

## Voluntary usability study

Recruit five consenting volunteers using fictional examples. Allow 90 seconds per task without prompting. Ask each person to identify the next action, explain $100 versus $12 in savings, show the shared limit and explain why $10 is still unconfirmed. Aim for four correct unaided completions per task. Record time or timeout and pass or fail without collecting statements or identifying details.

| Participant | Next action | Explain savings | Shared cap | Unconfirmed credit |
| --- | --- | --- | --- | --- |
| A | | | | |
| B | | | | |
| C | | | | |
| D | | | | |
| E | | | | |

For a short walkthrough open the household demo, move the dinner alternative to $20, undo and inspect the streaming credit. Then use the recovery demo to show when the $10 can count and what happens after a reversal.
