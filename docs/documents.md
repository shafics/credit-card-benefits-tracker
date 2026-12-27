# Check a receipt, card statement or hotel bill

Open [Documents](https://depthfirst.dev/skills/cards#documents) in CardGuard. Try a fictional example first. Choose a document type and upload a local file, or paste selected USD lines. Review suggestions against the source, update amounts or roles and add missed lines. Use a positive amount and choose the category that describes the direction.

- **Receipts** use the final total when present to prevent double-counting lines and tax. Verify that the total includes any fees or tip. Open a price check to compare the same item with an eligible offer.
- **Statements** should contain one related group of purchases and credits at a time. Check the expected amount, merchant refunds, excluded charges, enrollment and posting deadline. Use Trace credit to confirm the terms. A reversal reduces the retained issuer amount. When a refund affects eligibility, recalculate the expected amount yourself. A partial document cannot establish that a reimbursement was missed.
- **Hotel bills** separate eligible property spending, breakfast, property credits and issuer credits. Check the benefits letter for participating outlets and exclusions. The suggested amount to review is limited to eligible spending and the allowance. Review the hotel calculator for daily breakfast limits. A preliminary bill may still change.

For example, paste these fictional lines in Hotel bill mode.

```text
Property allowance $100.00
2026-10-08 Restaurant $80.00
2026-10-09 Property credit -$60.00
```

The suggested follow-up is $20. The remaining $20 of the original allowance was unused. It creates no additional claim.

## File support and privacy

Use a trusted file under 5 MB. Remove personal identifiers before processing. The browser keeps the document review in memory. Once parsed, the review shows categories, dates, amounts and extracted line numbers. The summary download omits merchant names and dates but can still reveal sensitive amounts. Moving to other sections clears the review.

- Plain text supports one charge per line ending in a dollar amount, with ISO dates or US dates using four-digit years. Include a dollar sign or two decimal places. Keep to 300,000 characters, 6,000 lines, 1,000 characters per line and 250 detected amounts.
- CSV uses Date, Description and Amount or separate Debit and Credit columns. Check the direction before import. A generic credit or inflow is ambiguous. Use Activity for full statements, custom field mappings and large files.
- The browser reads a subset of text PDFs with simple literal strings and plain or Flate-compressed streams. It cannot reliably interpret complex layouts, custom fonts, scanned pages or encrypted files. Extracted line numbers may differ from printed page numbers. Always compare the results with the original.
- Browser image support requires a native TextDetector. If unavailable, paste recognized lines or use the optional offline helper.

For a personal statement or receipt, select the lines and destination account. After confirmation the selected records enter Activity for review. Inspect overlaps with existing entries. A prior row on the same card with the same date and amount blocks automatic reimport. For a genuinely separate charge, add it manually. Selecting review rows does not post benefits, extend statement coverage or transmit the document. If you later choose to save a wallet to cloud, the wallet includes those selected rows. The hotel bill review is separate from an issuer statement.

## Optional offline extraction

In the offline app directory, use Node 24 and locally installed pdftotext (Poppler) for selectable PDFs or Tesseract with English data for images.

```sh
node scripts/documents.mjs "hotel bill.pdf"
node scripts/documents.mjs "receipt.png"
```

Use a private terminal. The helper sends the file to a local subprocess and prints raw text, which may include sensitive data in your terminal history or scrollback. Review and redact the output before pasting just the relevant lines. For scanned PDFs, use an image of the selected page. No local web server or external service is required by the helper.
