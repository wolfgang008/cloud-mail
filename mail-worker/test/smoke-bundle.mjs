import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { Miniflare } from 'miniflare';

const [bundle] = process.argv.slice(2);
assert.ok(bundle, 'Pass the built Worker entry point.');
const scriptPath = resolve(bundle);

const origin = 'https://cloud-mail.example.invalid';
const email = 'admin@example.invalid';
const password = 'ci-fixture-password';
const initSecret = 'ci-fixture-init-secret';
const worker = new Miniflare({
	modules: true,
	scriptPath,
	modulesRoot: dirname(scriptPath),
	compatibilityDate: '2025-06-04',
	bindings: { admin: email, domain: ['example.invalid'], jwt_secret: initSecret, password },
	d1Databases: { db: 'smoke-db' },
	kvNamespaces: { kv: 'smoke-kv' },
	durableObjects: { ws: { className: 'MailHub', useSQLite: true } }
});

try {
	const init = await worker.dispatchFetch(`${origin}/api/init/${initSecret}`);
	assert.equal(await init.text(), 'success');

	const cfg = await worker.dispatchFetch(`${origin}/api/setting/websiteConfig`);
	assert.equal((await cfg.json()).code, 200);

	const login = await worker.dispatchFetch(`${origin}/api/login`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', 'User-Agent': 'Cloud Mail CI' },
		body: JSON.stringify({ email, password })
	});
	const { code, message, data } = await login.json();
	assert.equal(code, 200, message);
	assert.ok(data.token);

	const db = await worker.getD1Database('db');
	const account = await db.prepare('SELECT account_id, user_id FROM account WHERE email = ?').bind(email).first();
	await db.prepare('INSERT INTO email (account_id, user_id, subject, text) VALUES (?, ?, ?, ?)')
		.bind(account.account_id, account.user_id, 'CI test message', 'synthetic message body').run();

	const path = `${origin}/api/email/list?accountId=${account.account_id}&type=0`;
	const denied = await worker.dispatchFetch(path);
	assert.equal((await denied.json()).code, 401);
	const list = await worker.dispatchFetch(path, { headers: { Authorization: data.token } });
	const inbox = await list.json();
	assert.equal(inbox.code, 200, inbox.message);
	assert.ok(inbox.data.list.some(row => row.subject === 'CI test message'));
	console.log('Worker started with test-only D1 and KV, verified login, and read a synthetic message.');
} finally {
	await worker.dispose();
}
