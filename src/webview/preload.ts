/**
 * Вэб-старонкі Steam (Крама, Супольнасць).
 * Крама захоўвае радкі ў некалькіх схаваных слоўніках (Map) — агульным
 * LocalizationManager і асобных "праектных". Таму перахопліваем Map.prototype.get:
 * калі запытваецца радок з нашым ID і яго тэкст супадае (па хэшы) з арыгіналам
 * на en/ru/uk/pl, аддаём беларускі.
 * Тэкст, які старонка паспела намаляваць да плагіна, і старыя (серверныя) часткі
 * старонак без ID замяняюцца па поўным супадзенні тэксту (на мове старонкі) —
 * АЛЕ толькі ўнутры зон інтэрфейсу (шапка, падвал, загалоўкі, кнопкі, службовыя
 * подпісы старонкі гульні). Назвы гульняў, апісанні, агляды, імёны — па-за зонамі
 * або ў спісе выключэнняў, туды плагін не заходзіць.
 * Слоўнік без ID — ліст web_dict мастар-файла (dictpack.json).
 * Плагін Millennium працуе ў асобным "свеце" старонкі, таму код устаўляецца праз <script>.
 */
import { T0, RS0 } from './t0';
import PACK from './webpack.json';
import DICT from './dictpack.json';
import TAGS from './tagspack.json';
import TAGNAMES from './tagnames.json';
import BANNERS from './bannerpack.json';
import SCOPED from './scoped.json';

const LOG = '[steam-be web]';
const T1 = performance.now();   // слоўнікі разабраныя, пачынаецца код плагіна

