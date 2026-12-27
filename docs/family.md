# Family shared offers

Two adults can coordinate one single-use credit without combining their wallets. The free Household calculator works locally. The shared planner requires a hosted connection for each adult and Family access on the organizer's account. The 30-day Pro preview includes Family. The second adult can join using an existing Free account with a private key.

## Try it

1. Each adult opens Connect → Plans and uses a different private sync key. Keep each private key in its owner’s password manager. Do not enter a key in an invitation field.
2. The organizer opens Connect → Family → Open shared planner. Choose a category, enter the remaining single-use credit, review consent and create an invitation. Hand the code privately to the intended partner. The code expires after 24 hours. Anyone with it can take the second seat until it expires or is used. Cancel lost invitations and issue a new one.
3. The other adult opens their own planner, enters the invitation and consents. Both adults can refresh manually. While the board is open and visible it checks for updates every 45 seconds and on returning to the tab.
4. Each enters two expected credit amounts for one already planned payment. A zero means unavailable. Verify eligibility and cardholder permissions with the issuer. Each adult can revise only their own estimate.
5. Reserve the recommended split. The selected adult can mark an offer used, then either person can assign a statement check. Use Activity for actual postings. The planner never records income, moves cash, communicates with an issuer or changes anyone’s account.
6. Ending the plan removes its data for both. The organizer can revoke it and the partner can leave. Each person retains their separate wallet. The organizer can replace a completed or unreserved plan, which clears both estimates.

## Example calculation

Suppose a $20 one-time credit is available on either of two purchases. The organizer has a separate $17 alternative, and the partner has none. Giving the $20 credit to the partner and using the $17 alternate on the organizer's payment yields $37. Giving it to the organizer would yield $20.

The service evaluates both separate alternatives, the shared credit on the organizer's purchase plus the partner's alternative, and the reverse assignment. It caps the shared reward at the remaining allowance. Equal results favor keeping both independent offers, then the organizer. A reservation prevents a second allocation on this board. It does not reserve anything with a bank. Combining two offers on one payment, multiple concurrent boards and split allowances are outside this model.

## What is shared

Only the category, cap, two credit estimates per adult, assignment and follow-up state are visible to the other adult. The service stores these fields in the organizer's private cloud record outside the encrypted wallet payload. The board is server-readable. Internal membership references, a digest of an unused invitation, its expiry and revision identifiers support access control. The partner's cloud record carries a reference to the organizer record and current membership. Private sync keys, account aliases, receipts and purchase histories are never shared through the planner.

Every edit checks membership and the shared revision. Conditional storage writes prevent stale tabs from taking a second reservation. If the organizer loses access, the plan pauses and both adults can still disconnect. Revocation blocks the next request. An old tab may display the previous limited view until refreshed. A detached membership pointer is removed at the next family check. Content already copied or saved by someone cannot be recalled.
