import { parseHTML } from 'linkedom';

const emailUtils = {

	getDomain(email) {
		if (typeof email !== 'string') return '';
		const parts = email.split('@');
		return parts.length === 2 ? parts[1] : '';
	},

	getName(email) {
		if (typeof email !== 'string') return '';
		const parts = email.trim().split('@');
		return parts.length === 2 ? parts[0] : '';
	},

	getBaseEmail(email) {
		const parts = email.split('@');
		if (parts.length !== 2) return '';
		const localPart = parts[0].split('+')[0];
		return localPart + '@' + parts[1];
	},

	formatText(text) {
		if (!text) return ''
		return text
			.split('\n')
			.map(line => {
				return line.replace(/[\u200B-\u200F\uFEFF\u034F\u200B-\u200F\u00A0\u3000\u00AD]/g, '')
					.replace(/\s+/g, ' ')
					.trim();
			})
			.join('\n')
			.replace(/\n{3,}/g, '\n')
			.trim();
	},

	htmlToText(content) {
		if (!content) return ''
		try {
			const { document } = parseHTML(`<div>${content}</div>`);
			const body = document.querySelector('body') || document.documentElement;
			body.querySelectorAll('head, style, script, title, template, noscript, [hidden]').forEach(el => el.remove());
			body.querySelectorAll('[style]').forEach(el => {
				if (/(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|mso-hide\s*:\s*all)\s*(?:!important\s*)?(?:;|$)/i.test(el.getAttribute('style'))) {
					el.remove();
				}
			});

			// Keep table rows and adjacent cells readable when the layout is flattened.
			body.querySelectorAll('tr').forEach(row => row.prepend(document.createElement('br')));
			body.querySelectorAll(':is(td, th) + :is(td, th)').forEach(cell => cell.prepend(' '));
			body.querySelectorAll('table').forEach(table => table.after(document.createElement('br')));
			return this.formatText(body.innerText);
		} catch (e) {
			console.error(e)
			return ''
		}
	},

	// 邮件列表只需纯文本摘要，避免为整封正文构造 DOM。
	htmlToListText(content) {
		if (!content) return '';
		const text = String(content)
			.replace(/<!--[\s\S]*?-->/g, ' ')
			.replace(/<(script|style|title|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
			.replace(/<\/?(?:br|p|div|li|tr|td|th|h[1-6]|blockquote|section|article|table|ul|ol)\b[^>]*>/gi, ' ')
			.replace(/<[^>]*>/g, ' ')
			.replace(/&(#(?:x[\da-f]+|\d+)|amp|lt|gt|quot|apos|nbsp|ndash|mdash|hellip|copy|reg|trade);/gi, (entity, name) => {
				const named = {
					amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
					ndash: '–', mdash: '—', hellip: '…', copy: '©', reg: '®', trade: '™'
				};
				if (name[0] !== '#') return named[name.toLowerCase()] || entity;
				const codePoint = name[1]?.toLowerCase() === 'x'
					? Number.parseInt(name.slice(2), 16)
					: Number.parseInt(name.slice(1), 10);
				try {
					return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : entity;
				} catch {
					return entity;
				}
			});
		return this.formatText(text);
	}
};

export default emailUtils;
