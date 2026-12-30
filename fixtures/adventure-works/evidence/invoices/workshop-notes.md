# Workshop notes: supplier invoice exceptions (indirect IT)

Adventure Works Retail UK, Finance Shared Services, Leeds. Workshop held on 3 November 2026.

## In the room

- Fiona Marsh, Accounts Payable team lead (owns the AP exception queue and the payment run)
- Ravi Desai and Jo Kendall, AP clerks (work the queue every morning)
- Tom Wilder, IT category manager, Procurement (owns the IT hardware contracts)
- Karin Blair, Store Operations IT (a frequent requester: headsets, scanners and phones for stores)

## How the work runs today

Indirect IT buying goes through Coupa: laptops, phones, headsets and peripherals for 180 stores and head office. Invoices arrive
in Coupa from the supplier portal or by email (scanned in). Coupa matches each invoice to its purchase order and goods receipt.
When a line falls outside tolerance it lands in the exception queue and stops; nothing in the queue is paid.

Every morning Ravi or Jo exports the queue to the team's tracker workbook (ap-exceptions-tracker.xlsx), works out who has to act,
and chases them by email or Teams. The tracker is where the team keeps who was chased and when, because Coupa does not show it in
one place. Supplier contacts come from the supplier master workbook on the Finance SharePoint site through a link in the tracker,
and nobody is sure it is current.

Three kinds of exception make up most of the queue:

1. **Goods not receipted.** The invoice bills more units than have been received in Coupa. Usually the goods arrived and the
   requester never receipted them; sometimes part of the order is still on its way.
2. **Price variance.** The unit price is above the PO and contract price by more than the tolerance (2% and £100 a line).
3. **No PO or the wrong PO.** The supplier quoted a closed or wrong PO number.

## Figures the team gave

- About 2,300 indirect invoices a month in Coupa, and about 320 of them (14%) land in the exception queue.
- Of the exceptions: 46% goods not receipted, 31% price variance, 12% no PO or the wrong PO, 11% other (tax, duplicates, bank details).
- An exception takes 3.2 touches on average and a median of 6.5 working days to clear; the slowest tenth take over 20 days.
- Ravi and Jo spend about two thirds of their week on the queue (the team is 4.5 FTE in all).
- 22% of exception invoices are paid after their due date. TechDirect offers 2% for payment within 10 days, which the team almost
  never takes on an invoice that has been in the queue. Fourteen suppliers offer an early-payment discount and the team takes
  about a third of what is offered; Fiona's Q3 review found four in five of the missed ones were stuck in the queue when the
  window closed.
- Two suppliers put Adventure Works on stop in the last year over unpaid invoices that were sitting in the queue.
- At each quarter end the backlog needs agency clerks for the last three weeks (two in September).

## What people said

- Ravi: "Half my morning is chasing people to receipt things they already have."
- Jo: "We raise the dispute in Coupa and then it just sits. Nobody owns the credit note."
- Fiona: "The tracker is the only place we can see who we chased and when, and it is out of date by lunchtime."
- Fiona: "If Ravi and Jo got even half their queue time back, I would restart the monthly supplier statement reconciliations we
  dropped in March. They paid for themselves: credit notes suppliers owed us and duplicates we had paid."
- Karin: "I get the receipt reminders in a pile. Tell me which delivery and how many, and I will do it there and then."
- Tom: "When a supplier bills above contract I want to know the same day, not at quarter end, because it tells me the price list
  they are using is wrong."

## The live examples we looked at in Coupa

- **INV-INS-4471** from Insight Enterprise Technology: 40 Teams Certified Headsets billed at £96 on PO-2026-1085, but only 32
  received. Karin says 32 arrived on 21 October; Insight say the other 8 are back-ordered. The invoice is on hold and two chasers
  have already gone to Insight.
- **INV-TD-88213** from TechDirect UK Ltd: 20 Standard Laptops billed at £1,212 each on PO-2026-1082; the PO and contract
  CTR-IT-2026-01 say £1,180. That is £32 a unit and £640 over, against a tolerance of 2% or £100. The team disputed it on
  1 November for incorrect price; no credit note yet.
- **INV-2026-0417** from Apple Business Reseller UK: 42 iPhone 15 and 42 headsets on PO-2026-1051, waiting for approval since May.
  Noah Bennett (Retail Systems) is the requester. Nobody in the room knew why it was still waiting.

## What a good outcome looks like

- Every exception has an owner and a next action the same morning it lands, and the requester or supplier is asked once, clearly.
- Receipting and credit notes are chased on a rhythm, with the history kept in Coupa rather than in a workbook.
- Price variances reach Tom the day they appear, with the contract clause.
- Fewer late payments, and early-payment discounts taken where the supplier offers them.
- No agency cover at quarter end.

## Systems and access

- Coupa is the system of record for invoices, POs, receipts, disputes and comments. For the workshop and the demo, Coupa is the
  ESS MCP Coupa simulator, a shared sandbox (its people and email addresses belong to the sandbox), connected to the Studio with no
  sign-in. Its tools include list_invoice_exceptions, get_invoice, get_order, list_suppliers, get_supplier, add_comment,
  dispute_invoice, create_receiving_transaction and revalidate_invoice_tolerances.
- Mail and Teams for chasing; the tracker workbook and the supplier master on SharePoint.
- AP clerks may comment on and dispute invoices in Coupa. Only the requester may receipt goods. Nobody in AP approves or pays
  from the exception queue.
