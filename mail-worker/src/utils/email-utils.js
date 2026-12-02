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
	}
};

export default emailUtils;
