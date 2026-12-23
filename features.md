# POS features and the gaps they fill

Companion to `plan.md`. Read the rows for the current phase before starting it. Checked on 23 December 2026 from project pages, documentation and user forums, so confirm a gap again before advertising it.

## What existing systems leave open

| Gap | What we found | Our answer |
|---|---|---|
| **Offline stops at the important part** | WCPOS needs a connection to [finish checkout or refund](https://docs.wcpos.com/getting-started/offline.md). Odoo users are told a [new session can't be opened offline](https://www.odoo.com/hi_IN/forum/help-1/whats-the-mechanism-of-pos-offline-283217) | R1 |
| **Offline sales can disappear** | An older ERPNext thread reports [about 1 in 150 offline invoices going missing](https://discuss.frappe.io/t/missing-invoices-in-offline-pos/55749), with browser storage suspected | R2 to R6 |
| **A server comes before the first sale** | [Open Source POS](https://github.com/opensourcepos/opensourcepos) needs PHP and MySQL. [X POS](https://github.com/kodlyft/xpos) needs an ERPNext server. [NexoPOS](https://github.com/Blair2004/NexoPOS) avoids this only on Windows | N1, N5 |
| **The phone app does only part of the job** | X POS sends printing, returns and shift closing to its web version. The Open Source POS and NexoPOS pages mention no phone app | H1 to H3 |
| **Records can't be proved** | None of the project pages we checked describes records that reveal tampering | R4, T2, T6 |
| **Tax rules are closed or foreign** | [fiskaltrust](https://fiskaltrust.eu/) offers open-source tax middleware for Europe. Our search found no Philippine equivalent for POS | O1, O4 |
| **Local habits are missing** | Load, e-wallet cash-in and bottle deposits don't appear in the open-source feature lists we checked. Some do cover customer credit (X POS) or units (NexoPOS) | L5, L6, L8 |

### Competition to take seriously

- **[Peddlr](https://apps.apple.com/ph/app/peddlr-pos-inventory-and-load/id1538818845)** is Filipino, free and works offline. It has stock, a credit ledger with SMS reminders and load selling. It isn't open source.
- **X POS** is MIT-licensed, works offline and has an Android app, but depends on ERPNext.
- **[Suki POS](https://sourceforge.net/projects/suki-pos/)** is an open-source Filipino POS built with Flutter. Study it before launch.

"Free and offline" is therefore not enough. Compete on **one-line selling, records that can be proved, tax rules anyone can inspect, and owners keeping their own data**.

### Why simple matters more than many features

In a [pilot of a digital sales tool for small merchants](https://cega.berkeley.edu/research/digital-sales-and-inventory-data-to-assess-creditworthiness), only about half kept using it to the end. Every feature below must stay out of the way of the sale line.

## How to read the lists

**★** marks a feature that fills a gap above or sets this POS apart. The rest are basics that stores expect. **Phase** matches `plan.md`.

## Reliability

| ID | Feature | Done when | Phase |
|---|---|---|---|
| R1 ★ | Everything works offline | Opening, selling, voiding, credit, reprinting and closing work after a week without internet | 1 |
| R2 ★ | Storage health | The owner is warned well before the device is full. The web demo asks for persistent storage | 1 |
| R3 ★ | Visible upload status | Shows "12 sales waiting". Uploads go in small batches, and the local copy always stays | 8 |
| R4 ★ | "Check my records" button | One tap verifies every event and explains the result in plain words | 1 |
| R5 ★ | Backup without a server | An encrypted file goes to a USB drive, another phone or the owner's own cloud drive | 2 |
| R6 ★ | Safe restore | A restored till gets a new till number, so an old invoice number is never reused | 2 |
| R7 | Safe updates | Back up first, then update, and roll back if anything fails | 2 |
| R8 | Print failures never affect sales | The sale is saved once, and printing can be retried | 2 |

## No server, low cost

| ID | Feature | Done when | Phase |
|---|---|---|---|
| N1 ★ | First sale with nothing set up | One phone, no account, no server, no product list | 1 |
| N2 ★ | Runs on low-cost phones | Meets the speed target on the lowest-spec phone. Android installer under 30 MB | 2 |
| N3 ★ | Paperless receipt | Shown as a QR code or shared as an image, both offline | 2 |
| N4 | Simple server install | One command, plus a ready Raspberry Pi image | 8 |
| N5 ★ | Tills sync over shop Wi-Fi without a server | Two phones share sales with no internet and no Raspberry Pi | Later |
| N6 | No ads or tracking | Crash reports are off unless the owner turns them on | 1 |

## Records that can be proved

| ID | Feature | Done when | Phase |
|---|---|---|---|
| T1 ★ | Customer details kept apart from sales | Events hold only a customer ID. A name can be deleted without breaking the event chain | 1 |
| T2 ★ | Closing code | Each closing report shows a short code from the last event. A kept photo of it reveals later deletions | 3 |
| T3 | Blind cash count | The cashier enters the count before seeing the expected amount | 3 |
| T4 | Shift handover | Each cashier's sales and cash are separate within one day | 3 |
| T5 | Owner alerts | Voids, cash differences and opening the drawer without a sale | 8 |
| T6 ★ | Business record | A PDF of verified sales that an owner can choose to show a lender or supplier | 8 |
| T7 | Returns and refunds | A separate event linked to the original sale, for whole or part of it | 4 |

## Local store habits

| ID | Feature | Done when | Phase |
|---|---|---|---|
| L1 | Credit list (utang) | Balances, partial payments, limits, due dates and a statement to share | 1 |
| L2 | Selling by piece (tingi) | Buy one pack of 20, sell single pieces, and both counts stay right. Also grams and millilitres | 6 |
| L3 | Multi-buy prices | "3 for ₱10" gives the right total for 3, 4 and 7 pieces | 4 |
| L4 | Languages | English and Filipino first. Others can be added with one file and no code | 5 |
| L5 ★ | Cash-in, cash-out, load and bills | The amount and the store's fee are recorded separately, so sales aren't inflated | 7 |
| L6 ★ | Bottle deposits | Charged, returned and counted apart from sales | 6 |
| L7 | Owner's own use | Stock taken for the household is recorded, not hidden as a loss. Ask a CPA about the tax | 6 |
| L8 ★ | E-wallet proof | The cashier confirms the money arrived in the merchant app and enters the reference. A repeated reference is flagged, even offline | 7 |
| L9 | QR Ph | Shows the store's own QR and the amount. An optional provider connection fills in the amount and confirms payment | 7 |

**Why L5 and L8 matter:** in a 2025 Packworks survey, [40% of the sari-sari stores used e-wallets for purchases and 30% for cash-in and cash-out](https://mb.com.ph/2025/11/14/why-the-digitization-of-sari-sari-stores-matters-for-the-planet). [Fake payment screenshots](https://www.paymongo.com/blog/how-to-prevent-payment-scams-philippines) are a known scam.

## Stock and buying

| ID | Feature | Done when | Phase |
|---|---|---|---|
| S1 | Stock from events | Deliveries, counts, waste and returns explain every number. A wrong count never blocks a sale | 6 |
| S2 | Cost and profit | Profit by item and by day | 6 |
| S3 ★ | Price helper | When a supplier's cost rises, suggests a price that keeps the margin | 6 |
| S4 ★ | Buy list | Worked out on the device from recent sales, such as "Coke runs out in 2 days" | 6 |
| S5 | Expiry dates | Warns early and suggests selling those items first | 6 |
| S6 | Suppliers | Deliveries, costs and unpaid bills | 6 |
| S7 ★ | Shared starter product list | Scan a common item and its name appears. Prices are never included | 5 |
| S8 | Counting by scanning | Count a shelf with the camera or a scanner | 6 |

**S7 licence:** [Open Food Facts](https://world.openfoodfacts.org/data) covers some Philippine products. Its licence has attribution and share-alike terms, so keep that data as a separate download and follow them.

## Hardware

| ID | Feature | Done when | Phase |
|---|---|---|---|
| H1 ★ | Public list of tested printers | A built-in test page creates a result that anyone can submit to the list | 2 |
| H2 | USB, Bluetooth and network printers | At least one of each works on Android and Windows where the device allows it | 2 |
| H3 | Camera scanning | Works on the lowest-spec phone in ordinary shop light | 5 |
| H4 | Barcode labels | Prints labels for repacked goods | 6 |
| H5 | Weighing scale and customer display | Reads weight, and shows the total on a second screen | Later |

## Ease of use

| ID | Feature | Done when | Phase |
|---|---|---|---|
| E1 ★ | One-line selling | Typing, scanning and voice all use the same line | 1 |
| E2 | Accessibility | Large text, strong contrast, screen reader labels and one-handed use | 1 |
| E3 | Voice | Fills the line, but never saves a sale alone | 5 |
| E4 ★ | Separate practice app | Its receipts say they are not sales invoices, and its data never mixes with real sales | 2 |
| E5 ★ | Import a paper credit list from a photo | The owner checks every line before it is saved | Later |
| E6 | Ask a question | "Magkano benta kahapon?" is answered from data on the device | Later |

## Open platform

| ID | Feature | Done when | Phase |
|---|---|---|---|
| O1 ★ | Country rules as a package | Philippine rules live in `packages/fiscal-ph` behind an interface another country can implement | 4 |
| O2 ★ | Owners can leave at any time | Full export in CSV and JSON with a documented format. Product import from CSV | 1 |
| O3 | API and signed events | n8n and the shared dashboard can receive sales, voids and closings | 8 |
| O4 ★ | Public BIR checklist | Every requirement links to the test that proves it | 4 |
| O5 | Signed releases | Each release lists its dependencies, and its version prints on every receipt | 9 |
| O6 | Easy to contribute | One command to start, sample data, and starter tasks for languages and printers | 0 |
| O7 ★ | Safe extensions | Add-ons can read events and add screens, but can never change a sale | Later |

## Later, by demand

- Restaurants: tables, kitchen display, split bills
- Services: appointments and job orders
- Loyalty and promotions, several branches, online ordering
- E-invoicing and the accounting system link
- iOS release

## Left out on purpose

- **Holding customers' money.** That brings in Bangko Sentral rules. The POS only records payments.
- **Hiding or deleting sales**, in any mode.
- **Ads, or selling store data.**
- **Required accounts or cloud-only features.**
- **AI that saves a sale, changes a price or files a report without a person confirming it.**
