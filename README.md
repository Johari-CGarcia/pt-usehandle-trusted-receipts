# Product Engineer take-home: receipts brokers can trust

## Submission

This repository contains my Trusted Receipt Detail proof of concept.

- [Run the application and reproduce the demo](cartera/README.md)
- [Product engineering notes](DELIVERY_NOTES.md)
- [Agent PR review and regression tests](changes/agent-pr-31/REVIEW.md)
- [Receipt overview](screenshots/01-receipts-overview.png)
- [A-R101 before the Aurora update](screenshots/02-receipt-before.png)
- [A-R101 after the Aurora update](screenshots/03-receipt-after.png)

The implemented feature is on the `feat/trusted-receipts` branch. The initial snapshot represents the November 9 carrier evidence; the November 10 update can be reproduced using the commands in `cartera/README.md`.

---

Spend **about four hours** building a small proof of concept. Choose what is worth proving. We want to see your judgment, not a prescribed implementation.

**Start with** `README.md`, `cartera/README.md`, `context/requests.md` and `context/situation.md`. The [glossary](context/glossary.md) is there when you need it.

## Where we are

Handle builds the system of record for insurance brokers: carrier data made useful in screens and APIs. The product has to decide what can be trusted and explain what is still uncertain.

The team of five is moving from fast prototypes to agent coding with specs, tests and review. In this fictional lab, a teammate built **Cartera**, a receipts app. Brokers and Operations are losing trust in it. The sources and notes are small enough to inspect by hand.

## The problem

**How would you build one receipts feature end to end, from carrier data to a trusted record, to a screen a broker uses and an API or Model Context Protocol (MCP) tool their agent calls, so brokers can trust what it says, including when a carrier reports late?**

A useful result helps us understand:

- What makes a receipt safe for a broker to act on, and what is not ready yet.
- What the screen tells a broker about each receipt, where it came from and how current it is.
- What a broker's agent may ask for and may see, and how it matches the screen.
- One number a branch manager could quote, with what it counts and what it leaves out.
- How coding agents were used and what you checked by hand.

## One possible direction

Pick a request that matters to a broker, keep the source evidence, and carry a small slice through a record, a screen, an API and a metric. You might let someone inspect why a receipt has its current state before deciding whom to call.

You can change, wrap or replace parts of Cartera. These are suggestions, not required tools. TypeScript is expected and React is preferred for the screen because that is our daily stack. Extending Cartera's server-rendered screen counts the same. Other choices are fine if explained. Storage is free: Postgres, SQLite or files. A coherent slice is enough; you need not address every request.

## Explore the supplied environment

Unzip the lab, open its folder and run these in separate terminals:

```sh
python3 lab/portal.py --port 8765
node cartera/server.ts --port 8780
```

The portal needs Python 3.11+. Cartera needs Node 22.18+ and no packages. Open `http://127.0.0.1:8765` for Brújula and `http://127.0.0.1:8780` for Cartera. Both accept **alder** or **birch**, password **demo**.

The lab clock is fixed at 10 November 2026, 09:00 America/Mexico_City. Cartera starts from the morning of 9 November, the "before" state. [The fixture inventory](fixtures/README.md) links the Aurora exports, CRM files and portal snapshots. [The source notes](source-notes/aurora-export-guide.md) explain each export. All data is synthetic; no exchange rates are supplied.

Coding agents are welcome. No paid model call is required. Cartera is a teammate's prototype: its output is something to check, not a source of truth.

## What to share

1. **Working POC** of one feature end to end, with instructions another engineer can follow and two or three screenshots.
2. **A note of about one page, in English.** Bullets are fine. Cover what you built and why; what you treat as trusted and what is not yet; your metric and what it counts; what coding agents wrote and what you checked yourself; what you left out and the next increment; and one short paragraph for Operations explaining a late carrier payment to a broker with your screen. Writing and translation tools are fine for the note. We read it for clarity, not accent or idiom.
3. **Review of `changes/agent-pr-31/`:** merge, change or reject, in about ten lines, plus one test you would add. You may describe the test; a runnable one is stronger evidence.

## Time and review

**Time guide:** about 30 minutes reading, three hours building, 30 minutes for the note and the review. Reading counts inside the four hours.

**If you run short, cut in this order:** screenshots first, then the runnable test for the review (a described test is fine).

**Minimum hand-in:** one slice with a screen, one API route or tool, one metric, the note and the review.

**Delivery:** tell us the day you will deliver, then reply to your invitation with a link or a ZIP. The debrief is the next working day. Everyone who submits gets written feedback. No slide deck is needed.

The debrief is in English: 30 minutes with the System of Record lead, a 10-minute presentation and 20 minutes of discussion. **Be ready to** trace one value on your screen to its source, to run your PR review test, and to show what your screen and API say before and after the 10 November Aurora export.

**Live change:** we ask for one small change to data or a rule. You predict what changes, then edit and run your own POC with your own tools and agents, in about ten minutes. No preparation needed.

A separate 30-minute session with an Operations teammate, presenting the same case in plain language, is about working together, not another technical test. A People conversation follows. We aim to decide within 48 hours of the last conversation. Your invitation names one contact for questions about the materials.

## What we do not expect

We don't expect a production service, cloud deployment, real authentication, a design system, every request or a rewrite of Cartera.
