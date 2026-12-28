// Reading Upwork job references and saved job records.

// Accepts a job URL in any of Upwork's shapes, a "~02..." ciphertext or a bare numeric id.
//   https://www.upwork.com/jobs/~022100000000000000042
//   https://www.upwork.com/freelance-jobs/apply/Some-Title_~022100000000000000042/
//   https://www.upwork.com/nx/find-work/best-matches/details/~022100000000000000042?pageTitle=...
export function parseJobRef(input) {
  const s = decodeURIComponent(String(input ?? '').trim());
  const m = s.match(/~0([12])(\d{15,20})/);
  if (m) return { ciphertext: `~0${m[1]}${m[2]}`, id: m[2], url: `https://www.upwork.com/jobs/~0${m[1]}${m[2]}` };
  const n = s.match(/^(\d{15,20})$/);
  if (n) return { ciphertext: `~02${n[1]}`, id: n[1], url: `https://www.upwork.com/jobs/~02${n[1]}` };
  return null;
}

const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const strip = (s) => String(s ?? '').replace(/<\/?untrusted_participant_content>/g, '').trim();

// Normalises what an Upwork tool returned for a job (the Upwork MCP connector's find_jobs "get", a scraper's
// row, or pasted page text) into one shape.
export function readJob(raw) {
  let o;
  try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return { kind: 'text', title: null, description: strip(raw) }; }
  const p = get(o, 'data.marketplaceJobPosting') ?? o.job ?? o;
  const content = p.content ?? p;
  return {
    kind: 'job',
    id: p.id ?? null,
    url: p.url ?? o.url ?? null,
    title: strip(content.title ?? p.title),
    description: strip(content.description ?? p.description ?? p.text),
    screening: (o.screening_questions ?? []).map(strip),
    attachments: (o.attachments ?? []).map((a) => ({ name: a.fileName ?? a.name, size: a.fileSize ?? a.size, link: a.link ?? a.url })),
    country: get(p, 'clientCompanyPublic.country.name') ?? get(o, 'client.country') ?? null,
    city: get(p, 'clientCompanyPublic.city') ?? null,
    timezone: get(p, 'clientCompanyPublic.timezone') ?? null,
    clientCompanyId: get(p, 'clientCompanyPublic.id') ?? null,
    reviews: (get(o, 'client_feedback.reviews') ?? []).map((r) => ({ title: r.title, comment: strip(r.comment) })),
    otherJobs: (get(o, 'client_open_jobs.jobs') ?? []).map((j) => ({ id: j.id, title: j.title, url: j.url })),
    history: [...(get(o, 'client_work_history.open') ?? []), ...(get(o, 'client_work_history.closed') ?? [])].map((h) => h.title),
    record: o.client_record ?? null,
    category: get(p, 'classification.subCategory.preferredLabel') ?? null,
  };
}
