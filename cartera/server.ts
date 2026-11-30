import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { BROKERS, CLOCK, readSnapshot, selectRows, findReceipt, receiptGuidance, receiptEvidence, paymentTerms, summary, callList, displayDate, money, carrierDisplayName } from './model.ts';
import type { Broker, Receipt } from './model.ts';

const rows = readSnapshot();
const sessions = new Map<string, Broker>();
const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value: unknown) => String(value).replace(/[&<>"']/g, character => entities[character]);

function apiReceipt(row: Receipt) {
  return {
    ...row,
    carrierDisplayName: carrierDisplayName(row.carrier),
  };
}
function page(title: string, body: string, broker?: Broker) {
  const navigation = broker ? `
    <nav aria-label="Broker workspace"><a href="/receipts">Receipts</a><a href="/calls">Call list</a></nav>
    <form action="/logout" method="post"><button>Sign out</button></form>` : '';
  return `<!doctype html>
<html lang="${broker ? BROKERS[broker].locale : 'en'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} · Cartera</title><link rel="stylesheet" href="/style.css"></head>
<body><a class="skip" href="#main">Skip to receipts</a>
<header><a href="/receipts" class="brand">Cartera</a>${navigation}</header>
<main id="main">${body}</main><footer>Local prototype · Synthetic data · Lab clock ${CLOCK}</footer></body></html>`;
}

function login(error = '') {
  return page('Sign in', `
<section class="login"><h1>Your broker workspace</h1>${error ? `<p role="alert">${escape(error)}</p>` : ''}
<form method="post" action="/login">
<label for="username">Broker account</label><input name="username" id="username" autocomplete="username" required>
<label for="password">Password</label><input name="password" id="password" type="password" autocomplete="current-password" required>
<button>Open Cartera</button></form><p>Demo: alder or birch · password demo</p></section>`);
}

function receiptRow(row: Receipt, broker: Broker, calls: boolean) {
  const receiptUrl = `/receipt?${new URLSearchParams({
    carrier: row.carrier,
    receiptId: row.receiptId,
  }).toString()}`;

  const guidance = receiptGuidance(row);

  const canCall =
    guidance.action === 'Collection follow-up' &&
    Boolean(row.phone);

  const action = calls
    ? `
      <td>${escape(row.phone || '—')}</td>
      <td>
        ${canCall
          ? `<a href="tel:${escape(encodeURIComponent(row.phone))}">Call</a>`
          : `<a href="${escape(receiptUrl)}">Review receipt</a>`
        }
      </td>
    `
    : '';

  return `<tr data-receipt="${escape(row.receiptId)}">
<td>
  <a href="${escape(receiptUrl)}">
    ${escape(row.receiptId)}
  </a>
</td>
<td>${escape(row.customer)}</td>
<td>${escape(carrierDisplayName(row.carrier))}</td>
<td>${escape(row.policyId)}</td>
<td data-field="dueDate">${escape(displayDate(row.dueDate, broker))}</td>
<td class="amount">${escape(money(row.amount, row.currency, broker))}</td>
<td>
  <span class="state ${escape(row.status.toLowerCase())}">
    ${escape(row.status)}
  </span>
</td>
${action}
</tr>`;
}

function table(items: Receipt[], broker: Broker, calls = false) {
  const headings = ['Receipt', 'Customer', 'Carrier', 'Policy', 'Due date', 'Amount', 'State', ...(calls ? ['Phone', 'Action'] : [])];
  const header = headings.map(heading => `<th scope="col">${heading}</th>`).join('');
  const body = items.map(row => receiptRow(row, broker, calls)).join('')
    || `<tr><td colspan="${headings.length}">No receipts match these filters.</td></tr>`;
  return `<div class="table-scroll" role="region" aria-label="Receipts" tabindex="0"><table>
<caption>${calls ? 'Today’s call list' : 'Receipt book'} · ${items.length} rows</caption>
<thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function filterSelect(name: string, values: string[], current: string) {
  const options = values.map(value => `<option${value === current ? ' selected' : ''}>${escape(value)}</option>`).join('');
  return `<label>${name}<select name="${name.toLowerCase()}"><option value="">All</option>${options}</select></label>`;
}

function receiptDetail(row: Receipt, broker: Broker): string {
  const guidance = receiptGuidance(row);
  const evidence = receiptEvidence(row);
  const terms = paymentTerms(row.carrier, row.dueDate);

  const amount = money(row.amount, row.currency, broker);
  const paymentDate = row.paidOn
    ? displayDate(row.paidOn, broker)
    : 'Not provided';

  const periodExplanation =
    terms.phase === 'Within original term'
      ? 'The receipt remains within its original payment period.'
      : terms.phase === 'Within grace period'
        ? 'The original due date has passed, but payment is still allowed during the grace period.'
        : 'The allowed payment deadline has passed. This alone does not establish whether the customer paid.';

  const technicalFields = [
    ['Original carrier status', row.sourceStatus || 'Unavailable'],
    ['Source revision', String(row.revision)],
    ['Coverage through', row.coverageThrough || 'Not available'],
    ['Observed at', row.observedAt || 'Not available'],
  ];

  const renderTechnicalFields = () =>
    technicalFields.map(([label, value]) => `
      <div>
        <dt>${escape(label)}</dt>
        <dd>${escape(value)}</dd>
      </div>
    `).join('');

  return `
    <div class="heading receipt-heading">
      <div>
        <p class="receipt-identity">
          ${escape(carrierDisplayName(row.carrier))}
          · Receipt ${escape(row.receiptId)}
          · Policy ${escape(row.policyId)}
        </p>
        <h1>${escape(row.customer)}</h1>
      </div>
      <a href="/receipts">Back to receipts</a>
    </div>

    <section class="trusted-hero" aria-labelledby="payment-guidance-title">
      <div class="trusted-hero-main">
        <div class="trusted-status">
          <span class="state ${escape(row.status.toLowerCase())}">
            ${escape(row.status)}
          </span>
          <h2 id="payment-guidance-title">
            ${escape(guidance.headline)}
          </h2>
          <p>${escape(guidance.explanation)}</p>
        </div>

        <div class="trusted-amount">
          <span class="section-label">Amount</span>
          <strong>${escape(amount)}</strong>
          <span class="trusted-secondary">
            Payment date: ${escape(paymentDate)}
          </span>
        </div>
      </div>

      <div class="trusted-action">
        <div>
          <span class="section-label">Recommended action</span>
          <strong>${escape(guidance.action)}</strong>
        </div>
      </div>
    </section>

    <div class="trusted-context-grid">
      <section class="trusted-panel" aria-labelledby="payment-terms-title">
        <h2 id="payment-terms-title">Payment terms</h2>

        <div class="trusted-primary-value">
          <span class="section-label">Payment deadline</span>
          <strong>${escape(displayDate(terms.paymentDeadline, broker))}</strong>
        </div>

        <dl class="trusted-facts">
          <div>
            <dt>Original due date</dt>
            <dd>${escape(displayDate(terms.dueDate, broker))}</dd>
          </div>
          <div>
            <dt>Grace period</dt>
            <dd>${escape(`${terms.graceDays} days`)}</dd>
          </div>
          <div>
            <dt>Payment period</dt>
            <dd>${escape(terms.phase)}</dd>
          </div>
        </dl>

        <p class="trusted-explanation">
          ${escape(periodExplanation)}
        </p>
      </section>

      <section class="trusted-panel" aria-labelledby="payment-evidence-title">
        <h2 id="payment-evidence-title">Payment evidence</h2>

        <div class="trusted-primary-value">
          <span class="section-label">Carrier payment confirmation</span>
          <strong>${escape(guidance.confirmation)}</strong>
        </div>

        <dl class="trusted-facts">
          <div>
            <dt>Last carrier observation</dt>
            <dd>${escape(evidence.lastCarrierObservation)}</dd>
          </div>
          <div>
            <dt>Payments covered through</dt>
            <dd>${escape(evidence.paymentsCoveredThrough)}</dd>
          </div>
        </dl>

        <p class="trusted-explanation">
          ${escape(evidence.notice)}
        </p>
      </section>
    </div>

    <details class="technical-details trusted-technical">
      <summary>View carrier technical details</summary>
      <dl class="receipt-details">
        ${renderTechnicalFields()}
      </dl>
    </details>
  `;
}

export const server = createServer(async (req, res) => {
  const send = (code: number, body: string, type = 'text/html; charset=utf-8', headers = {}) => {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
    res.end(body);
  };
  const json = (code: number, value: unknown) => send(code, JSON.stringify(value), 'application/json; charset=utf-8');
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const token = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith('cartera_session='))?.slice(16);
  const broker = token ? sessions.get(token) : undefined;
  if (req.method === 'POST' && url.pathname === '/logout') {
    if (token) sessions.delete(token);
    send(303, '', 'text/html', {
      'Location': '/login',
      'Set-Cookie': 'cartera_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax',
    });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/login') {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 2048) {
        json(413, { error: 'form_too_large' });
        return;
      }
    }
    const form = new URLSearchParams(raw);
    const name = form.get('username') || '';
    if (!Object.hasOwn(BROKERS, name) || form.get('password') !== 'demo') {
      send(401, login('Account or password not recognized.'));
      return;
    }
    const key = randomBytes(24).toString('hex');
    sessions.set(key, name as Broker);
    send(303, '', 'text/html', {
      'Location': '/receipts',
      'Set-Cookie': `cartera_session=${key}; Path=/; HttpOnly; SameSite=Lax`,
    });
    return;
  }
  if (url.pathname === '/style.css') {
    send(200, readFileSync(new URL('./style.css', import.meta.url), 'utf8'), 'text/css; charset=utf-8');
    return;
  }
  if (url.pathname === '/login' && req.method === 'GET') {
    send(200, login());
    return;
  }
  if (!broker) {
    if (url.pathname.startsWith('/api/')) json(401, { error: 'login_required' });
    else send(303, '', 'text/html', { 'Location': '/login' });
    return;
  }
  // API routes
  if (req.method !== 'GET') {
    json(405, { error: 'method_not_allowed' });
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    const requestedBroker = url.searchParams.get('broker');

    if (requestedBroker && requestedBroker !== broker) {
      json(403, { error: 'forbidden' });
      return;
    }

    const account = broker;

    if (url.pathname === '/api/receipt') {
      const carrier = url.searchParams.get('carrier');
      const receiptId = url.searchParams.get('receiptId');

      if (!carrier || !receiptId) {
        json(400, { error: 'missing_receipt_identity' });
        return;
      }

      const receipt = findReceipt(rows, broker, carrier, receiptId);

      if (!receipt) {
        json(404, { error: 'receipt_not_found' });
        return;
      }

      json(200, {
        receipt: apiReceipt(receipt),
        guidance: receiptGuidance(receipt),
        evidence: receiptEvidence(receipt),
        paymentTerms: paymentTerms(receipt.carrier, receipt.dueDate),
      });
      return;
    };

    const selected = selectRows(
      rows,
      account,
      url.searchParams.get('status') || '',
      url.searchParams.get('carrier') || '',
    );
    if (url.pathname === '/api/receipts') {
      json(200, {
        broker: account,
        receipts: selected.map(apiReceipt),
      });
    } else if (url.pathname === '/api/summary') {
      json(200, summary(selected));
    } else if (url.pathname === '/api/calls') {
      json(200, {
        broker: account,
        calls: callList(selected).map(apiReceipt),
      });
    } else {
      json(404, { error: 'not_found' });
    }
    return;
  }
  if (url.pathname === '/') {
    send(303, '', 'text/html', { 'Location': '/receipts' });
    return;
  }

  if (url.pathname === '/receipt') {
    const carrier = url.searchParams.get('carrier');
    const receiptId = url.searchParams.get('receiptId');

    if (!carrier || !receiptId) {
      send(400, page(
        'Invalid receipt',
        '<h1>Receipt identity is incomplete.</h1>',
        broker,
      ));
      return;
    }

    const receipt = findReceipt(rows, broker, carrier, receiptId);

    if (!receipt) {
      send(404, page(
        'Receipt not found',
        '<h1>Receipt not found.</h1>',
        broker,
      ));
      return;
    }

    send(200, page(
      `Receipt ${receipt.receiptId}`,
      receiptDetail(receipt, broker),
      broker,
    ));
    return;
  }
  if (!['/receipts', '/calls'].includes(url.pathname)) {
    send(404, page('Not found', '<h1>Page not found</h1>', broker));
    return;
  }
  const status = url.searchParams.get('status') || '';
  const carrier = url.searchParams.get('carrier') || '';
  const selected = selectRows(rows, broker, status, carrier);
  const all = selectRows(rows, broker);
  const totals = summary(selected);
  const cards = `<dl class="summary">
<div><dt>Receipts</dt><dd>${totals.receipts}</dd></div>
<div><dt>Overdue</dt><dd>${totals.overdue}</dd></div>
<div><dt>Due</dt><dd>${totals.due}</dd></div>
<div><dt>Confirmed paid</dt><dd>${totals.confirmedPaid}</dd></div>
<div><dt>Needs review</dt><dd>${totals.needsReview}</dd></div>
</dl>`;
  const isCalls = url.pathname === '/calls';
  const body = `<div class="heading"><div><p>${broker === 'alder' ? 'Alder' : 'Birch'} · Broker workspace</p>
<h1>${isCalls ? 'Call list' : 'Receipts'}</h1></div><a href="/api/receipts?broker=${broker}">JSON API</a></div>
${cards}<form class="filters" method="get">${filterSelect('Status', ['Paid', 'Due', 'Overdue'], status)}
${filterSelect(
  'Carrier',
  [...new Set(all.map(row => carrierDisplayName(row.carrier)))],
  carrierDisplayName(carrier),
)}
<button>Apply filters</button><a href="${url.pathname}">Clear</a></form>${table(isCalls ? callList(selected) : selected, broker, isCalls)}`;
  send(200, page('Receipts', body, broker));
});
const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const port = portIndex >= 0 ? Number(args[portIndex + 1]) : 8780;
server.listen(port, '127.0.0.1', () => console.log(`Cartera at http://127.0.0.1:${port}`));
