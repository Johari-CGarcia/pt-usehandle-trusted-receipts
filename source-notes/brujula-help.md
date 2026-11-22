# Brújula portal help

Each login sees its own book. Policy and receipt numbers are local to that broker and carrier. Amounts are installments in the currency shown in the `currency` column. Most policies are in USD; a policy can also be written in UDI, an inflation-indexed unit of account used in Mexico, and no conversion rate is supplied. `TBD` means the amount is not supplied yet.

Payment is accepted through a 30-day grace period after the due date. A receipt becomes overdue only after that period ends. A pending receipt within the period remains open for payment.

The portal shows payments as they happen, up to the lab clock. `paid_on` is the payment date, not the date the page was opened. `source_as_of` is the observation time. Calendar dates in this source are date-only values, not UTC instants.

A correction increments the receipt's revision. The receipt detail page shows its revision history. The same receipt keeps its identity when its amount changes.
