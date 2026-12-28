#!/usr/bin/env node
// Collects the contacts a company publishes on its own website.
//   node scripts/site-contacts.mjs <domain-or-url> [--max 15]
// Reads the home page; the contact, about, team, careers, press, imprint, legal and privacy pages it links to or
// lists in sitemap.xml (plus the usual /contact and /about paths); /.well-known/security.txt and /humans.txt; and
// schema.org JSON-LD on every page. Prints every email, WhatsApp number, phone and social profile found, each with
// the page it came from, the organisation's own name and address from JSON-LD (to match against the Upwork client's
// city), PDFs worth reading with attachments.mjs, and whether the domain receives mail (MX).
// It never builds or guesses an address: only what is written on the site counts.
import dns from 'node:dns/promises';
import { emails, whatsapp, phones, socials, baseDomain, jsonLd, wellKnownContacts, isRoleEmail, trackingIds, jobBoards } from './lib/extract.mjs';

const args = process.argv.slice(2);
const mi = args.indexOf('--max');
const MAX = mi >= 0 ? Number(args.splice(mi, 2)[1]) : 15;
const input = args[0];
if (!input) { console.error('usage: site-contacts.mjs <domain-or-url> [--max 15]'); process.exit(2); }
const start = /^https?:/.test(input) ? input : `https://${input}`;
const origin = new URL(start).origin;
const host = new URL(start).hostname;
const base = baseDomain(host);
const UA = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', accept: 'text/html,*/*' };
const INTERESTING = /(contact|about|team|people|leadership|founder|company|imprint|impressum|legal|privacy|datenschutz|terms|support|kontakt|nosotros|equipe|who-we-are|our-story|careers?|jobs|join-us|hiring|press|media|newsroom)/i;

async function get(url, wantHtml = true) {
  try {
    const res = await fetch(url, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(20_000) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || (wantHtml && !/html|text|xml/.test(type))) return { url: res.url || url, status: res.status, body: '' };
    return { url: res.url, status: res.status, body: (await res.text()).slice(0, 2_000_000) };
  } catch (e) { return { url, status: 0, body: '', error: e.message }; }
}

const found = { emails: new Map(), whatsapp: new Map(), phones: new Map(), linkedinPeople: new Map(), linkedinCompanies: new Map(), otherSocials: new Map() };
const org = { names: new Map(), places: new Map() };
const add = (map, key, src) => { if (key && !map.has(key)) map.set(key, src); };
const pdfs = new Map(), ids = new Map(), boards = new Map();
const pages = [];

// Well-known files first: cheap, and security.txt's Contact field is required when the file exists.
for (const path of ['/.well-known/security.txt', '/security.txt', '/humans.txt']) {
  const r = await get(origin + path, false);
  if (r.status === 200 && r.body && !/<html/i.test(r.body.slice(0, 500))) for (const e of wellKnownContacts(r.body)) add(found.emails, e, r.url);
}

// Pages to read: the start page, the usual paths, then interesting pages from the sitemap.
const queue = [start, `${origin}/contact`, `${origin}/contact-us`, `${origin}/about`, `${origin}/about-us`];
const sm = await get(`${origin}/sitemap.xml`, false);
const smUrls = [...(sm.body ?? '').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
// A sitemap index lists more sitemaps: read the first few.
for (const child of smUrls.filter((u) => /\.xml(\?|$)/i.test(u)).slice(0, 3)) {
  const c = await get(child, false);
  smUrls.push(...[...(c.body ?? '').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]));
}
for (const u of smUrls) {
  try { const v = new URL(u); if (baseDomain(v.hostname) === base && INTERESTING.test(v.pathname) && !/\.xml$/i.test(v.pathname)) queue.push(v.href); } catch {}
}

const seen = new Set();
while (queue.length && pages.length < MAX) {
  const u = queue.shift().replace(/#.*$/, '');
  if (seen.has(u)) continue;
  seen.add(u);
  const p = await get(u);
  pages.push({ url: p.url, status: p.status });
  if (!p.body) continue;
  const html = p.body;
  for (const e of emails(html)) add(found.emails, e, p.url);
  for (const w of whatsapp(html)) add(found.whatsapp, w, p.url);
  for (const t of phones(html)) add(found.phones, t, p.url);
  const s = socials(html);
  for (const x of s.linkedinPeople) add(found.linkedinPeople, x, p.url);
  for (const x of s.linkedinCompanies) add(found.linkedinCompanies, x, p.url);
  for (const x of s.other) add(found.otherSocials, x, p.url);
  for (const t of trackingIds(html)) add(ids, t, p.url);
  for (const b of jobBoards(html)) add(boards, b, p.url);
  const ld = jsonLd(html);
  for (const e of ld.emails) add(found.emails, e, `${p.url} (JSON-LD)`);
  for (const t of ld.phones) add(found.phones, t, `${p.url} (JSON-LD)`);
  for (const n of ld.names) add(org.names, n, p.url);
  for (const pl of ld.places) add(org.places, pl, p.url);
  const lds = socials(ld.sameAs.join(' '));
  for (const x of lds.linkedinCompanies) add(found.linkedinCompanies, x, `${p.url} (JSON-LD sameAs)`);
  for (const x of lds.linkedinPeople) add(found.linkedinPeople, x, `${p.url} (JSON-LD sameAs)`);
  for (const x of lds.other) add(found.otherSocials, x, `${p.url} (JSON-LD sameAs)`);
  for (const m of html.matchAll(/href="([^"#]+)"/gi)) {
    let v; try { v = new URL(m[1], p.url); } catch { continue; }
    if (baseDomain(v.hostname) !== base) continue;
    if (/\.pdf$/i.test(v.pathname)) { add(pdfs, v.href, p.url); continue; }
    if (INTERESTING.test(v.pathname) && !seen.has(v.href) && !/\.(jpe?g|png|zip|webp|svg)$/i.test(v.pathname)) queue.push(v.href);
  }
}

// Blocked or offline (bot wall, 403, timeouts): read the latest archived copies instead and cite them.
const readable = pages.filter((x) => x.status >= 200 && x.status < 300).length;
const blocked = pages.filter((x) => [401, 403, 429, 503].includes(x.status) || x.status === 0).length;
let archived = [];
if (!readable) {
  for (const path of ['/', '/contact', '/about']) {
    const avail = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(host + path)}`, { signal: AbortSignal.timeout(20_000) }).then((r) => r.json()).catch(() => null);
    const snap = avail?.archived_snapshots?.closest;
    if (!snap?.available) continue;
    const p = await get(snap.url);
    if (!p.body) continue;
    const src = `${snap.url} (archived ${snap.timestamp.slice(0, 4)}-${snap.timestamp.slice(4, 6)}-${snap.timestamp.slice(6, 8)})`;
    archived.push(src);
    for (const e of emails(p.body)) add(found.emails, e, src);
    for (const w of whatsapp(p.body)) add(found.whatsapp, w, src);
    const s2 = socials(p.body);
    for (const x of s2.linkedinCompanies) add(found.linkedinCompanies, x, src);
    for (const x of s2.linkedinPeople) add(found.linkedinPeople, x, src);
  }
}

let mx = [];
try { mx = (await dns.resolveMx(base)).sort((a, b) => a.priority - b.priority).map((r) => r.exchange); } catch {}
const list = (map) => [...map.entries()].map(([value, source]) => ({ value, source }));
const all = list(found.emails).map((e) => ({ ...e, role: isRoleEmail(e.value) }));
console.log(JSON.stringify({
  domain: base,
  receivesMail: mx.length > 0, mx,
  // "nothing found" vs "couldn't read": say which in the result.
  read: { pages: pages.length, ok: readable, blocked, archived },
  organisation: { names: list(org.names), places: list(org.places) },
  // Addresses on the company's own domain first: those are the ones to use.
  emails: [...all.filter((e) => baseDomain(e.value.split('@')[1]) === base), ...all.filter((e) => baseDomain(e.value.split('@')[1]) !== base).map((e) => ({ ...e, offDomain: true }))],
  whatsapp: list(found.whatsapp), phones: list(found.phones),
  linkedinPeople: list(found.linkedinPeople), linkedinCompanies: list(found.linkedinCompanies), otherSocials: list(found.otherSocials),
  // Brochures and company profiles often carry the address the site doesn't show: read them with attachments.mjs.
  pdfs: list(pdfs).slice(0, 10),
  // Hosted job boards: postings often name the hiring manager or give an apply address.
  jobBoards: list(boards),
  // Analytics/verification IDs: the same ID on another site (the product vs the agency) means the same owner.
  trackingIds: list(ids),
  pagesRead: pages,
}, null, 2));
