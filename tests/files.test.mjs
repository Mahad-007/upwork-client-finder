import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { makeZip } from './helpers.mjs';
import { readZip } from '../skills/upwork-client-finder/scripts/lib/zip.mjs';
import { check } from '../skills/upwork-client-finder/scripts/report.mjs';

const run = promisify(execFile);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ucf-test-'));
const script = (n) => new URL(`../skills/upwork-client-finder/scripts/${n}`, import.meta.url).pathname;

test('zip reader reads stored entries', () => {
  const z = readZip(makeZip({ 'a.txt': 'hello', 'b/c.xml': '<x/>' }));
  assert.deepEqual(z.names, ['a.txt', 'b/c.xml']);
  assert.equal(z.text('a.txt'), 'hello');
});

test('attachments.mjs pulls metadata, slide text, links and images from a pptx', () => {
  const pptx = makeZip({
    'docProps/core.xml': '<cp:coreProperties><dc:title>Storyboard</dc:title><dc:creator>Karim S</dc:creator></cp:coreProperties>',
    'docProps/app.xml': '<Properties><Company>Fennel Health</Company></Properties>',
    'ppt/slides/slide1.xml': '<p:sld><a:p><a:r><a:t>NORTHWIND DIGITAL presents</a:t></a:r></a:p><a:p><a:r><a:t>Contact: karim.s@fennelme.com</a:t></a:r></a:p></p:sld>',
    'ppt/slides/slide2.xml': '<p:sld><a:p><a:r><a:t>Scene 2</a:t></a:r></a:p></p:sld>',
    'ppt/slides/_rels/slide1.xml.rels': '<Relationships><Relationship Id="r1" Target="https://fennelme.com/brand" TargetMode="External"/></Relationships>',
    'ppt/media/image1.png': Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  });
  const f = path.join(dir, 'deck.pptx');
  fs.writeFileSync(f, pptx);
  const [r] = JSON.parse(execFileSync('node', [script('attachments.mjs'), '--out', dir, f], { encoding: 'utf8' }));
  assert.equal(r.meta.creator, 'Karim S');
  assert.equal(r.meta.company, 'Fennel Health');
  assert.match(r.sections[0].text, /NORTHWIND DIGITAL presents/);
  assert.deepEqual(r.links, ['https://fennelme.com/brand']);
  assert.deepEqual(r.media.files, ['image1.png']);
  assert.ok(fs.existsSync(path.join(r.media.dir, 'image1.png')));
  assert.deepEqual(r.found.emails, ['karim.s@fennelme.com']);
  assert.ok(r.found.domains.includes('fennelme.com'));
});

test('clues.mjs merges the main job with the client\'s other jobs', () => {
  const main = { data: { marketplaceJobPosting: { id: '1', content: { title: 'AI video', description: 'Animate our storyboard https://we.tl/t-abc' }, clientCompanyPublic: { country: { name: 'Egypt' } } } },
    client_feedback: { reviews: [{ title: 'x', comment: 'Dr.Ahmed is very professional' }] }, client_open_jobs: { jobs: [{ id: '2', title: 'Art Director' }, { id: '3', title: 'Copywriter' }] } };
  const other = { data: { marketplaceJobPosting: { id: '2', content: { title: 'Art Director', description: 'We are Fennel, a healthcare marketing agency.' } } } };
  fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify(main));
  fs.writeFileSync(path.join(dir, 'other.json'), JSON.stringify(other));
  const c = JSON.parse(execFileSync('node', [script('clues.mjs'), path.join(dir, 'job.json'), path.join(dir, 'other.json')], { encoding: 'utf8' }));
  assert.equal(c.orgCandidates[0].name, 'Fennel');
  assert.equal(c.clientNames[0].name, 'Ahmed');
  assert.deepEqual(c.sharedFiles, ['https://we.tl/t-abc']);
  assert.deepEqual(c.otherJobs.map((j) => j.id), ['3']);
});

test('site-contacts.mjs crawls contact pages and reports sources', async () => {
  const pages = {
    '/': '<a href="/contact">Contact</a> <a href="/team">Team</a> <a href="https://www.linkedin.com/company/acme/">in</a>',
    '/contact': 'Mail <a href="mailto:hello@localhost.test">hello</a> or <a href="https://wa.me/201001234567">WhatsApp</a>',
    '/team': 'Founder: <a href="https://www.linkedin.com/in/jane-doe/">Jane</a> jane@gmail.com <a href="/files/profile.pdf">Company profile</a>',
    '/sitemap.xml': '<urlset><url><loc>http://127.0.0.1:PORT/careers</loc></url></urlset>',
    '/careers': 'Send your CV to <a href="mailto:jobs@localhost.test">jobs</a>',
    '/.well-known/security.txt': 'Contact: mailto:security@localhost.test',
  };
  let port;
  const srv = http.createServer((q, s) => { const b = pages[q.url]?.replace('PORT', port); s.writeHead(b ? 200 : 404, { 'content-type': 'text/html' }); s.end(b ?? 'no'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  port = srv.address().port;
  try {
    const { stdout } = await run('node', [script('site-contacts.mjs'), `http://127.0.0.1:${port}/`, '--max', '8']);
    const r = JSON.parse(stdout);
    const em = r.emails.map((e) => e.value);
    assert.ok(em.includes('hello@localhost.test') && em.includes('jane@gmail.com'));
    assert.ok(em.includes('jobs@localhost.test'), 'careers page found through the sitemap');
    assert.ok(em.includes('security@localhost.test'), 'security.txt');
    assert.match(r.pdfs[0].value, /profile\.pdf$/);
    assert.match(r.emails.find((e) => e.value === 'hello@localhost.test').source, /\/contact$/);
    assert.deepEqual(r.whatsapp.map((w) => w.value), ['+201001234567']);
    assert.deepEqual(r.linkedinPeople.map((x) => x.value), ['https://www.linkedin.com/in/jane-doe']);
    assert.deepEqual(r.linkedinCompanies.map((x) => x.value), ['https://www.linkedin.com/company/acme']);
  } finally { srv.close(); }
});

test('report.check enforces the rules', () => {
  const ok = { job: { url: 'u' }, client: {}, confidence: 'high', best: { type: 'email', value: 'a@b.co' },
    evidence: [{ clue: 'named in other job', source: 'https://upwork.com/jobs/~02' }, { clue: 'logo on deck', source: 'attachment' }],
    contacts: [{ type: 'email', value: 'a@b.co', source: 'https://b.co/contact', publishedBy: 'company' }, { type: 'linkedin', value: 'https://linkedin.com/in/x', source: 'https://linkedin.com/company/b', publishedBy: 'company' }] };
  assert.deepEqual(check(ok).errors, []);
  assert.match(check({ ...ok, best: { type: 'linkedin', value: 'x' } }).errors.join(), /email > WhatsApp/);
  assert.match(check({ ...ok, contacts: [{ type: 'email', value: 'a@b.co', publishedBy: 'company' }] }).errors.join(), /no source URL/);
  assert.match(check({ ...ok, evidence: [ok.evidence[0]] }).errors.join(), /two independent clues/);
  assert.match(check({ ...ok, contacts: [{ ...ok.contacts[0], guessed: true }] }).errors.join(), /guessed/);
  assert.match(check({ ...ok, contacts: [], best: null }).errors.join(), /confidence must be "none"/);
});
