# Aurora daily exports

Aurora produces each file at 06:00 America/Mexico_City. A file dated 10 November covers payments through the end of 9 November; a file dated 9 November covers payments through the end of 8 November. These files do not describe payments later than their coverage window.

Files are UTF-8 CSV, separated by semicolons. Decimal amounts use commas, and amounts from 1.000,00 upward use a dot as the thousands separator. Dates use DD/MM/YYYY. All Aurora amounts in this lab are BRL. No exchange rates are supplied.

| Column | Meaning |
| --- | --- |
| corretora | Broker account |
| numero_apolice | Policy number, text |
| id_cobranca | Receipt number, local to this broker and carrier |
| cliente | Customer's display name |
| valor_parcela | Installment amount |
| moeda | Currency |
| vencimento | Payment deadline; there is no additional grace period in this export |
| status_cobranca | EM_ABERTO: open; LIQUIDADO: paid; EM_CONCILIACAO: payment received, confirmation pending; ESTORNADO: the carrier reversed the entry for this receipt |
| data_pagamento | Date received; blank if not supplied |
| revisao | Source revision for this receipt |

EM_CONCILIACAO is not a failed payment and does not confirm final settlement. A receipt may move to LIQUIDADO on a later file. ESTORNADO means the carrier reversed its entry; the file does not say whether the amount will be billed again. An identical row can appear twice. A missing row alone says nothing about cancellation. Policy and receipt identifiers can repeat in other accounts and other sources.

`policies.csv` contains corretora, numero_apolice, cliente, moeda and status_apolice. Policy rows are contracts, not additional installments to collect.
