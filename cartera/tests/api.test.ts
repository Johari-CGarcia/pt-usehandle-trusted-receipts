
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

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

    assert.equal(allowedData.broker, 'alder');
    assert.ok(
      allowedData.receipts.every(
        (receipt: { broker: string }) => receipt.broker === 'alder',
      ),
    );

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