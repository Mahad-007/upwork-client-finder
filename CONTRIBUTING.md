# Contributing

Ideas that help most: new places where clients reveal who they are, better extraction patterns, and fixes for pages
the scripts misread.

- Keep the scripts dependency-free (Node 22+ built-ins only).
- Every change to extraction comes with a test in `tests/` (`npm test`).
- Use made-up companies and people in tests, docs and issues. Never commit a real client's name, email or job link.
- Contacts must stay **published** ones: no address patterns, no SMTP mailbox probing, no breached or bought data, no
  logged-in scraping beyond the user's own read-only browsing. PRs that add those are closed.
