# Accounts Payable: invoice exception rules (indirect spend)

Adventure Works Retail UK, Finance Shared Services. Version 4.1, owner Fiona Marsh, reviewed September 2026.

## 1. Matching and tolerance

- Every indirect invoice must match a Coupa purchase order. Quantity lines need a goods receipt in Coupa for every unit billed.
- Price tolerance: a line may exceed the PO unit price by up to **2% and £100 a line**, whichever is lower. Anything above stops
  the invoice in the exception queue.
- Quantity tolerance: none. Billing more units than received stops the invoice until the receipt or a credit note arrives.
- Where a framework contract applies, the contract price wins over a PO raised at a higher price.

## 2. Who acts on which exception

| Exception | Owner of the next action | What AP does |
|---|---|---|
| Goods not receipted | The requester on the PO | Ask the requester to receipt what arrived, by PO, line and quantity. Never receipt for them. |
| Part delivery | The supplier | Ask the supplier for the delivery date of the rest, or a credit note for the shortfall. |
| Price above PO or contract | The supplier, with the category manager told | Dispute in Coupa with reason INCORRECT_PRICE, quote the PO and contract price, ask for a credit note or a corrected invoice. Tell the category manager the same day. |
| No PO or wrong PO | The supplier | Ask for the correct PO; return the invoice if there is none. |
| Waiting for approval over 10 working days | The approver | Escalate to the requester's manager. |

## 3. Chasing rhythm

- First contact the day the exception lands. Second chase after 3 working days. Escalate after 7 working days: to the
  requester's line manager, or to the supplier's account manager with the category manager copied.
- Every chase is recorded in Coupa as a comment on the invoice (to the supplier where it is the supplier's action), so the next
  person can see what was asked and when.
- Keep a supplier chase polite and specific: invoice number, PO, line, units or price, and the exact document that would close it.

## 4. Payment

- Nothing in the exception queue is paid. AP never approves an invoice; approvals sit with the budget holder in Coupa.
- Take the early-payment discount where the supplier offers one and the invoice can be cleared in time (TechDirect: 2% within
  10 days of the invoice date).
- UK late-payment interest may be claimed by a supplier at 8% above the Bank of England base rate, plus fixed compensation per
  invoice. Treat invoices within 5 days of their due date as urgent.

## 5. IT hardware contract CTR-IT-2026-01 (TechDirect UK Ltd)

- Term 1 April 2026 to 31 March 2027. Supplier contact: Priya Raman, account manager.
- Prices are fixed for the term, with **no surcharges** for components, freight or currency. Standard Laptop £1,180; Performance
  Laptop £1,540; Docking Station £165; 27-inch Monitor £210.
- Volume rebate 4% of annual spend above £250,000, paid quarterly as a credit note.
- Billing above the contract price is a breach: the supplier issues a credit note within 10 working days of a dispute.

## 6. Guardrails

- AP may add comments to invoices, dispute invoices and ask Coupa to re-check tolerances. AP may not receipt goods, change POs,
  approve invoices or change supplier bank details.
- Supplier bank detail changes are never accepted by email; they go to the supplier master team with a call-back check.
