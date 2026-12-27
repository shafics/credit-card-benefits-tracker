import { usd, cents, plus, day } from "./engine";
export type Inputs = Record<string, string>;
export type Line = [string, string];
export type Finding = {
  headline: string;
  action: string;
  lines: Line[];
  draft?: string;
  deadline?: string;
  source?: string;
};
export type Field = {
  key: string;
  label: string;
  initial: string;
  choices?: string[];
  date?: boolean;
  integer?: boolean;
};
const number = (key: string, label: string, n: number): Field => ({
  key,
  label,
  initial: String(n),
});
const count = (key: string, label: string, n: number): Field => ({
  ...number(key, label, n),
  integer: true,
});
const pick = (key: string, label: string, ...choices: string[]): Field => ({
  key,
  label,
  choices,
  initial: choices[0],
});
const date = (key: string, label: string, initial: string): Field => ({
  key,
  label,
  date: true,
  initial,
});
const gap = (n: number) => Math.max(0, n);
const compare = (delta: number) =>
  delta === 0
    ? "Same cost"
    : usd(Math.abs(delta)) + (delta > 0 ? " better" : " worse");
const official = {
  hotel: "https://www.americanexpress.com/en-us/travel/faq/travel-benefits/",
  offer: "https://www.americanexpress.com/en-us/benefits/offers/",
  interest:
    "https://www.consumerfinance.gov/ask-cfpb/i-got-a-credit-card-promising-no-interest-for-a-purchase-if-i-pay-in-full-within-12-months-how-does-this-work-en-40/",
};
function check(ok: unknown, message: string) {
  if (!ok) throw Error(message);
}
export function rebook(
  old: number,
  posted: number,
  quote: number,
  fee: number,
  reversed: number,
  reward: number,
) {
  check(
    posted <= old && reversed <= posted && reward <= quote,
    "Check each credit against the amount it can cover.",
  );
  const keep = old - posted,
    change = quote - reward + fee - (posted - reversed);
  return {
    keep,
    change,
    delta: keep - change,
    breakeven: old - reversed + reward - fee,
  };
}
type Run = (a: Record<string, number>, v: Inputs) => Finding;
export type Tool = {
  id: string;
  title: string;
  desc: string;
  fields: Field[];
  run: Run;
};
function tool(
  id: string,
  title: string,
  desc: string,
  fields: Field[],
  run: Run,
): Tool {
  return { id, title, desc, fields, run };
}
const yn = (k: string, t: string) => pick(k, t, "Yes", "No", "Unknown");
export const tools: Tool[] = [
  tool(
    "rebook",
    "Rebook a hotel",
    "Compare the full cost of keeping or replacing a room.",
    [
      number("old", "Original all-in price", 600),
      number("posted", "Original credit received", 300),
      number("quote", "New all-in price", 520),
      number("fee", "Cancellation fee", 0),
      pick("loss", "Original credit", "Fully reversed", "Kept", "Unknown"),
      pick("eligible", "New credit", "Ineligible", "Qualifies", "Unknown"),
      number("reward", "Credit if eligible", 300),
      yn("same", "Same dates, room, guests and terms?"),
    ],
    (a, v) => {
      const { old, posted, quote, fee, reward } = a;
      check(posted <= old, "Original credit exceeds price.");
      check(
        v.eligible === "Ineligible" || reward <= quote,
        "New credit exceeds price.",
      );
      const retained = v.loss === "Kept" ? 0 : posted;
      const low = rebook(
        old,
        posted,
        quote,
        fee,
        retained,
        v.eligible === "Qualifies" ? reward : 0,
      );
      const high = rebook(
        old,
        posted,
        quote,
        fee,
        v.loss === "Unknown" ? 0 : retained,
        v.eligible === "Ineligible" ? 0 : reward,
      );
      const uncertain = low.delta !== high.delta;
      return {
        headline:
          v.same !== "Yes"
            ? "Check comparability"
            : uncertain
              ? "Outcome depends on credits"
              : compare(low.delta),
        lines: [
          ["Price drop before credits", usd(old - quote)],
          ["Keep · original less credit", usd(low.keep)],
          [
            "Change · net cost",
            uncertain
              ? usd(high.change) + " to " + usd(low.change)
              : usd(low.change),
          ],
          [
            "Effect of switching",
            uncertain
              ? compare(low.delta) + " to " + compare(high.delta)
              : compare(low.delta),
          ],
          [
            "Break-even replacement price",
            uncertain
              ? "Depends on issuer"
              : low.breakeven < 0
                ? "No price breaks even"
                : usd(low.breakeven),
          ],
        ],
        action:
          v.same !== "Yes"
            ? "Match room, dates, guests, cancellation terms, taxes and fees before comparing."
            : uncertain
              ? "Confirm both credit outcomes and expiry dates before canceling."
              : low.delta < 0
                ? "Keeping costs less under these terms. Check whether a new credit would apply before canceling."
                : "Confirm availability, the refund deadline and credit timing before changing the reservation.",
        draft:
          "If I cancel this prepaid booking, will you reverse the " +
          usd(posted) +
          " credit? Would the replacement qualify in the same benefit period, and on which date?",
        source: official.hotel,
      };
    },
  ),
  tool(
    "refund",
    "Return an item",
    "Check if a return takes you below an offer threshold.",
    [
      number("spend", "Net qualifying purchases", 320),
      number("refund", "Proposed return", 45),
      number("min", "Spend threshold", 300),
      number("credit", "Credit received", 60),
      number("fees", "Return fees", 0),
      number("bonusMin", "Independent bonus threshold", 0),
      number("bonus", "Separate bonus at risk", 0),
      pick(
        "policy",
        "Reversal if threshold missed",
        "Unknown",
        "Full reversal",
        "No reversal",
      ),
    ],
    (a, v) => {
      check(a.refund <= a.spend, "Return exceeds qualifying purchases.");
      const paid = a.spend - a.refund,
        breach = paid < a.min && a.spend >= a.min,
        bonus = a.spend >= a.bonusMin && paid < a.bonusMin ? a.bonus : 0;
      const cash = a.refund - a.fees,
        full = cash - (breach ? a.credit : 0) - bonus;
      return {
        headline:
          breach || bonus
            ? "Threshold crossed"
            : a.spend < a.min
              ? "Already below threshold"
              : "Threshold preserved",
        lines: [
          ["Qualifying spend left", usd(paid)],
          ["Room before crossing offer threshold", usd(gap(a.spend - a.min))],
          ["Cash now after return fees", usd(cash)],
          ["Separate bonus at risk", usd(bonus)],
          ["Offer credit exposed", usd(breach ? a.credit : 0)],
          ["If all at-risk credits reverse", usd(full)],
          ["If none reverse", usd(cash)],
        ],
        action:
          a.spend < a.min
            ? "The original spend is below the entered threshold. Recheck the credited offer."
            : v.policy === "Unknown"
              ? "Confirm clawback terms. Keep the return deadline in view."
              : usd(
                  cash -
                    (v.policy === "Full reversal" && breach ? a.credit : 0),
                ) +
                " estimated net before any separate bonus loss. Merchandise value is separate.",
        source: official.offer,
      };
    },
  ),
  tool(
    "missing",
    "Trace a missing credit",
    "Test split purchases, posting windows and partial payments.",
    [
      number("charge", "First qualifying charge", 180),
      number("second", "Second charge", 140),
      number("min", "Minimum spend", 300),
      number("expected", "Promised credit", 60),
      number("paid", "Credit seen", 50),
      pick("kind", "Threshold uses", "Combined spend", "Single charge"),
      yn("verified", "Enrollment and terms verified?"),
      yn("coverage", "Continuous statements checked?"),
      yn("link", "Credit uniquely linked?"),
      date("start", "Posting window starts", "2026-12-31"),
      count("days", "Calendar days allowed", 90),
      date("today", "Review date", "2027-04-01"),
    ],
    (a, v) => {
      let due = plus(v.start, a.days),
        qualified =
          (v.kind === "Single charge"
            ? Math.max(a.charge, a.second)
            : a.charge + a.second) >= a.min,
        matched = v.link === "Yes" ? a.paid : 0,
        delta = gap(a.expected - matched);
      const status =
        !qualified || v.verified !== "Yes"
          ? "Check eligibility"
          : v.link !== "Yes" && a.paid
            ? "Match needs review"
            : !delta
              ? "Fully posted"
              : v.today <= due
                ? "Still within window"
                : v.coverage !== "Yes"
                  ? "Check statement"
                  : "Worth following up";
      return {
        headline: status,
        lines: [
          [
            "Qualifying spend tested",
            usd(
              v.kind === "Single charge"
                ? Math.max(a.charge, a.second)
                : a.charge + a.second,
            ),
          ],
          ["Linked posting", usd(matched)],
          ["Unallocated credit", usd(a.paid - matched)],
          ["Window ends", due],
          [
            "Worth checking now",
            status === "Worth following up" ? usd(delta) : "—",
          ],
        ],
        action:
          status === "Worth following up"
            ? "Check for refunds, then ask the issuer to trace the remainder."
            : status === "Fully posted"
              ? "No open gap. A late posting alone does not prove a recovery."
              : "Confirm thresholds, dates and matching evidence before contacting the issuer.",
        deadline: plus(due, 1),
        draft:
          status === "Worth following up"
            ? "I expected " +
              usd(a.expected) +
              " under the enrolled offer. I found " +
              usd(matched) +
              " on my statements through " +
              v.today +
              ". Can you check the remaining " +
              usd(delta) +
              "?"
            : undefined,
        source: official.offer,
      };
    },
  ),
  tool(
    "folio",
    "Check a hotel bill",
    "Separate on-property allowances from card credits.",
    [
      number("cap", "Property allowance", 100),
      number("eligible", "Eligible room charges", 80),
      number("used", "Property credit applied", 60),
      number("breakfast", "Eligible breakfast per day", 48),
      number("daily", "Breakfast cap per room per day", 40),
      count("days", "Mornings used", 2),
      number("meal", "Breakfast already credited", 80),
      count("guests", "Guests", 3),
      count("included", "Guests covered", 2),
      pick("bill", "Folio stage", "Final", "Preliminary"),
    ],
    (a, v) => {
      const allowed = Math.min(a.cap, a.eligible),
        check = gap(allowed - a.used),
        b = gap(Math.min(a.daily, a.breakfast) * a.days - a.meal);
      return {
        headline:
          usd(check + b) +
          (v.bill === "Final" ? " to verify" : " to ask about"),
        lines: [
          ["Eligible property amount", usd(allowed)],
          ["Property credit gap", usd(check)],
          ["Property allowance unused", usd(gap(a.cap - allowed))],
          ["Separate breakfast gap", usd(b)],
          [
            "Guests beyond breakfast coverage",
            String(gap(a.guests - a.included)),
          ],
        ],
        action:
          "Use only charges covered by your benefits letter. Separate breakfast from other dining. Exclude ineligible taxes and tips. Confirm each day separately if costs vary.",
        draft:
          "Could you review the property allowance against " +
          usd(a.eligible) +
          " in eligible room charges and confirm the breakfast credit for " +
          a.included +
          " covered guests? I see " +
          usd(a.used) +
          " applied to the property allowance.",
        source: official.hotel,
      };
    },
  ),
  tool(
    "bonus",
    "Protect a bonus",
    "See the gap after fees, returns and pending purchases.",
    [
      number("target", "Required spend", 4000),
      number("gross", "Posted activity", 4080),
      number("fees", "Excluded fees and charges", 95),
      number("refunds", "Separate refunds", 100),
      number("pending", "Pending qualifying purchases", 125),
      number("planned", "Other spending already planned", 0),
      date("end", "Offer deadline", "2027-03-31"),
      pick("awarded", "Reward status", "Pending", "Issued", "Reversed"),
    ],
    (a, v) => {
      check(a.fees <= a.gross, "Exclusions exceed posted activity.");
      let net = a.gross - a.fees - a.refunds,
        remain = gap(a.target - net),
        forecast = gap(remain - a.pending - a.planned);
      return {
        headline: remain ? usd(remain) + " short" : "Spend target reached",
        lines: [
          ["Posted qualifying spend", usd(net)],
          ["Remaining today", usd(remain)],
          ["If pending spend posts", usd(gap(remain - a.pending))],
          ["Gap after all planned spend", usd(forecast)],
          ["Reward status", v.awarded],
        ],
        deadline: v.end,
        action:
          remain && v.awarded === "Issued"
            ? "An issued bonus could be at risk. Check return and retention conditions."
            : forecast
              ? "Consider skipping the bonus. Avoid creating new expenses to earn it."
              : "Verify the posting deadline and exclusions. A progress bar cannot confirm a reward.",
      };
    },
  ),
  tool(
    "close",
    "Before closing a card",
    "Compare a fee refund against points and benefits at risk.",
    [
      number("fee", "Possible fee refund", 95),
      yn("confirmed", "Fee refund confirmed?"),
      count("points", "Points at risk", 10000),
      number("value", "Your dollars per 100 points", 1),
      pick(
        "preserve",
        "Points after closing",
        "Forfeited",
        "Preserved",
        "Unknown",
      ),
      number("perk", "Planned perks lost", 30),
      number("lower", "Net benefit of downgrade vs keeping", 0),
    ],
    (a, v) => {
      let points = Math.round((a.points * a.value) / 100);
      check(Number.isSafeInteger(points), "Check point value.");
      const min =
          (v.confirmed === "Yes" ? a.fee : 0) -
          (v.preserve === "Preserved" ? 0 : points) -
          a.perk,
        max =
          (v.confirmed === "No" ? 0 : a.fee) -
          (v.preserve === "Forfeited" ? points : 0) -
          a.perk;
      return {
        headline:
          (min === max ? usd(min) : usd(min) + " to " + usd(max)) +
          " if closed",
        lines: [
          ["Keep as baseline", usd(0)],
          ["Downgrade vs keep", usd(a.lower)],
          [
            "Possible fee refund",
            v.confirmed === "No" ? "None" : usd(a.fee) + " · " + v.confirmed,
          ],
          [
            "Noncash points at risk",
            v.preserve === "Preserved" ? usd(0) : usd(points),
          ],
          ["Planned perk lost", usd(a.perk)],
        ],
        action:
          "First check open refunds, balances and trip protection. Then confirm point transfers, certificates and authorized users. Move recurring charges before a change.",
        draft:
          "Could you confirm my fee refund, points, open credits and downgrade options before I decide whether to keep this account? Please leave it unchanged.",
      };
    },
  ),
  tool(
    "household",
    "Assign two purchases",
    "Allocate one shared reward without spending it twice.",
    [
      number("x", "Planned purchase X", 120),
      number("y", "Planned purchase Y", 85),
      number("a", "Shared offer A, once", 20),
      number("b", "Offer B, only on X", 17),
      number("feeA", "Cost of using A", 0),
      number("feeB", "Cost of using B", 0),
      yn("allowA", "A active and permitted on both?"),
      yn("allowB", "B active and permitted on X?"),
      pick(
        "lock",
        "Lock shared offer",
        "Best use",
        "Reserve for X",
        "Reserve for Y",
      ),
    ],
    (a, v) => {
      const result = assign(
        a.x,
        a.y,
        v.allowA === "Yes" ? a.a : 0,
        v.allowB === "Yes" ? a.b : 0,
        a.feeA,
        a.feeB,
        v.lock,
      );
      return {
        headline: usd(result[0].net) + " best net value",
        lines: [
          ["Purchase X", result[0].x],
          ["Purchase Y", result[0].y],
          [
            "Next best",
            result[1] ? usd(result[1].net) : "No other eligible option",
          ],
          ["Compared options", String(result.length)],
        ],
        action:
          "Only use an authorized card after confirming the active offers, minimum spend and dates. This compares two planned purchases on one device. No card is charged.",
      };
    },
  ),
  tool(
    "interest",
    "Check a promo balance",
    "See the cost of leaving even $1 unpaid.",
    [
      pick(
        "kind",
        "Terms",
        "Deferred interest",
        "True 0% APR",
        "Installment",
        "Unknown",
      ),
      number("amount", "Original principal", 600),
      number("apr", "Annual rate (%)", 36.5),
      count("days", "Daily accruals", 90),
      number("payment", "Payment applied", 599),
      count("when", "Applied after how many accruals?", 90),
      yn("allocation", "Allocation confirmed?"),
      date("end", "Promotional cutoff", "2027-03-31"),
      count("buffer", "Posting buffer days", 5),
    ],
    (a, v) => {
      check(
        a.apr <= 100000 && a.payment <= a.amount && a.buffer <= 365,
        "Check APR, payment and posting buffer.",
      );
      const ok =
        v.allocation === "Yes" &&
        ["Deferred interest", "True 0% APR"].includes(v.kind);
      let paid = a.when <= a.days ? a.payment : 0,
        remaining = a.amount - paid,
        base =
          BigInt(a.amount) * BigInt(Math.min(a.when, a.days)) +
          BigInt(remaining) * BigInt(gap(a.days - a.when));
      const interest =
        v.kind === "True 0% APR"
          ? 0
          : Number((base * BigInt(a.apr) + 1825000n) / 3650000n);
      return {
        headline: ok
          ? remaining
            ? usd(remaining) + " left at cutoff"
            : "Principal covered"
          : "Confirm payment terms",
        lines: [
          ["Principal at cutoff", ok ? usd(remaining) : "Unknown"],
          ["Modeled interest", ok ? usd(interest) : "Unknown"],
          [
            "Potential retroactive charge",
            ok ? usd(remaining ? interest : 0) : "Unknown",
          ],
          ["Target posting by", plus(v.end, -a.buffer)],
        ],
        deadline: plus(v.end, -a.buffer),
        action:
          "Illustration only. Simple daily interest on a 365-day year, rounded once. Verify actual allocation, statement minimum, due date and issuer cutoff. Continue required payments.",
        draft:
          "What balance must post to this promotion by the cutoff? Please confirm how you allocate payments and whether any deferred interest could apply.",
        source: official.interest,
      };
    },
  ),
  tool(
    "price",
    "Check a price drop",
    "Account for prior adjustments before asking for more.",
    [
      number("price", "Original all-in price", 500),
      number("now", "Comparable price", 420),
      number("received", "Adjustments already received", 50),
      number("cap", "Maximum for the same loss", 80),
      number("deductible", "Deductible", 0),
      yn("same", "Exact seller, SKU and condition?"),
      yn("eligible", "Confirmed coverage?"),
      date("end", "Last filing day", "2027-01-31"),
      date("today", "Review date", "2026-12-27"),
    ],
    (a, v) => {
      const diff = gap(a.price - a.now),
        allowed = gap(Math.min(diff, a.cap) - a.received - a.deductible);
      check(a.received <= a.price, "Prior adjustments exceed the price.");
      const valid =
        v.same === "Yes" && v.eligible === "Yes" && v.today <= v.end;
      return {
        headline:
          a.received >= a.price
            ? "Fully refunded"
            : !valid
              ? "Verify the policy"
              : allowed
                ? "At most " + usd(allowed) + " more"
                : "No remaining gap",
        lines: [
          ["Comparable price drop", usd(diff)],
          ["Already received", usd(a.received)],
          ["Additional estimate", valid ? usd(allowed) : "Unverified"],
        ],
        deadline: v.end,
        action:
          "Gather the receipt, dated quote, policy and prior adjustment. Ask the merchant first. Check separate issuer deadlines and avoid claiming the same loss twice.",
        draft:
          valid && allowed
            ? "I paid " +
              usd(a.price) +
              " and found the identical item at " +
              usd(a.now) +
              ". I already received " +
              usd(a.received) +
              ". Is any further adjustment available under your policy?"
            : undefined,
      };
    },
  ),
  tool(
    "retain",
    "Evaluate a retention offer",
    "Subtract lost rewards and check realistic spending.",
    [
      number("reward", "Offered credit", 150),
      number("target", "Required spend", 3000),
      number("planned", "Already planned spend", 3000),
      number("rate", "Card reward (%)", 1),
      number("other", "Alternative reward (%)", 2),
      number("extra", "Other incremental costs", 0),
      date("end", "Offer deadline", "2027-03-31"),
    ],
    (a, v) => {
      check(Math.max(a.other, a.rate) <= 10000, "Use rates from 0 to 100%.");
      const difference = Math.round((a.target * (a.other - a.rate)) / 10000),
        short = gap(a.target - a.planned),
        net = a.reward - difference - a.extra;
      return {
        headline: short
          ? usd(short) + " spend shortfall"
          : usd(net) + " incremental value",
        lines: [
          ["Offer at face value", usd(a.reward)],
          ["Forgone rewards", usd(difference)],
          ["Other costs", usd(a.extra)],
          ["Conditional net", usd(net)],
        ],
        deadline: v.end,
        action: short
          ? "Avoid spending extra to qualify. Ask about an offer with a lower requirement."
          : "Confirm eligible spend, deadline, posting window and how long the card must stay open.",
        draft:
          "I am reviewing my renewal. Could you confirm any available fee relief or retention terms? I plan to spend " +
          usd(a.planned) +
          ". Please explain eligible purchases, exclusions, deadlines and clawback terms. Please do not change the account.",
      };
    },
  ),
];
export function assign(
  x: number,
  y: number,
  a: number,
  b: number,
  feeA: number,
  feeB: number,
  lock: string,
) {
  const options: { x: string; y: string; net: number }[] = [];
  for (const X of ["Skip", "A", "B"])
    for (const Y of ["Skip", "A"]) {
      if (
        (X === "A" && Y === "A") ||
        (X === "A" && lock === "Reserve for Y") ||
        (Y === "A" && lock === "Reserve for X") ||
        (X === "B" && !b) ||
        ((X === "A" || Y === "A") && !a)
      )
        continue;
      let net =
        (X === "A"
          ? Math.min(a, x) - feeA
          : X === "B"
            ? Math.min(b, x) - feeB
            : 0) + (Y === "A" ? Math.min(a, y) - feeA : 0);
      options.push({ x: X, y: Y, net });
    }
  return options.sort((a, b) => b.net - a.net);
}
export const defaults = (t: Tool): Inputs =>
  Object.fromEntries(t.fields.map((f) => [f.key, f.initial]));
export function calculate(t: Tool, v: Inputs) {
  const values: Record<string, number> = {};
  for (const f of t.fields) {
    const s = v[f.key];
    check(
      typeof s === "string" && s.length <= 20 && s.trim() !== "",
      "Enter " + f.label.toLowerCase() + ".",
    );
    if (f.choices)
      check(f.choices.includes(s), "Choose " + f.label.toLowerCase() + ".");
    else if (f.date)
      check(
        day.safeParse(s).success && s >= "1901-01-01" && s <= "2099-12-31",
        "Check dates (1901–2099).",
      );
    else if (f.integer) {
      check(
        /^\d{1,7}$/.test(s) &&
          Number(s) <= (f.key === "points" ? 9999999 : 3650),
        "Enter valid whole units.",
      );
      values[f.key] = +s;
    } else values[f.key] = cents(s);
  }
  return t.run(values, v);
}