function mainWorld(P: Record<string, string[][]>, D: Record<string, any[][]>, TB: Record<string, string>, TNM: Record<string, Record<string, number>>, scoped: Record<string, [string, string, string[], string][]>, TM: any, remoteArt: boolean[] = []) {
	const tMain = performance.now();
	const LOG = '[steam-be web]';   // асобна: гэты код выконваецца ўжо ў самой старонцы
	const w = window as any;
	if (w.__beWeb) return;
	const S: any = (w.__beWeb = { v: '0.8.8', tags: 0, get: 0, dom: 0, lang: '', host: location.hostname });
	const TIME: any = (w.__beTime = Object.assign({}, TM || {}, { main: tMain }));
	const HO = Object.prototype.hasOwnProperty;
	const h = (s: string) => { let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; } return (x % 2176782336).toString(36); };

	// --- 1. Перахоп слоўнікаў ---
	const CACHE: Record<string, string> = Object.create(null);
	// Дадатковыя радкі Replay звяраем адначасова па ID і арыгінале.
	// Кароткія подпісы («Wide», «Controller») не трапляюць у агульны слоўнік.
	const replayIds: Record<string, [string[], string]> = Object.create(null);
	if (location.hostname === 'store.steampowered.com') {
		for (const [id, , forms, be] of scoped['replay-ids'] || []) replayIds[id] = [forms, be];
	}
	function look(k: string, v: string): string {
		const kk = k.charCodeAt(0) === 35 ? k.slice(1) : k;
		// Код мовы належыць Steam. Старыя пакеты таксама маглі мець такі ключ.
		if (kk === 'language') return v;
		const extra = replayIds[kk] && location.pathname.startsWith('/replay/') ? replayIds[kk] : undefined;
		if (extra && extra[0].includes(v)) { S.get++; return extra[1]; }
		if (!HO.call(P, kk)) return v;
		const ck = kk + '\u0001' + v;
		const c = CACHE[ck];
		if (c !== undefined) return c;
		const vs = P[kk];
		let r = v;
		let mine = false;
		for (const x of vs) if (x[0] === v) { mine = true; break; }
		if (!mine) {
			// Steam часам мяняе прабелы на неразрыўныя (польская: «1\u00a0godz.») — правяраем і варыянт са звычайнымі
			const hl = /[\u00a0\u202f]/.test(v) ? [h(v), h(v.replace(/[\u00a0\u202f]/g, ' '))] : [h(v)];
			outer: for (const hv of hl) for (const x of vs) { if (x[1] === hv || x[2] === hv || x[3] === hv || x[4] === hv) { r = x[0]; break outer; } }
		}
		CACHE[ck] = r;
		if (r !== v) S.get++;
		return r;
	}
	const OG = Map.prototype.get;
	if (!TM.domOnly) Map.prototype.get = function (this: Map<any, any>, k: any) {
		const v = OG.call(this, k);
		if (typeof v !== 'string' || typeof k !== 'string') return v;
		try { return look(k, v); } catch (e) { return v; }
	};

	// --- 2. Замена тэксту на старонцы — ТОЛЬКІ ў зонах інтэрфейсу ---
	// Мова старонкі: атрыбут lang, а калі яго няма (Майстэрня, стварэнне групы) — ?l= у адрасе або кука Steam_Language
	const LCODE: Record<string, string> = { english: 'en', russian: 'ru', ukrainian: 'uk', polish: 'pl' };
	const qs = (location.search.match(/[?&]l=([a-z]+)/) || [])[1] || '';
	const ck = (document.cookie.match(/(?:^|;\s*)Steam_Language=([a-z]+)/) || [])[1] || '';
	const receiptLanguage = location.hostname === 'help.steampowered.com'
		? location.pathname.match(/^\/(en|ru|uk|pl)\/wizard\/HelpViewReceipt\//i)?.[1] : '';
	const lm = (receiptLanguage || document.documentElement.lang || LCODE[qs] || LCODE[ck] || '').toLowerCase();
	const col = /^ru/.test(lm) ? 2 : /^uk/.test(lm) ? 3 : /^pl/.test(lm) ? 4 : /^en/.test(lm) ? 1 : 0;
	S.lang = lm + ':' + col;
	// 2a. Радкі з ID (па тэксце) — калі адзін тэкст мае некалькі перакладаў, бярэм самы частый.
	const RV: Record<string, string | null> = Object.create(null);
	if (col) {
		const CNT: Record<string, Record<string, number>> = Object.create(null);
		for (const k in P) for (const x of P[k]) {
			const hv = x[col];
			if (!hv) continue;
			const c = CNT[hv] || (CNT[hv] = Object.create(null));
			c[x[0]] = (c[x[0]] || 0) + 1;
		}
		for (const hv in CNT) {
			let best: string | null = null, bn = 0;
			// пры роўнай колькасці бярэцца першы варыянт: лепш блізкі пераклад, чым арыгінал
			for (const be in CNT[hv]) { const n = CNT[hv][be]; if (n > bn) { best = be; bn = n; } }
			RV[hv] = best;
		}
	}
	// 2b. Слоўнік старых частак старонак (ліст web_dict), па зонах.
	const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	type ZD = { exact: Map<string, string>; sel: [string, string, string][]; tpl: [RegExp, number[], string, boolean][] };
	const ZD: Record<string, ZD> = Object.create(null);
	function mkZD(rows: any[][], cols: number[]): ZD {
		const zd: ZD = { exact: new Map(), sel: [], tpl: [] };
		for (const c of cols) for (const r of rows) {
			const src = r[c];
			if (!src) continue;
			const be = r[0];
			if (r[5]) { zd.sel.push([r[5], src, be]); continue; }
			if (/%\d\$s/.test(src)) {
				const order: number[] = [];
				const re = '^' + esc(src).replace(/%(\d)\\\$s/g, (_m: string, d: string) => { order.push(+d); return '(.+?)'; }) + '$';
				zd.tpl.push([new RegExp(re), order, be, Array.isArray(r[6]) && (r[6] as any).indexOf(c) >= 0]);
			} else if (!zd.exact.has(src)) zd.exact.set(src, be);
		}
		// спачатку больш дакладныя шаблоны (больш пастаяннага тэксту): «Апублікавана … Адрэдагавана …» раней за «Апублікавана …»
		const lit = (re: RegExp) => re.source.replace(/\(\.\+\?\)/g, '').length;
		zd.tpl.sort((a, b) => lit(b[0]) - lit(a[0]));
		return zd;
	}
	for (const z in D as any) ZD[z] = col ? mkZD(D[z], [col]) : { exact: new Map(), sel: [], tpl: [] };
	// Галоўная Крамы часта паказвае загалоўкі блокаў не на мове інтэрфейсу (украінскі — па-англійску),
	// таму для яе дадаткова правяраем радкі на астатніх трох мовах.
	// Супольнасць і профіль: адзін агульны набор шаблонаў, адсартаваны па дакладнасці. Інакш агульны шаблон
	// адной зоны («%1$s тому» → «%1$s таму») спрацоўваў раней за дакладны другой («Востаннє в мережі %1$s год., %2$s хв тому»).
	const ZD_COMM: Record<string, ZD> = Object.create(null);
	if (col) {
		ZD_COMM['Сообщество'] = mkZD([...(D['Сообщество'] || []), ...(D['Профиль'] || [])], [col]);
		ZD_COMM['Профиль'] = mkZD([...(D['Профиль'] || []), ...(D['Сообщество'] || [])], [col]);
	}
	const ZD_HOME_ANY: ZD | null = col && D['Главная'] ? mkZD(D['Главная'], [1, 2, 3, 4].filter((c) => c !== col)) : null;
	// Значэнне падстаноўкі ў шаблоне: назва тэга, радок слоўніка той жа зоны (напрыклад, катэгорыя
	// кіраўніцтва ў «Выключыць вынікі з меткай: %1$s») або дата; інакш застаецца як ёсць.
	// Падстаўляны кавалак шаблону («Русский» у «Обзоры (%1$s):») — кароткі. Калі пераклад аргумента раптам
	// значна даўжэйшы за сам аргумент, гэта выпадковае супадзенне — пакідаем арыгінал.
	function sub(v: string, zd?: ZD, p?: Element): string {
		const r = sub0(v, zd, p);
		const k = v.trim();
		if (r !== v && r.length > Math.max(30, k.length * 3 + 10)) return v;
		return r;
	}
	function sub0(v: string, zd?: ZD, p?: Element): string {
		const k = v.trim();
		// радок слоўніка, прывязаны да гэтага месца старонкі (напрыклад, катэгорыі ў фільтры кіраўніцтваў)
		if (zd && p) for (const [sel, src, be] of zd.sel) if (src === k && be.indexOf('%') < 0 && p.closest(sel)) return v.replace(k, be);
		const ex = (zd && OG.call(zd.exact, k)) || (ZD['Общее'] && OG.call(ZD['Общее'].exact, k));
		if (ex && ex.indexOf('%') < 0) return v.replace(k, ex);
		const tn = tagName(v);
		if (tn) return tn;
		const rv = RV[h(k)];
		if (rv && rv.indexOf('%') < 0) return v.replace(k, rv);
		const d = dateTr(v);
		// дата вялікімі літарамі («30 НОЯБ., 10 Ч. GMT-8» у загалоўку прэміі Steam)
		if (d === v && /\p{Lu}{2}/u.test(v) && v === v.toUpperCase()) { const dl = dateTr(v.toLowerCase()); if (dl !== v.toLowerCase()) return dl.toUpperCase(); }
		return d;
	}
	function tpl1(src: string, be: string, t: string, zd?: ZD, p?: Element): string | null {
		const order: number[] = [];
		const re = new RegExp('^' + esc(src).replace(/%(\d)\\\$s/g, (_m: string, d: string) => { order.push(+d); return '(.+?)'; }) + '$');
		const m = t.match(re);
		if (!m) return null;
		let out = be; order.forEach((n, i) => { out = out.split('%' + n + '$s').join(sub(m[i + 1], zd, p)); });
		return clean(out);
	}
	// 2c. Месяцы ў датах
	const MON: [RegExp, number][] = [];
	([
		['jan(uary)?', 'feb(ruary)?', 'mar(ch)?', 'apr(il)?', 'may', 'june?', 'july?', 'aug(ust)?', 'sep(t|tember)?', 'oct(ober)?', 'nov(ember)?', 'dec(ember)?'],
		['янв(\\.|аря|арь)?', 'фев(р?\\.|раля|раль)?', 'мар(\\.|та|т)?', 'апр(\\.|еля|ель)?', 'ма(я|й)', 'июн(\\.|я|ь)?', 'июл(\\.|я|ь)?', 'авг(\\.|уста|уст)?', 'сен(т?\\.|тября|тябрь)?', 'окт(\\.|ября|ябрь)?', 'ноя(б?\\.|бря|брь)?', 'дек(\\.|абря|абрь)?'],
		['січ(\\.|ня|ень)?', 'лют(\\.|ого|ий)?', 'бер(\\.|ез\\.|езня|езень)?', 'квіт(\\.|ня|ень)?', 'трав(\\.|ня|ень)?', 'черв(\\.|ня|ень)?', 'лип(\\.|ня|ень)?', 'серп(\\.|ня|ень)?', 'вер(\\.|ес\\.|есня|есень)?', 'жовт(\\.|ня|ень)?', 'лист(\\.|оп\\.|опада|опад)?', 'груд(\\.|ня|ень)?'],
		['sty(\\.|cznia|czeń)?', 'lut(\\.|ego|y)?', 'mar(\\.|ca|zec)?', 'kwi(\\.|etnia|ecień)?', 'maj(a)?', 'cze(\\.|rwca|rwiec)?', 'lip(\\.|ca|iec)?', 'sie(\\.|rpnia|rpień)?', 'wrz(\\.|eśnia|esień)?', 'paź(\\.|dziernika|dziernik)?', 'lis(\\.|topada|topad)?', 'gru(\\.|dnia|dzień)?'],
	] as string[][]).forEach((a) => a.forEach((m, i) => MON.push([new RegExp('^' + m + '$', 'i'), i])));
	const BE_SHORT = ['студз.', 'лют.', 'сак.', 'крас.', 'мая', 'чэрв.', 'ліп.', 'жн.', 'вер.', 'кастр.', 'ліст.', 'снеж.'];
	const BE_NOM = ['студзень', 'люты', 'сакавік', 'красавік', 'травень', 'чэрвень', 'ліпень', 'жнівень', 'верасень', 'кастрычнік', 'лістапад', 'снежань'];
	const WD_BE = ['панядзелак', 'аўторак', 'серада', 'чацвер', 'пятніца', 'субота', 'нядзеля'];
	const WD_SH = ['пн', 'аў', 'ср', 'чц', 'пт', 'сб', 'нд'];
	const WD: [RegExp, number, boolean][] = [];
	([
		['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
		['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'],
		['понеділок', 'вівторок', 'середа', 'четвер', 'пʼятниця|п’ятниця|п\'ятниця', 'субота', 'неділя'],
		['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'],
	] as string[][]).forEach((a) => a.forEach((m, i) => WD.push([new RegExp('^(' + m + ')$', 'i'), i, false])));
	([
		['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
		['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'],
		['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'],
		['pon\\.?', 'wt\\.?', 'śr\\.?', 'czw\\.?', 'pt\\.?', 'sob\\.?', 'niedz\\.?'],
	] as string[][]).forEach((a) => a.forEach((m, i) => WD.push([new RegExp('^(' + m + ')$', 'i'), i, true])));
	const caseLike = (src: string, out: string) => src === src.toUpperCase() && src !== src.toLowerCase() ? out.toUpperCase() : (/^\p{Lu}/u.test(src) ? out[0].toUpperCase() + out.slice(1) : out);
	function wdTr(t: string): string | null {
		for (const [re, i, sh] of WD) if (re.test(t)) return caseLike(t, (sh ? WD_SH : WD_BE)[i]);
		return null;
	}
	const mon = (w: string) => { for (const [re, i] of MON) if (re.test(w)) return i; return -1; };
	function replayMonthLabel(value: string): string | null {
		const label = value.trim();
		let month = mon(label);
		if (month < 0) month = mon(label.replace(/\.$/u, ''));
		return month < 0 ? null : month === 4 ? 'май' : BE_SHORT[month];
	}
	function replayRange(t: string): string | null {
		// Дыяпазон у картцы серыі можа быць гатовым радком з сервера.
		const pair = t.replace(/^(?:From|З|Od)\s+/iu, '').split(/\s+(?:to|—|до|do)\s+/iu);
		if (pair.length !== 2) return null;
		const days = pair.map((date) => {
			const m = date.match(/^([^,\s]+),?\s+(\d{1,2})\s+([^\s]+)$/u);
			if (!m) return null;
			const day = wdTr(m[1]) ?? (WD_SH.includes(m[1]) ? m[1] : null);
			const month = mon(m[3]);
			const label = month >= 0 ? BE_SHORT[month] : BE_SHORT.includes(m[3]) ? m[3] : null;
			return day && label ? day.toLowerCase() + ', ' + m[2] + ' ' + label : null;
		});
		return days.every(Boolean) ? days.join(' — ') : null;
	}
	function dateTr(v: string): string {
		const t = v.trim();
		const w0 = wdTr(t); if (w0) return v.replace(t, w0);
		// Каляндар можа змяшчаць дзень тыдня і лікавую дату ў адным вузле.
		const numericDay = t.match(/^([^\d\s,]+)\s+(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?)$/u);
		if (numericDay) { const day = wdTr(numericDay[1]); if (day) return v.replace(t, day + ' ' + numericDay[2]); }
		const wd = t.match(/^([^\d\s,]+),\s+(.+)$/u);
		if (wd) { const w1 = wdTr(wd[1]); if (w1) { const d = dateTr(wd[2]); return v.replace(t, w1 + ', ' + d); } }
		const dt = t.match(/^(.+?)\s+(?:@|в|о|o)\s+(\d{1,2}):(\d{2})(:\d{2})?\s*(am|pm)?(\s+[A-Z]{2,5})?$/iu);
		if (dt) {
			const d = dateTr(dt[1]);
			if (d !== dt[1]) {
				let hh = +dt[2]; const ap = (dt[5] || '').toLowerCase();
				if (ap === 'pm' && hh < 12) hh += 12; if (ap === 'am' && hh === 12) hh = 0;
				return v.replace(t, d + ' а ' + String(hh).padStart(2, '0') + ':' + dt[3] + (dt[4] || '') + (dt[6] || ''));
			}
			return v;
		}
		let m = t.match(/^(\d{1,2})\s+([^\d\s,]+),?\s+(\d{4})(\s*(г\.|р\.))?$/u);
		if (m) { const i = mon(m[2]); if (i >= 0) return v.replace(t, m[1] + ' ' + BE_SHORT[i] + ' ' + m[3] + ' г.'); }
		m = t.match(/^([^\d\s,]+)\s+(\d{1,2}),\s+(\d{4})$/u);
		if (m) { const i = mon(m[1]); if (i >= 0) return v.replace(t, m[2] + ' ' + BE_SHORT[i] + ' ' + m[3] + ' г.'); }
		// дата з часам: «30 нояб., 10 GMT-8», «30 НОЯБ., 10 Ч. GMT-8», «NOV 30, 10 AM PST» (прэмія Steam)
		m = t.match(/^(\d{1,2})\s+([^\d\s,]+),\s+(\d{1,2}(?::\d{2})?(?!\d).*)$/u) || null;
		if (m) { const i = mon(m[2]); if (i >= 0) return v.replace(t, m[1] + ' ' + caseLike(m[2], BE_SHORT[i]) + ', ' + m[3].replace(/^(\d{1,2}(?::\d{2})?)\s*(ч\.|год\.?)/iu, (_x: string, h1: string, u: string) => h1 + ' ' + caseLike(u, 'гадз.'))); }
		m = t.match(/^([^\d\s,]+)\s+(\d{1,2}),\s+(\d{1,2}(?::\d{2})?(?!\d).*)$/u);
		if (m) { const i = mon(m[1]); if (i >= 0) return v.replace(t, m[2] + ' ' + caseLike(m[1], BE_SHORT[i]) + ', ' + m[3]); }
		m = t.match(/^(\d{1,2})\s+([^\d\s,]+)$/u);
		if (m) { const i = mon(m[2]); if (i >= 0) return v.replace(t, m[1] + ' ' + BE_SHORT[i]); }
		m = t.match(/^([^\d\s,]+)\s+(\d{1,2})$/u);
		if (m) { const i = mon(m[1]); if (i >= 0) return v.replace(t, m[2] + ' ' + BE_SHORT[i]); }
		m = t.match(/^([^\d\s,]+)\s+(\d{4})(\s*(г\.|р\.))?$/u);
		if (m) { const i = mon(m[1]); if (i >= 0) { const n = BE_NOM[i]; return v.replace(t, (/^\p{Lu}/u.test(m[1]) ? n[0].toUpperCase() + n.slice(1) : n) + ' ' + m[2]); } }
		return v;
	}

	// Рэзервовы пераклад службовых радкоў. Кожнае правіла патрабуе супадзення
	// адраса, самога элемента і поўнага тэкставага вузла ці атрыбута.
	const pagePath = () => location.pathname.replace(/\/$/, '');
	const isReplay = (pathname: string) => location.hostname === 'store.steampowered.com' && /^\/replay\/(?:my|\d+)(?:\/\d{4})?$/.test(pathname);
	let path = pagePath();
	let replayPage = isReplay(path);
	let seasonStyle: HTMLStyleElement | undefined;
	function pageScopes() {
		const scopes: string[] = [];
		seasonStyle?.remove();
		seasonStyle = undefined;
		if (location.hostname === 'store.steampowered.com') {
			if (col && (replayPage || path === '' || /^\/steamawards(?:\/2026)?$/.test(path))) {
				// Motiva Sans выбірае іншы шрыфт для кірыліцы. Не змяняем
				// памеры, насычанасць, значкі, выявы і вобласці націскання.
				const style = document.createElement('style');
				style.id = 'steam-be-season-fonts';
				const heavy = replayPage ? ':is(.JaQ-T-PjTIE-, .f5HUQVPUdec-)' : path === ''
					? '.seasonal_sale .home_seasonal_banner :is(.home_seasonal_banner_eyebrow, .home_seasonal_banner_title, .home_seasonal_banner_button)'
					: '#StoreTemplate :is(._04ddfpX21jg-, .HbIPGp6WNus-)';
				const regular = replayPage ? '.nbjVLh9MBsI- [data-selected]' : path === ''
					? '.seasonal_sale :is(.home_section_title, .home_section_subtitle, .home_title)'
					: '#StoreTemplate :is(.yMTtqxdIyFc-, .CHImQyHvMqI-, .ZnwT7xv7y5w-, ._7EmD5ERShQY-, .py5WPGHorzU- > div, .MxGu-7fjHRM-, .fgP1V-Un4bE-, .ZXN6hW5Lex4-, .i5XsEuAlH74-)';
				style.textContent = `
					${heavy} { font-family: "Arial Black", "Segoe UI Black", Arial, sans-serif !important; }
					${regular} { font-family: "Segoe UI", Arial, sans-serif !important; }
				`;
				(document.head || document.documentElement).appendChild(style);
				seasonStyle = style;
			}
			scopes.push('store');
			if (path === '') scopes.push('home');
			else if (/^\/app\/\d+(?:\/[^/]+)?$/.test(path)) scopes.push('app');
			else if (path === '/explore/new') scopes.push('new');
			else if (path === '/explore/upcoming') scopes.push('up');
			else if (/^\/recommended\/morelike\/(?:app|bundle|sub)\/\d+$/.test(path)) scopes.push('similar');
			else if (/^\/communityrecommendations(?:\/trendingreviews)?$/.test(path)) scopes.push('recs');
			else if (path === '/search') scopes.push('search');
			else if (path === '/recommended/friendactivity') scopes.push('friends');
			else if (path === '/dlcforyou') scopes.push('dlc');
			else if (path === '/remoteplay_hub') scopes.push('remote');
			else if (path === '/remoteplay') scopes.push('remote-detail');
			else if (path === '/greatondeck') scopes.push('deck');
			else if (path === '/demos') scopes.push('demos');
			else if (path === '/gifts') scopes.push('gifts');
			else if (/^(?:\/wishlist(?:\/.*)?|\/(?:id|profiles)\/[^/]+\/wishlist)$/.test(path)) scopes.push('wishlist');
			else if (/^\/checkout(?:\/|$)/.test(path)) scopes.push('checkout');
			else if (path === '/charts') scopes.push('charts');
			else if (/^\/curators(?:\/(?:home|mycurators|recommendedcurators|topcurators|aboutcurators))?$/.test(path)) scopes.push('curators');
			else if (/^\/(?:curator|developer|publisher|franchise)\/[^/]+(?:\/(?:lists|list\/\d+|about|news))?$/.test(path)) scopes.push('creator');
			if (/^\/dlc\/\d+(?:\/[^/]+)?(?:\/lists(?:\/list\/\d+)?)?$/.test(path)) scopes.push('dlc-catalog');
			if (path === '/specials') scopes.push('specials');
			if (path === '/steamawards' || path === '/steamawards/2026') scopes.push('awards-2026');
			if (path === '/sale/alawarpublishersale2026') scopes.push('alawar-sale');
			if (path === '/developer/goblinz_publishing') scopes.push('goblinz-creator');
			if (/^\/account(?:\/|$)/.test(path)) scopes.push('account');
			if (/^\/phone\/(?:manage|edit)$/.test(path)) scopes.push('account-phone');
			if (path === '/twofactor/manage') scopes.push('account-steamguard');
			if (path === '/account/languagepreferences') scopes.push('account-language');
			if (path === '/account/preferences') scopes.push('account-preferences');
			if (path === '/account/gatedaccess') scopes.push('account-playtests');
		} else if (location.hostname === 'checkout.steampowered.com') {
			scopes.push('checkout');
		} else if (location.hostname === 'steamcommunity.com') {
			scopes.push('community-profile-widget');
			if (path === '/discussions') scopes.push('forums-game-list');
			if (/^\/app\/\d+(?:\/discussions(?:\/.*)?)?$/.test(path)) scopes.push('discussion-navigation');
			if (/^\/app\/\d+\/allnews$/.test(path)) scopes.push('app-news');
			if (path === '/market') scopes.push('market-index');
			if (/^\/(?:id|profiles)\/[^/]+$/.test(path)) scopes.push('profile-badge');
			if (/^\/app\/\d+\/(?:videos|screenshots|images|reviews)$/.test(path)) scopes.push('hub');
			if (/^\/(?:(?:id|profiles)\/[^/]+\/home|my\/(?:home|activity)|home|activity)$/.test(path)) scopes.push('activity');
		}
		if (scopes.includes('home') || scopes.includes('recs')) scopes.push('review-carousel');
		if (replayPage) scopes.push('replay');
		if (replayPage || scopes.includes('home') || scopes.includes('awards-2026')) scopes.push('season-ui');
		return scopes;
	}
	let scopes = pageScopes();
	const supportHost = location.hostname === 'help.steampowered.com';
	const currentArticle = () => supportHost ? path.match(/^\/(?:[a-z-]+\/)?faqs\/view\/([a-f0-9-]+)$/i)?.[1].toUpperCase() : undefined;
	let articleCode = currentArticle();
	function supportScopes(): string[] {
		const active: string[] = [];
		const pagePath = location.pathname.replace(/\/$/, '');
		const legacy = !articleCode && location.hash.match(/^#!?(Help[A-Za-z]+(?:\/[^?#]*)?(?:\?[^#]*)?)$/i)?.[1];
		const page = legacy ? new URL('/wizard/' + legacy, location.origin) : location;
		const wizard = page.pathname.match(/^\/(?:[a-z-]+\/)?wizard\/([^/]+)/i)?.[1].toLowerCase();
		if (wizard === 'helpwithunknowncharges') active.push('support-unknown-charges');
		if (wizard === 'helprequests') active.push('support-requests');
		const game = wizard === 'helpwithgame' || wizard === 'helpwithgameissue' || wizard === 'helpwithgametechnicalissue' || wizard === 'helpcontactfortechnicalissue';
		const purchase = wizard === 'helpwithmypurchase' || wizard === 'helpwithpurchaseissue';
		if (game) {
			if (wizard === 'helpwithgameissue' && new URLSearchParams(page.search).get('issueid') === '123') active.push('support-removal');
			active.push('support-game-details');
		}
		if (purchase) active.push('support-purchase');
		if (game || purchase || wizard === 'helpwithrefund') active.push('support-refund');
		if (wizard === 'helpviewreceipt') active.push('support-receipt');
		active.push('support-wizard');
		if (/^\/(?:[a-z-]+\/)?accountdata(?:\/|$)/i.test(pagePath)) active.push('support-accountdata');
		if (/^\/(?:[a-z-]+\/)?(?:login|wizard\/login)$/i.test(pagePath)) active.push('support-login');
		if (articleCode) {
			active.unshift('support-faq-' + articleCode.toLowerCase());
			active.push('support-faq-ui');
		}
		return active;
	}
	const accountColumns = [col, ...[1, 2, 3, 4].filter((c) => c !== col)];
	let accountNavigationDict = location.hostname === 'store.steampowered.com' && scopes.includes('account') ? mkZD(D['Аккаунт'] || [], accountColumns) : null;
	let accountLanguageDict = location.hostname === 'store.steampowered.com' && scopes.includes('account-language') ? mkZD(D['Языки'] || [], accountColumns) : undefined;
	const ACCOUNT_PREFS_EXCLUDED = '#global_header, #footer, .store_header_ctn, #store_header, .responsive_store_nav, #responsive_page_menu, [data-featuretarget^="store-menu"], .app_tag, .tag_name, .tag_dynamic, [data-tagid], [data-tag-id], .match, .custom_word, .custom_word_list, .game_name, .app_name, a[href*="/app/"], a[href*="/bundle/"], a[href*="/sub/"]';
	const compileScope = (scope: string) => (scoped[scope] || []).map(([sel, kind, originals, be]) => ({
		sel: scope === 'account-preferences' ? `:is(${sel}):not(:is(${ACCOUNT_PREFS_EXCLUDED}, :is(${ACCOUNT_PREFS_EXCLUDED}) *))` : sel,
		kind, be,
		action: supportHost && sel.includes('issueid=') && originals.length === 1 && originals[0] === '%1$s'
			? sel.match(/(\/wizard\/[A-Za-z/]+).*?issueid=(\d+)/) : undefined,
		// Толькі поўны лічбавы загаловак Replay. Назвы гульняў і адвольныя шаблоны не падыходзяць.
		replaySets: scope === 'replay' && kind === 'number' && originals.includes('You completed %1$s achievement sets'),
		exact: originals.filter((s) => !s.includes('%1$s')),
		patterns: originals.filter((s) => s.includes('%1$s')).map((s) => {
			const keys: string[] = [];
			const numeric = kind === 'number' || kind === 'data-tooltip-html' || kind === 'tooltip-line';
			const body = s.split(/(%\d\$s)/).map((part) => {
				if (!/^%\d\$s$/.test(part)) return esc(part);
				keys.push(part);
				if (numeric) return '(\\d+(?:[ .,]\\d+)*)';
				if (kind === 'language-tooltip') return '([^<>]+?)';
				if (kind === 'masked-card') return part === '%1$s' ? '([a-zA-Z][a-zA-Z .-]{0,32})' : '(\\d{2,4})';
				return '(.+?)';
			}).join('');
			return { re: new RegExp('^' + body + '$'), keys };
		}),
	}));
	const compiledScopes = new Map<string, ReturnType<typeof compileScope>>();
	function rulesFor(active: string[]) {
		return active.flatMap((scope) => {
			let rules = compiledScopes.get(scope);
			if (!rules) {
				rules = compileScope(scope);
				compiledScopes.set(scope, rules);
			}
			return rules;
		});
	}
	let supportRoute = supportHost ? location.href : '';
	let scopedRules = rulesFor(supportHost ? supportScopes() : scopes);
	let hasScopedHashes = scopedRules.some((rule) => rule.kind === 'hash-text');
	// Steam можа замяніць змесціва ў тым жа дакуменце. Абнаўляем кантэкст перад апрацоўкай новых вузлоў.
	function refreshSupportRules() {
		if (supportHost) {
			if (supportRoute === location.href) return false;
			supportRoute = location.href;
			path = pagePath();
			const next = currentArticle();
			if (articleCode !== next) document.getElementById('steam-be-support-overview')?.remove();
			articleCode = next;
		} else {
			const next = pagePath();
			if (next === path) return false;
			path = next;
			replayPage = isReplay(path);
			scopes = pageScopes();
			protectedCopy = storeItemCopy();
			NO_TAGS = disableTags();
			accountNavigationDict = scopes.includes('account') ? mkZD(D['Аккаунт'] || [], accountColumns) : null;
			accountLanguageDict = scopes.includes('account-language') ? mkZD(D['Языки'] || [], accountColumns) : undefined;
		}
		scopedRules = rulesFor(supportHost ? supportScopes() : scopes);
		hasScopedHashes = scopedRules.some((rule) => rule.kind === 'hash-text');
		return true;
	}
	// Запасны подпіс усёй кнопкі дапушчальны толькі для адназначнага дзеяння.
	function matchesSupportAction(p: Element, text: string, action: RegExpMatchArray | null): boolean {
		const a = p.closest('a.help_wizard_button');
		if (!a || !action || a.textContent?.trim().replace(/\s+/g, ' ') !== text.trim()) return false;
		try {
			const u = new URL(a.getAttribute('href') || '', document.baseURI);
			const ids = u.searchParams.getAll('issueid');
			const route = u.pathname.replace(/^\/(?:en|ru|uk|pl)(?=\/wizard\/)/i, '').replace(/\/$/, '');
			return u.origin === location.origin && route === action[1].replace(/\/$/, '') && ids.length === 1 && ids[0] === action[2];
		} catch { return false; }
	}
	function scopedText(p: Element, text: string, attr = ''): string | null {
		if (!scopedRules.length) return null;
		const current = text.replace(/\s+/g, ' ');
		const fingerprint = !attr && hasScopedHashes ? h(current) : '';
		for (const r of scopedRules) {
			if (r.kind === 'hash-text') {
				if (fingerprint && r.exact.includes(fingerprint) && p.matches(r.sel)) return r.be;
				continue;
			}
			if (attr ? r.kind !== attr : !['text', 'number', 'date', 'punctuation', 'masked-card', 'review-score'].includes(r.kind)) continue;
			if (r.exact.includes(current) && p.matches(r.sel)) return r.be;
			for (const { re, keys } of r.patterns) {
				const m = current.match(re);
				if (!m) continue;
				if (!p.matches(r.sel) && !(r.replaySets && replayPage && p.matches('div[class]:not(:has(*)), h1, h2, h3')
					&& !p.closest('a, button, [role="button"], .app_name, .game_name, [contenteditable], [data-appid], #global_header, #footer')
					&& p.textContent?.trim() === text.trim() && !userText(p))) continue;
				if (r.action !== undefined && !matchesSupportAction(p, current, r.action)) continue;
				if (r.kind === 'date') {
					const index = keys.indexOf('%1$s') + 1;
					const date = dateTr(m[index]);
					if (date === m[index]) continue;
					m[index] = date;
				}
				if (r.kind === 'language-tooltip') {
					return r.be.replace('%1$s', () => langList(m[1], p) ?? m[1]);
				}
				return r.be.replace(/%\d\$s/g, (key) => m[keys.indexOf(key) + 1]);
			}
		}
		return null;
	}
	// 2c'. Даты, якія старонка фармуе праз toLocaleDateString (новыя старонкі Супольнасці)
	if (col && !TM.domOnly) {
		const OLD = Date.prototype.toLocaleDateString;
		Date.prototype.toLocaleDateString = function (this: Date, ...a: any[]) {
			const r = OLD.apply(this, a as any);
			try {
				const month = replayPage && a[1]?.month === 'short' ? replayMonthLabel(r) : null;
				return month ?? dateTr(r);
			} catch (e) { return r; }
		};
		const OLDS = Date.prototype.toLocaleString;
		Date.prototype.toLocaleString = function (this: Date, ...a: any[]) {
			const r = OLDS.apply(this, a as any);
			try { return dateTr(r); } catch (e) { return r; }
		};
		try {
			const D = Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'format');
			if (D && D.get) {
				const g = D.get;
				Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', { configurable: true, get: function (this: any) {
					const f = g.call(this);
					return function (d?: any) { const r = f(d); try { return dateTr(r); } catch (e) { return r; } };
				} });
			}
		} catch (e) { /* */ }
	}
	// 2d. Зоны. Па-за імі тэкст не чапаем ніколі.
	const HOME = '.community_recommendations_block .view_more, .community_recommendations_block .hours, .content_hub_capsule_ctn .label, .info_ctn .reason, .ds_flag, #recommended_by_deep_dive_title, .home_content h2, .home_content_reason, .home_content .btnv6_white_transparent, .home_section_title, .home_section_subtitle, .home_title_ctn, .title_grid, .see_more_link, .home_tabs_row_ctn, .tab_controls_ctn, .home_gift_card_text, .more_content, .more_content_desc, #LoadingText, .topseller_title, .topseller_subtext, .main_reason, .tab_item_release_date, .broadcast_live_stream_icon, .discount_aria_label, .game_review_summary, .review_count';
	const APP = '.banner_open_in_steam, .page_title_area .btnv6_blue_hoverfade, .grid_label, #appHeaderGridContainer .grid_content, .user_reviews_summary_row .subtitle, .user_reviews_summary_row .nonresponsive_hidden, .responsive_reviewdesc_short, .release_date, .dev_row .subtitle, .responsive_block_header, .glance_tags_label, #reviewsHeader_responsive, .gamehighlight_desktopcarousel, #queueActionsCtn, .game_area_purchase_game > h1, .game_area_purchase_game > h2, .btn_addtocart, #gameAreaDLCSection .gradientbg, #category_block, .game_area_details_specs_ctn .label, #shareEmbedRow, #LanguagesHeader, .responsive_banner_link_title, #languageTable .checkcol, #languageTable .ellipsis, .all_languages, .Agency, .block_title, .communitylink_points_shop_item, .linkbar, #genresAndManufacturer b, .game_page_autocollapse_readmore, .game_area_sys_req strong, .sysreq_tab, #game_area_metalink, .steam_curators_block .block_header, #aboutThisGame h2:first-of-type, .game_area_sys_req_note, #EmbedModal, .app_tag_modal_right, .app_tag_modal_left, #game_area_reviews > h2, .breadcrumbs .blockbg > a:first-child, .notice_box_content, .franchise_notice .franchise_name, .game_area_already_owned, .game_area_play_stats .details_block, #review_create, .queue_menu_flyout, .DRM_notice, .recommendation_reasons, .responsive_apppage_details_right.heading, .game_purchase_options_editions_header_title, .package_contents > b, .package_contents_show_more, .btn_packageinfo, .package_in_library_flag, .bundle_label, .collectionComplete, .dlc_highlight_reason, .game_area_dlc_price, #dlc_footer, .sys_req > h2, .game_area_sys_req li, .breadcrumbs .blockbg > a[href*="/genre/"], .breadcrumbs .blockbg > a[href*="/franchise/"], #genresAndManufacturer a[href*="/genre/"], .app_tag_modal_content, .game_area_already_owned_btn, .package_contents_show_less, #earlyAccessHeader, .early_access_banner, .game_pt_note, .family_info, #game_area_content_descriptors > h2, #game_area_content_descriptors > p, .game_area_description > h2:not(.bb_tag), .game_purchase_discount_countdown, .ds_completetheset, .package_contents > div, #game_area_purchase > a[href*="/bundlelist/"], body.sub .breadcrumbs, body.sub .game_area_description > h2, body.sub h2.no_margin, body.sub .package_totals_area, body.sub .block_header, body.sub .details_block b, body.sub .details_block i, body.sub .rightcol i, body.sub .tab_item_details, body.sub .language_list, body.sub .details_block a[href*="/genre/"], body.sub .DRM_notice, .bundle_label, .bundle_base_discount, body.sub .discount_pct[data-tooltip-text]';
	// Кіраўніцтвы: галоўная і спіс кіраўніцтваў гульні, стварэнне і рэдагаванне свайго.
	// Назва кіраўніцтва і загалоўкі ўжо створаных раздзелаў — тэкст карыстальніка, у зону не ўваходзяць.
	const GUIDES = '.apphub_Guides .subtitle_ctn, .apphub_Guides #AppHubSearch .searchTextContainer, .guides_home_section_title, .guides_home_view_all_link, .guide_home_category_name, .guide_home_category_count, .apphub_responsive_menu .subheader, .apphub_ResponsiveMenuItem, .editGuideHeader, .editGuidePageTitle > span, .newCollectionDesc, #SubmitGuideForm, .editGuidePageControls, .editGuidePageSectionTitle, .editGuidePageSectionDesc, .editGuideEmptyDetailBox, .editGuideTOCSectionControls, .editGuideTOCControls, .editGuideTOCSection.empty .editGuideTOCSectionTitle, .editGuideSubSectionPageControlsContainer, .editGuideChangesDesc, .editGuideSubSectionLabel, .editGuideSubSectionPreviewImagesDesc, #UploadPreviewImages, .editGuideInsertOptionControls';
	// Старонка аплаты (checkout.steampowered.com) — уся службовая, акрамя назваў тавараў і імя акаўнта
	const CHECKOUT_HOST = location.hostname === 'checkout.steampowered.com';
	// старонка пра ранні доступ (store.steampowered.com/earlyaccessfaq): уласная зона, класы ў яе агульныя
	const earlyAccess = () => location.hostname === 'store.steampowered.com' && /^\/earlyaccessfaq/.test(location.pathname);
	const EXCL_CHECKOUT = '#review_account_body, .checkout_review_item_title, .checkout_review_cart_item a, .cart_item_desc, input, textarea';
	const HOME_LABELS = '#home_featured_and_recommended, #home_tags_section .home_title, #home_accountblocks_section .home_title';
	const ZONES: [string, string][] = [
		['Шапка', '#global_header, #responsive_page_menu, [data-featuretarget^="store-menu"], #StoreTemplate [role="navigation"], #CommunityTemplate [role="navigation"]'],
		['Подвал', '#footer, [data-featuretarget="footer"], #cookiePrefPopup'],
		// падарункавыя карты і ўліковы запіс (store.steampowered.com/digitalgiftcards, /account)
		['Аккаунт', 'body.account .page_header_ctn, body.account .page_content, body.redeemwalletcode .page_header_ctn, body.redeemwalletcode .page_content'],
		['Главная', HOME],
		['Страница игры', APP],
		['Всплывающее окно игры', '#global_hover_content, .tab_preview, #tab_preview_container'],
		// чарга рэкамендацый (store.steampowered.com/explore)
		['Список рекомендаций', '.page_header_ctn .header_area, .discovery_queue_apps, .discovery_queue_customize_ctn, .explore_rightcol_box, .rightcol > h2, .leftcol > .pageheader, .faq_question, .faq_answer, .discovery_queue_overlay_message, .dq_item_reason, .tag_browse_header_area, .tag_browse_options, .tag_browse_description, .browse_tag_games h3 .btn_medium'],
		['Сообщество', GUIDES + ', .apphub_SectionFilter, .localmenu_subarea > .subheader, .learnMore, .rightDetailsBlock, .appHubSearchTextForm, .discussionSearchTextContainer, .apphub_CardRating, .apphub_CardControls, .received_compensation, .blotter_page_title, .friendslist_entry_content, .friends_link_block, .friends_add_block, .friends_launch_area .webchat_launch, .profile_friends_ingame, .blotter_eventsblock, #blotter_statuspost_submit, #blotter_appselect_app_activeoption, .blotter_author_block, .blotter_daily_rollup_line, .blotter_control_container, .blotter_viewallcomments_container, .commentthread_header, .commentthread_subscribe_ctn, .commentthread_entry_submitlink, .found_helpful, .vote_header, .control_block, .ss_spoiler_text, .share_ctn, #SharePopup, .dynamiclink_author, .community_home_header, .community_home_app_shortcuts_list_header, .new_items_num, .community_home_search_title, .apphub_sectionTab, .responsive_tab_select, .community_home_sort_options, #HeaderUserBreadcrumbs, .sharedfiles_usercontrols_label, .sharedfiles_usercontrol_ctn label, [id^="sharedfiles_filterselect_"][id$="_activeoption"], #sharedfiles_filterselect_app_option_0, [id^="sharedfiles_view_option_"], [id^="sharedfiles_filterselect_display_option_"], [id^="sharedfiles_privacy_option_"], .sectionTabs, #ScreenshotManagementControlsTop, #ScreenshotManagementControlsBottom, #NoItemsContainer, #BackToTop, #imgWallLoadingPageModal, #confirmBatchModalContents, #noSelectedShotsModalContents, #privacyFailedModalContents, #confirmUnlinkAccountModalContents, #confirmShowVideoPrivacyModalContents, .video_footer_ctn, #instructions_main, .image_grid_title, .rightSectionTopTitle, .workshopBrowsePaging, .rightbox_list_option_content, #hover_user_action_history, .ugc_show_warning_image, .profile_small_header_location, .review_stat .giantNumberSubhead, .review_list h1, .review_box .header, .vote_header .hours, .vote_header .title, .early_access_review, .review_box .posted, .control_block, .dselect_container, .dropcontainer, .review_app_actions, .review_gameoptions, .responsive_review_gameoptions, .review_page_content .panel, .ratingBar, .playTime, .recommendation_date, .ratingSummary, #ReviewEdit, .review_edit_received_compensation, .review_page_content .friendBlock + div, .commentthread_comment_timestamp, .sharedfiles_item_page_header .breadcrumbs, #bannedNotification, #incompatibleNotification, .currentVisibility, .visibilityDesc, #ItemControls, #JustFavorited, .sidebar .panel .title, .sidebar .general_btn, .sidebar .rightSectionTopTitle, .detailsStatsContainerLeft, .detailsStatsContainerRight, .stats_table, .commentthread_workshop_authorbadge, #AddToCollectionDialogLoading, #AddToCollectionDialogNoEligibleCollections, .descriptionLabel, .item_text_edit_button, .ratingSection, .guideAuthors, .workshopTags, .friends_favorited_text, .commentTabs, #GuideTableOfContents, #DeveloperComments, .responsive_local_menu .btnv6_blue_hoverfade, #visibilityselect, .friendBlock .friendSmallText, .share_controls_steam, .share_controls_page_link, .market_headertip, .inventory_rightnav, #inventory_more_dselect_container, #inventory_more_droplist, .filter_ctn, #inventory_pagecontrols, .inventory_msg_content, .pending_gifts_header, #gift_error_modal_content, #gift_unpack_install_modal, .giftcard_billing_required, #billing_info_form label, #market_sell_dialog, #market_buynow_dialog, #market_removelisting_dialog, #market_advancedsearch_dialog, .market_dialog_content, .trade_protection_description, .trade_protection_example, .market_headertip_text, .profile_subpage_selector, .tradeoffer_welcome_ctn, .rightcol_controls, .newtradeoffer, .inventory_history_pagingrow, .tradehistory_date, .tradehistory_event_description, .market_header_text, .user_info, #marketBetaNoteCtn, #myMarketTabs, .market_tab_well_tab_contents, .item_market_action_button_contents, .my_market_header, .market_listing_table_message, #escrow_description, #market_search_advanced_show, .market_search_sidebar_contents, .market_search_sidebar_section_tip_small, .market_show_more_games, .market_listing_table_header, #popularItemsMore, .market_paging_summary, .market_title_text, .apphub_Chat, .apphub_Stats, .apphub_friends_who_played_recently_title, .apphub_friend_block .ellipsis, .found_helpful, .apphub_CardContentType, .fiveStar, .date_posted, .responsive_tab_control, .forum_newtopic_header, .subforum_radios_label, .subforum_radio_topics, .forum_paging_summary, .forum_topic_lastpost, .forum_pagesize_options, .forum_search_notice, .forum_subscribe_button, .rightcol_minor_text, .forum_list_postcount, .forum_list_name, .rightbox .weblink, .rightbox_content_header, .breadcrumb_current_page, .forum_topic_pinned_notice, .popup_menu_item, .forum_comment_action, .forum_audit, .commentthread_entry_autosubscribe, .topicstats_label, .forum_topic, .large_title, .steam_discussions_intro, #tab_general, #tab_games, #tab_tools, .discussions_view_more_link, #forum_list_general h2, .recent_game_discussion_count, .discussions_forumlist_header, .discussions_forumlist_topiccount, .discussions_forumlist_lastpost, .discussions_forumlist_forumname, .group_breadcrumbs, .discussions_searchSort, .discussion_search_pagingcontrols, .searchresult_forumname, #report_modal_content, .browseApps, .appInfo, .current_player_workshop_title, .current_player_workshop_link, .subscribeRSS, .commentsLink, .numRatings, .workshop_item_header .col_right, .change_note_link, .sidebar .panel, #JustSubscribed, .game_area_purchase_game h1, #updateKVTagsForm, .itemContents, .follower_tt, .commentthread_entry, .commentthread_comment_actions, .commentthread_textarea, #manage_friends_control, .profile_friends.title_bar, .profile_friends .title, #search_results_sentinvites_empty, #state_ignored_friends, #state_blocked_friends, #friends_coplay_ctn .description, #friends_coplay_ctn #friends_list > div, .manage_action, #search_text_box, #search_text_box_sent, .profile_groups, .broadcast_moderators_header, #friends_broadcast_moderators .profile_friends, .badge_details_set_favorite, .badge_empty_right, .new_items_num, .gamecards_inventorylink, .badge_friends_have_earned_label, .badge_card_to_collect_links, .badge_card_to_collect_info, .badge_card_set_text, .badge_friendwithgamecard_actions, .badge_title, .badge_card_to_collect_header, .gamecard_badge_progress, #inventory_more_trigger, #filter_control, .workshopLink, #no_items, .community_search_container h2, #PromptModalForm, .creatorsBlock .friendBlock span, #content form .formRow, #content p.greyText, #abbreviation_info, #link_info, #public_info, .group_create_btn, #ig_bottom #mainContents > .title, #ig_bottom #mainContents > .subtitle, .menu_panel, #profileBlock > div:first-child, .workshop_apps_paging_summary, .rightbox_list_option_content, .apphub_OtherSiteInfo, .screenshotAppDesc, .sidebar .rightSectionTitle, #GetMoreContentBtn, #action_wait, #NoMoreContent, #appHubLoadingPageModal, .workshop_browse_menu_area, #mainContents > .breadcrumbs, .rightbox .content > a.btn_medium, .forum_report_instructions, .responsive_tab_control > label, .forum_responsive_newtopic_action, .subforum_radio_name, .forum_newtopic_action, #hover_subscriptions, .hover_user_action_history, .forumtopic_reply_entry, .detailBox .game_area_purchase_game h1 > span, .browseAppsTitleContainer .searchApps, .parentCollectionsTitle, .parentCollectionsNumOthers'],
		['Профиль', '.profile_summary_footer, .favorite_badge_description .xp, .btn_profile_action, .profile_in_game_header, .count_link_label, .profile_customization_editlink, .profile_customization_header, .myworkshop_playerName, .guide_showcase_author, .showcase_stat .label, .showcase_bodylabel, .games_played_title, #replay .stat_ctn, .profile_recentgame_header, .recentgame_quicklinks, .game_info_achievement_summary, .game_info_badge_description .xp, .published_file_link, .commentthread_header_label, #reportAbuseModal, .abuseOption, #profile_action_dropdown_link, #profile_action_dropdown .popup_menu_item, .profile_actions_follow, .persona_level, .profile_header_actions, #NamePopup, .profile_topfriends .friendBlock .friendSmallText, .profile_topfriends .friendBlock span, .game_info_details, .screenshot_showcase_stat, #abuseForm, .profile_small_header_location, .profile_in_game_header, .friends_nav, .profile_friends.title_bar, #manage_friends_control, #add_friends_button, #manage_friends, #search_results_empty, .state_block, .friend_last_online_text, .profile_xp_block, .profile_badges_sortoptions, .profile_badges_header_title, .profile_paging, .badge_title_stats_playtime, .badge_title_stats_drops, .how_to_get_card_drops_ctn, .card_drop_info_dialog, .badge_progress_info, .badge_title_playgame, a.btn_grey_black, .profile_customization, .profile_in_game_name, .showcase_stat[data-tooltip-text]'],
		['React', '[data-featuretarget]'],
		['SSR', '#StoreTemplate, #CommunityTemplate'],   // новыя старонкі (чарты, спіс жаданага, вынікі года): толькі дакладныя радкі са слоўнікаў
	];
	const EXCL = '[role="navigation"] a[href*="/app/"], .app_name, .tab_item_name, .tab_item_title, .persona_name, .persona, #account_pulldown, .username, .top_tag, .home_title, .discount_prices, .discount_pct, .discount_original_price, .discount_final_price, #language_dropdown, .playerAvatar, .friend_name, .info_ctn .reason .tags, .single_title, .home_content_reason a, #recommended_by_deep_dive_title a, #global_hover_content h4, #global_hover_content .app_tag, .tab_preview h2, .tab_preview .app_tag, .game_area_dlc_name, .game_purchase_price, #developers_list, .glance_tags .app_tag, a[href*="/sub/"], a[href*="/bundle/"], a[href*="/news/app/"], a[href*="/news/group/"], a[href*="/news/post/"], a[href*="/news/?appids"], a[href*="/curator/"], a[href*="/developer/"], a[href*="/publisher/"], a[href*="/franchise/"], a[href*="/profiles/"], a[href*="/id/"], a[href*="/groups/"], [contenteditable="true"], .workshopTags a';
	const EXCL_REACT = 'a[href*="/app/"]';
	// у Супольнасці спасылкі на /app/ — гэта меню хаба і Майстэрні («Головна», «Обговорення»), не назвы гульняў
	const EXCL_SSR = '#StoreTemplate a[href*="/app/"], a[href*="/sub/"], a[href*="/bundle/"], a[href*="/id/"], a[href*="/profiles/"], a[href*="/news/app/"], a[href*="/news/group/"], a[href*="/news/post/"], input, textarea';
	// Супольнасць і профіль: імёны, назвы гульняў, тэксты карыстальнікаў
	const EXCL_COMM = '.badge_card_set_title, .creatorsBlock .friendBlockContent > a, .forum_topic_name, .forum_topic_op, .searchresult_forum_link, .forum_op .content, .forum_op .topic, .commentthread_comment_author .hoverunderline, .commentthread_comment_author bdi, .apphub_friend_block .online a, .apphub_friend_block .offline a, .apphub_friend_block .in-game a, .sidebar .panel .friendBlock, .sidebar .panel .requiredItem, .tradehistory_event_description a, #gift_unpack_install_modal h2 b, .market_listing_item_name, .market_listing_game_name, .market_headertip a.market_headertip_item, [id^="guideSectionSelection_"]:not(#guideSectionSelection_0):not(#guideSectionSelection_-1), [id^="sharedfiles_filterselect_app_option_"]:not(#sharedfiles_filterselect_app_option_0), q.ellipsis, .workshopItemTitle, .review_box .content, .apphub_CardTextContent, .blotter_author_block a, .blotter_daily_rollup_line a, .blotter_voters_names a, .blotter_gamepurchase_details a, .blotter_gamepurchase_text, .dynamiclink_name, .dynamiclink_description, .dynamiclink_authorname, .commentthread_comment_text, .commentthread_comment_author, .guide_showcase_title, .favorite_badge_description .name, .game_name, .responsive_body_text, .blotter_screenshot_title, bdi, .actual_persona_name, .persona_name:not(.persona_level), .profile_summary, .showcase_notes, .showcase_item_detail_title, textarea, input, [contenteditable="true"]';
	const isComm = (z: string) => z === 'Сообщество' || z === 'Профиль';
	// Выключэнні з выключэнняў: службовы тэкст усярэдзіне блокаў з імёнамі (статус, дата, акно імёнаў)
	const INCL_COMM = '.forum_audit, .apphub_CardTextContent .date_posted, .apphub_CardTextContent .received_compensation, .apphub_CardTextContent .early_access_review, #NamePopup, #abuseForm, .commentthread_comment_timestamp, .friendSmallText, .commentthread_comment_actions';
	const excluded = (el: Element, z: string) => {
		if (el.closest(HOME_LABELS)) return false; // службовы загаловак, а не назва гульні
		if (el.closest('.community_recommendations_block .view_more')) return false; // «Читать дальше» — спасылка на профіль, але тэкст службовы
		if (el.closest('.explore_rightcol_box')) return false; // кнопкі «Спіс жаданага», «Паглядзець падпіскі» вядуць на профіль
		// старонка гульні: службовыя тэксты ўнутры спасылак на набор, серыю, профілі сяброў
		if (el.closest('.btn_packageinfo, .franchise_notice .franchise_name, .recommendation_reasons p, .package_in_library_flag, .package_contents_show_more, .breadcrumbs a[href*="/franchise/"], .package_contents_show_less, .dlc_highlight_reason, .game_area_play_stats .details_block a')) return false;
		// карусэль «%1$s: іншыя прадукты» — загаловак з назвай распрацоўшчыка ўнутры спасылкі на яго старонку
		if (el.closest('[data-featuretarget="creatorhome-carousel"] a:not([href*="/app/"])')) return false;
		if (z === 'Оплата') return !!el.closest(EXCL_CHECKOUT);
		return isComm(z) ? (!el.closest(INCL_COMM) && !!el.closest(EXCL_COMM)) : (!!el.closest(EXCL) || (z === 'React' && !!el.closest(EXCL_REACT)) || (z === 'SSR' && !!el.closest(EXCL_SSR)));
	};
	// Тэксты карыстальнікаў (каментарыі, допісы форуму, агляды, апісанні профілю, імёны) — не чапаем
	// ні ў адной зоне і ні адным спосабам (поўны радок, складзены блок, загаловак, дакладнае супадзенне).
	// Выключэнне — толькі службовыя часткі ўнутры іх (INCL_COMM: дата, «Прадукт атрыманы бясплатна» і г.д.).
	const USER = '.commentthread_comment_text, .commentthread_comment_author, .forum_op .content, .forum_op .topic, .forum_topic_name, .forum_topic_op, .searchresult_forum_link, .review_box .content, .apphub_CardTextContent, .profile_summary, .showcase_notes, .blotter_gamepurchase_text, .dynamiclink_name, .dynamiclink_description, .dynamiclink_authorname, .workshopItemTitle, .guide_showcase_title, .blotter_screenshot_title, .actual_persona_name, .persona_name:not(.persona_level), .market_listing_item_name, bdi';
	// У новых картках тэкст назвы і апісання аддзелены ад ацэнкі і даты.
	const storeItemCopy = () => '.io6uTUtzW-A-, ._8UjVVV-S-j8-'
		+ (scopes.includes('season-ui') ? ', .hero_name, .hero_click_overlay, .tab_item_title, .mxYjuHGbhZo-, .kNeH7jZB5vg-, .-sYwJqKAVvw-, ._2Fnu9bN4yfI-, .tXcYq-47OAo-' : '');
	let protectedCopy = storeItemCopy();
	const userText = (el: Element) => !!el.closest(protectedCopy)
		|| (supportHost && !!el.closest('a:is([href*="/HelpWithGame/?"],[href*="/HelpWithGame?"])[href*="appid="], .help_purchase_item, .help_request_message, .help_request_comment, [contenteditable]'))
		|| (scopes.includes('friends') && !!el.closest('.recommendation_row .content, .recommendation_detail .quote, .recommendation_area .quote'))
		|| (!!el.closest(USER) && !el.closest(INCL_COMM));
	const DATES = '.topicstats_value, .forum_audit > span, .forum_topic_lastpost, .discussions_forumlist_lastpost span, .date_posted, .tradehistory_date, .commentthread_comment_timestamp, .detailsStatsContainerRight, .recommendation_date, .review_box .posted, #global_hover_content .hover_release span, .tab_item_release_date, .top_new_releases_date, .release_date .date, #appHeaderGridContainer .grid_content';
	const SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|NOSCRIPT|CODE|PRE)$/;
	const SKIPSEL = 'script, style, textarea, input, noscript, code, pre';
	// Элемент (або яго продак) — код, поле ўводу або рэдагаванае карыстальнікам месца: не чапаем
	const skipEl = (e: Element) => !!e.closest(SKIPSEL) || (e as HTMLElement).isContentEditable === true;
	// Што мы самі запісалі ў вузел/атрыбут. Калі там тое ж самае — гэта наш пераклад, другі раз не перакладаем
	// (абарона ад цыклаў кшталту ОК → OK → ОК і ад лішняй працы MutationObserver).
	const MINE = new WeakMap<Node, string>();
	const MINEA = new WeakMap<Element, Record<string, string>>();
	const ATTRS = ['placeholder', 'title', 'aria-label', 'data-tooltip-text', 'data-tooltip-html', 'alt'];
	const ATTR_SELECTOR = ATTRS.map((attr) => '[' + attr + ']').join(',');
	const ACCOUNT_HEADING = 'h1, .pageheader, .account_page_title, .account_header_line, .account_header_line > :is(h2,div,span)';
	const ACCOUNT_LANGUAGES = ':is(label[for^="secondary_language_"],label:has(input[id^="secondary_language_"])), :is(label[for^="secondary_language_"],label:has(input[id^="secondary_language_"])) span, #primary_language_trigger, #primary_language_trigger span, #primary_language_droplist a, #primary_language_droplist a span';
	const SEARCH_FILTER_INPUTS = '#TagSuggest, #LanguageSuggest';
	// Спасылкі меню актыўнасці могуць весці праз /profiles/ID/, нават калі сама
	// старонка адкрытая праз /id/name/. Класы бакавой панэлі таксама змяняюцца.
	// Вызначаем службовыя спасылкі па прызначэнні, а не па класе ці базе URL.
	function activityMenu(p: Element): boolean {
		const page = /^\/(?:(?:id|profiles)\/[^/]+\/home|my(?:\/home)?|home)\/?$/.test(location.pathname);
		if (location.hostname !== 'steamcommunity.com' || !page) return false;
		const field = p.tagName === 'INPUT';   // поле пошуку (placeholder або «фальшывая падказка» ў value)
		const context = field ? p.parentElement : p;
		if (!context || context.closest(EXCL_COMM) || context.closest('.persona, [data-miniprofile], .friendBlock')) return false;
		if (field) return true;
		const a = p.closest('a[href]');
		if (!a) return false;
		try {
			const u = new URL(a.getAttribute('href') || '', location.href);
			if (u.origin !== location.origin) return false;
			const target = u.pathname.match(/^\/(?:(?:id|profiles)\/[^/]+|my)(?:\/(.*?))?\/?$/);
			if (!target) return false;
			const tail = (target[1] || '').replace(/\/$/, '');
			// Імя карыстальніка таксама спасылаецца на корань профілю.
			if (tail === '' && !/^(?:Открыть мой профиль|View my profile|Переглянути мій профіль|Wyświetl mój profil)$/i.test((a.textContent || '').trim())) return false;
			return /^(?:|edit|games|friends|groups|inventory|tradeoffers|screenshots|videos|guides|myworkshopfiles|commenthistory)$/.test(tail);
		} catch (e) { return false; }
	}
	function accountNavigation(p: Element): boolean {
		if (!scopes.includes('account')) return false;
		const link = p.closest<HTMLAnchorElement>('a[href]');
		return !!link && link.origin === location.origin
			&& /^\/account(?:\/(?:preferences|familymanagement|authorizeddevices|languagepreferences|cookiepreferences|notificationsettings|gatedaccess))?\/?$/.test(link.pathname);
	}
	function zoneOf(p: Element): string | null {
		if (articleCode && p.closest('[data-featuretarget="faqs-root"], #application_root')) return null;
		// Старонка аплаты: усё, акрамя шапкі і падвала, — зона «Оплата» (класы кшталту .dselect_container
		// сустракаюцца і ў Супольнасці, але тут свае радкі: «Discover» — плацежная сістэма, а не «Агляд»)
		if (earlyAccess() && p.closest('#main_content')) return 'Ранний доступ';
		if (CHECKOUT_HOST) {
			for (const [z, sel] of ZONES) if ((z === 'Шапка' || z === 'Подвал') && p.closest(sel)) return z;
			return p.closest('body') ? 'Оплата' : null;
		}
		if (p.closest(HOME_LABELS)) return 'Главная';
		if (activityMenu(p)) return 'Сообщество';
		if (accountNavigation(p)) return 'Аккаунт';
		// рэдактар вітрын: перадпрагляды вітрын і дыялогі выбару (гульня, прадмет, дасягненне…)
		if (location.hostname === 'steamcommunity.com' && /^\/(?:id|profiles)\/[^/]+\/edit\/showcases/.test(location.pathname) && p.closest('#showcases, .newmodal')) return 'Профиль';
		for (const [z, sel] of ZONES) if (p.closest(sel)) return z;
		return null;
	}
	// --- 3. Тэгі: па ID. Назвы тэгаў на мове старонкі бярэм у самога Steam (/tagdata/populartags).
	const LANGN = ['', 'english', 'russian', 'ukrainian', 'polish'][col] || '';
	let TN: Record<string, string> | null = null;
	const TAGSEL = '.tag_browse_tag, a[href*="/tag/"], a[href*="/tags/"], .app_tag, .top_tag, .deep_dive_tag, .info_ctn .reason .tags span, .tab_preview .app_tag, #global_hover_content .app_tag, .seasonal_sale .hero_tag';
	function buildTN(list: { tagid: number; name: string }[]) {
		const m: Record<string, string> = TN || Object.create(null);
		for (const t of list) { const be = TB[String(t.tagid)]; if (be && t.name) m[t.name.trim().toLowerCase()] = be; }
		TN = m;
		S.tags = Object.keys(m).length;
	}
	// Назва тэга можа прыйсці не на мове інтэрфейсу (англійская Крама паказвае «Ролевая стратегия games»,
	// калі ў акаўнце выбраная руская), таму ў запасе — назвы тэгаў на ўсіх чатырох мовах.
	let TNA: Record<string, string> | null = null;
	function tagAny(k: string): string | null {
		if (!TNA) {
			TNA = Object.create(null);
			for (const ln in TNM) for (const n in TNM[ln]) { const be = TB[String(TNM[ln][n])]; if (be && !(n in TNA!)) TNA![n] = be; }
		}
		return TNA![k] || null;
	}
	// Майстэрня: меткі там свае (тэхнічныя «maps», «rpg», «weapons»), і нават у перакладных
	// інтэрфейсах Steam яны застаюцца як ёсць. Назвы тэгаў Крамы да іх не ўжываем.
	const disableTags = () => location.hostname === 'steamcommunity.com' && /^\/(workshop\/|app\/\d+\/workshop|id\/[^/]+\/myworkshopfiles|profiles\/\d+\/myworkshopfiles|sharedfiles\/(?!filedetails))/.test(location.pathname);
	let NO_TAGS = disableTags();
	const tagName = (v: string): string | null => { if (NO_TAGS) return null; const k = v.trim().toLowerCase(); return (TN && TN[k]) || tagAny(k); };
	// Шаблоны з назвай меткі («Гульні: %1$s», «Бо вы гуляеце ў гульні з меткай «%1$s»»): Steam бярэ ўжо перакладзены
	// шаблон, але падстаўляе ў яго назву меткі на мове інтэрфейсу — перакладаем гэтую назву.
	const TAG_TPL: [RegExp, string][] = [];
	for (const k of ['Sale_PersonalizedCarousel_Section_title', 'Sale_PersonalizedCarousel_Section_subtitle', 'SpecialsPage_ExploreTagGames']) {
		for (const v of (HO.call(P, k) ? P[k] : [])) {
			const be = v[0];
			if (be && be.indexOf('%1$s') >= 0 && !TAG_TPL.some((x) => x[1] === be)) TAG_TPL.push([new RegExp('^' + esc(be).replace(/%1\\\$s/, '(.+?)') + '$', 'i'), be]);
		}
	}
	function tagTpl(t: string): string | null {
		for (const [re, be] of TAG_TPL) { const m = t.match(re); if (m) { const tg = tagName(m[1]); if (tg) return be.replace('%1$s', tg); } }
		return null;
	}
	function trTag(raw: string): string | null {
		const m = raw.match(/^([\s,·•|]*)(.*?)([\s,·•|]*)$/);
		if (!m || !m[2]) return null;
		const be = tagName(m[2]);
		return be ? m[1] + be + m[3] : null;
	}
	(function loadTags() {
		if (!LANGN) return;
		// 1) убудаваны спіс назваў (працуе і ў Супольнасці); 2) свежы спіс з Крамы, калі ёсць
		const own = TNM[LANGN];
		if (own) { const m: Record<string, string> = Object.create(null); for (const n in own) { const be = TB[String(own[n])]; if (be) m[n] = be; } TN = m; S.tags = Object.keys(m).length; }
		const key = 'beTags_' + LANGN;
		try {
			const c = JSON.parse(localStorage.getItem(key) || 'null');
			if (c && c.list && Date.now() - c.ts < 3 * 864e5) { buildTN(c.list); return; }
		} catch (e) {}
		if (location.hostname !== 'store.steampowered.com') return;
		fetch('/tagdata/populartags/' + LANGN).then((r) => r.json()).then((list) => {
			if (!Array.isArray(list)) return;
			try { localStorage.setItem(key, JSON.stringify({ ts: Date.now(), list })); } catch (e) {}
			buildTN(list);
			if (document.body) document.body.querySelectorAll(TAGSEL).forEach((e) => fixNode(e));
		}).catch(() => {});
	})();
	// Падстаноўкі, для якіх у тэксце на мове старонкі няма значэння, прыбіраем
	// разам з дужкамі: «Паказаць усе (%1$s)» -> «Паказаць усе».
	const clean = (s: string) => s.replace(/\s*\(\s*%\d\$s\s*\)|\s*%\d\$s/g, '');
	const RATING = '[data-featuretarget="game-rating-block"]';
	function listTr(t: string, z: string, p: Element): string | null {
		const parts = t.split(', ');
		if (parts.length < 2) return null;
		const out: string[] = [];
		for (const x of parts) { const r = zd1(ZD[z], x, p) ?? zd1(ZD['React'], x, p) ?? zd1(ZD['Общее'], x, p); if (r === null) return null; out.push(r); }
		return out.join(', ');
	}
	// Спіс праз коску з назвамі жанраў або метак («Экшены, Приключенческие игры, Ролевые игры») —
	// перакладаем, толькі калі вядомая кожная частка.
	function genreList(t: string, z: string, p: Element): string | null {
		const parts = t.split(/,\s*/);
		const out: string[] = [];
		for (const x of parts) {
			const r = zd1(ZD[z], x, p) ?? zd1(ZD['Шапка'], x, p) ?? zd1(ZD['Общее'], x, p) ?? zd1(ZD['React'], x, p) ?? tagName(x);
			if (r === null || r.indexOf('%') >= 0) return null;
			out.push(r);
		}
		return out.join(', ');
	}
	// Мовы ў спісе праз коску на старонках набораў («английский, французский, …»): асобны раздзел слоўніка
	// «Языки» (з малой літары, без уплыву на іншыя месцы старонкі)
	function langList(t: string, p: Element, zd = ZD['Языки']): string | null {
		if (!zd) return null;
		const parts = t.split(/,\s*/);
		const out: string[] = [];
		for (const x of parts) { const r = zd1(zd, x, p); if (r === null) return null; out.push(r); }
		return out.join(', ');
	}
	function trText(t: string, z: string, p: Element): string | null {
		t = t.replace(/\s+/g, ' ');
		// Загаловак блока на галоўнай перакладаем толькі цалкам: «CRIME GAMES» па частках
		// ператварыўся б у «КРЫМІНАЛ Гульні».
		const hl = p.closest(HOME_LABELS);
		if (hl) {
			const whole = (hl.textContent || '').replace(/\s+/g, ' ').trim() === t;
			// частку загалоўка вялікімі літарамі («CRIME» з «CRIME GAMES») не перакладаем: выйдзе набор слоў
			if (!whole && t === t.toUpperCase()) return null;
			const u = whole ? upperTr(t) : null;
			if (u) return u;
		}
		if (p.closest(ITEMINFO)) { const ri = itemTr(t, p); if (ri) return ri; }
		// новыя старонкі: дакладны радок з ID важнейшы за шаблоны з падстаноўкай («Найпопулярніші %1$s»)
		if (z === 'SSR') { const ex0 = ZD[z] && OG.call(ZD[z].exact, t); if (ex0) return ex0; const rv0 = RV[h(t)]; if (rv0) return rv0; }
		const accountNav = z === 'Аккаунт' && accountNavigationDict && accountNavigation(p) ? accountNavigationDict : null;
		const r1 = zd1(accountNav ?? (isComm(z) && ZD_COMM[z] ? ZD_COMM[z] : ZD[z]), t, p);
		if (r1 !== null) return r1;
		const r2 = zd1(ZD['Общее'], t, p);   // радкі, што дзейнічаюць ва ўсіх зонах
		if (r2 !== null) return r2;
		const rv = RV[h(t)];
		if (rv) return rv;
		if (TAG_TPL.length && (z === 'SSR' || z === 'React')) { const tt = tagTpl(t); if (tt) return tt; }
		if (z === 'Главная' && ZD_HOME_ANY) { const r3 = zd1(ZD_HOME_ANY, t, p); if (r3 !== null) return r3; }
		// новыя старонкі: меткі ў радках спіса жаданага — кнопкі з назвай тэга, пігулкі «Вашы меткі» на старонцы зніжак
		// і загаловак выбранай меткі (асобны элемент без укладзеных тэгаў па-за карткамі гульняў)
		// (а таксама пункты выпадальнага спіса меткі ў календары і подпісы дыяграмы ў «Выніках года»)
		if ((z === 'SSR' && (p.tagName === 'BUTTON' || p.tagName === 'A' || p.closest('[role="option"]') || (p.childElementCount === 0 && !p.closest('.ImpressionTrackedElement')))) || (z === 'React' && p.closest('foreignObject'))) { const tg = tagName(t); if (tg) return tg; }
		// блок узроставага рэйтынгу: спіс праз коску («Внутриигровые покупки, Внутриигровой чат»)
		if (p.closest(RATING)) { const rl = listTr(t, z, p); if (rl) return rl; }
		if (p.closest('body.sub .tab_item_details, body.sub .details_block')) { const gl = genreList(t, z, p); if (gl) return gl; }
		// у React — толькі тэкст з лічбамі (каляндар), каб не чапаць назвы
		if (z === 'SSR' || z === 'Главная' || (z === 'React' && /\d/.test(t)) || p.closest(DATES)) { const d = dateTr(t); if (d !== t) return d; }
		return null;
	}
	// Загалоўкі блокаў меток на галоўнай Крамы Steam піша вялікімі літарамі («СЛЭШЕРЫ»).
	// Шукаем іх без уліку рэгістра сярод радкоў слоўніка і назваў тэгаў, вяртаем таксама вялікімі.
	let UPPER: Map<string, string> | null = null;
	function upperTr(t: string): string | null {
		if (NO_TAGS) return null;
		if (t !== t.toUpperCase() || t === t.toLowerCase()) return null;
		if (!UPPER) {
			UPPER = new Map();
			for (const z in ZD) ZD[z].exact.forEach((be, src) => { const k = src.toLowerCase(); if (!UPPER!.has(k)) UPPER!.set(k, be); });
		}
		const k = t.toLowerCase();
		const be = tagName(t) || UPPER.get(k);
		return be && be.indexOf('%') < 0 ? be.toUpperCase() : null;
	}
	// Панэль прадмета ў інвентары: назвы метак і дзеянняў прыходзяць з даных самога прадмета.
	// Для іх асобны раздзел слоўніка «Инвентарь», які дзейнічае толькі тут (агульныя словы
	// кшталту «Common», «Normal» па-за панэллю не чапаем). Радок «Tags: a, b, c» перакладаем па частках.
	const ITEMINFO = '[data-featuretarget="iteminfo"], [id^="iteminfo"]';
	function itemTr(t: string, p: Element): string | null {
		const zi = ZD['Инвентарь'];
		const one = (w: string): string | null => {
			const k = w.trim(); if (!k) return null;
			const ex = (zi && OG.call(zi.exact, k)) || RV[h(k)];
			if (ex && ex.indexOf('%') < 0) return ex.trim();
			const r = zi ? zd1(zi, k, p) : null;   // шаблоны: «Праздничная распродажа %1$s года»
			return r && r !== k ? r : null;
		};
		const oneZ = (w: string): string | null => { const x = zi && OG.call(zi.exact, w.trim()); return x && x.indexOf('%') < 0 ? x.trim() : null; };
		const ex0 = oneZ(t);
		if (ex0) return ex0;
		// назва з колькасцю: «177 Самоцветы», «177 Gems», «177 szt. klejnotów» -> «Самацветы: 177»
		const qn = t.match(/^(\d[\d\s.,]*?)\s+(?:szt\.\s+)?(\S.*)$/u);
		if (qn) { const k = oneZ(qn[2]) || oneZ(qn[2].charAt(0).toUpperCase() + qn[2].slice(1)); if (k) return k + ': ' + qn[1]; }
		const ty = typeTr(t, oneZ);
		if (ty) return ty;
		const r = zi ? zd1(zi, t, p) : null;
		if (r) return r;
		const m = t.match(/^([^:,]{1,30}:)\s*(.+)$/);
		let label = m ? m[1] : '';
		const list = m ? m[2] : t;
		// React піша подпіс і спіс асобнымі тэкставымі вузламі: «Метки: », « », «Обычный, Steam, …»
		const whole = (p.textContent || '').replace(/\s+/g, ' ').trim();
		const afterLabel = !label && whole !== t && /^[^:,]{1,30}:/.test(whole) && whole.endsWith(t);
		const items = list.split(/,\s*/);
		if (items.length < 2 && !label) return null;
		let n = 0;
		const lb = label ? (one(label) || label) : '';
		if (lb !== label) n++;
		const out = items.map((w) => { const x = one(w); if (x) { n++; return x; } return w; });
		// без подпісу («Tags:») спіс перакладаем, толькі калі вядомыя ўсе часткі: інакш гэта звычайны сказ з коскамі
		if (!n || (!label && !afterLabel && n < items.length)) return null;
		return (lb ? lb + ' ' : '') + out.join(', ');
	}
	// Радок тыпу прадмета: «Коллекционная карточка — Hades II» (RU), «Hades II — Колекційна картка» (UK),
	// «Hades II - Karta kolekcjonerska» (PL), «Hades II Trading Card» (EN) -> «Калекцыйная картка — Hades II».
	// Рэдкасць: «Редкий Фон профиля», «Рідкісн. Тло профілю», «Tło profilu (Rzadkie)», «Rare Profile Background».
	function typeTr(t: string, one: (w: string) => string | null): string | null {
		if (t.length > 90 || /[.!?;]$/.test(t) || t.indexOf(', ') >= 0) return null;
		const lc = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
		const kind = (k: string): string | null => {
			k = k.trim();
			const x = one(k); if (x) return x;
			let m = k.match(/^(\S+\.?)\s+(.+)$/);
			if (m) { const a = one(m[1]), b = one(m[2]); if (a && b) return a + ' ' + lc(b); }
			m = k.match(/^(.+?)\s*\((.+)\)$/);
			if (m) { const a = one(m[2]), b = one(m[1]); if (a && b) return a + ' ' + lc(b); }
			return null;
		};
		let m = t.match(/^(.+?) — (.+)$/);          // RU: тып — гульня
		if (m) { const k = kind(m[1]); if (k) return k + ' — ' + m[2]; }
		m = t.match(/^(.+) [—-] (.+?)$/);           // UK, PL: гульня — тып
		if (m) { const k = kind(m[2]); if (k) return k + ' — ' + m[1]; }
		if (col === 1) {                            // EN: «Hades II Trading Card», «Steam Gems»
			const w = t.split(' ');
			for (let i = 1; i < w.length; i++) { const k = kind(w.slice(i).join(' ')); if (k && !/^[\d\s.,]+$/.test(w.slice(0, i).join(' '))) return k + ' — ' + w.slice(0, i).join(' '); }
		}
		return null;
	}
	function zd1(zd: ZD | undefined, t: string, p: Element): string | null {
		if (zd) {
			for (const [sel, src, be] of zd.sel) {
				if (!p.closest(sel)) continue;
				if (src === t) return clean(be);
				if (src.indexOf('%') >= 0) { const r = tpl1(src, be, t, zd, p); if (r !== null) return r; }
			}
			const ex = OG.call(zd.exact, t);
			if (ex !== undefined) return clean(ex);
			for (const [re, order, be, plus1] of zd.tpl) {
				const m = t.match(re);
				if (m) {
					let out = be;
					order.forEach((n, i) => {
						let v = m[i + 1];
						if (plus1 && /^\d+$/.test(v)) v = String(+v + 1);
						out = out.split('%' + n + '$s').join(sub(v, zd, p));
					});
					return clean(out);
				}
			}
		}
		return null;
	}
	function writeText(n: Node, v: string) {
		n.nodeValue = v;
		MINE.set(n, v);
		S.dom++;
	}
	// Загаловак блока на галоўнай, разбіты разметкай: «Игры с меткой «<b>Ролевая стратегия</b>»».
	// Перакладаем увесь тэкст шаблонам і раскладаем вынік назад па частках, захоўваючы вылучэнне.
	function fixTitle(hl: Element): boolean {
		const nodes: Text[] = [];
		const tw = document.createTreeWalker(hl, NodeFilter.SHOW_TEXT);
		let x: Node | null;
		while ((x = tw.nextNode())) if ((x.nodeValue || '').trim()) nodes.push(x as Text);
		if (nodes.every((n) => MINE.get(n) === n.nodeValue)) return false;
		if (userText(hl) || hl.querySelector(USER)) return false;
		const full = (hl.textContent || '').replace(/\s+/g, ' ').trim();
		if (full === full.toUpperCase()) {
			if (!col || !hl.matches('#home_tags_section .home_title')) return false;
			let label = scopedText(hl, full, 'split-heading');
			// Падборкі змяняюцца. Спасылка «Яшчэ» вядзе на старонку
			// меткі, нават калі назва ў загалоўку мае іншую форму.
			if (!label) {
				const block = hl.closest('.home_discounts_block');
				const link = block?.querySelector<HTMLAnchorElement>('a[href*="/tags/"]');
				const tag = link?.origin === location.origin && link.pathname.match(/^\/tags\/(?:en|ru|uk|pl)\/([^/]+)\/?$/);
				if (!tag) return false;
				try { label = tagName(decodeURIComponent(tag[1]))?.toUpperCase() ?? null; }
				catch { return false; }
			}
			if (!label) return false;
			const [first, second] = label.split('|');
			if (second && nodes.length === 2) {
				writeText(nodes[0], first + ' ');
				writeText(nodes[1], second);
			} else {
				const bold = nodes.find((n) => n.parentElement?.tagName === 'B') || nodes[0];
				nodes.forEach((n) => writeText(n, n === bold ? label!.replace('|', ' ') : ''));
			}
			return true;
		}
		if (nodes.length < 2) return false;
		const be = trText(full, 'Главная', hl);
		if (!be || be === full) return false;
		// частка, якая вылучаная асобным элементам (назва меткі), і яе пераклад
		const k = nodes.findIndex((n) => n.parentElement !== hl && n.parentElement !== null && n.parentElement.closest(HOME_LABELS) === hl);
		const mid = k >= 0 ? (nodes[k].nodeValue || '').trim() : '';
		const tmid = mid ? sub(mid) : '';
		const at = tmid ? be.indexOf(tmid) : -1;
		if (k >= 0 && at >= 0) {
			const pre = be.slice(0, at), post = be.slice(at + tmid.length);
			// калі да або пасля вылучанай часткі няма свайго тэкставага вузла — ставім новы побач з вылучэннем
			const last = nodes.length - 1;
			let box: Element = nodes[k].parentElement as Element;
			while (box.parentElement && box.parentElement !== hl) box = box.parentElement;
			const add = (text: string, before: boolean) => { if (!text) return; const tn = document.createTextNode(text); MINE.set(tn, text); hl.insertBefore(tn, before ? box : box.nextSibling); };
			nodes.forEach((n, i) => writeText(n, i < k ? (i === 0 ? pre : '') : i === k ? (n.nodeValue || '').replace(mid, tmid) : (i === k + 1 ? post : '')));
			if (k === 0) add(pre, true);
			if (k === last) add(post, false);
		} else {
			nodes.forEach((n, i) => writeText(n, i === 0 ? be : ''));
		}
		return true;
	}
	// Службовыя абзацы, разбітыя разметкай. Увесь пераклад кладзём у вузел спасылкі (каб яна засталася
	// націскальнай), астатнія вузлы ачышчаем.
	const BLOCKS = '.recommendation_reasons p.reason, .recommendation_reasons p:has(a[href*="/friendsthatplay/"]), a.commentthread_allcommentslink';
	function fixBlock(bl: Element, scopedOverride?: string): boolean {
		const nodes: Text[] = [];
		const tw = document.createTreeWalker(bl, NodeFilter.SHOW_TEXT);
		let x: Node | null;
		while ((x = tw.nextNode())) if ((x.nodeValue || '').trim()) nodes.push(x as Text);
		if (nodes.length < 2 || nodes.every((m) => MINE.get(m) === m.nodeValue)) return false;
		if (userText(bl) || bl.querySelector(USER)) return false;
		const full = (bl.textContent || '').replace(/\s+/g, ' ').trim();
		const z = zoneOf(bl);
		const scopedBe = scopedOverride ?? scopedText(bl, full);
		if (scopedBe === null && (!z || excluded(bl, z))) return false;
		const be = scopedBe ?? (z ? trText(full, z, bl) : null);
		if (!be || be === full) return false;
		// лічба ва ўласным элеменце («Усе каментарыі (<span id=…totalcount>54</span>)»): Steam сам абнаўляе гэты span,
		// таму пакідаем яго на месцы і раскладваем пераклад вакол яго
		const ni = nodes.findIndex((m) => m.parentElement !== bl && /^\d[\d\s.,]*$/.test((m.nodeValue || '').trim()));
		if (ni >= 0) {
			const v = (nodes[ni].nodeValue || '').trim(), at = be.indexOf(v);
			const pre = at >= 0 ? be.slice(0, at) : '', post = at >= 0 ? be.slice(at + v.length) : '';
			if (at >= 0 && be.indexOf(v, at + 1) < 0 && (ni > 0 || !pre.trim()) && (ni < nodes.length - 1 || !post.trim())) {
				nodes.forEach((m, i) => { if (i !== ni) writeText(m, i === ni - 1 ? pre : i === ni + 1 ? post : ''); });
				return true;
			}
		}
		let k = nodes.findIndex((m) => !!(m.parentElement && m.parentElement.closest('a')));
		if (k < 0) k = 0;
		nodes.forEach((m, i) => writeText(m, i === k ? be : ''));
		return true;
	}
	const FRIEND_PAGING = '.paged_items_paging_summary, .pagination_summary, .paging_summary, .pagingLabel, .page_info';
	function fixFriendPagingSummary(summary: Element): boolean {
		const nodes = Array.from(summary.childNodes);
		// Steam абнаўляе тры лікі па ID. Замяняем толькі тэкст паміж іх элементамі.
		if (nodes.length !== 7 || nodes.some((node, index) => index % 2 === 0
			? node.nodeType !== Node.TEXT_NODE
			: !(node instanceof HTMLSpanElement) || !/^\d+(?:[.,\s]\d+)*$/.test(node.textContent?.trim() || ''))) return false;
		const template = nodes.map((node, index) => index % 2 === 0 ? node.nodeValue : String(index)).join('').trim();
		const parts = scopedText(summary, template)?.split(/[135]/);
		if (parts?.length !== 4) return false;
		parts.forEach((part, index) => writeText(nodes[index * 2], part));
		return true;
	}
	// Стары шаблон Playtest не заўсёды выкарыстоўвае разметку загалоўка ўліковага запісу.
	// Супастаўляем поўны тэкст з назвай дакумента і шукаем яго перад бакавым меню.
	let playtestTitle: { element: Element; original: string; translated: string } | null = null;
	function fixPlaytestTitle(p: Element, n: Node, t: string): boolean {
		if (!playtestTitle || p.closest('a, button, label, #global_header, #footer')) return false;
		const { element, original, translated } = playtestTitle;
		if (!original.includes(t) && !translated.includes(t) && !/(?:Account|Аккаунт|Акаунт|Обліковий запис|Konto)/u.test(t)) return false;
		const nav = document.querySelector('body a[href$="/account/gatedaccess"], body a[href$="/account/gatedaccess/"]');
		if (!nav || !(p.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
		let heading: Element | null = p;
		while (heading && heading !== document.body) {
			const label = (heading.textContent || '').replace(/\s+/g, ' ').trim();
			if (scopedText(element, label) === translated) {
				if (fixBlock(heading, translated)) return true;
				if (t !== label) return false;
				writeText(n, (n.nodeValue || '').replace(t, () => translated));
				return true;
			}
			if (label.length >= translated.length + 24) break;
			heading = heading.parentElement;
		}
		return false;
	}
	function fixText(n: Node) {
		const raw = n.nodeValue || '';
		const minLength = scopes.includes('remote-detail') ? 1 : 2;
		if (raw.length < minLength || raw.length > (articleCode ? 2200 : 600)) return;
		if (MINE.get(n) === raw) return;
		const t = raw.trim();
		if (t.length < minLength || !/\p{L}/u.test(t)) return;
		const p = n.parentElement;
		if (!p || skipEl(p) || userText(p)) return;
		if (replayPage && col && p.matches('.Vx5PCREvd54-')) {
			const range = replayRange(t);
			if (range) { if (range !== t) writeText(n, raw.replace(t, () => range)); return; }
		}
		if (replayPage && col && p.matches('.b1ZLfKTPdqk- > div') && p.firstElementChild?.tagName === 'B') {
			// У падказцы графіка назва гульні і месяц стаяць у розным парадку.
			// Не перакладаем назву гульні праз слоўнік інтэрфейсу.
			const nodes = Array.from(p.childNodes).filter((c): c is Text => c.nodeType === Node.TEXT_NODE && !!c.textContent?.trim());
			const first = nodes[0]?.data.trim() ?? '';
			if (nodes.length >= 3 && /^(?:of total playtime in|игрового времени в|загального ігрового часу у|łącznego czasu rozgrywki w|гульнявога часу (?:за|ў))$/u.test(first)) {
				const uk = first.startsWith('загального') || first === 'гульнявога часу за';
				const pl = first.startsWith('łącznego') || (col === 4 && first === 'гульнявога часу ў' && nodes[2].data.trim() !== 'прыпала на');
				const month = nodes[uk ? 1 : pl ? 2 : 3];
				if (!month) return;
				const name = month.data.trim();
				// Польскі тэкст мае форму «w lipcu». Бяром назоўны склон з ID месяца.
				const label = RV[h(name)] ?? name;
				if (!first.startsWith('гульнявога')) writeText(nodes[0], uk ? ' гульнявога часу за ' : ' гульнявога часу ў ');
				if (!pl && nodes[2].data.trim() !== 'прыпала на') writeText(nodes[2], ' прыпала на ');
				if (pl && !name.startsWith('—')) writeText(month, '— ' + label);
				else if (label !== name) writeText(month, label);
			}
			return;
		}
		if (replayPage && p.matches('svg .recharts-xAxis text, svg .recharts-xAxis tspan')) {
			const month = replayMonthLabel(t);
			if (month && month !== t) { writeText(n, raw.replace(t, () => month)); return; }
		}
		if (scopes.includes('friends') && p.matches(FRIEND_PAGING) && fixFriendPagingSummary(p)) return;
		if (scopes.includes('friends') && p.matches('a[href*="steamcommunity.com/profiles/"], a[href*="steamcommunity.com/id/"]')
			&& (n.previousSibling?.nodeName === 'BR' || (p.hasAttribute('title') && p.getAttribute('title')?.trim() !== t))) {
			const date = dateTr(raw);
			if (date !== raw) { writeText(n, date); return; }
		}
		if (scopes.includes('search')) {
			const tag = p.matches('#TagFilter_Container .tab_filter_control_label')
				? p.closest('.tab_filter_control[data-param="tags"]')?.getAttribute('data-value')
				: p.matches('.termcontainer .tag_dynamic[data-tag_param="tags"] .label')
					? p.closest('.tag_dynamic')?.getAttribute('data-tag_value') : null;
			const name = tag && TB[tag];
			if (name && name !== t) { writeText(n, raw.replace(t, () => name)); return; }
			if (p.matches('#search_resultsRows .search_released')) {
				const date = dateTr(raw);
				if (date !== raw) { writeText(n, date); return; }
			}
		}
		if (fixPlaytestTitle(p, n, t)) return;
		// React выводзіць назву Прэміі і год асобнымі тэкставымі вузламі.
		if (scopes.includes('awards-2026') && p.matches('._04ddfpX21jg-') && fixBlock(p)) return;
		if (scopes.includes('account') && p.matches(ACCOUNT_HEADING) && fixBlock(p)) return;
		if (scopes.includes('account-language') && p.matches(ACCOUNT_LANGUAGES)) {
			const language = langList(t, p, accountLanguageDict);
			if (language && language !== t) { writeText(n, raw.replace(t, () => language)); return; }
		}
		const demoUi = scopes.includes('app') && !p.closest('.game_area_description, .game_description_snippet, .apphub_AppName, .user_reviews, .review_box');
		const demoHeading = demoUi ? scopedText(p, t, 'demo-relevance-heading') : null;
		if (demoHeading) p.setAttribute('data-be-demo-heading', '');
		const demoAction = demoUi ? scopedText(p, t, 'demo-relevance-action') : null;
		let inDemoBox = false;
		if (demoAction) {
			let box = p.parentElement;
			for (let depth = 0; box && depth < 5; depth++, box = box.parentElement) {
				if (box.matches('.rightcol, .page_content, .responsive_page_template_content, body')) break;
				if (box.querySelector('[data-be-demo-heading]')) { inDemoBox = true; break; }
			}
		}
		const launch = scopes.includes('activity') ? scopedText(p, t, 'first-launch-prefix') : null;
		const firstLaunch = launch && /\bfor the first time\.?\s*$/i.test(p.textContent || '') ? launch : null;
		const scopedBe = demoHeading ?? (inDemoBox ? demoAction : null) ?? firstLaunch ?? scopedText(p, t);
		if (scopedBe !== null) {
			const left = scopedBe === '.' ? '' : raw.slice(0, raw.length - raw.trimStart().length);
			const right = raw.slice(raw.trimEnd().length);
			const next = left + scopedBe + right;
			if (next !== raw) writeText(n, next);
			return;
		}
		// У гэтых вузлах таксама сустракаюцца імёны профіляў.
		if (replayPage && p.matches('.kkyHSOoHkBo-')) return;
		if (TN && p.closest(TAGSEL) && !p.closest('.workshopTags')) {
			const tb = trTag(raw);
			if (tb && tb !== raw) { writeText(n, tb); return; }
			// не назва тэга (загаловак блока «Игры с меткой «4X»», «Паказаць усе меткі») — далей па зоне
		}
		// старонка гульні: даты выхаду ў блоку «Назва / Жанр / Распрацоўшчык…» стаяць проста ў блоку побач з назвай гульні —
		// там перакладаем толькі дату («21 Nov, 2026»), астатняе (назва) не чапаем
		if (p.id === 'genresAndManufacturer') {
			const label = n.previousSibling;
			const status = label instanceof Element && label.matches('b') && /^(?:Release Date|Дата выхода|Дата випуску|Data wydania|Дата выпуску|Дата выхаду):?$/iu.test(label.textContent?.trim() || '')
				? scopedText(p, t, 'release-status') : null;
			const date = status === null ? dateTr(raw) : raw.replace(t, () => status);
			if (date !== raw) writeText(n, date);
			return;
		}
		const hl = p.closest(HOME_LABELS);
		if (hl && fixTitle(hl)) return;
		// абзац, складзены з некалькіх вузлоў («<a>2 friends</a> want this game:») — перакладаем цалкам
		const bl = p.closest(BLOCKS);
		if (bl && fixBlock(bl)) return;
		// новыя старонкі (React): «Вы номинировали игры в <!-- -->0<!-- --> из <!-- -->14<!-- --> категорий!» —
		// элемент без укладзеных тэгаў, але з некалькімі тэкставымі вузламі: перакладаем увесь тэкст разам
		if (p.childElementCount === 0 && p.childNodes.length > 1 && p.closest('#StoreTemplate, #CommunityTemplate, [data-featuretarget]') && fixBlock(p)) return;
		// апісанні PEGI ідуць праз перанос радка («Violence\nIn-Game Purchases»)
		if (raw.indexOf('\n') >= 0 && p.closest(RATING)) {
			const ls = raw.split('\n');
			const tr = ls.map((x) => { const k = x.trim(); return k ? zd1(ZD['React'], k, p) : ''; });
			if (tr.every((x, i) => x !== null) && tr.some((x, i) => x !== ls[i].trim())) { writeText(n, ls.map((x, i) => x.replace(x.trim(), tr[i] as string)).join('\n')); return; }
		}
		// апісанне набору, складзенае з некалькіх вузлоў («<span>Калекцыя сабрана цалкам!</span> Усе тавары …»):
		// тэкст проста ў абзацы .package_contents (спасылкі на гульні ўнутры — асобныя элементы, іх не чапаем)
		if (p.matches('.package_contents') && !userText(p)) { const pb = trText(t, 'Страница игры', p); if (pb && pb !== t) { writeText(n, raw.replace(t, pb)); return; } }
		// старонкі набораў: мовы праз коску
		if (p.closest('.language_list')) { const ll = langList(t, p); if (ll && ll !== t) { writeText(n, raw.replace(t, ll)); return; } }
		// «Free to Play» на месцы кошту (капсулы на галоўнай, спісы): кошт мы не чапаем, а гэты радок — так
		if (p.closest('.discount_final_price') && !/\d/.test(t) && ZD['Общее']) { let fr = OG.call(ZD['Общее'].exact, t); if (fr === 'Бясплатная гульня') fr = 'Бясплатна'; /* на месцы цаны */ if (fr && fr.indexOf('%') < 0) { writeText(n, raw.replace(t, fr)); return; } }
		const z = zoneOf(p);
		if (!z) return;
		if (excluded(p, z)) {
			// новыя старонкі: службовыя подпісы ўнутры спасылак на гульню («ЛІДАР ПРОДАЖАЎ ЗАРАЗ») — толькі дакладны радок слоўніка
			// старонка аплаты: назва тавару «Номинал электронной подарочной карты» — таксама толькі дакладны радок
			const ex = (z === 'SSR' || z === 'Оплата') && ZD[z] ? OG.call(ZD[z].exact, t.replace(/\s+/g, ' ')) : undefined;
			if (ex && ex.indexOf('%') < 0 && ex !== t) writeText(n, raw.replace(t, ex));
			return;
		}
		const be = trText(t, z, p);
		if (!be || be === t) return;
		writeText(n, raw.replace(t, be));
		if (p.classList.contains('guide_home_category_name')) fitGuideCat(p);
	}
	// плітка катэгорыі на старонцы дапаможнікаў мае фіксаваную вышыню 56px, а назва па-беларуску бывае ў два радкі:
	// сціскаем міжрадковы інтэрвал, каб назва і «Дапаможнікаў: N» уваходзілі ў плітку (style праз CSSOM — CSP не замінае)
	function fitGuideCat(nm: HTMLElement) {
		nm.style.lineHeight = '17px';
		nm.style.paddingTop = '4px';
		const c = nm.parentElement && nm.parentElement.querySelector('.guide_home_category_count') as HTMLElement | null;
		if (c) c.style.lineHeight = '16px';
	}
	function fixNode(n: Node | null) {
		if (!n || !col) return;
		if (n.nodeType === 3) { fixText(n); return; }
		if (n.nodeType !== 1) return;
		const el = n as Element;
		if (el.tagName === 'INPUT') fixFake(el);
		if (scopes.includes('search')) {
			if (el.matches(SEARCH_FILTER_INPUTS)) fixSearchFilterHint(el as HTMLInputElement);
			el.querySelectorAll<HTMLInputElement>(SEARCH_FILTER_INPUTS).forEach(fixSearchFilterHint);
		}
		if (skipEl(el)) return;
		// Галіны з кодам, палямі ўводу і рэдагаваным тэкстам абыходзім цалкам
		const tw = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
			acceptNode: (x: Node) => x.nodeType === 1
				? ((SKIP.test((x as Element).tagName) || (x as HTMLElement).isContentEditable === true) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP)
				: NodeFilter.FILTER_ACCEPT,
		});
		let x: Node | null;
		while ((x = tw.nextNode())) fixText(x);
		fixAttrs(el);
		if (scopes.includes('remote')) fixRemotePlayImages(el);
	}
	const searchFilterHints = new WeakSet<HTMLInputElement>();
	function fixSearchFilterHint(input: HTMLInputElement) {
		if (searchFilterHints.has(input) || !input.closest('#additional_search_options')) return;
		const originalColor = input.style.color;
		// tableFilter параўноўвае value з арыгінальнай падказкай. Захоўваем value
		// і паказваем беларускі подпіс толькі тады, калі сам Steam уключыў падказку.
		const update = () => {
			const label = input.classList.contains('blur') ? scopedText(input, input.value, 'filter-hint') : null;
			let caption = input.nextElementSibling as HTMLElement | null;
			if (!caption?.hasAttribute('data-be-search-hint')) {
				if (!label) return;
				const wrapper = document.createElement('span');
				wrapper.style.cssText = 'position:relative;display:inline-block;max-width:100%;';
				input.before(wrapper);
				wrapper.append(input);
				caption = document.createElement('span');
				caption.setAttribute('data-be-search-hint', '');
				caption.setAttribute('aria-hidden', 'true');
				caption.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;padding-inline:0.6em;pointer-events:none;color:#7797a8;font-style:italic;';
				input.after(caption);
				input.setAttribute('aria-label', label);
			}
			caption.textContent = label || '';
			caption.style.display = label ? 'flex' : 'none';
			caption.style.fontSize = getComputedStyle(input).fontSize;
			input.style.color = label ? 'transparent' : originalColor;
		};
		searchFilterHints.add(input);
		new MutationObserver(update).observe(input, {attributes:true,attributeFilter:['class']});
		update();
	}
	const remoteImages = new WeakSet<HTMLImageElement>();
	function fixRemotePlayImages(root: Element) {
		const images = root instanceof HTMLImageElement ? [root] : Array.from(root.querySelectorAll<HTMLImageElement>('img'));
		for (const img of images) {
			if (!img.parentElement || !img.closest('[data-featuretarget="sale-display"]')) continue;
			const asset = (img.src + ' ' + (img.getAttribute('srcset') || ''))
				.match(/(?:^|[\s,])https:\/\/clan\.(?:fastly|akamai|cloudflare)\.steamstatic\.com\/images\/4\/([a-f0-9]+\.png)(?=[?\s,]|$)/i);
			if (!asset) continue;
			const filename = asset[1].toLowerCase();
			const tile = scopedText(img, filename, 'image-tile');
			const hero = scopedText(img, filename, 'image-hero');
			const linkImage = scopedText(img, filename, 'image-link');
			// Малюнкі з пакета падстаўляе той жа код, што і банеры Крамы.
			if ((hero && remoteArt[0]) || (linkImage && remoteArt[1])) continue;
			const label = tile ?? hero ?? linkImage ?? scopedText(img, filename, 'image-label');
			if (!label) continue;
			const link = img.closest('a');
			if (remoteImages.has(img)) continue;
			remoteImages.add(img);
			const parent = img.parentElement;
			const caption = document.createElement('span');
			caption.textContent = label;
			caption.style.cssText = 'display:block;box-sizing:border-box;text-align:center;color:#fff;padding:0.6em 1em;background:#075293;font-size:1.15em;font-weight:600;line-height:1.3;';
			if (link) link.setAttribute('aria-label', label);
			img.alt = link ? '' : label;
			if (!link) caption.setAttribute('aria-hidden', 'true');
			if (tile) {
				parent.style.position = 'relative';
				img.style.visibility = 'hidden';
				caption.style.cssText += 'position:absolute;inset:0;display:grid;place-items:center;background:linear-gradient(155deg,#087aaf,#063691 80%);font-size:clamp(1.15em,2vw,2.5em);pointer-events:none;';
			}
			img.after(caption);
		}
	}
	function reviewScoreAria(e: Element, label: string): string | null {
		if (!scopes.includes('store') || !e.closest('[data-featuretarget="sale-display"], [data-featuretarget^="storeitems-"], .review_summary_row, #userReviews')) return null;
		const score = label.match(/^(?:Ацэнка паводле водгукаў: |The review score is |Рейтинг обзоров: |Оцінка рецензій — «|Oceny: )([^.\u00bb]+)»?(\..*)?$/u);
		if (!score) return null;
		const rule = scopedRules.find((item) => item.kind === 'review-score' && item.exact.includes(score[1].trim()));
		return rule ? 'Ацэнка паводле водгукаў: ' + rule.be + (score[2] || '') : null;
	}
	function fixAttr(e: Element, a: string) {
		const v = e.getAttribute && e.getAttribute(a);
		if (!v) return;
		const mine = MINEA.get(e);
		if (mine && mine[a] === v) return;
		const t = v.trim();
		if (t.length < 2) return;
		const fieldLabel = a === 'placeholder' || (a === 'aria-label' && scopes.includes('account-preferences'));
		const field = fieldLabel && /^(INPUT|TEXTAREA)$/.test(e.tagName) && e.parentElement;
		const context = field || e;
		const protectedText = skipEl(context) || userText(context);
		let scopedBe = protectedText ? null : scopedText(e, t, a);
		if (!protectedText && scopedBe === null && a === 'aria-label') scopedBe = reviewScoreAria(e, t);
		if (a === 'alt' && (scopedBe === null || !(scopes.includes('remote-detail') || scopes.includes('season-ui')))) return;
		const searchTip = (scopes.includes('search') && e.matches('#search_result_container span.search_review_summary'))
			|| (scopes.includes('home') && e.matches('.hero_stat'));
		const languageTip = scopes.includes('recs') && e.matches('.trending_reviews_controls .language_options a.tooltip');
		if (!protectedText && scopedBe === null && a === 'data-tooltip-html' && (searchTip || languageTip)) {
			// У падказцы Steam радкі раздзяляюцца <br>. Перакладаем вядомыя
			// службовыя радкі асобна і захоўваем астатнія часткі як ёсць.
			const parts = v.split(/(<br\s*\/?>)/i);
			const next = parts.map((part, index) => {
				if (index % 2) return part;
				const line = part.trim();
				return scopedText(e, line, 'tooltip-line') ?? (languageTip ? scopedText(e, line, 'language-tooltip') : null) ?? part;
			}).join('');
			if (next !== v) scopedBe = next;
		}
		// HTML-падказкі: толькі па дакладным правіле для службовага атрыбута.
		if (a === 'data-tooltip-html' && scopedBe === null) return;
		const z = scopedBe === null ? zoneOf(e) : null;
		// у полі ўводу перакладаем толькі падказку (placeholder), пра выключэнні пытаемся ў бацькі
		const ee = context;
		// падказка на зніжцы набору: сам элемент са зніжкай выключаны (лічбы), але падказка — службовы тэкст
		const discTip = a === 'data-tooltip-text' && !!e.closest('.discount_pct, .bundle_base_discount');
		if (scopedBe === null && (!z || (!discTip && excluded(ee, z)))) return;
		if (!(field && (a === 'placeholder' || scopedBe !== null)) && (skipEl(e) || userText(e))) return;
		const be = scopedBe ?? (z ? trText(t, z, e) : null);
		if (!be || be === t) return;
		e.setAttribute(a, be);
		const m = mine || {};
		m[a] = be;
		MINEA.set(e, m);
		S.dom++;
	}
	function fixAttrs(root: Element) {
		const list = [root, ...Array.from(root.querySelectorAll(ATTR_SELECTOR))];
		for (const e of list) for (const a of ATTRS) fixAttr(e, a);
		root.querySelectorAll('input[onfocus], ' + FAKE_IDS + (scopes.includes('forums-game-list') ? ', #forum_list_games #associate_game' : '')).forEach(fixFake);
	}
	// Старыя старонкі Супольнасці імітуюць падказку ў полі пошуку праз value
	// і onfocus/onblur, якія параўноўваюць value з арыгінальным тэкстам
	// («Search for friends»). Калі такую падказку можна перакласці, робім з яе
	// сапраўдны placeholder: інакш поле не ачышчалася б пры фокусе.
	// Палі, дзе тую ж «падказку ў value» вешае JS старонкі (без атрыбута onfocus)
	const FAKE_IDS = '#appHubsSearchText, #SearchPlayers, #workshopSearchText';
	function fixFake(e: Element) {
		const i = e as HTMLInputElement;
		if (i.tagName !== 'INPUT' || !/^(text|search)$/i.test(i.type || 'text')) return;
		const v = i.getAttribute('value') || '';
		const p = i.parentElement;
		if (!v || !p || i.value !== v) return;
		if (!i.matches('#forum_list_games #associate_game') && (i.getAttribute('onfocus') || '').indexOf("'" + v + "'") < 0 && !i.matches(FAKE_IDS)) return;
		const z = zoneOf(i);
		const t = v.trim();
		const be = scopedText(i, t, 'initial-hint') ?? (z && !excluded(p, z) ? trText(t, z, p) : null);
		if (!be || be === t) return;
		// з апрацоўшчыкаў прыбіраем толькі сам тэкст падказкі ('Поиск друзей' → ''), астатняя іх логіка застаецца
		for (const a of ['onfocus', 'onclick', 'onblur']) {
			const js = i.getAttribute(a);
			if (!js) continue;
			const nj = js.split("'" + v + "'").join("''").split('"' + v + '"').join('""');
			if (nj !== js) i.setAttribute(a, nj);
		}
		i.value = '';
		i.setAttribute('value', '');
		i.setAttribute('placeholder', be);
		// калі скрыпт старонкі пры страце фокусу верне арыгінальную падказку ў value — прыбіраем яе
		i.addEventListener('blur', () => { if (i.value === v) i.value = ''; });
		const m = MINEA.get(i) || {};
		m.placeholder = be;
		MINEA.set(i, m);
		S.dom++;
	}
	function addSupportOverview() {
		if (!col || !articleCode || document.getElementById('steam-be-support-overview')) return;
		const faqRoot = document.querySelector('[data-featuretarget="faqs-root"]');
		const name = scopedText(document.body, articleCode, 'article-title');
		const summary = scopedText(document.body, articleCode, 'article-summary');
		if (!faqRoot || !name || !summary) return;
		const notice = document.createElement('aside');
		notice.id = 'steam-be-support-overview';
		notice.setAttribute('aria-labelledby', 'steam-be-support-overview-heading');
		notice.style.cssText = 'box-sizing:border-box;max-width:940px;margin:18px auto;padding:16px 20px;border-left:3px solid #66c0f4;background:#1b2838;color:#dcdedf;font:16px/1.48 Arial,sans-serif;';
		const heading = document.createElement('h2');
		heading.id = 'steam-be-support-overview-heading';
		heading.style.cssText = 'margin:0 0 6px;color:#fff;font-size:20px;';
		heading.textContent = name;
		const introduction = document.createElement('p');
		introduction.style.margin = '0 0 8px';
		introduction.textContent = summary;
		const reference = document.createElement('p');
		reference.style.margin = '0';
		reference.textContent = 'Поўны тэкст Valve ніжэй. Перад зваротам у Падтрымку Steam або дзеяннямі з уліковым запісам рэкамендуем адкрыць арыгінал з выключаным плагінам.';
		notice.append(heading, introduction, reference);
		faqRoot.before(notice);
	}
	const lateContainers = () => scopes.includes('search') ? '#termsnone'
		: scopes.includes('home') ? '.seasonal_sale .home_seasonal_banner' : '';
	let lateSelector = lateContainers();
	const lateObserver = new MutationObserver(records => {
		refreshSupportRules();
		const current = lateContainers();
		if (!current) return;
		const touched = new Set<Element>();
		for (const m of records) {
			const el = m.target as Element;
			if (el.isConnected && el.closest(current)) touched.add(el);
		}
		for (const el of touched) fixNode(el);
	});
	function watchControls(root: Element) {
		if (!lateSelector) return;
		const observe = (el: Element) => lateObserver.observe(el, {
			attributes: true, subtree: true, attributeFilter: ['class'],
		});
		if (root.matches(lateSelector)) observe(root);
		root.querySelectorAll(lateSelector).forEach(observe);
	}
	const start = () => {
		const sm = document.getElementById('selected_msg'), sc = document.getElementById('selected_count');
		if (col && sm && sc) { sm.textContent = ''; sm.append(sc, ' выбрана.'); }
		TIME.pass0 = performance.now();
		TIME.rs1 = document.readyState;
		const title = document.querySelector('head > title');
		if (col && title && scopes.includes('account-playtests')) {
			const original = (title.textContent || '').replace(/\s+/g, ' ').trim();
			const translated = scopedText(title, original) ?? original;
			if (translated.startsWith('Уліковы запіс ')) playtestTitle = { element: title, original, translated };
		}
		refreshSupportRules();
		lateSelector = lateContainers();
		watchControls(document.body);
		fixNode(document.body);
		if (supportHost || scopes.some((scope) => ['remote-detail', 'friends', 'dlc', 'account', 'season-ui'].includes(scope))) fixNode(title);
		if ((supportHost || scopes.includes('store')) && title) new MutationObserver(() => {
			refreshSupportRules();
			if (supportHost || scopes.includes('season-ui')) fixNode(title);
		}).observe(title, {childList: true, subtree: true, characterData: true});
		addSupportOverview();
		TIME.pass1 = performance.now();
		TIME.dom1 = S.dom;
		let remote = scopes.includes('remote');
		const observeBody = () => observer.observe(document.body, {
			childList: true, subtree: true, characterData: true, attributes: true,
			attributeFilter: remote ? [...ATTRS, 'src', 'srcset'] : ATTRS,
		});
		const observer = new MutationObserver((ms) => {
			refreshSupportRules();
			if (remote !== scopes.includes('remote')) {
				remote = !remote;
				observeBody();
			}
			const current = lateContainers();
			if (lateSelector !== current) {
				lateObserver.disconnect();
				lateSelector = current;
				watchControls(document.body);
			}
			for (const m of ms) {
				if (m.type === 'characterData') fixText(m.target);
				else if (m.type === 'attributes') {
					if (remote && (m.attributeName === 'src' || m.attributeName === 'srcset')) {
						if (m.target instanceof HTMLImageElement) fixRemotePlayImages(m.target);
					} else if (m.attributeName && m.attributeName !== 'src' && m.attributeName !== 'srcset') fixAttr(m.target as Element, m.attributeName);
				}
				else m.addedNodes.forEach(n => {
					if (lateSelector && n.nodeType === 1) watchControls(n as Element);
					fixNode(n);
				});
			}
			if (articleCode) addSupportOverview();
		});
		observeBody();
		try { document.documentElement.setAttribute('data-be-web', '1'); } catch (e) { /* */ }
	};
	if (scopes.includes('awards-2026') || replayPage) {
		// Да гідратацыі React звярае тэкст з HTML сервера. У ізаляваным
		// свеце SSR можа быць нябачны, таму чакаем загрузкі з абмежаваннем часу.
		const whenReady = () => {
			// Загрузка модуляў на павольным злучэнні можа працягвацца і пасля load.
			const deadline = performance.now() + 60000;
			const check = () => {
				const ready = w.SSR ? w.SSR.hydrated : !TM.domOnly || document.readyState === 'complete';
				// Пасля SSR.hydrated React яшчэ далучае асобныя блокі галасавання.
				if (ready || performance.now() >= deadline) {
					if (w.SSR || TM.domOnly) setTimeout(start, 1000);
					else start();
				}
				else setTimeout(check, 100);
			};
			check();
		};
		if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', whenReady, { once: true });
		else whenReady();
	} else if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

	// Рэжым адладкі: ?bedebug=1 у адрасе ўключае (і запамінае для гэтага сайта), ?bedebug=0 выключае.
	let dbg = !!w.__beDebug;
	try {
		const q = location.search + location.hash;
		if (/bedebug=1/.test(q)) localStorage.setItem('beDebug', '1');
		else if (/bedebug=0/.test(q)) localStorage.removeItem('beDebug');
		dbg = dbg || localStorage.getItem('beDebug') === '1';
	} catch (e) { dbg = dbg || /bedebug=1/.test(location.search + location.hash); }
	if (dbg) document.documentElement.setAttribute('data-be-debug', '1');
	const ms = (x: any) => (typeof x === 'number' ? Math.round(x) + ' мс' : '—');
	function timing(): string {
		const t = TIME, L: string[] = [];
		let nav: any = null, fcp: any = null, scr: any[] = [];
		try { nav = performance.getEntriesByType('navigation')[0]; } catch (e) { /* */ }
		try { fcp = performance.getEntriesByType('paint').find((p: any) => p.name === 'first-contentful-paint'); } catch (e) { /* */ }
		try { scr = performance.getEntriesByType('resource').filter((r: any) => /millennium|webkit|steamloopback|preload/i.test(r.name)).slice(0, 3); } catch (e) { /* */ }
		L.push('Час ад пачатку загрузкі старонкі:');
		if (nav) {
			L.push('  адказ сервера: ' + ms(nav.responseStart) + ', HTML загружаны: ' + ms(nav.responseEnd));
			L.push('  DOM гатовы (DOMContentLoaded): ' + ms(nav.domContentLoadedEventStart) + ', поўная загрузка (load): ' + ms(nav.loadEventStart || undefined));
		}
		L.push('  першае маляванне старонкі (FCP): ' + ms(fcp && fcp.startTime));
		for (const [i, r] of scr.entries()) L.push('  рэсурс ' + (i + 1) + ', запыт ' + ms(r.startTime) + ' → атрыманы ' + ms(r.responseEnd));
		L.push('  скрыпт плагіна запусціўся: ' + ms(t.t0) + ' (стан старонкі: ' + t.rs0 + ')');
		L.push('  слоўнікі разабраныя: ' + ms(t.t1) + ' (+' + ms(t.t1 - t.t0) + ')');
		L.push('  код устаўлены ў старонку: ' + ms(t.main) + ' (+' + ms(t.main - t.inj) + ' на ўстаўку, выклік: ' + t.src + ')');
		L.push('  першы праход: ' + ms(t.pass0) + ' → ' + ms(t.pass1) + ' (' + ms(t.pass1 - t.pass0) + ', замен: ' + t.dom1 + ', стан: ' + t.rs1 + ')');
		return L.join('\n');
	}
	w.__beTiming = timing;
	if (dbg) window.addEventListener('load', () => setTimeout(() => console.info(LOG + '\n' + timing()), 500));
	setTimeout(() => {
		if (!dbg) return;
		const d = document.createElement('div');
		d.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:99999;background:#000d;color:#0f0;font:11px monospace;padding:4px;max-width:640px;white-space:pre-wrap;pointer-events:none';
		document.body.appendChild(d);
		const upd = () => { d.textContent = 'steam-be ' + S.v + ': ' + JSON.stringify({ tags: S.tags, get: S.get, dom: S.dom, lang: S.lang }) + '\n' + timing(); };
		upd();
		setInterval(upd, 1000);
	}, 3000);
}

