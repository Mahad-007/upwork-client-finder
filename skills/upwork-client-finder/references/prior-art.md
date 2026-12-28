# Prior art and what we took from it

Research done on 2026-12-28 across GitHub, commercial tools, practitioner posts and official docs. Stars and dates as
seen that day. We borrowed ideas, not code; everything here is re-implemented without dependencies.

## Nothing does the whole job
No open-source project goes from an Upwork job to the client's identity to a contact they published. What exists:

| Project | What it does | What we took |
|---|---|---|
| [b2b-domain-lead-enricher-mcp](https://github.com/tuan10208-prog/b2b-domain-lead-enricher-mcp) (MIT) | Site crawl, Cloudflare email decoding, JSON-LD, security.txt, MX/SPF | Shared-host domains (`acme.vercel.app` is the client's own), role vs personal inboxes, job-board links |
| [SpiderFoot](https://github.com/smicallef/spiderfoot) (MIT, 25.9k★) | OSINT modules | Shared analytics IDs tie sites to one owner; legal-suffix company names; PGP keyserver; archive.org fallback |
| [theHarvester](https://github.com/laramies/theHarvester) (GPL, 18.8k★) | Passive email/host OSINT | Report "nothing found" separately from "couldn't read" |
| [extruct](https://github.com/scrapinghub/extruct) (BSD) | Structured-data extraction | JSON-LD Organization / ContactPoint / sameAs |
| [paulirish/github-email](https://github.com/paulirish/github-email), [s0md3v/Zen](https://github.com/s0md3v/Zen) | Emails from GitHub | Only the profile's public email; we deliberately skip commit metadata |
| [Majboor/upwork-mcp-cli](https://github.com/Majboor/upwork-mcp-cli) | Wraps the official Upwork MCP | Confirms the MCP is the clean way to read job data |
| [AbrarAdnan/Upwork-Scraper](https://github.com/AbrarAdnan/Upwork-Scraper), [Upwork Cover Letter Autofiller](https://github.com/welfoz/Upwork-Cover-Letter-Autofiller), a GigRadar-named extension | Client first name from reviews | Same idea as `clientNames()`; we vote across all reviews with a stoplist |
| [Apify "Upwork Clients Scraper"](https://apify.com/moxlade/upwork-buyer-intel) (commercial) | Names a company only at high confidence, shows the giveaway words and the ruled-out candidates | Keep `ruledOut`; expect a low base rate (~13% of postings resolved) |

**Avoided on purpose:** email-pattern generators and SMTP/catch-all verifiers (e.g. findworkemails-style MCPs, keelead's
SMTP step), breach lookups ([h8mail](https://github.com/khast3x/h8mail)), account-existence checks
([holehe](https://github.com/megadose/holehe)), employee-name generators ([CrossLinked](https://github.com/m8sec/CrossLinked)),
and Upwork tools that drive a logged-in Upwork browser ([vanooo/upwork-mcp](https://github.com/vanooo/upwork-mcp),
[roperi/UpworkScraper](https://github.com/roperi/UpworkScraper)): account risk, and they break our rules.

## Commercial tools and agency playbooks
- Browser extensions (Upwork Client Check, UpLens) sell "deanonymised" client dossiers; GigRadar, Vollna, UpHunt work
  inside Upwork (alerts, bidding).
- Agency write-ups ([Thirdwatch, Apr 2026](https://thirdwatch.dev/blog/find-upwork-clients-for-agency-prospecting),
  [Matchkraft, Jul 2026](https://www.matchkraft.com/blog/best-cold-email-strategy-2026)) describe scrape → filter by spend and
  hire rate → enrich with Apollo/Clearbit → cold email with a free sample; they claim the terms allow it without quoting
  them. Upwork's §7.2(d) says otherwise (see rules.md). Enrichment APIs break our published-only rule.
- [Upwork Scout, Dec 2026](https://upwork-scout.com/blog/how-to-research-upwork-client-before-applying) uses the same clues
  for proposal research and warns against off-platform contact.

## Contact sources, by yield for small companies and agencies
1. **Their own site** (55-77% of small-business sites show an email on the home or contact page in 2026 audits):
   JSON-LD, footer, contact/about/team/careers/press/imprint/privacy pages, `security.txt` (RFC 9116), `humans.txt`,
   sitemap discovery, PDFs. → `site-contacts.mjs`
2. **App stores:** Google Play requires a developer contact email on every listing; Apple requires a support URL with
   real contact details (no email in its API). → `app-stores.mjs`
3. **LinkedIn:** contact info and posts ("send your CV to …"); the best person-level source in Egypt, the Gulf and
   Pakistan. → `linkedin.mjs`
4. **Developer registries** for technical founders: GitHub public profile email, npm maintainers, PyPI author. →
   `registries.mjs`
5. **Social business pages** (Facebook/Instagram email and WhatsApp buttons dominate in Egypt and Pakistan), Google
   Business Profile, Linktree, Clutch/GoodFirms/Behance for agencies: browser or human.
6. **Search dorks:** `"@domain.com"`, `site:domain.com filetype:pdf`, `site:linkedin.com/in "Company" (founder OR CEO)`,
   `site:linkedin.com/posts "Company" "send your CV"`, `"Name" "Company" (podcast OR speaker)`.
7. **Registries and RDAP** confirm who runs a company (UK Companies House officers, OpenCorporates) and a domain's age;
   they rarely give an email (RDAP is redacted). → `registries.mjs rdap`

## Identification ideas from practitioners
- Signatures inside job text ("– Mike, CEO") and in attachments.
- Brand vs agency: for a big brand, the poster is usually an agency; keep both and the ones ruled out.
- Name voting across all reviews, with a stoplist and a threshold.
- Country check that allows for VPNs: a mismatch lowers confidence, it doesn't rule a candidate out.
- Freelancers who worked for the client (contract history) sometimes name the client in their public portfolio.

## Reply-rate notes (for whoever writes the outreach)
Vendors report cold-email averages of 3-5%, with trigger-based emails (naming a recent signal such as a job post)
claimed much higher; no source tested "saw your Upwork post" against not mentioning it. Treat all of these as vendor claims.
