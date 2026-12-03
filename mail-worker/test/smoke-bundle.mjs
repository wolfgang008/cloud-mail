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
	compatibilityFlags: ['nodejs_als'],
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

	const languages = [
		['zh-CN,zh;q=0.9', '输入的邮箱不存在'],
		['en-US,en;q=0.9', 'Email does not exist'],
		['zh', '输入的邮箱不存在'],
		['ja-JP', 'Email does not exist']
	];
	await Promise.all(languages.map(async ([language, expected]) => {
		const response = await worker.dispatchFetch(`${origin}/api/login`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'Accept-Language': language },
			body: JSON.stringify({ email: 'missing@example.invalid', password })
		});
		assert.equal((await response.json()).message, expected);
	}));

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
	console.log('Worker verified localized login responses and mailbox access with test-only D1 and KV.');
} finally {
	await worker.dispose();
}
