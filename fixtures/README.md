# Fixture inventory

The world has 48 receipts: 12 per carrier for each of two brokers. Both brokers have policies with Brújula (mostly USD) and Aurora (BRL). Their identifiers are local to the account and source. All customer labels and contact values are synthetic.

| File or surface | Contents |
| --- | --- |
| `lab/portal.py` | Brújula HTML and JSON portal; see `lab/SCENARIOS.md` |
| `lab/brujula-2026-11-09.json` | Previous-morning Brújula observation |
| `lab/brujula-2026-11-10.json` | Brújula observation at the lab clock |
| `fixtures/aurora/receipts-2026-11-09.csv` | Aurora daily receipt file, produced 06:00 |
| `fixtures/aurora/receipts-2026-11-10.csv` | Next daily receipt file, produced 06:00 |
| `fixtures/aurora/policies.csv` | Aurora contracts |
| `fixtures/crm/contacts.csv` | Broker contact export |
| `fixtures/crm/notes.csv` | Teammates' recorded conversations |
| `cartera/data/snapshot.json` | Cartera's import from the morning of 9 November |

`source-notes/` describes the sources. Dates, currencies and observation times belong to those sources; no foreign-exchange data is supplied.
