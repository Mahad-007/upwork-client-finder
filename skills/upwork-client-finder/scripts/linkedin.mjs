#!/usr/bin/env node
// Read-only LinkedIn lookups in a Chrome you are already signed in to, over the DevTools protocol (no packages).
//   node scripts/linkedin.mjs search-companies "<name>"
//   node scripts/linkedin.mjs company <slug-or-url>         about page (website, size, place) + its people
//   node scripts/linkedin.mjs search-people "<name company>"
//   node scripts/linkedin.mjs profile <profile-url>         headline, recent posts, contact info, emails in them
// Options: --cdp http://127.0.0.1:9222 (or UCF_CDP), --cap 20 page views a day (or UCF_LINKEDIN_CAP).
//
// It only opens pages and reads them: no likes, follows, invites or messages, ever. Each page view waits 6-14 s
// after the previous one and the daily cap is kept in ~/.cache/upwork-client-finder/linkedin.json, because
// LinkedIn restricts accounts that browse like a robot. On a login wall or security check it stops (exit 3).
// Start Chrome with --remote-debugging-port=9222 and sign in to LinkedIn by hand first.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { emails, whatsapp } from './lib/extract.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv.splice(i, 2)[1] : d; };
const CDP = opt('cdp', process.env.UCF_CDP ?? 'http://127.0.0.1:9222');
const CAP = Number(opt('cap', process.env.UCF_LINKEDIN_CAP ?? 20));
const [cmd, arg] = argv;
const STATE = path.join(process.env.UCF_STATE_DIR ?? path.join(os.homedir(), '.cache', 'upwork-client-finder'), 'linkedin.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function budget() {
  const day = new Date().toISOString().slice(0, 10);
  let s = {};
  try { s = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch {}
  if (s.day !== day) s = { day, views: 0, last: 0 };
  return s;
}
function spend(s) { s.views++; s.last = Date.now(); fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(s)); }

class Tab {
  static async open() {
    let r = await fetch(`${CDP}/json/new?about:blank`, { method: 'PUT' }).catch(() => null);
    if (!r?.ok) r = await fetch(`${CDP}/json/new?about:blank`).catch(() => null);
    if (!r?.ok) throw new Error(`cannot reach Chrome DevTools at ${CDP}: start Chrome with --remote-debugging-port`);
    const t = await r.json();
    const tab = new Tab(t);
    await tab.connect();
    return tab;
  }
  constructor(t) { this.t = t; this.n = 0; this.wait = new Map(); this.events = []; }
  connect() {
    return new Promise((ok, fail) => {
      this.ws = new WebSocket(this.t.webSocketDebuggerUrl);
      this.ws.onopen = ok; this.ws.onerror = (e) => fail(new Error('DevTools socket error'));
      this.ws.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (d.id && this.wait.has(d.id)) { this.wait.get(d.id)(d); this.wait.delete(d.id); } else if (d.method) this.events.push(d.method);
      };
    });
  }
  send(method, params = {}) {
    const id = ++this.n;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((ok, fail) => { this.wait.set(id, (d) => (d.error ? fail(new Error(d.error.message)) : ok(d.result))); setTimeout(() => fail(new Error(`${method} timed out`)), 45_000); });
  }
  async eval(expr) { const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result?.value; }
  async go(url) {
    const s = budget();
    if (s.views >= CAP) { console.error(`LinkedIn daily cap reached (${s.views}/${CAP}); try tomorrow or raise --cap`); process.exit(4); }
    const gap = 6000 + Math.random() * 8000 - (Date.now() - (s.last || 0));
    if (gap > 0) await sleep(gap);
    await this.send('Page.enable');
    await this.send('Page.navigate', { url });
    spend(s);
    await sleep(6000 + Math.random() * 2000);
    const at = await this.eval('location.href');
    if (/\/(checkpoint|authwall|login|uas\/login)/.test(at)) { console.error(`LinkedIn asked to sign in or verify (${at}): stopping. Sign in by hand, then retry.`); await this.close(); process.exit(3); }
    // Let lazy sections load.
    await this.eval('window.scrollTo(0, document.body.scrollHeight/2)'); await sleep(1500);
    await this.eval('window.scrollTo(0, document.body.scrollHeight)'); await sleep(1500);
    return at;
  }
  text(max = 12000) { return this.eval(`(document.querySelector('main')||document.body).innerText.replace(/\\n{2,}/g,'\\n').slice(0,${max})`); }
  links(re) { return this.eval(`[...new Set([...document.querySelectorAll('main a[href]')].map(a=>a.href.split('?')[0]))].filter(h=>${re}.test(h))`); }
  async close() { try { this.ws.close(); await fetch(`${CDP}/json/close/${this.t.id}`); } catch {} }
}

