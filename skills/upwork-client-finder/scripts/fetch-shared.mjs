#!/usr/bin/env node
// Downloads files a client shared publicly in a job post, so attachments.mjs can read them.
//   node scripts/fetch-shared.mjs --out <dir> <share-url> [more ...]
// Supports WeTransfer (we.tl and wetransfer.com links), public Google Drive files and Dropbox links. Prints the
// local paths as JSON. Only for links the client posted for applicants; never for private or password-protected files.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const oi = args.indexOf('--out');
const out = oi >= 0 ? args.splice(oi, 2)[1] : fs.mkdtempSync('/tmp/ucf-shared-');
fs.mkdirSync(out, { recursive: true });
const UA = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36' };

async function save(url, name, headers = {}) {
  const res = await fetch(url, { redirect: 'follow', headers: { ...UA, ...headers }, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const cd = res.headers.get('content-disposition') ?? '';
  const fname = (decodeURIComponent(cd.match(/filename\*=utf-8''([^;]+)/i)?.[1] ?? cd.match(/filename="?([^";]+)/i)?.[1] ?? name)).replace(/[\/\\]/g, '_');
  const file = path.join(out, fname);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

async function wetransfer(u) {
  let url = u;
  if (/we\.tl\//.test(u)) {
    const r = await fetch(u, { redirect: 'manual', headers: UA });
    url = r.headers.get('location') ?? u;
  }
  const m = url.match(/downloads\/([0-9a-f]+)\/(?:([0-9a-f]+)\/)?([0-9a-f]+)/);
  if (!m) throw new Error('not a WeTransfer download link');
  const [, id, recipient, hash] = m;
  const body = JSON.stringify({ security_hash: hash, intent: 'entire_transfer', ...(recipient ? { recipient_id: recipient } : {}) });
  const hdr = { ...UA, 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest' };
  const info = await (await fetch(`https://wetransfer.com/api/v4/transfers/${id}/prepare-download`, { method: 'POST', headers: hdr, body })).json();
  if (info.state && info.state !== 'downloadable') throw new Error(`transfer is ${info.state}`);
  if (info.password_protected) throw new Error('transfer is password protected');
  const dl = await (await fetch(`https://wetransfer.com/api/v4/transfers/${id}/download`, { method: 'POST', headers: hdr, body })).json();
  if (!dl.direct_link) throw new Error('no download link (expired?)');
  const file = await save(dl.direct_link, info.recommended_filename ?? info.display_name ?? `${id}.bin`);
  return { file, title: info.display_name ?? null, files: (info.items ?? []).map((x) => x.name) };
}

async function drive(u) {
  const id = u.match(/\/d\/([\w-]{20,})/)?.[1] ?? u.match(/[?&]id=([\w-]{20,})/)?.[1];
  if (!id) throw new Error('no Drive file id');
  if (/docs\.google\.com\/(document|presentation|spreadsheets)/.test(u)) {
    const kind = u.match(/docs\.google\.com\/(document|presentation|spreadsheets)/)[1];
    const fmt = { document: 'docx', presentation: 'pptx', spreadsheets: 'xlsx' }[kind];
    return { file: await save(`https://docs.google.com/${kind}/d/${id}/export?format=${fmt}`, `${id}.${fmt}`) };
  }
  return { file: await save(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, `${id}.bin`) };
}

const dropbox = async (u) => ({ file: await save(u.replace(/([?&])dl=0/, '$1dl=1').replace(/^(?!.*[?&]dl=1)(.*)$/, (s) => s + (s.includes('?') ? '&dl=1' : '?dl=1')), 'dropbox.bin') });

const results = [];
for (const u of args) {
  try {
    if (/we\.tl|wetransfer\.com/.test(u)) results.push({ url: u, ...(await wetransfer(u)) });
    else if (/drive\.google\.com|docs\.google\.com/.test(u)) results.push({ url: u, ...(await drive(u)) });
    else if (/dropbox\.com/.test(u)) results.push({ url: u, ...(await dropbox(u)) });
    else results.push({ url: u, error: 'unsupported host: open it in a browser instead' });
  } catch (e) { results.push({ url: u, error: e.message }); }
}
console.log(JSON.stringify(results, null, 2));
