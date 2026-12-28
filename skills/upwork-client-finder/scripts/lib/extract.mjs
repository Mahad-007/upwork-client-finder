// Pattern extraction shared by the scripts: emails, WhatsApp numbers, phones, links, social profiles,
// company-name candidates and the client's name as freelancers wrote it in reviews.

// Domains that are never the client's own (file hosts, platforms, CDNs, examples).
export const NOT_CLIENT_DOMAINS = new Set([
  'upwork.com', 'wetransfer.com', 'we.tl', 'drive.google.com', 'docs.google.com', 'google.com', 'dropbox.com', 'box.com',
  'youtube.com', 'youtu.be', 'vimeo.com', 'loom.com', 'figma.com', 'canva.com', 'notion.so', 'notion.site', 'miro.com',
  'lnkd.in', 'linkedin.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'tiktok.com', 'bit.ly', 'tinyurl.com',
  'example.com', 'sentry.io', 'wixpress.com', 'squarespace.com', 'shopify.com', 'wordpress.com', 'w3.org', 'schema.org',
  'apple.com', 'microsoft.com', 'openxmlformats.org', 'purl.org', 'gstatic.com', 'googleapis.com', 'cloudflare.com',
]);

// Mail addresses that are platform or placeholder noise, not a person or company inbox.
const NOISE_EMAIL = /(@(example|domain|email|test|sentry|wixpress|sentry-next)\.|^(no-?reply|donotreply|user|name|your(name|email)?|email|test|abuse|postmaster)@|\.(png|jpe?g|gif|webp|svg)$)/i;

// Hosting platforms where each customer gets a subdomain: "acme.vercel.app" is the client's own site, not Vercel's.
export const SHARED_HOSTS = ['github.io', 'vercel.app', 'netlify.app', 'pages.dev', 'webflow.io', 'herokuapp.com', 'onrender.com', 'myshopify.com',
  'substack.com', 'wixsite.com', 'framer.website', 'framer.ai', 'carrd.co', 'bubbleapps.io', 'glide.page', 'lovable.app', 'replit.app', 'web.app', 'firebaseapp.com',
  'azurewebsites.net', 'squarespace.com', 'wordpress.com', 'blogspot.com', 'notion.site', 'super.site', 'softr.app', 'bolt.host', 'fly.dev', 'up.railway.app'];
export const baseDomain = (host) => {
  const h = String(host).toLowerCase().replace(/^www\./, '');
  const shared = SHARED_HOSTS.find((d) => h.endsWith('.' + d));
  if (shared) return h.split('.').slice(-(shared.split('.').length + 1)).join('.');
  const parts = h.split('.');
  // Keep three labels for country second-level domains (co.uk, com.eg, com.au, ...).
  if (parts.length > 2 && /^(co|com|org|net|ac|gov|edu)$/.test(parts[parts.length - 2]) && parts[parts.length - 1].length === 2) return parts.slice(-3).join('.');
  return parts.slice(-2).join('.');
};

