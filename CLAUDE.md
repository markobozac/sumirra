# Sumirra
Croatian website on student work and pay. UI in Croatian (hr-HR); code and tests in English.
- Money in integer cents, half-up rounding, format with Intl hr-HR EUR.
- Calculator logic lives only in src/lib/calc.ts and must stay pure; every change keeps calc.test.ts green.
- Every number shown on a page has a source line (SourceNote).
- No third-party scripts or cookies.
- Run `npm run check && npm test` before saying a task is done.
- Work milestone by milestone (SUMIRRA_SPEC.md). Stop after each one for review.
