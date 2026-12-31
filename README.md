# Sumirra

Static website on student work and pay in Croatia. Build plan: `SUMIRRA_SPEC.md`, full design: `docs/PRD.md`.

```bash
npm install
npm run dev            # local site
npm run build          # static files in dist/, ready for any web host
npm run check          # astro check, ESLint, Prettier
npm test               # unit tests
npm run test:e2e       # Playwright smoke tests (first: npx playwright install chromium)
npm run db:build       # build data/sumirra.sqlite from data/prototype and src/data
npm run db:generate    # new migration after a change in src/db/schema.ts
```

`db:build` replaces the database only if every row matches the prototype. It exits with code 1
while a validation check fails. To accept a known problem in a source, add it to
`data/acknowledgements.json`:

```json
[{ "key": "sum_of_parts:ZG:2023:4.7_ukupno:4.7_place", "by": "name", "reason": "why" }]
```

## Original reports

The reports of the student centres are kept outside the repository, in `SC Izvješća/`, because they
contain staff names, phone numbers and e-mail addresses. `data/source-documents.json` lists every
file with its SHA-256, `data/source-pages.json` the page each value is printed on. When the folder is
present, `db:build` checks the files against their hashes. After adding or replacing a report, update
the list in `scripts/sources/locate.py` and run it (Python 3 with PyMuPDF):

```bash
python3 scripts/sources/locate.py
```

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`: checks, tests and the database build, then
`dist/` is uploaded to https://markobozac.com/studentski-rad/ over encrypted FTP. A failed step stops
the upload. The site only works in that folder; to move it, change `base` in `astro.config.mjs`.

The FTP account `sumirra@markobozac.com` must stay limited to the `studentski-rad` folder, because the
upload deletes files that are not in `dist/`. Its password is the repository secret `FTP_PASSWORD`.