export function emails(text) {
  const s = String(text ?? '')
    .replace(/\s*[\[(]\s*at\s*[\])]\s*/gi, '@').replace(/\s*[\[(]\s*dot\s*[\])]\s*/gi, '.')
    .replace(/&#64;|&commat;/g, '@').replace(/&#46;/g, '.');
  const out = new Set();
  for (const m of s.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,24}/g)) {
    const e = m[0].replace(/^[._-]+|[._-]+$/g, '').toLowerCase();
    if (!NOISE_EMAIL.test(e)) out.add(e);
  }
  for (const m of s.matchAll(/data-cfemail="([0-9a-f]+)"/gi)) out.add(cfDecode(m[1]));
  for (const m of s.matchAll(/\/cdn-cgi\/l\/email-protection#([0-9a-f]+)/gi)) out.add(cfDecode(m[1]));
  return [...out].filter(Boolean);
}

// Cloudflare "email protection" hides addresses as hex XOR-ed with the first byte.
export function cfDecode(hex) {
  const key = parseInt(hex.slice(0, 2), 16);
  let s = '';
  for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return /@/.test(s) ? s.toLowerCase() : null;
}

export function whatsapp(text) {
  const s = String(text ?? '');
  const out = new Set();
  for (const m of s.matchAll(/(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?phone=|whatsapp\.com\/send\/?\?phone=|web\.whatsapp\.com\/send\?phone=)\+?(\d{7,15})/gi)) out.add('+' + m[1]);
  // A number written next to the word WhatsApp, e.g. "WhatsApp: +20 100 123 4567".
  for (const m of s.matchAll(/whats\s?app[^\d+]{0,20}(\+?\d[\d\s().-]{7,20}\d)/gi)) {
    const d = m[1].replace(/[^\d+]/g, '');
    if (d.replace('+', '').length >= 8) out.add(d.startsWith('+') ? d : '+' + d);
  }
  return [...out];
}

export function phones(text) {
  const out = new Set();
  for (const m of String(text ?? '').matchAll(/tel:\+?([\d\s().-]{7,20})/gi)) {
    const d = m[1].replace(/[^\d]/g, '');
    if (d.length >= 8) out.add('+' + d);
  }
  return [...out];
}

export function urls(text) {
  const out = new Set();
  for (const m of String(text ?? '').matchAll(/https?:\/\/[^\s"'<>)\]}]+/gi)) out.add(m[0].replace(/[.,;:!?]+$/, ''));
  return [...out];
}

// Bare domains written in text ("visit acme.io"), excluding file names and platform hosts.
export function domains(text) {
  const out = new Set();
  for (const u of urls(text)) { try { out.add(baseDomain(new URL(u).hostname)); } catch {} }
  for (const m of String(text ?? '').matchAll(/\b([a-z0-9][a-z0-9-]{1,62}\.(?:[a-z0-9-]{2,}\.)?(?:com|io|ai|app|co|net|org|dev|health|care|tech|so|me|eg|uk|de|fr|ae|sa|in|us|ca|au)(?:\.[a-z]{2})?)\b/gi)) {
    const d = m[1].toLowerCase();
    if (!/\.(png|jpe?g|gif|pdf|docx?|pptx?|xlsx?|mp4|mov|zip)$/.test(d)) out.add(baseDomain(d));
  }
  return [...out].filter((d) => !NOT_CLIENT_DOMAINS.has(d));
}

export function socials(text) {
  const out = { linkedinPeople: new Set(), linkedinCompanies: new Set(), other: new Set() };
  for (const u of urls(text)) {
    const x = u.split(/[?#]/)[0].replace(/\/+$/, '');
    if (/linkedin\.com\/in\//i.test(x)) out.linkedinPeople.add(x.replace(/^http:/, 'https:'));
    else if (/linkedin\.com\/company\//i.test(x)) out.linkedinCompanies.add(x.replace(/^http:/, 'https:').replace(/\/(about|people|posts|jobs|life)$/, ''));
    else if (/(twitter\.com|x\.com|instagram\.com|facebook\.com|tiktok\.com|youtube\.com\/(@|c\/|channel\/))/i.test(x) && !/\/(share|intent|sharer|plugins)/i.test(x)) out.other.add(x);
  }
  return { linkedinPeople: [...out.linkedinPeople], linkedinCompanies: [...out.linkedinCompanies], other: [...out.other] };
}

// Phrases where clients name their own company: "We are Fennel, a ...", "at Acme we", "Acme is a ...".
const ORG_PATTERNS = [
  /\b[Ww]e(?:'re| are)\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,3})\s*(?:,|\(|-|–|—)/g,
  /\b(?:I am|I'm)\s+(?:the\s+)?(?:founder|co-?founder|ceo|cto|owner|director|head of [a-z]+|marketing (?:lead|manager))\s+(?:of|at)\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,3})/gi,
  /\b(?:I|[Ww]e)\s+run\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,3})/g,
  /\bhere at\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,3})/g,
  /\b(?:at|for|join)\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,2}),?\s+(?:we|our)\b/g,
  /\b([A-Z][\w&'-]*(?:\s+[A-Z][\w&'-]*){0,3}\s+(?:Ltd|Limited|LLC|L\.L\.C\.|Inc|GmbH|AG|Pty Ltd|Pvt Ltd|Private Limited|SARL|S\.A\.R\.L\.|S\.A\.|SAS|BV|B\.V\.|FZ-?LLC|FZE|FZCO|LLP|PLC|S\.?r\.?l\.?|Co\.,? Ltd))\b/g,
  /(?:^|[.!?,:]\s+)([A-Z][\w&.'-]+(?:\s+[A-Z][\w&.'-]+){0,2})\s+is\s+an?\s+(?:[\w-]+\s+){0,4}(?:company|startup|agency|platform|app|tool|brand|studio|firm|business|marketplace|saas|service)\b/g,
];
const ORG_STOP = new Set(['We', 'I', 'The', 'This', 'Our', 'A', 'An', 'Looking', 'Hello', 'Hi', 'Please', 'It', 'You', 'They', 'Upwork', 'AI', 'Note', 'If']);

export function orgCandidates(text) {
  const out = new Map();
  for (const re of ORG_PATTERNS) {
    for (const m of String(text ?? '').matchAll(re)) {
      const name = m[1].trim().replace(/[.,]+$/, '');
      if (!name || ORG_STOP.has(name.split(/\s+/)[0]) || name.length < 2) continue;
      out.set(name, (out.get(name) ?? 0) + 1);
    }
  }
  return [...out.entries()].sort((a, b) => b[1] - a[1]).map(([name, hits]) => ({ name, hits }));
}

// "It was a pleasure working with Ahmed", "Dr.Ahmed is very professional", "Thanks Sarah!" in client reviews.
export function clientNames(reviews) {
  const counts = new Map();
  const add = (n, title) => {
    const key = n.trim();
    if (!/^[A-Z][a-z]{1,20}$/.test(key) || ORG_STOP.has(key) || /^(Client|Great|Thanks|Thank|Very|Highly|Excellent|Good|Amazing|Communication|Project|Job|Work|Working)$/.test(key)) return;
    const c = counts.get(key) ?? { name: key, hits: 0, title: null };
    c.hits++; if (title) c.title = title;
    counts.set(key, c);
  };
  for (const r of reviews ?? []) {
    const t = String(typeof r === 'string' ? r : r?.comment ?? '');
    for (const m of t.matchAll(/\b(Dr|Mr|Mrs|Ms|Prof|Eng)\.?\s?([A-Z][a-z]+)/g)) add(m[2], m[1]);
    for (const m of t.matchAll(/\b(?:with|thanks?|thank you|to|for|by)\s+([A-Z][a-z]+)\b/g)) add(m[1]);
    for (const m of t.matchAll(/(?:^|[.!]\s+)([A-Z][a-z]+)\s+(?:is|was|has been)\s+(?:a|an|very|super|really|great|amazing|so)\b/g)) add(m[1]);
  }
  return [...counts.values()].sort((a, b) => b.hits - a.hits);
}

// schema.org JSON-LD blocks: the organisation's own email, phones, social profiles (sameAs) and address.
export function jsonLd(html) {
  const out = { names: new Set(), emails: new Set(), phones: new Set(), sameAs: new Set(), places: new Set() };
  const walk = (v) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== 'object') return;
    const type = [].concat(v['@type'] ?? []).join(' ');
    if (/Organization|Corporation|LocalBusiness|Person|Store|Agency|Service|ProfessionalService/i.test(type) && typeof v.name === 'string') out.names.add(v.name.trim());
    if (typeof v.email === 'string') out.emails.add(v.email.replace(/^mailto:/i, '').trim().toLowerCase());
    if (typeof v.telephone === 'string') out.phones.add(v.telephone.trim());
    for (const s of [].concat(v.sameAs ?? [])) if (typeof s === 'string') out.sameAs.add(s.trim());
    const a = v.address;
    if (a && typeof a === 'object') out.places.add([a.addressLocality, a.addressRegion, a.addressCountry?.name ?? a.addressCountry].filter((x) => typeof x === 'string' && x).join(', '));
    else if (typeof a === 'string') out.places.add(a);
    for (const k of Object.keys(v)) if (k !== 'address' && typeof v[k] === 'object') walk(v[k]);
  };
  for (const m of String(html ?? '').matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { walk(JSON.parse(m[1].trim())); } catch {}
  }
  const list = (s) => [...s].filter(Boolean);
  return { names: list(out.names), emails: list(out.emails).filter((e) => /@/.test(e)), phones: list(out.phones), sameAs: list(out.sameAs), places: list(out.places) };
}