if (!['search-companies', 'company', 'search-people', 'profile'].includes(cmd) || !arg) {
  console.error('commands: search-companies <name> | company <slug-or-url> | search-people <query> | profile <url>');
  process.exit(2);
}
const slug = (s) => String(s).match(/linkedin\.com\/company\/([^/?#]+)/)?.[1] ?? String(s).replace(/^\/+|\/+$/g, '');
const tab = await Tab.open();
let result;
try {
  if (cmd === 'search-companies') {
    await tab.go(`https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(arg)}`);
    result = { query: arg, text: await tab.text(5000), companies: await tab.links('/linkedin\\.com\\/company\\//') };
  } else if (cmd === 'company') {
    const s = slug(arg);
    await tab.go(`https://www.linkedin.com/company/${s}/about/`);
    const about = await tab.text(5000);
    // The about page lists "Website" then the URL; links go through LinkedIn's redirector, so read the text first.
    const website = about.match(/\nWebsite\n(https?:\/\/\S+|[\w.-]+\.[a-z]{2,}\S*)/i)?.[1] ?? await tab.eval(`(()=>{for(const a of document.querySelectorAll('main a[href]')){let h=a.href;try{const u=new URL(h);if(/linkedin\\.com\\/redir/.test(h))h=u.searchParams.get('url')||h}catch{}if(/^https?:/.test(h)&&!/linkedin\\.com|licdn\\.com/.test(h))return h}return null})()`);
    await tab.go(`https://www.linkedin.com/company/${s}/people/`);
    result = { company: `https://www.linkedin.com/company/${s}/`, website, about, people: await tab.text(6000), profiles: await tab.links('/linkedin\\.com\\/in\\//') };
  } else if (cmd === 'search-people') {
    await tab.go(`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(arg)}`);
    result = { query: arg, text: await tab.text(6000), profiles: await tab.links('/linkedin\\.com\\/in\\//') };
  } else if (cmd === 'profile') {
    const url = arg.split('?')[0].replace(/\/+$/, '');
    await tab.go(url);
    const main = await tab.text(15000);
    let contact = null;
    const opened = await tab.eval(`(()=>{const a=document.querySelector('a[href*="overlay/contact-info"]')||[...document.querySelectorAll('main a, main button')].find(e=>/^\\s*Contact info\\s*$/.test(e.innerText||''));if(a){a.click();return true}return false})()`);
    if (opened) { await sleep(3500); contact = await tab.eval(`(document.querySelector('[role=dialog]')||document.querySelector('.artdeco-modal')||{}).innerText||null`); }
    const all = `${main}\n${contact ?? ''}`;
    result = { profile: url, text: main.slice(0, 6000), contactInfo: contact, emails: emails(all), whatsapp: whatsapp(all), links: await tab.links('/^https?:/') };
  } else {
    console.error('commands: search-companies <name> | company <slug-or-url> | search-people <query> | profile <url>');
    process.exitCode = 2;
  }
} finally { await tab.close(); }
if (result) { result.viewsToday = budget().views; result.cap = CAP; console.log(JSON.stringify(result, null, 2)); }
