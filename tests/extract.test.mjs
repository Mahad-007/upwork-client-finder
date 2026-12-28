import test from 'node:test';
import assert from 'node:assert/strict';
import { emails, cfDecode, whatsapp, phones, domains, socials, orgCandidates, clientNames, baseDomain } from '../skills/upwork-client-finder/scripts/lib/extract.mjs';
import { parseJobRef, readJob } from '../skills/upwork-client-finder/scripts/lib/job.mjs';

test('parseJobRef reads every Upwork job link shape', () => {
  const want = '2100000000000000042';
  for (const u of [
    'https://www.upwork.com/jobs/~022100000000000000042',
    'https://www.upwork.com/freelance-jobs/apply/AI-Video-Generator_~022100000000000000042/',
    'https://www.upwork.com/nx/find-work/best-matches/details/~022100000000000000042?pageTitle=Job%20Details&_modalInfo=%5B%7B%22navType%22',
    'https://www.upwork.com/jobs/~022100000000000000042?utm_source=claude',
    '~022100000000000000042', want,
  ]) assert.equal(parseJobRef(u)?.id, want, u);
  assert.equal(parseJobRef('https://www.upwork.com/jobs/~022100000000000000042').url, 'https://www.upwork.com/jobs/~022100000000000000042');
  assert.equal(parseJobRef('https://example.com'), null);
});

test('emails: plain, mailto, obfuscated, Cloudflare-protected; noise dropped', () => {
  const hex = (key, s) => key.toString(16).padStart(2, '0') + [...s].map((c) => (c.charCodeAt(0) ^ key).toString(16).padStart(2, '0')).join('');
  const html = `Write to <a href="mailto:Hello@Acme.io">us</a>, karim [at] fennel [dot] com, logo@2x.png, noreply@acme.io
    <span class="__cf_email__" data-cfemail="${hex(0x42, 'team@acme.io')}">[email&#160;protected]</span>`;
  const got = emails(html);
  assert.ok(got.includes('hello@acme.io'));
  assert.ok(got.includes('karim@fennel.com'));
  assert.ok(got.includes('team@acme.io'));
  assert.ok(!got.some((e) => e.includes('png') || e.startsWith('noreply')));
  assert.equal(cfDecode(hex(0x13, 'a@b.co')), 'a@b.co');
});

test('whatsapp and phones', () => {
  assert.deepEqual(whatsapp('chat <a href="https://wa.me/201001234567">us</a>'), ['+201001234567']);
  assert.deepEqual(whatsapp('https://api.whatsapp.com/send?phone=971501234567&text=hi'), ['+971501234567']);
  assert.deepEqual(whatsapp('WhatsApp: +20 100 123 4567'), ['+201001234567']);
  assert.deepEqual(phones('<a href="tel:+1 (415) 555-0100">call</a>'), ['+14155550100']);
});

test('domains skip platforms and file names; baseDomain keeps country SLDs', () => {
  const d = domains('See https://drive.google.com/x and https://www.acme.io/pricing, deck.pptx, also fennelme.com and brand.co.uk');
  assert.ok(d.includes('acme.io') && d.includes('fennelme.com') && d.includes('brand.co.uk'));
  assert.ok(!d.includes('google.com') && !d.some((x) => x.endsWith('pptx')));
  assert.equal(baseDomain('www.shop.example.com.eg'), 'example.com.eg');
});

test('socials split people and companies', () => {
  const s = socials('https://www.linkedin.com/in/karim-s-123/ and https://eg.linkedin.com/company/fennel-health/about/ https://twitter.com/intent/tweet?x=1');
  assert.deepEqual(s.linkedinPeople, ['https://www.linkedin.com/in/karim-s-123']);
  assert.deepEqual(s.linkedinCompanies, ['https://eg.linkedin.com/company/fennel-health']);
  assert.deepEqual(s.other, []);
});

test('orgCandidates finds the company the client names', () => {
  const names = orgCandidates('We are Fennel, a healthcare marketing and communications agency working with pharma. I run Bright Leaf Studio and need help. Hi Sergey, Haleris is a B2B company for nurses.').map((x) => x.name);
  assert.ok(names.includes('Fennel'), names.join('|'));
  assert.ok(names.includes('Bright Leaf Studio'), names.join('|'));
  assert.ok(names.includes('Haleris'), names.join('|'));
});

test('clientNames reads the client from reviews', () => {
  const n = clientNames([{ comment: 'It was a pleasure working with Ahmed. Communication was clear.' }, { comment: 'Dr.Ahmed is very professional client' }, { comment: 'Great client, thanks!' }]);
  assert.equal(n[0].name, 'Ahmed');
  assert.equal(n[0].title, 'Dr');
  assert.equal(n[0].hits, 2);
});

test('readJob normalises the Upwork connector shape', () => {
  const j = readJob({
    data: { marketplaceJobPosting: { id: '1', url: 'u', content: { title: 'T', description: '<untrusted_participant_content>\nWe are Fennel, an agency.\n</untrusted_participant_content>' }, clientCompanyPublic: { country: { name: 'Egypt' }, timezone: 'Africa/Cairo', id: '9' } } },
    attachments: [{ fileName: 'Brief.docx', fileSize: 10, link: 'https://s3/x?sig' }],
    client_feedback: { reviews: [{ title: 'Job', comment: 'with Ahmed' }] },
    client_open_jobs: { jobs: [{ id: '2', title: 'Other', url: 'u2' }] },
    client_work_history: { open: [{ title: 'A' }], closed: [{ title: 'B' }] },
  });
  assert.equal(j.description, 'We are Fennel, an agency.');
  assert.equal(j.country, 'Egypt');
  assert.equal(j.attachments[0].name, 'Brief.docx');
  assert.deepEqual(j.history, ['A', 'B']);
  assert.equal(j.otherJobs[0].id, '2');
  assert.equal(readJob('plain pasted page').kind, 'text');
});
