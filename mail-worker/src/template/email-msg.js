import emailUtils from '../utils/email-utils';

const TELEGRAM_MESSAGE_LIMIT = 3500;
const TRUNCATED_SUFFIX = '...';

function escapeHtml(text = '') {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

function truncateText(text, maxLength) {
	if (!text || text.length <= maxLength) {
		return text || '';
	}

	if (maxLength <= TRUNCATED_SUFFIX.length) {
		return TRUNCATED_SUFFIX.slice(0, maxLength);
	}

	const prefix = text.slice(0, maxLength - TRUNCATED_SUFFIX.length);
	return prefix.replace(/[\uD800-\uDBFF]$/u, '') + TRUNCATED_SUFFIX;
}

export default function emailMsgTemplate(email, tgMsgTo, tgMsgFrom, tgMsgText) {

	let template = `<b>${escapeHtml(email.subject || '')}</b>`

		if (tgMsgFrom === 'only-name') {
			template += `

From\u200B：${escapeHtml(email.name || '')}`
		}

		if (tgMsgFrom === 'show') {
			template += `

From\u200B：${escapeHtml(email.name || '')}  &lt;${escapeHtml(email.sendEmail || '')}&gt;`
		}

		if(tgMsgTo === 'show' && tgMsgFrom === 'hide') {
			template += `

To：\u200B${escapeHtml(email.toEmail || '')}`

		} else if(tgMsgTo === 'show') {
		template += `
To：\u200B${escapeHtml(email.toEmail || '')}`
	}

	if(tgMsgText === 'show') {
		const text = emailUtils.htmlToText(email.content) || emailUtils.formatText(email.text);
		const prefix = `${template}

`;
		const maxTextLength = Math.max(0, TELEGRAM_MESSAGE_LIMIT - prefix.length);
		template += `

${escapeHtml(truncateText(text, maxTextLength))}`
	}

	return template;

}
