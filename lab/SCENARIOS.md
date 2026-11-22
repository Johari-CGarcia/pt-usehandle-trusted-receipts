# Source environment

All data and organizations are fictional. The lab clock is 2026-11-10 09:00 America/Mexico_City (2026-11-10T15:00:00Z).

Start Brújula with `python3 lab/portal.py --port 8765`. It binds to loopback. Sign in with `alder` or `birch`, password `demo`. HTML lives at `/receipts`, `/receipts/B-R107`, `/policies` and `/help`. The matching JSON routes are `/api/receipts`, `/api/receipts/B-R107` and `/api/policies`. The session selects the account. No real credentials are needed.

The default portal snapshot is 10 November at the lab clock. `--as-of 2026-11-09` selects the previous morning. Receipt details include revisions. Source dates and observations are retained in `brujula-2026-11-09.json` and `brujula-2026-11-10.json` for offline work.

Aurora's two daily exports live in `fixtures/aurora/`. Read their source guide for the payment coverage window. CRM files are in `fixtures/crm/`.
