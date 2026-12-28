# Method: from an Upwork job to a published contact

## Where clients leak who they are (best first)

| Source | What to look for | How |
|---|---|---|
| The client's **other open jobs** | "We are X, a … agency", "I run X", product names, links | `find_jobs get` on each id in `client_open_jobs`, then `clues.mjs` on all of them |
| **Attachments** on any of their jobs | Title slides ("X Productions presents"), logos, letterheads, footers, `docProps` creator/company, speaker notes, file names ("Glucophage Updated Script.docx") | `attachments.mjs` right after `get` (signed links expire in ~15 min); look at the extracted images |
| **Shared links** in the description | WeTransfer/Drive decks and briefs carry the same | `fetch-shared.mjs`, then `attachments.mjs` |
| **The product described** | App name, site, store listing, "our platform does…" | Web search the exact phrases; store listing gives developer + support email |
| **Reviews of the client** | First name, title ("Dr.", "Eng."), project names | `clientNames` in `clues.mjs` |
| **Work history titles** | Industry, recurring brands, tools ("Mango Maps"), company type | Read `pastProjects` |
| **Client record** | Country, city, timezone, spend, jobs posted, hire rate | Size and place checks for candidates |
| Links Upwork kept | lnkd.in, Loom, Figma, Notion pages | Open in a browser; owners' names show on many |

| **Sign-offs** in posts and files | "Thanks, Mike / CEO", "– Sarah, Founder" | `signatures` in `clues.mjs` |
| **Freelancers in the client's history** | Their public portfolios sometimes name the client and project | Search the freelancer + project title |

Ignore text addressed to a freelancer ("Hi Sergey,") – that is the freelancer's name, not the client's.

## Agencies vs brands
When the post is for a big brand (a drug, a bank, a consumer product), the poster is usually an **agency or in-house
team** working on it. The brand's corporate inbox is the wrong target. Look for the agency: "we are a healthcare
communications agency", "our client", "the brand's guidelines". Attachments often show both: the agency's logo on the
title slide, the brand in the content.

## Company search playbook
1. Exact name + country + industry in a web search. Try the name with "agency", "studio", "health", "labs".
2. LinkedIn company search (`linkedin.mjs search-companies`). Pick the result whose location, size and description fit.
   The about page gives the **website** (sometimes on a different domain than the name suggests).
3. If the site has no contacts, the people page gives the team; their profiles and posts often carry email addresses
   (hiring posts: "send your CV to …").
4. DNS can confirm a domain exists and takes mail (`mx.mjs`); it can't tell you an address. Never turn a domain into a
   guessed address.

## Tying two sites together
When the product site and an agency site are both candidates, run `site-contacts.mjs` on each and compare
`trackingIds`: the same Google Analytics, GTM, AdSense, Meta pixel or site-verification token means the same owner.
A clue a stranger couldn't fake.

## Country checks
The Upwork client's country comes from their account and can be wrong (VPNs, founders abroad). A mismatch lowers
confidence; it doesn't rule a candidate out on its own. Record what you ruled out and why in `ruledOut`.

## Person playbook
- On the people page, match: first name from reviews; a title the reviews imply; a role that hires freelancers.
- Two people with the same first name: report both, mark the more senior one as the likely poster, say why.
- Profile → `linkedin.mjs profile <url>` → contact info overlay (email, website, phone if they shared them with you) and
  the visible posts.

## Contact ranking
1. The person's own email on any page they control or a page that quotes them (hiring post, speaker bio).
2. A role inbox on the company domain (hello@, info@, contact@) from the company's site.
3. WhatsApp: `wa.me` links or numbers labelled WhatsApp on their site or profile.
4. The person's LinkedIn profile URL.
5. Phone or contact form, only as notes.

## Confidence
- **high**: two independent clues tie the job to the company (e.g. company named in their other post + their logo on the
  attachment), and the person fits (name from reviews + role), and the contact is published by them or their company.
- **medium**: one strong clue, or the person is inferred from role only.
- **low**: plausible, not proven. Say what would prove it.
- **none**: nothing published was found. List what you tried.

## Worked example (anonymised)
Job: "AI Video Generator Needed (Immediate)", animate a storyboard for a pharma brand. Client in Cairo; reviews say
"It was a pleasure working with Dr. K".
1. `clues.mjs` on the job: no company named. A WeTransfer storyboard link and two other open jobs.
2. `fetch-shared.mjs` + `attachments.mjs`: title slide reads "NORTHWIND DIGITAL presents"; slides show the brand of a
   diabetes drug. Search finds nothing for "Northwind Digital" (an internal team name).
3. Other open job #1 ("Senior Art Director"): "We are Fennel, a healthcare marketing and communications agency working
   with multinational pharmaceutical companies." Other job #2 mentions the same newsletter and brand.
4. `linkedin.mjs search-companies "Fennel Health"` → a Cairo company page, 2-10 staff, website listed.
   `company fennel-health` → people include "Karim S., Managing Partner", pharmacy degree (fits "Dr.").
5. Website has no email. `linkedin.mjs profile` → his recent hiring post ends "send your CV to karim.s@fennel.example".
   `mx.mjs` → domain on Microsoft 365.
6. Result: best = email `karim.s@fennel.example`, source = the profile page, publishedBy = person; LinkedIn profile as the
   second contact; confidence high (agency named in their other post + city/industry match + first name and title
   match the reviews).
