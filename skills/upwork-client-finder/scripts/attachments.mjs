#!/usr/bin/env node
// Reads job attachments and shared files for identity clues: author and company fields, text on every slide or
// page (title slides and footers often carry the agency or brand), external links, and the embedded images
// (extracted so you can look at logos and letterheads).
//   node scripts/attachments.mjs --out <dir> <file-or-url> [more ...]
// URLs are downloaded first (Upwork's attachment links are signed and expire after ~15 minutes, so run this
// right after fetching the job). Supports docx, pptx, xlsx, pdf (text via pdftotext when installed) and images.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { readZip } from './lib/zip.mjs';
import { emails, whatsapp, urls, domains, orgCandidates } from './lib/extract.mjs';

const args = process.argv.slice(2);
const oi = args.indexOf('--out');
const out = oi >= 0 ? args.splice(oi, 2)[1] : fs.mkdtempSync('/tmp/ucf-files-');
const inputs = args;
if (!inputs.length) { console.error('usage: attachments.mjs --out <dir> <file-or-url> [more ...]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const xmlText = (xml) => String(xml ?? '')
  .replace(/<\/(a:p|w:p|text:p)>/g, '\n').replace(/<(a:br|w:br|w:tab)\/>/g, ' ')
  .replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
const tag = (xml, name) => xml?.match(new RegExp(`<(?:[a-z]+:)?${name}[^>]*>([^<]*)</`, 'i'))?.[1]?.trim() || null;
const num = (s) => Number(s.match(/(\d+)\.\w+$/)?.[1] ?? 0);
// Slides and pages first, then notes, then masters and layouts (mostly placeholders).
const ORDER = [/slides\/slide|word\/document|sharedStrings/, /notesSlide|header|footer|footnotes|comments/, /slideMaster|slideLayout/];
const rank = (n) => ORDER.findIndex((re) => re.test(n));

async function download(u, i) {
  const res = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`download failed ${res.status}`);
  const cd = res.headers.get('content-disposition') ?? '';
  const name = decodeURIComponent(cd.match(/filename\*=utf-8''([^;]+)/i)?.[1] ?? cd.match(/filename="?([^";]+)/i)?.[1] ?? new URL(u).pathname.split('/').pop() ?? `file-${i}`).replace(/[\/\\]/g, '_');
  const file = path.join(out, `${i}-${name}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

function office(file, buf) {
  const z = readZip(buf);
  const core = z.text('docProps/core.xml'), app = z.text('docProps/app.xml');
  const meta = {
    title: tag(core, 'title'), creator: tag(core, 'creator'), lastModifiedBy: tag(core, 'lastModifiedBy'),
    company: tag(app, 'Company'), manager: tag(app, 'Manager'), application: tag(app, 'Application'),
    created: tag(core, 'created'), modified: tag(core, 'modified'),
  };
  const parts = z.names.filter((n) => /^(ppt\/slides\/slide|ppt\/notesSlides\/notesSlide|word\/(document|header|footer|footnotes|comments)|xl\/sharedStrings|ppt\/slideMasters\/slideMaster|ppt\/slideLayouts\/slideLayout)\d*\.xml$/.test(n))
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'en', { numeric: true }));
  const sections = [];
  for (const n of parts) {
    const t = xmlText(z.text(n));
    if (t && t.replace(/‹#›|Click to edit[^\n]*|Master (title|text) style[^\n]*|Second level|Third level|Fourth level|Fifth level/g, '').trim()) sections.push({ part: n.replace(/\.xml$/, ''), text: t.slice(0, 4000) });
  }
  const links = new Set();
  for (const n of z.names.filter((x) => x.endsWith('.rels'))) {
    for (const m of (z.text(n) ?? '').matchAll(/Target="(https?:[^"]+)"[^>]*TargetMode="External"|TargetMode="External"[^>]*Target="(https?:[^"]+)"/g)) links.add((m[1] ?? m[2]).replace(/&amp;/g, '&'));
  }
  const media = z.names.filter((n) => /\/media\/.+\.(png|jpe?g|gif|webp|emf|wmf|svg)$/i.test(n)).sort((a, b) => num(a) - num(b));
  const mediaDir = path.join(out, path.basename(file).replace(/\.[^.]+$/, '') + '-media');
  if (media.length) {
    fs.mkdirSync(mediaDir, { recursive: true });
    for (const n of media) fs.writeFileSync(path.join(mediaDir, path.basename(n)), z.read(n));
  }
  return { meta, sections, links: [...links], media: media.length ? { dir: mediaDir, files: media.map((n) => path.basename(n)) } : null };
}

function pdf(file, buf) {
  let text = '';
  try { text = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8', maxBuffer: 50e6 }); } catch {}
  const raw = buf.toString('latin1');
  const field = (k) => raw.match(new RegExp(`/${k}\\s*\\(([^)]{1,200})\\)`))?.[1] ?? null;
  return { meta: { title: field('Title'), creator: field('Author'), company: field('Company'), application: field('Creator') ?? field('Producer') }, sections: text ? [{ part: 'text', text: text.slice(0, 20000) }] : [], links: urls(raw).slice(0, 50), media: null, note: text ? null : 'install poppler-utils (pdftotext) for the page text' };
}

const results = [];
let i = 0;
for (const input of inputs) {
  i++;
  try {
    const file = /^https?:/.test(input) ? await download(input, i) : input;
    const buf = fs.readFileSync(file);
    const magic = buf.subarray(0, 4).toString('latin1');
    let r;
    if (magic.startsWith('PK')) r = office(file, buf);
    else if (magic.startsWith('%PDF')) r = pdf(file, buf);
    else if (/^(\x89PNG|\xFF\xD8\xFF|GIF8|RIFF)/.test(magic)) r = { meta: {}, sections: [], links: [], media: { dir: path.dirname(file), files: [path.basename(file)] }, note: 'image: look at it for logos, names and URLs' };
    else r = { meta: {}, sections: [{ part: 'text', text: buf.toString('utf8').slice(0, 20000) }], links: [], media: null };
    const text = [Object.values(r.meta).filter(Boolean).join('\n'), ...r.sections.map((s) => s.text), ...r.links].join('\n');
    results.push({
      input: /^https?:/.test(input) ? input.split('?')[0] : input, file, ...r,
      found: { emails: emails(text), whatsapp: whatsapp(text), domains: domains(text), orgCandidates: orgCandidates(text) },
    });
  } catch (e) {
    results.push({ input: input.split('?')[0], error: e.message });
  }
}
console.log(JSON.stringify(results, null, 2));
