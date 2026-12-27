import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import core from "../work/test.cjs";
const { scanDocument, docDeltas, simplePdfText } = core;
test("receipts use the total once, normalize dates and discard identifiers", () => {
  const r = scanDocument(
    "12/1/2026\nPRIVATE-TEST $31.49\nTax $2.01\nTotal $33.50",
    "Receipt",
  );
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].date, "2026-12-01");
  assert.equal(docDeltas(r).net, 3350);
  assert(!JSON.stringify(r).includes("PRIVATE-TEST"));
  assert.throws(() => scanDocument("Total $1.00\nTotal $1.00", "Receipt"));
});
test("hotel allowance is capped by eligible spend independently of issuer and breakfast credits", () => {
  const r = scanDocument(
    "property allowance: $100\n11/01/2026 Spa $80.00\n11/02/2026 Property credit -$60.00\n11/02/2026 Issuer credit -$300.00\nBreakfast $41.00\nBreakfast credit -$40.00\nTips $5.00",
    "Hotel bill",
  );
  assert.equal(docDeltas(r).hotelGap, 2000);
  assert.equal(docDeltas(r).mealCredit, 4000);
  assert.equal(docDeltas(r).issuer, 30000);
  r.items[0].role = "Other cost";
  assert.equal(docDeltas(r).hotelGap, 0);
});
test("statement scan separates refunds, reversals and ambiguous inflows", () => {
  const r = scanDocument(
    "Expected credit $25.00\nMembership $200.00\nStatement credit ($15.00)\nMerchant refund -$30.00\nCredit reversal $5.00\nUnknown -$5.00\nBalance $310.00",
    "Statement",
  );
  const t = docDeltas(r);
  assert.equal(t.net, 16000);
  assert.equal(t.issuerGap, undefined);
  assert.equal(
    docDeltas(
      scanDocument(
        "Expected credit $25.00\nStatement credit ($15.00)\nCredit reversal $5.00",
        "Statement",
      ),
    ).issuerGap,
    1500,
  );
  assert.equal(t.unresolved, 1);
});
test("CSV split columns, controls, date checks, foreign currencies and row limits", () => {
  const r = scanDocument(
    'Date,Description,Debit,Credit\n02/30/2026,"Cafe, Inc.",20.00,\n02/28/2026,Statement credit,,10.00',
    "Statement",
    true,
  );
  assert.equal(r.items[0].date, "");
  assert.equal(docDeltas(r).net, 1000);
  for (const s of [
    "x\0",
    "Total EUR 22.50",
    "a".repeat(300001),
    "Cafe $22.00\n".repeat(251),
  ])
    assert.throws(() => scanDocument(s, "Statement"));
});
test("read only literal text from simple PDF streams, bounded Flate support, reject locked PDFs", () => {
  for (const zipped of [true, false]) {
    const text = Buffer.from("BT (2026-01-02 Cafe $14.20) Tj ET");
    const body = zipped ? deflateSync(text) : text;
    const stream = Buffer.concat([
      Buffer.from(
        "%PDF-1.4\n<< /Length " +
          body.length +
          (zipped ? " /Filter /FlateDecode" : "") +
          " >>\nstream\n",
      ),
      body,
      Buffer.from("\nendstream\n%%EOF"),
    ]);
    assert.equal(
      docDeltas(scanDocument(simplePdfText(stream), "Receipt")).net,
      1420,
    );
  }
  assert.throws(() => simplePdfText(Buffer.from("%PDF-1.4\n/Encrypt\n")));
});
