// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

// Verifies Russian translations of the bundled Copilot extension:
// 1. every l10n.t('key', ...) used in extensions/copilot/src has an entry in
//    l10n/bundle.l10n.ru.json (and reports stale bundle entries);
// 2. package.nls.ru.json has exactly the same keys as package.nls.json;
// 3. {0}/{1} placeholders match between the English default and the Russian text.
//
// Usage: node build/i18n/tools/check-copilot-i18n.cjs [--json <path>] [--strict]
// Exit code 1 when --strict is passed and any key is missing, stale or mismatched.

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..', '..');
const extDir = path.join(root, 'extensions', 'copilot');
const args = process.argv.slice(2);
const jsonIdx = args.indexOf('--json');
const jsonOut = jsonIdx >= 0 ? args[jsonIdx + 1] : undefined;
const strict = args.includes('--strict');

function* walk(dir) {
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, e.name);
		if (e.isDirectory()) {
			if (e.name === 'node_modules' || e.name === 'test' || e.name === 'tests' || e.name === 'out') {
				continue;
			}
			yield* walk(p);
		} else if (e.name.endsWith('.ts') && !e.name.endsWith('.test.ts')) {
			yield p;
		}
	}
}

// l10n.t() keys are the English strings themselves. Read the first string
// literal argument with a scanner so apostrophes inside single-quoted
// strings do not truncate the key. Template literals with ${} are dynamic
// and cannot be bundle keys, so they are skipped.
function readStringLiteral(text, i) {
	const quote = text[i];
	if (quote !== "'" && quote !== '"' && quote !== '`') {
		return undefined;
	}
	let j = i + 1;
	let buf = '';
	while (j < text.length) {
		const ch = text[j];
		if (ch === '\\' && j + 1 < text.length) {
			const next = text[j + 1];
			if (next === 'n') {
				buf += '\n';
			} else if (next === 't') {
				buf += '\t';
			} else if (next === 'r') {
				buf += '\r';
			} else if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(j + 2, j + 6))) {
				buf += String.fromCharCode(parseInt(text.slice(j + 2, j + 6), 16));
				j += 6;
				continue;
			} else {
				buf += next;
			}
			j += 2;
		} else if (ch === quote) {
			return buf;
		} else if (quote === '`' && ch === '$' && text[j + 1] === '{') {
			return undefined;
		} else {
			buf += ch;
			j++;
		}
	}
	return undefined;
}

const re = /l10n\.t\(\s*(?:\{\s*message\s*:\s*)?/g;
const used = new Map(); // key -> { en, file }
for (const file of walk(path.join(extDir, 'src'))) {
	const text = fs.readFileSync(file, 'utf8');
	let m;
	re.lastIndex = 0;
	while ((m = re.exec(text)) !== null) {
		const key = readStringLiteral(text, re.lastIndex);
		if (key === undefined || key === '') {
			continue;
		}
		if (!used.has(key)) {
			used.set(key, { en: key, file: path.relative(root, file).split(path.sep).join('/') });
		}
	}
}

const bundlePath = path.join(extDir, 'l10n', 'bundle.l10n.ru.json');
const bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8')).contents?.bundle ?? {};

function placeholders(s) {
	return (String(s).match(/\{\d+\}/g) || []).sort().join(',');
}

const missing = [];
const placeholderBad = [];
for (const [key, info] of used) {
	const ru = bundle[key];
	if (ru === undefined) {
		missing.push({ k: key, en: info.en, file: info.file });
	} else if (info.en && placeholders(info.en) !== placeholders(ru)) {
		placeholderBad.push({ k: key, en: info.en, ru });
	}
}

const stale = Object.keys(bundle).filter(k => !used.has(k));

const nlsEn = JSON.parse(fs.readFileSync(path.join(extDir, 'package.nls.json'), 'utf8'));
const nlsRu = JSON.parse(fs.readFileSync(path.join(extDir, 'package.nls.ru.json'), 'utf8'));
const nlsMissing = Object.keys(nlsEn).filter(k => !(k in nlsRu));
const nlsExtra = Object.keys(nlsRu).filter(k => !(k in nlsEn));
const nlsPlaceholderBad = Object.keys(nlsEn)
	.filter(k => k in nlsRu && placeholders(nlsEn[k]) !== placeholders(nlsRu[k]))
	.map(k => ({ k, en: nlsEn[k], ru: nlsRu[k] }));

console.log(`copilot runtimeKeys=${used.size} missing=${missing.length} stale=${stale.length} placeholderBad=${placeholderBad.length}`);
console.log(`copilot package.nls missing=${nlsMissing.length} extra=${nlsExtra.length} placeholderBad=${nlsPlaceholderBad.length}`);
for (const it of missing.slice(0, 30)) {
	console.log(`MISS ${it.k} :: ${it.en} :: ${it.file}`);
}
for (const it of placeholderBad.slice(0, 20)) {
	console.log(`PH ${it.k} :: en[${placeholders(it.en)}] ru[${placeholders(it.ru)}]`);
}
for (const k of stale.slice(0, 20)) {
	console.log(`STALE ${k}`);
}
for (const k of nlsMissing.slice(0, 20)) {
	console.log(`NLS-MISS ${k}`);
}
for (const it of nlsPlaceholderBad.slice(0, 20)) {
	console.log(`NLS-PH ${it.k} :: en[${placeholders(it.en)}] ru[${placeholders(it.ru)}]`);
}

if (jsonOut) {
	const out = { missing: {}, stale, placeholderBad };
	for (const it of missing) {
		out.missing[it.k] = it.en;
	}
	fs.mkdirSync(path.dirname(path.resolve(jsonOut)), { recursive: true });
	fs.writeFileSync(jsonOut, JSON.stringify(out, null, 2));
	console.log(`wrote ${jsonOut}`);
}

if (strict && (missing.length > 0 || stale.length > 0 || placeholderBad.length > 0 || nlsMissing.length > 0 || nlsExtra.length > 0 || nlsPlaceholderBad.length > 0)) {
	process.exit(1);
}