// security.txt (RFC 9116) and humans.txt: "Contact: mailto:..." lines and plain addresses.
export function wellKnownContacts(text) {
  const out = new Set();
  for (const m of String(text ?? '').matchAll(/^\s*Contact:\s*(?:mailto:)?([^\s]+@[^\s]+)\s*$/gim)) out.add(m[1].toLowerCase());
  for (const e of emails(text)) out.add(e);
  return [...out];
}

// Role inboxes reach a team, not the person who posted the job.
export const isRoleEmail = (e) => /^(info|hello|hi|contact|support|help|sales|admin|office|team|mail|enquiries|inquiries|marketing|hr|careers|jobs|press|media|billing|accounts|service|customercare|care|general|business|partners?|security|privacy|legal|webmaster)@/i.test(String(e));

// Analytics and verification IDs: two sites carrying the same ID are run by the same people.
export function trackingIds(html) {
  const s = String(html ?? '');
  const out = new Set();
  for (const m of s.matchAll(/\b(G-[A-Z0-9]{6,12}|UA-\d{4,10}-\d{1,4}|GTM-[A-Z0-9]{4,9}|AW-\d{6,12}|ca-pub-\d{10,20}|pub-\d{10,20})\b/g)) out.add(m[1].replace(/^ca-/, ''));
  for (const m of s.matchAll(/name=["'](google-site-verification|facebook-domain-verification|msvalidate\.01)["']\s+content=["']([^"']+)["']/gi)) out.add(`${m[1]}:${m[2]}`);
  for (const m of s.matchAll(/fbq\(['"]init['"],\s*['"](\d{10,20})['"]/g)) out.add(`fb-pixel:${m[1]}`);
  return [...out];
}

// Hosted job boards linked from a site: their postings often name the hiring manager or give an email.
export function jobBoards(html) {
  const out = new Set();
  for (const u of urls(html)) if (/(boards\.greenhouse\.io|jobs\.lever\.co|jobs\.ashbyhq\.com|apply\.workable\.com|[\w-]+\.workable\.com|[\w-]+\.bamboohr\.com\/careers|[\w-]+\.recruitee\.com|[\w-]+\.teamtailor\.com|wellfound\.com\/company|[\w-]+\.breezy\.hr|jobs\.smartrecruiters\.com|wuzzuf\.net\/jobs\/careers|bayt\.com\/en\/company)/i.test(u)) out.add(u.split(/[?#]/)[0]);
  return [...out];
}

// Sign-offs inside a job post or attachment: "Thanks, Mike", "- Sarah (CEO)", "Best regards,\nAhmed Hassan\nFounder".
export function signatures(text) {
  const out = new Map();
  const s = String(text ?? '');
  const ROLE = '(?:CEO|CTO|COO|CMO|Founder|Co-?founder|Owner|Director|Managing (?:Director|Partner)|Head of [A-Z][a-z]+|Marketing (?:Manager|Lead|Director)|Product (?:Manager|Lead)|President|Partner)';
  const add = (name, role) => { const n = name.trim(); if (!/^[A-Z][a-z]+(?: [A-Z][a-z]+){0,2}$/.test(n) || /^(Thanks|Thank|Best|Regards|Cheers|Hello|Hi|Looking|Team|Upwork)$/.test(n)) return; const c = out.get(n) ?? { name: n, role: null }; if (role) c.role = role; out.set(n, c); };
  for (const m of s.matchAll(/(?:^|\n)\s*(?:best regards|kind regards|warm regards|thank you|thanks|regards|best|cheers|sincerely)[,!.]?\s*\n?\s*[-–—]?\s*([A-Z][a-z]+(?: [A-Z][a-z]+){0,2})(?:[ \t]*[,(\-–—]?\s*(CEO|CTO|COO|CMO|Founder|Co-?founder|Owner|Director|Managing (?:Director|Partner)|Head of [A-Z][a-z]+|Marketing (?:Manager|Lead|Director)|President|Partner)\b)?/gi)) add(m[1], m[2]);
  for (const m of s.matchAll(new RegExp(`(?:^|\\n)\\s*[-–—]\\s*([A-Z][a-z]+(?: [A-Z][a-z]+){0,2})\\s*[,(]\\s*(${ROLE})`, 'g'))) add(m[1], m[2]);
  return [...out.values()];
}
