import { afterEach, describe, expect, it, vi } from 'vitest';
import kvObjService from '../src/service/kv-obj-service';
import proxyService from '../src/service/proxy-service';
import jwtUtils from '../src/utils/jwt-utils';

afterEach(() => vi.unstubAllGlobals());

describe('public KV files', () => {
	it('skips KV reads for keys outside the file namespaces', async () => {
		const getWithMetadata = vi.fn();
		const c = { env: { kv: { getWithMetadata } } };
		for (const key of ['internal-test-value', '', 'attachments/', 'static/background/']) {
			expect(await kvObjService.getObj(c, key)).toBeNull();
		}
		expect(getWithMetadata).not.toHaveBeenCalled();
	});

	it.each(['attachments/test.pdf', 'static/background/test.png'])('serves stored files from %s', async key => {
		const getWithMetadata = vi.fn().mockResolvedValue({
			value: new TextEncoder().encode('fixture').buffer,
			metadata: { contentType: 'application/octet-stream' }
		});
		const c = { env: { kv: { getWithMetadata } } };
		const response = await kvObjService.getObj(c, key);
		expect(getWithMetadata).toHaveBeenCalledWith(key, { type: 'arrayBuffer' });
		expect(await response.text()).toBe('fixture');
	});
});

describe('email image proxy', () => {
	const c = { env: { jwt_secret: 'test-only-signing-key' } };

	it('issues an expiring token scoped to the authorized email', async () => {
		const rows = await proxyService.addAccessTokens(c, [{ emailId: 7, content: '<p>Fixture</p>' }]);
		const token = await jwtUtils.verifyToken(c, rows[0].imageProxyToken);
		expect(token).toMatchObject({ scope: 'email-image-proxy', emailId: 7 });
		expect(token.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
	});

	it('rejects requests without a matching token before any upstream fetch', async () => {
		const fetch = vi.fn();
		vi.stubGlobal('fetch', fetch);
		const params = new URLSearchParams({ emailId: '7', url: 'https://example.invalid/image.png' });
		expect((await proxyService.fetchImage(c, params)).status).toBe(403);
		params.set('token', await proxyService.accessToken(c, 8));
		expect((await proxyService.fetchImage(c, params)).status).toBe(403);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('passes through the status code of an external error without its body or headers', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => new Response('External error page', {
			status: 404,
			headers: { 'Content-Type': 'text/html', 'Set-Cookie': 'fixture=true' }
		})));
		const response = await proxyService.fetchValidatedImage(new URL('https://example.invalid/image.png'));
		expect(response.status).toBe(404);
		expect(await response.text()).toBe('');
		expect(response.headers.has('Set-Cookie')).toBe(false);
	});
});
