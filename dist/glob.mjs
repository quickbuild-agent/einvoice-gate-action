// Tiny glob: supports **, *, ? and {a,b}. Matches files relative to cwd.
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

function expandBraces(pattern) {
  const m = /\{([^{}]*)\}/.exec(pattern);
  if (!m) return [pattern];
  return m[1].split(',').flatMap((opt) => expandBraces(pattern.slice(0, m.index) + opt + pattern.slice(m.index + m[0].length)));
}

function segmentToRegex(seg) {
  let re = '';
  for (const ch of seg) {
    if (ch === '*') re += '[^/]*';
    else if (ch === '?') re += '[^/]';
    else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}

function walk(dir, acc) {
  let entries = [];
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, acc);
    else if (e.isFile()) acc.push(full);
  }
  return acc;
}

export function globSync(pattern) {
  const results = new Set();
  for (const pat of expandBraces(pattern)) {
    const norm = pat.replace(/^\.\//, '');
    if (!/[*?]/.test(norm)) {
      try { if (statSync(norm).isFile()) results.add(norm); } catch {}
      continue;
    }
    const segs = norm.split('/');
    const firstMagic = segs.findIndex((s) => /[*?]/.test(s));
    const base = segs.slice(0, firstMagic).join('/') || '.';
    const rest = segs.slice(firstMagic);
    const regexes = rest.map((s) => (s === '**' ? '**' : segmentToRegex(s)));
    const matchSegs = (parts, idx) => {
      if (idx === regexes.length) return parts.length === 0;
      const r = regexes[idx];
      if (r === '**') {
        for (let k = 0; k <= parts.length; k++) if (matchSegs(parts.slice(k), idx + 1)) return true;
        return false;
      }
      return parts.length > 0 && r.test(parts[0]) && matchSegs(parts.slice(1), idx + 1);
    };
    for (const f of walk(base, [])) {
      const rel = path.relative(base, f).split(path.sep);
      if (matchSegs(rel, 0)) results.add(path.relative('.', f) || f);
    }
  }
  return [...results];
}
