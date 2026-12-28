#!/usr/bin/env node
// E-Invoice Gate GitHub Action runner. Zero dependencies (Node >= 20).
import { appendFileSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { globSync } from './glob.mjs';

const filesInput = process.env.INPUT_FILES || 'invoices/*.xml';
const apiUrl = (process.env.INPUT_API_URL || 'https://einvoice-gate.quynguyenbac.workers.dev').replace(/\/+$/, '');
const failOnWarning = /^(true|1|yes)$/i.test(process.env.INPUT_FAIL_ON_WARNING || 'false');
const LAYER_NOTE = 'Pre-flight JS Checks (not full KoSIT EN 16931)';

function out(name, value) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

function summary(md) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
}

function esc(s) {
  return String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

const patterns = filesInput.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
const matched = new Set();
for (const p of patterns) {
  let isFile = false;
  try { isFile = statSync(p).isFile(); } catch {}
  if (isFile) matched.add(p);
  else for (const f of globSync(p)) matched.add(f);
}
const files = [...matched].sort();

if (files.length === 0) {
  console.error(`::error::E-Invoice Gate: no invoice files matched "${filesInput}"`);
  summary(`## E-Invoice Gate\n\n> ${LAYER_NOTE}\n\n❌ No files matched \`${esc(filesInput)}\`.`);
  out('checked', 0);
  out('failed', 0);
  process.exit(1);
}

const rows = [];
let failed = 0;

for (const file of files) {
  const ext = path.extname(file).toLowerCase();
  const contentType = ext === '.pdf' ? 'application/pdf' : 'application/xml';
  let status = 0;
  let body = null;
  try {
    const res = await fetch(`${apiUrl}/v1/validate`, {
      method: 'POST',
      headers: {
        'content-type': contentType,
        'x-source': 'github-action',
        'user-agent': 'einvoice-gate-action/1.0 (+https://github.com/quickbuild-agent/einvoice-gate-action)',
      },
      body: readFileSync(file),
    });
    status = res.status;
    const text = await res.text();
    try { body = JSON.parse(text); } catch { body = { error: text.slice(0, 200) }; }
  } catch (e) {
    body = { error: String(e && e.message ? e.message : e) };
  }

  const errors = Array.isArray(body?.errors) ? body.errors : [];
  const warnings = Array.isArray(body?.warnings) ? body.warnings : [];
  let result;
  let ok;
  if (status === 200 && typeof body?.valid === 'boolean') {
    ok = body.valid && !(failOnWarning && warnings.length > 0);
    result = body.valid ? (warnings.length ? '⚠️ valid with warnings' : '✅ valid') : '❌ invalid';
    if (body.valid && failOnWarning && warnings.length) result = '❌ warnings (fail-on-warning)';
  } else if (status === 402) {
    ok = false;
    result = '❌ HTTP 402 (free daily quota exhausted)';
  } else {
    ok = false;
    result = `❌ HTTP ${status || 'network error'}${body?.error ? ': ' + body.error : ''}`;
  }
  if (!ok) failed++;

  const ruleIds = [
    ...errors.map((e) => e.rule),
    ...warnings.map((w) => `${w.rule} (warn)`),
  ].filter(Boolean);
  const details = [...errors, ...warnings].map((e) => `${e.rule}: ${e.message}`);
  rows.push({ file, result, format: body?.format || '', profile: body?.profile || '', rules: ruleIds.length ? ruleIds.join(', ') : '—', details });

  const log = ok ? console.log : console.error;
  log(`${ok ? 'PASS' : 'FAIL'} ${file} — ${result.replace(/[^\x20-\x7e]/g, '').trim()}${ruleIds.length ? ' [' + ruleIds.join(', ') + ']' : ''}`);
  for (const d of details) log(`    ${d}`);
  if (!ok) console.log(`::error file=${file}::E-Invoice Gate: ${result.replace(/[^\x20-\x7e]/g, '').trim()} ${ruleIds.join(', ')}`.trim());
}

const md = [
  '## E-Invoice Gate — invoice validation',
  '',
  `> **${LAYER_NOTE}.** A pass here means the deterministic pre-flight checks found no issue; it is not an official KoSIT / EN 16931 certification.`,
  '',
  '| File | Result | Format | Profile | Rule IDs |',
  '|---|---|---|---|---|',
  ...rows.map((r) => `| \`${esc(r.file)}\` | ${esc(r.result)} | ${esc(r.format)} | ${esc(r.profile)} | ${esc(r.rules)} |`),
  '',
  `**${files.length - failed}/${files.length} passed** · API: ${apiUrl} · Need ZUGFeRD PDF generation? See [\`POST /v1/generate\`](${apiUrl}/docs).`,
];
const detailRows = rows.filter((r) => r.details.length);
if (detailRows.length) {
  md.push('', '<details><summary>Rule details</summary>', '');
  for (const r of detailRows) {
    md.push(`- **\`${esc(r.file)}\`**`);
    for (const d of r.details) md.push(`  - ${esc(d)}`);
  }
  md.push('', '</details>');
}
summary(md.join('\n'));

out('checked', files.length);
out('failed', failed);
console.log(`E-Invoice Gate: ${files.length - failed}/${files.length} passed (${LAYER_NOTE})`);
process.exit(failed > 0 ? 1 : 0);
