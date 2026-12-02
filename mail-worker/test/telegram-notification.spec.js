import PostalMime from 'postal-mime';
import { afterEach, describe, expect, it, vi } from 'vitest';
import telegramService from '../src/service/telegram-service';
import emailMsgTemplate from '../src/template/email-msg';

vi.mock('../src/service/setting-service', () => ({
	default: {
		query: async () => ({
			tgBotToken: 'fixture-bot-token',
			tgChatId: '123',
			tgMsgFrom: 'hide',
			tgMsgTo: 'hide',
			tgMsgText: 'show'
		})
	}
}));

afterEach(() => vi.unstubAllGlobals());

describe('Telegram notification text', () => {
	it('uses the visible HTML when the plain-text alternative includes CSS', async () => {
		const raw = [
			'Subject: Sign-in & account',
			'MIME-Version: 1.0',
			'Content-Type: multipart/alternative; boundary="fixture"',
			'',
			'--fixture',
			'Content-Type: text/plain; charset=UTF-8',
			'',
			'@import url(example.css); .code { color: red; }',
			'Your sign-in code: 246810',
			'--fixture',
			'Content-Type: text/html; charset=UTF-8',
			'',
			'<html><body><style>@import url(example.css); .code { color: red; }</style>',
			'<span style="display: none !important">Hidden preview</span>',
			'<h1>Your sign-in code</h1><p>Copy &amp; paste this value:</p>',
			'<table><tr><th>Code</th><td>246810</td></tr><tr><th>Valid for</th><td>5 minutes</td></tr></table>',
			'<p>Thanks<br>The team</p></body></html>',
			'--fixture--',
			''
		].join('\r\n');
		const parsed = await PostalMime.parse(raw);
		expect(parsed.text).toContain('@import');
		const text = emailMsgTemplate({ ...parsed, content: parsed.html }, 'hide', 'hide', 'show');
		expect(text).toBe([
			'<b>Sign-in &amp; account</b>',
			'',
			'Your sign-in code',
			'Copy &amp; paste this value:',
			'Code 246810',
			'Valid for 5 minutes',
			'',
			'Thanks',
			'The team'
		].join('\n'));
	});

	it('falls back to plain text and respects the hide-body preference', () => {
		const email = { subject: 'Update', text: 'First line\n<literal> & plain text' };
		expect(emailMsgTemplate(email, 'hide', 'hide', 'show')).toBe('<b>Update</b>\n\nFirst line\n&lt;literal&gt; &amp; plain text');
		expect(emailMsgTemplate(email, 'hide', 'hide', 'hide')).toBe('<b>Update</b>');
	});

	it('shortens a long body without splitting characters or HTML entities', () => {
		const email = { subject: 'Long', text: '🍎&'.repeat(2000) };
		const text = emailMsgTemplate(email, 'hide', 'hide', 'show');
		expect(text.isWellFormed()).toBe(true);
		expect(text).toMatch(/(?:🍎|&amp;)\.\.\.$/u);
		expect(text.replaceAll('&amp;', '&').length).toBeLessThanOrEqual(3500);
	});
});

describe('Telegram notification buttons', () => {
	it('omits buttons for regular mail and sends only a copy button for a code', async () => {
		const requests = [];
		vi.stubGlobal('fetch', vi.fn(async (_url, options) => {
			requests.push(JSON.parse(options.body));
			return new Response(null, { status: 200 });
		}));

		await telegramService.sendEmailToBot({}, { subject: 'Regular mail' });
		await telegramService.sendEmailToBot({}, { subject: 'Login code', code: '246810' });

		expect(requests).toHaveLength(2);
		expect(requests[0]).not.toHaveProperty('reply_markup');
		expect(requests[1].reply_markup.inline_keyboard).toEqual([
			[{ text: '246810', copy_text: { text: '246810' } }]
		]);
	});
});