// Устаўляем код у саму старонку. Сцяжок «уже ўстаўлена» ставім толькі пасля таго,
// як код сапраўды запусціўся (ён пазначае <html data-be-web-run="1">), інакш пры
// наступным выкліку main() паспрабуем зноў і напішам у кансоль, што пайшло не так.
function injectMainWorld(src: string) {
	const w = window as any;
	const root = document.documentElement;
	if (w.__beWebInjected || (root && root.getAttribute('data-be-web-run'))) { w.__beWebInjected = true; return; }
	if (!root) return;
	// Службовыя старонкі (data:, about:, акно налад Millennium) не перакладаем: на іх
	// нельга ўставіць скрыпт, а спроба выглядала ў логах як памылка плагіна.
	if (!/^https?:$/.test(location.protocol)) { w.__beWebInjected = true; return; }
	// толькі сайты Steam: на староннія старонкі ва ўбудаваным браўзеры Steam нічога не ўстаўляем
	if (!/(^|\.)(steampowered|steamcommunity)\.com$/.test(location.hostname)) { w.__beWebInjected = true; return; }
	const inj = performance.now();
	const TM = { t0: T0, rs0: RS0, t1: T1, inj, src };
	const remoteBanners = location.hostname === 'store.steampowered.com' && /^\/remoteplay_hub\/?$/.test(location.pathname)
		? (BANNERS as Banner[]).find((banner) => banner.k === 'remoteplay') : undefined;
	const remoteArt = remoteBanners ? [!!remoteBanners.d, !!remoteBanners.link] : [];
	const sc = document.createElement('script');
	sc.textContent = '(' + mainWorld.toString() + ')(' + JSON.stringify(PACK) + ',' + JSON.stringify(DICT) + ',' + JSON.stringify(TAGS) + ',' + JSON.stringify(TAGNAMES) + ',' + JSON.stringify(SCOPED) + ',' + JSON.stringify(TM) + ',' + JSON.stringify(remoteArt) + ');'
		+ 'document.documentElement.setAttribute("data-be-web-run","1");';
	(document.head || root).appendChild(sc);
	sc.remove();
	if (root.getAttribute('data-be-web-run')) w.__beWebInjected = true;
	else if (location.hostname === 'store.steampowered.com' && /^\/(?:steamawards(?:\/2026)?|replay\/(?:my|\d+)(?:\/\d{4})?)\/?$/.test(location.pathname)) {
		// На старонках Прэміі і Replay CSP можа забараніць убудаваны скрыпт. У такім разе
		// апрацоўваем DOM у свеце плагіна, не змяняючы Map і Date.
		mainWorld(PACK, DICT, TAGS, TAGNAMES, SCOPED as Record<string, [string, string, string[], string][]>, { ...TM, domOnly: true });
		w.__beWebInjected = true;
	}
	else if (!w.__beWebWarned) { w.__beWebWarned = true; console.warn(LOG, 'код перакладу не запусціўся на старонцы (магчыма, яго заблакавала CSP або адбылася памылка); паспрабую яшчэ раз', location.hostname); }
}

