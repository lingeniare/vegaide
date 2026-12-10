// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

// Verifies that every localize()/localize2() key used in src/vs has a Russian
// translation in either the upstream snapshot (build/i18n/upstream/<lang>.main.i18n.json)
// or the fork overlay (build/i18n/<lang>.main.i18n.overlay.json). Also reports
// overlay entries that no longer exist in the sources (stale) and placeholder
// mismatches between the English default and the Russian translation.
//
// Usage: node build/i18n/tools/check-core-i18n.cjs [--lang ru] [--json <path>] [--strict]
// Exit code 1 when --strict is passed and any key is missing or stale.

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..', '..');
const args = process.argv.slice(2);
const langIdx = args.indexOf('--lang');
const lang = langIdx >= 0 ? args[langIdx + 1] : 'ru';
const jsonIdx = args.indexOf('--json');
const jsonOut = jsonIdx >= 0 ? args[jsonIdx + 1] : undefined;
const strict = args.includes('--strict');

const upstreamPath = path.join(root, 'build', 'i18n', 'upstream', `${lang}.main.i18n.json`);
const overlayPath = path.join(root, 'build', 'i18n', `${lang}.main.i18n.overlay.json`);

function loadContents(file) {
	if (!fs.existsSync(file)) {
		return {};
	}
	const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
	return parsed.contents ?? parsed;
}

const upstream = loadContents(upstreamPath);
const overlay = loadContents(overlayPath);

function lookup(map, mod, key) {
	return map[mod]?.[key];
}

// Matches localize('key', 'text'), localize2({key: 'key', ...}, 'text') and
// nls.localize(...) forms. The key is the first string literal; for localize2
// with an object first argument the key property value is captured instead.
// The English default is the string literal after the first comma at the top
// level of the call; it is captured by scanning forward from the key match.
const re = /(?:nls\.)?localize2?\(\s*(?:\{\s*key\s*:\s*)?['"`]([^'"`]+)['"`]/g;

function* walk(dir) {
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, e.name);
		if (e.isDirectory()) {
			if (e.name === 'node_modules' || e.name === 'test' || e.name === 'tests') {
				continue;
			}
			yield* walk(p);
		} else if (e.name.endsWith('.ts') && !e.name.endsWith('.test.ts')) {
			yield p;
		}
	}
}

const sourceKeys = new Map(); // "module\0key" -> { m, k, en }
for (const file of walk(path.join(root, 'src', 'vs'))) {
	const mod = path.relative(path.join(root, 'src'), file).split(path.sep).join('/').replace(/\.ts$/, '');
	const text = fs.readFileSync(file, 'utf8');
	let m;
	re.lastIndex = 0;
	while ((m = re.exec(text)) !== null) {
		const id = mod + '\0' + m[1];
		if (!sourceKeys.has(id)) {
			// Scan forward past the key (and past the closing brace of a
			// localize2 object argument) to the comma, then read the
			// English default string literal.
			let i = re.lastIndex;
			let depth = 0;
			while (i < text.length) {
				const ch = text[i];
				if (ch === '{') {
					depth++;
				} else if (ch === '}') {
					depth--;
				} else if (ch === ',' && depth === 0) {
					break;
				} else if (ch === ')' && depth === 0) {
					break;
				}
				i++;
			}
			let en = '';
			if (text[i] === ',') {
				i++;
				while (i < text.length && /\s/.test(text[i])) {
					i++;
				}
				const quote = text[i];
				if (quote === "'" || quote === '"' || quote === '`') {
					let j = i + 1;
					let buf = '';
					while (j < text.length && text[j] !== quote) {
						if (text[j] === '\\' && j + 1 < text.length) {
							buf += text[j + 1];
							j += 2;
						} else {
							buf += text[j];
							j++;
						}
					}
					en = buf;
				}
			}
			sourceKeys.set(id, { m: mod, k: m[1], en });
		}
	}
}

const missing = [];
const placeholderBad = [];
function placeholders(s) {
	return (String(s).match(/\{\d+\}/g) || []).sort().join(',');
}
// Keys whose Russian text is built in code via ruLabel(localize(...), `...${name}...`)
// instead of the overlay: the {n} placeholders are substituted in code, so the
// overlay entry (if any) is not used at runtime. Skip the placeholder check for them.
const ruLabelKeys = new Set();
for (const file of walk(path.join(root, 'src', 'vs'))) {
	const mod = path.relative(path.join(root, 'src'), file).split(path.sep).join('/').replace(/\.ts$/, '');
	const text = fs.readFileSync(file, 'utf8');
	const reRu = /ruLabel\(\s*(?:nls\.)?localize2?\(\s*(?:\{\s*key\s*:\s*)?['"`]([^'"`]+)['"`]/g;
	let mm;
	while ((mm = reRu.exec(text)) !== null) {
		ruLabelKeys.add(mod + '\0' + mm[1]);
	}
}
for (const { m, k, en } of sourceKeys.values()) {
	const ru = lookup(overlay, m, k) ?? lookup(upstream, m, k);
	if (ru === undefined) {
		missing.push({ m, k, en });
	} else if (en && !ruLabelKeys.has(m + '\0' + k) && placeholders(en) !== placeholders(ru)) {
		placeholderBad.push({ m, k, en, ru });
	}
}

const stale = [];
for (const [mod, strings] of Object.entries(overlay)) {
	for (const key of Object.keys(strings)) {
		if (!sourceKeys.has(mod + '\0' + key)) {
			stale.push({ m: mod, k: key });
		}
	}
}

missing.sort((a, b) => a.m.localeCompare(b.m) || a.k.localeCompare(b.k));
stale.sort((a, b) => a.m.localeCompare(b.m) || a.k.localeCompare(b.k));

const byArea = {};
for (const it of missing) {
	const parts = it.m.split('/');
	const area = parts.length > 2 ? parts.slice(0, 3).join('/') : it.m;
	byArea[area] = (byArea[area] ?? 0) + 1;
}

console.log(`lang=${lang} sourceKeys=${sourceKeys.size} missing=${missing.length} stale=${stale.length} placeholderBad=${placeholderBad.length}`);
console.log('missing by area:');
for (const [area, n] of Object.entries(byArea).sort((a, b) => b[1] - a[1])) {
	console.log(`  ${n}\t${area}`);
}
for (const it of missing.slice(0, 30)) {
	console.log(`MISS ${it.m} :: ${it.k} :: ${it.en}`);
}
for (const it of placeholderBad.slice(0, 20)) {
	console.log(`PH ${it.m} :: ${it.k} :: en[${placeholders(it.en)}] ru[${placeholders(it.ru)}]`);
}
for (const it of stale.slice(0, 20)) {
	console.log(`STALE ${it.m} :: ${it.k}`);
}

if (jsonOut) {
	const out = { missing: {}, stale: {}, placeholderBad };
	for (const it of missing) {
		(out.missing[it.m] ??= {})[it.k] = it.en;
	}
	for (const it of stale) {
		(out.stale[it.m] ??= []).push(it.k);
	}
	fs.mkdirSync(path.dirname(path.resolve(jsonOut)), { recursive: true });
	fs.writeFileSync(jsonOut, JSON.stringify(out, null, 2));
	console.log(`wrote ${jsonOut}`);
}

if (strict && (missing.length > 0 || stale.length > 0 || placeholderBad.length > 0)) {
	process.exit(1);
}
