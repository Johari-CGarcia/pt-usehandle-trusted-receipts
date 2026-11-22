# Cartera

Cartera is the team's TypeScript receipts prototype. It serves a receipts table with filters, summary cards, a call list and JSON endpoints. It runs directly on Node 22.18 or later; no package installation or build step is needed.

From the lab root:

```sh
node cartera/server.ts --port 8780
node --test cartera/tests/*.test.ts
```

Open http://127.0.0.1:8780 and sign in as `alder` or `birch`, password `demo`. Each screen uses the locale of the signed-in broker: es-MX / America/Mexico_City for Alder, pt-BR / America/Sao_Paulo for Birch. All money is shown with its currency code. The lab clock is fixed at 2026-11-10 09:00 America/Mexico_City.

The checked-in `data/snapshot.json` is the import taken on the morning of 9 November. To import the later Aurora file, stop Cartera and run:

```sh
node cartera/import.ts --aurora fixtures/aurora/receipts-2026-11-10.csv --portal lab/brujula-2026-11-10.json
node cartera/server.ts --port 8780
```

`data/reimport-2026-11-10.json` is a saved output from that command; it is supplied for comparison and is not loaded by the server. Use `--output path.json` to save a separate output. `importedAt` follows the selected portal observation, not the execution time; it is not a per-carrier cutoff.

Omit the options to restore the supplied starting snapshot. The import reads files only. Restart after importing; the server reads the snapshot at startup. The source portal itself always starts at the lab clock unless you select the earlier snapshot.

## HTTP surface

POST `/login` with form fields `username` and `password`; keep the returned cookie. POST `/logout` ends that session.

- `/receipts`: receipts table, `status` and `carrier` filters.
- `/calls`: call list; Call opens a phone link, it does not send a message.
- `/api/receipts?broker=alder`: JSON receipts; optional `status` and `carrier`.
- `/api/summary?broker=alder`: receipt counts, outstanding and collected amounts.
- `/api/calls?broker=alder`: JSON call list.

The JSON keys use the same row vocabulary as the screen. This is a local prototype with demo login, not production authentication.

## Supplied change

`changes/agent-pr-31/` contains the description, a patch and the resulting files. Review it on a copy of the lab. From the copy's root:

```sh
git apply changes/agent-pr-31/patch.diff
node --test cartera/tests/overdue-tool.test.ts
```

The change adds a read-only MCP-style `overdue_receipts` definition and `/api/tools/overdue_receipts` route. No model connection is needed.
