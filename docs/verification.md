# Verification and rollout

Run the README commands in a clean clone. The versioned input schema in examples/wallet.schema.json covers structural fields. Runtime checks include holder membership, IDs, valid dates and catalog URLs. The expected fixed demo is also in tests/core.test.mjs. Tests include corrupted backups, missing intervals, reloads, calendar export and contradictory events. No user statements are used.

The legacy fixture is the base64 representation of the encrypted fictional v1.0 demo, using a public test passphrase. The upgrade test compares its full serialized contents and totals. The scenario suite compares each interactive engine result with its CLI counterpart. Browser checks include case export, restoration without a card, a purchase snapshot, accessibility and navigation without network requests after initial load.

## Benchmark

The reproducible labeled fixture contains 30 explicitly typed credit rows with a matching rule and group plus 30 negative or ambiguous rows. Each runs against an enrolled subscription in an isolated wallet. On Node 24.24, Linux x64, we observed 30 accepted, 0 incorrectly accepted, 0 missed and 30 deferred. Precision and recall on these scripted labels were each 30/30, ambiguous review was 30/30. This tests deterministic classification of labeled data. It is not a measure of bank feed recognition accuracy. A 10,000-row synthetic import and audit took about 102 ms in one local run with about 80 MiB total process RSS. Rerun on your hardware.

Playwright covers Chromium, Firefox and WebKit. Automated accessibility checks cannot establish full WCAG conformance. Verify real screen readers, OS text sizes and issuer-export changes separately.

## Voluntary usability study

Recruit five volunteers after release with consent and fictional examples only. Do not collect statements or contact details. Time each task unaided for 90 seconds. Ask the person to identify the next action, explain $100 versus $12, show the shared limit, and explain why $10 is still unconfirmed. Goal is at least four correct unaided completions per task. Record seconds or timeout and pass or fail. No results have been collected.

| Participant | Next action | Explain savings | Shared cap | Unconfirmed credit |
| --- | --- | --- | --- | --- |
| A | | | | |
| B | | | | |
| C | | | | |
| D | | | | |
| E | | | | |

## Deployment

Follow the [hosting guide](hosting.md) to deploy the assets, server function and private storage. Only the exact /skills/cards path and its descendants on depthfirst.dev should point to this project. Verify both URL forms, worker, font, CSS, script, revision and demo. Check other skills before and after promotion. Roll back the dedicated project to the previous tested deployment or remove only its cards rewrite. Do not roll back unrelated site changes.

## Suggested launch

“A $100 dining credit saved $12. Check the receipt, adjust the original dinner plan and decide if your next annual fee is justified. Try a free example without sharing a bank login.”

For a short walkthrough open the demo, move dinner to $20, undo, select streaming, inspect the $10 draft and then show the offline release.