// Банеры на галоўнай Крамы з тэкстам, намаляваным у самой выяве: вялікі банер зверху (карцінка, часам відэа)
// і паласа пад каруселлю (takeunder). Для вядомых банераў падстаўляем беларускую версію з plugin/webview/banners
// (id — тэчка банера ў адрасе .../clusters/frontpage/<id>/... або .../clusters/takeunder/<id>/...).
// Калі Steam зменіць банер, id не супадзе — застанецца арыгінал.
type Banner = { id: string; k: string; d: string; m: string; v?: string; vm?: string; link?: string };
function imageBlob(data: string): string {
	const end = data.indexOf(',');
	const binary = atob(data.slice(end + 1));
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return URL.createObjectURL(new Blob([bytes], { type: data.slice(5, data.indexOf(';')) }));
}

function swapRemotePlayBanners(banner: Banner) {
	const sources = (SCOPED as Record<string, [string,string,string[],string][]>).remote;
	const rules = sources.filter(([,kind]) => kind === 'image-hero' || kind === 'image-link');
	const heroRule = rules.find(([,kind]) => kind === 'image-hero');
	const backgroundSelector = '[data-featuretarget="sale-display"] .SaleBackground > [style]';
	const replacements = new Map<string, string>();
	const matchesSource = (url: string, originals: string[]) => {
		const match = url.match(/^https:\/\/clan\.[a-z0-9-]+\.steamstatic\.com\/images\/4\/([a-f0-9]+\.png)(?:\?.*)?$/i);
		return match && originals.includes(match[1].toLowerCase());
	};
	const replacementFor = (kind: string, data: string) => {
		let url = replacements.get(kind);
		if (!url) {
			url = imageBlob(data);
			replacements.set(kind, url);
		}
		return url;
	};
	const applyImage = (img: HTMLImageElement) => {
		if (!img.isConnected || !img.closest('[data-featuretarget="sale-display"]')) return;
		const candidates = [img.src, ...((img.getAttribute('srcset') || '').match(/https:\/\/[^,\s]+/g) || [])];
		for (const [sel,kind,originals,label] of rules) {
			const hero = kind === 'image-hero';
			const data = hero ? banner.d : banner.link;
			if (!data || !img.matches(sel)) continue;
			if (!candidates.some((url) => matchesSource(url, originals))) continue;
			const replacement = replacementFor(kind, data);
			if (img.hasAttribute('srcset')) img.removeAttribute('srcset');
			if (img.getAttribute('src') !== replacement) img.src = replacement;
			if (hero) {
				img.alt = label;
			} else {
				img.alt = '';
				img.closest('a')?.setAttribute('aria-label', label);
			}
			return;
		}
	};
	// Steam паказвае той жа верхні банер і як выяву, і як фон у SaleBackground.
	const applyBackground = (element: Element) => {
		if (!heroRule || !banner.d || !(element instanceof HTMLElement) || !element.matches(backgroundSelector)) return;
		const url = element.style.backgroundImage.match(/^url\(["']?(https:\/\/[^"')]+)["']?\)$/i)?.[1];
		if (!url || !matchesSource(url, heroRule[2])) return;
		element.style.backgroundImage = `url("${replacementFor(heroRule[1], banner.d)}")`;
	};
	const scan = (node: Node) => {
		if (node instanceof HTMLImageElement) applyImage(node);
		else if (node instanceof Element) {
			applyBackground(node);
			node.querySelectorAll(backgroundSelector).forEach(applyBackground);
			node.querySelectorAll<HTMLImageElement>('img').forEach(applyImage);
		}
	};
	const start = () => {
		scan(document.documentElement);
		new MutationObserver((mutations) => {
			for (const mutation of mutations) {
				if (mutation.type === 'attributes') {
					if (mutation.attributeName === 'style' && mutation.target instanceof Element) applyBackground(mutation.target);
					else if (mutation.target instanceof HTMLImageElement) applyImage(mutation.target);
				} else mutation.addedNodes.forEach(scan);
			}
		}).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset', 'style'] });
	};
	if (document.documentElement) start();
	else document.addEventListener('DOMContentLoaded', start, { once: true });
}

