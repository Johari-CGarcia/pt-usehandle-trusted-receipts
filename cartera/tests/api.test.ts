
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { receiptGuidance, receiptEvidence, carrierDisplayName, paymentTerms, displayDate } from '../model.ts';

test('API restricts receipt access to the authenticated broker', async () => {
    const port = 18780;
    const baseUrl = `http://127.0.0.1:${port}`;

    const child = spawn(
        process.execPath,
        ['cartera/server.ts', '--port', String(port)],
        { stdio: ['ignore', 'pipe', 'pipe'] },
    );

    try {
        // Wait for the test server to become available.
        let ready = false;

        for (let attempt = 0; attempt < 50; attempt++) {
            if (child.exitCode !== null) {
                throw new Error('Test server exited unexpectedly');
            }

            try {
                const response = await fetch(`${baseUrl}/login`);
                if (response.ok) {
                    ready = true;
                    break;
                }
            } catch {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        }

        assert.ok(ready, 'Test server did not start');

        const login = await fetch(`${baseUrl}/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                username: 'alder',
                password: 'demo',
            }),
            redirect: 'manual',
        });

        assert.equal(login.status, 303);

        const cookie = login.headers.get('set-cookie');
        assert.ok(cookie);

        const headers = {
            Cookie: cookie.split(';')[0],
        };

        const allowed = await fetch(
            `${baseUrl}/api/receipts?broker=alder`,
            { headers },
        );

        assert.equal(allowed.status, 200);

        const allowedData = await allowed.json();

        assert.ok(
            allowedData.receipts.every(
                (receipt: { carrier: string; carrierDisplayName: string }) =>
                receipt.carrierDisplayName === carrierDisplayName(receipt.carrier),
            ),
        );

        assert.equal(allowedData.broker, 'alder');
        assert.ok(
            allowedData.receipts.every(
                (receipt: { broker: string }) => receipt.broker === 'alder',
            ),
        );

        const receipt = allowedData.receipts[0];

        assert.ok(receipt);

        const params = new URLSearchParams({
            carrier: receipt.carrier,
            receiptId: receipt.receiptId,
        });

        const detail = await fetch(
            `${baseUrl}/api/receipt?${params}`,
            { headers },
        );

        assert.equal(detail.status, 200);

        const detailData = await detail.json();

        assert.equal(
            detailData.receipt.carrierDisplayName,
            carrierDisplayName(detailData.receipt.carrier),
        );

        assert.deepEqual(
            detailData.evidence,
            receiptEvidence(detailData.receipt),
        );

        assert.deepEqual(
            detailData.guidance,
            receiptGuidance(detailData.receipt),
        );

        assert.deepEqual(
            detailData.paymentTerms,
            paymentTerms(
                detailData.receipt.carrier,
                detailData.receipt.dueDate,
            ),
        );

        assert.equal(detailData.receipt.broker, 'alder');
        assert.equal(detailData.receipt.carrier, receipt.carrier);
        assert.equal(detailData.receipt.receiptId, receipt.receiptId);


        const detailPage = await fetch(
            `${baseUrl}/receipt?${params}`,
            { headers },
        );

        assert.equal(detailPage.status, 200);

        const html = await detailPage.text();

        assert.ok(html.includes('Payment terms'));

        assert.ok(
            html.includes(
                displayDate(
                    detailData.paymentTerms.paymentDeadline,
                    'alder',
                ),
            ),
        );

        assert.ok(
            html.includes(detailData.paymentTerms.phase),
        );

        if (detailData.paymentTerms.graceDays > 0) {
            assert.ok(
                html.includes(`${detailData.paymentTerms.graceDays} days`),
            );
        }

        assert.ok(html.includes(detailData.evidence.notice));

        assert.ok(
        html.includes(detailData.evidence.lastCarrierObservation),
        );

        assert.ok(
        html.includes(detailData.evidence.paymentsCoveredThrough),
        );

        assert.ok(html.includes(`Receipt ${receipt.receiptId}`));
        assert.ok(html.includes(receipt.customer));

        assert.ok(html.includes('Recommended action'));
        assert.ok(html.includes('Payment evidence'));
        assert.ok(html.includes('Carrier payment confirmation'));
        assert.ok(html.includes('Last carrier observation'));
        assert.ok(html.includes('Payments covered through'));
        assert.ok(html.includes('View carrier technical details'));

        assert.match(
            html,
            /<details\b[^>]*class="[^"]*\btechnical-details\b[^"]*"/,
        );

        assert.ok(html.includes(receipt.sourceStatus));

        const guidance = receiptGuidance(detailData.receipt);

        assert.ok(html.includes(guidance.headline));
        assert.ok(html.includes(guidance.action));
        assert.ok(html.includes(guidance.explanation));

        const forbiddenDetail = await fetch(
            `${baseUrl}/api/receipt?${new URLSearchParams({
                broker: 'birch',
                carrier: receipt.carrier,
                receiptId: receipt.receiptId,
            })}`,
            { headers },
        );

        assert.equal(forbiddenDetail.status, 403);
        assert.deepEqual(await forbiddenDetail.json(), {
            error: 'forbidden',
        });

        const missing = await fetch(
            `${baseUrl}/api/receipt?carrier=Aurora&receiptId=NOT-FOUND`,
            { headers },
        );

        assert.equal(missing.status, 404);

        const invalid = await fetch(
            `${baseUrl}/api/receipt?carrier=Aurora`,
            { headers },
        );

        assert.equal(invalid.status, 400);

        const forbidden = await fetch(
            `${baseUrl}/api/receipts?broker=birch`,
            { headers },
        );

        assert.equal(forbidden.status, 403);

        const forbiddenData = await forbidden.json();

        assert.deepEqual(forbiddenData, {
            error: 'forbidden',
        });
    } finally {
        child.kill();
    }
});