import i18next from 'i18next';
import { tryGetContext } from 'hono/context-storage';
import zh from './zh.js';
import en from './en.js';

const resources = {
	en: {
		translation: en
	},
	zh: {
		translation: zh,
	},
};

i18next.init({
	initAsync: false,
	fallbackLng: 'en',
	resources,
});

const translateEnglish = i18next.getFixedT('en');
const translateChinese = i18next.getFixedT('zh');

export const t = (key, values) => {
	const language = tryGetContext()?.req.header('accept-language')?.split(/[-,;]/, 1)[0].trim().toLowerCase();
	const translate = language === 'zh' ? translateChinese : translateEnglish;
	return translate(key, values);
};