// Пасля кліку Steam зноў задае src, poster і фоны. Сочым толькі за гэтымі
// элементамі, пакідаючы выбар дня/ночы, cookie і прайграванне самому Steam.
function seasonalBanners(list: Banner[], blobOf: (data: string) => string) {
	const source = /\/clusters\/seasonalsales\/([a-f0-9]+)\/[a-f0-9]+\/(webm_)?page_bg_(mobile_)?(alt_)?(?:english|russian|ukrainian|polish)\.(?:webm|webp|jpe?g)(?:\?[^"')\s]*)?$/;
	const replace = (url: string, el?: Element) => {
		const match = source.exec(url);
		if (!match) return;
		const kind = match[4] ? 'seasonalsale_alt' : 'seasonalsale';
		const b = list.find((item) => item.id === match[1] && item.k === kind);
		if (b && match[2] && el?.closest('#takeover_videos')) {
			// <source> можа з'явіцца пасля апрацоўкі aria-label бацькоўскага элемента.
			const label = SCOPED.home.find((r) => r[1] === 'sale-label-' + b.id);
			if (label) document.querySelectorAll(label[0] as string).forEach((target) => {
				if ((label[2] as string[]).includes(target.getAttribute('aria-label') || ''))
					target.setAttribute('aria-label', label[3] as string);
			});
		}
		const data = b && (match[2] ? b.v : match[3] ? b.m : b.d);
		return data ? blobOf(data) : undefined;
	};
	const localize = (el: Element) => {
		if (el instanceof HTMLVideoElement || el instanceof HTMLSourceElement || el instanceof HTMLImageElement) {
			const src = replace(el.getAttribute('src') || '', el);
			if (src) {
				el.src = src;
				const video = el.parentElement;
				if (el instanceof HTMLSourceElement && video instanceof HTMLVideoElement && !video.hasAttribute('src')
					&& video.networkState !== HTMLMediaElement.NETWORK_EMPTY) {
					const reload = () => {
						video.removeEventListener('playing', reload);
						video.removeEventListener('error', reload);
						if (video.hasAttribute('src') || video.currentSrc === src || el.src !== src) return;
						const playing = !video.paused;
						video.load();
						if (playing) video.play().catch(() => {});
					};
					// Не перарываем незавершаны play() старонкі пры познім запуску плагіна.
					if (!video.paused && video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
						video.addEventListener('playing', reload);
						video.addEventListener('error', reload);
					} else reload();
				}
			}
			if (el instanceof HTMLVideoElement) {
				const poster = replace(el.getAttribute('poster') || '');
				if (poster) el.poster = poster;
			}
		} else if (el instanceof HTMLElement) {
			const bg = el.style.backgroundImage;
			if (!bg.includes('/clusters/seasonalsales/')) return;
			const translated = bg.replace(/url\(["']?([^"')]+)["']?\)/g, (all, url) => {
				const local = replace(url);
				return local ? 'url("' + local + '")' : all;
			});
			if (translated !== bg) el.style.backgroundImage = translated;
		}
	};
	const observer = new MutationObserver((records) => {
		for (const record of records) localize(record.target as Element);
	});
	const watched = new WeakSet<Element>();
	return () => {
		document.querySelectorAll('#home_video_desktop, #home_video_desktop source, .page_background_holder, .page_background_holder_mobile, .menu_takeover_background img').forEach((el) => {
			if (watched.has(el)) return;
			watched.add(el);
			localize(el);
			observer.observe(el, { attributes: true, attributeFilter: ['src', 'poster', 'style'] });
		});
	};
}

const bannerPages = new Set<string>();
function swapBanners() {
	if (location.hostname !== 'store.steampowered.com') return;
	const list = BANNERS as Banner[];
	if (!list || !list.length) return;
	const path = location.pathname.replace(/\/$/, '');
	if (bannerPages.has(path)) return;
	if (path === '/remoteplay_hub') {
		const banner = list.find((b) => b.k === 'remoteplay');
		if (banner) {
			swapRemotePlayBanners(banner);
			bannerPages.add(path);
		}
		return;
	}
	if (path !== '') return;
	bannerPages.add(path);
	const byId = (k: string, id: string) => list.find((x) => x.k === k && x.id === id);
	const find = (u: string) => { const m = u.match(/\/clusters\/frontpage\/([0-9a-f]+)\/[^'")]*?page_bg_(mobile_)?[a-z]+\.jpg[^'")]*/); if (!m) return null; const b = byId('frontpage', m[1]); return b ? { url: m[0], data: m[2] ? b.m : b.d } : null; };
	// відэа — праз blob: адрас (ствараецца адзін раз, data: для відэа браўзер чытае горш)
	const blobs: Record<string, string> = {};
	const blobOf = (data: string) => {
		if (blobs[data]) return blobs[data];
		return (blobs[data] = imageBlob(data));
	};
	const watchSeasonal = list.some((b) => b.k === 'seasonalsale') ? seasonalBanners(list, blobOf) : null;
	const fixVideo = (v: HTMLVideoElement) => {
		if ((v as any).__be) return;
		const srcs = [v.getAttribute('src') || ''].concat(Array.from(v.querySelectorAll('source')).map((x) => x.getAttribute('src') || ''));
		let id = '', mob = false;
		for (const u of srcs) { const m = u.match(/\/clusters\/frontpage\/([0-9a-f]+)\/[^'")]*?page_bg_(mobile_)?[a-z]+\.(?:webm|mp4)/); if (m) { id = m[1]; mob = !!m[2]; break; } }
		const b = id ? byId('frontpage', id) : undefined;
		if (!b) return;
		(v as any).__be = true;
		if (b.v) {
			v.querySelectorAll('source').forEach((x) => x.remove());
			v.src = blobOf(mob ? (b.vm as string) : b.v);
			try { v.load(); const pr = v.play(); if (pr && pr.catch) pr.catch(() => { /* */ }); } catch (e) { /* */ }
		} else {
			// беларускага відэа няма — хаваем арыгінальнае, застаецца перакладзеная карцінка пад ім
			v.pause(); v.style.display = 'none';
		}
	};
	const fixStyle = (st: HTMLStyleElement) => {
		const t = st.textContent || '';
		if (t.indexOf('/clusters/takeunder/') < 0) return;
		const r = t.replace(/url\(\s*['"]?([^'")]*\/clusters\/takeunder\/([0-9a-f]+)\/[^'")]*?takeunder_(desktop|mobile)_[a-z]+\.jpg[^'")]*)['"]?\s*\)/g, (all, _u, id, kind) => {
			const b = byId('takeunder', id);
			return b ? 'url("' + (kind === 'mobile' ? b.m : b.d) + '")' : all;
		});
		if (r !== t) st.textContent = r;
	};
	const fix = () => {
		watchSeasonal?.();
		document.querySelectorAll('.page_background_holder, .page_background_holder_mobile').forEach((e) => {
			const st = (e as HTMLElement).style;
			const bg = st.backgroundImage || '';
			const f = find(bg);
			if (f) st.backgroundImage = bg.replace(/url\(\s*['"]?[^'")]*?page_bg_[^'")]*['"]?\s*\)/, 'url("' + f.data + '")');
		});
		document.querySelectorAll('.menu_takeover_background img').forEach((e) => {
			const i = e as HTMLImageElement;
			const f = find(i.getAttribute('src') || '');
			if (f) i.setAttribute('src', f.data);
		});
		document.querySelectorAll('#takeover_videos video, video.fullscreen-bg__video, video.fullscreen-bg__video_mobile').forEach((v) => fixVideo(v as HTMLVideoElement));
		document.querySelectorAll('style').forEach((st) => fixStyle(st as HTMLStyleElement));
	};
	let queued = false;
	const run = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; try { fix(); } catch (e) { /* */ } }); };
	try { fix(); } catch (e) { /* */ }
	document.addEventListener('DOMContentLoaded', run);
	// старонка можа дамаляваць банер пазней — сочым да поўнай загрузкі
	try {
		const mo = new MutationObserver(run);
		mo.observe(document.documentElement, { childList: true, subtree: true });
		window.addEventListener('load', () => { run(); setTimeout(() => mo.disconnect(), 3000); });
	} catch (e) { /* */ }
}
try { swapBanners(); } catch (e) { console.error(LOG, e); }

try { injectMainWorld('адразу'); } catch (e) { console.error(LOG, e); }

export default async function main() {
	try { swapBanners(); } catch (e) { console.error(LOG, e); }
	try { injectMainWorld('main()'); } catch (e) { console.error(LOG, e); }
}
