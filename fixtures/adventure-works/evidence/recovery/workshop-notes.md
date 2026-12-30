# Click-and-collect promise recovery — discovery workshop notes

Adventure Works Omnichannel UK · Customer Operations · 8 September 2026 · fictional sample company

Attendees: Samir Shah (Customer Operations Lead), Grace Morgan (Store Fulfilment Lead), Leo Turner (Stock
Operations Analyst), Erin Walsh (Customer Experience Lead), Nina Cole (Duty Trading Manager).

## The problem

Customers buy a bike online and choose a store and a collection slot. Around **1,450 orders a month** become
"at risk": the bike will not be at the store, assembled and checked, by the promised slot. Today only **61%** of at-risk
orders are recovered on time. The rest are late (customer waits or rebooks) or cancelled. Cancelled at-risk orders run
at **14%**; the average order value is **£640** and contribution margin on bikes is **28%**.

## How it works today

1. Each morning the **OMS exception report** (order management system, "Orbit") lists at-risk orders. Advisers in the
   Customer Hub work the list in order of promise time.
2. For each order the adviser opens Orbit: checks the order is paid, active, single bike, no safety hold.
3. They look for the same bike (SKU, size, colour) in nearby stores in **Stockline** (the inventory system). "In
   stock" is not the same as free: units can be committed to other orders.
4. They phone the store holding stock to confirm and request a transfer. The van network runs twice a day between
   stores in the same region; a transfer costs £12 and takes one run (same day if requested before 11:00).
5. If no exact match can make the slot, they may offer the customer a later slot, another store, or — only with the
   customer's choice — an alternative colour/size.
6. Anything costing more than **£35 per order** (e.g. courier, upgrade at the same price) needs Nina's approval as
   Duty Trading Manager; she can approve up to **£120**. Above that it goes to the Customer Operations Lead.
7. The adviser updates Orbit, then emails or texts the customer from the CX template library.

Typical handling time: **22 minutes per order**, of which about 14 minutes is searching and phoning. Erin: "The
customer update is often late because the adviser is still on the phone to stores." Grace: "Stores get three
different requests for the same bike."

## What the room wants

- An agent that works the morning at-risk list: checks each order, finds an exact-match free unit that can make the
  promise, reserves it and books the transfer within the routine rules, and drafts the customer message.
- Anything outside the routine rules (cost above £35, needs the customer's choice, safety hold, multi-bike orders)
  is prepared as a decision for the right person — never actioned automatically.
- Advisers review and send customer messages; nothing goes to a customer without an adviser.
- A summary for Samir each morning: recovered, waiting on customer, waiting on approval, cannot recover.

## Systems
- **Orbit (OMS)** — orders, promises, statuses, notes. Has a REST API (read and update) used by the website.
- **Stockline** — stock by store and SKU, with committed units; has an API for availability and reservations.
- **Van network booking** — part of Stockline (transfer requests).
- Customer messages — email via Outlook shared mailbox "Click & Collect"; SMS via the CX platform (not in scope).

## Measures agreed
- On-time recovery rate (target 85%).
- Adviser minutes per at-risk order (target under 6 minutes, mostly review).
- Cancellations of at-risk orders (target under 7%).
- Loaded cost of a Customer Hub adviser: £31 an hour.
