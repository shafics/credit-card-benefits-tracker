# CardGuard plan operations

## Public app

The ten calculators and local wallet remain free. The 30-day key-based Pro preview includes the shared Family board. It requires no payment method, has no renewal and never converts to a paid plan. The displayed annual prices of $49 for Pro and $79 for Family are proposals in US dollars.

Production rejects checkout, even with Stripe keys configured. The only payment adapter included in this release is for a controlled Stripe sandbox. Do not collect real payment details. The local unit suite and browser scenarios use a simulated provider. They do not certify a Stripe account, portal configuration, webhook delivery or a real purchase.

## Isolated sandbox setup

Use a trusted non-production deployment with separate storage and fictional wallets. Set the following server environment variables only in that environment. Never put values in the repository or browser.

| Variable                 | Purpose                                                                  |
| ------------------------ | ------------------------------------------------------------------------ |
| CARDGUARD_STRIPE_SANDBOX | Set to 1 to opt in to the protected test integration.                    |
| STRIPE_SECRET_KEY        | Test-mode secret for a dedicated Stripe sandbox. Live keys are rejected. |
| STRIPE_WEBHOOK_SECRET    | Endpoint signing secret from that same sandbox.                          |
| CARDGUARD_PRICE_PRO      | Active, licensed, annual recurring USD price of 4900 cents.              |
| CARDGUARD_PRICE_FAMILY   | A different active, licensed, annual recurring USD price of 7900 cents.  |

1. Set up a [Stripe test environment](https://docs.stripe.com/testing) with the two annual prices and a [customer portal](https://docs.stripe.com/customer-management) allowing changes between them, cancellations and payment method updates. Require successful payment before a paid upgrade takes effect. Schedule downgrades for the next term. The adapter supports one card-funded annual subscription with one item per customer. Discounts, free trials at Stripe, invoices paid with account credit, multiple open subscriptions and unpaid upgrades can require manual review.
2. Configure a signed test webhook for the deployment at `/skills/cards/billing/webhook`. Ensure Stripe can reach that single endpoint without exposing the rest of a restricted preview. The function requires the unmodified payload. A preview gate that intercepts Stripe requests prevents delivery. Do not weaken site-wide protection. A test environment with a webhook forwarder can also exercise the handler.
3. Subscribe to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.paid`, `invoice.payment_failed` and `charge.refunded`. Use the Stripe API version `2024-06-20` for sandbox parity. The adapter uses that version for explicit provider reads and verifies the timestamp and signature before reading an event.
4. In CardGuard, start the preview with a new test key and return to Plans. Check the separate billing consent control. Choose a plan and open the resulting Stripe test link in a separate tab. Keep the original tab open because the local wallet is held in memory. Never enter an actual card. Use the test instruments in Stripe's official guide. Return to Plans and choose **Refresh billing status**. Verify the displayed plan and paid-through date. Use **Manage test subscription** to inspect supported plan changes and cancellation options.
5. Test a failed renewal, retry, full refund, end-of-term cancellation and immediate cancellation. The server checks the current subscription, price, item count, paid invoice and charge. An ordinary cancellation scheduled at period end keeps access until the paid-through timestamp. Failed payment, cancellation or a fully refunded latest charge removes paid access on reconciliation. A partial refund alone does not cancel a subscription. Expired access never requires paying to export or delete the existing cloud snapshot. For a paid test subscription, cancel it through the portal and confirm it has ended before deleting. Remove remaining test resources separately in the sandbox.

## Data and lifecycle

Only the opaque account reference, selected plan, configured return addresses and provider identifiers cross the checkout boundary. No wallet contents, transaction labels, bank authorization or private sync keys are sent to Stripe. Stripe hosts its own test forms. The private account record retains customer and subscription status metadata, the paid-through timestamp and up to 16 processed event IDs. It contains no card numbers or Stripe keys.

Webhook delivery triggers a fresh provider lookup. Current provider state wins over delivery order. Replayed events are deduplicated and conflicting storage writes yield a retryable response. The checkout redirect itself never grants access. Returning to Plans and refreshing can reconcile after a missed webhook. Production live billing would require a separate approved release, reviewed disclosures and payment operations. Supplying a live key to this version will not enable charges.

## Verification

Run `node --test tests/billing.test.mjs` and then `npm run build` followed by `npx playwright test tests/billing.spec.mjs`. The tests use an isolated store, signed synthetic events and a simulated HTTP provider, with no calls to Stripe.

Reference documentation includes [Checkout sessions](https://docs.stripe.com/api/checkout/sessions/create), [portal sessions](https://docs.stripe.com/api/customer_portal/sessions/create), [event delivery](https://docs.stripe.com/webhooks), [subscription changes](https://docs.stripe.com/billing/subscriptions/webhooks) and [request idempotency](https://docs.stripe.com/api/idempotent_requests).
