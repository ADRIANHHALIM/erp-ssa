# PT SSA EPC Portal — Phase 24 Verification Record

- **Verification date:** 2026-12-06
- **UAT target:** `http://127.0.0.1:3109`
- **Live UAT:** **NOT COMPLETED** — no application process was listening on port 3109; the required local PostgreSQL service was also unavailable at `localhost:5432` (`pg_isready`: no response). The `npm run uat` runner was attempted but its `tsx` IPC server was denied by the environment (`listen EPERM`).
- **Phase 24 UAT pass/fail:** **0 executed / 0 passed / 0 failed**. This is an environment block, not a passing acceptance run.
- **Previous recorded result:** 33/33 PASS on 2026-12-04. That historical run predates Phase 23 and does not verify the Tender-to-Cash additions.

## Verification results

| Check | Result | Detail |
| --- | --- | --- |
| `npx prisma validate` | PASS | Prisma schema is valid. |
| `npx prisma generate` | PASS | Prisma Client generated successfully. |
| `npx tsc --noEmit` | PASS | Passed after the successful root production build generated current `.next/types`. |
| Full requested ESLint scope | PASS | `npx eslint --max-warnings=0 components/ui portals features app lib prisma scripts` completed with no diagnostics after ignoring generated Prisma output. |
| Attendance app production build | PASS with warning | TypeScript and Vite build succeeded; Vite reported a 1.84 MB minified JS chunk. |
| Root `npm run build` | PASS with warning | Build succeeded when run with process permissions. Turbopack emitted an NFT file-tracing warning involving `next.config.ts` → `lib/storage.ts`; investigate before claiming warning-free builds. |
| `prisma db push --force-reset` + seed | BLOCKED | Schema engine could not connect to local Postgres; `pg_isready -h localhost -p 5432` returned no response. Docker CLI is not installed here. |
| Compose validation | BLOCKED | Docker Compose CLI is unavailable in this environment. |
| UAT runner invocation | BLOCKED | `tsx` could not create its IPC pipe in the restricted environment (`listen EPERM`); independently, the target app and database were not running. |

## Tender-to-Cash coverage planned for live acceptance

The live acceptance run must cover the internal six-team workflow (Engineering, Estimating, Procurement, Legal, Document Control, Accounting) and the isolated Vendor Portal: tender/inquiry creation, KYC approval, vendor bid submission and isolation, TBE, Excel bid leveling, LUMP_SUM and SPLIT_AWARD decisions, BAFO, BAN PDF, PO award, delivery-document upload and verification, controlled-document revision/supersession, vendor invoice, three-way match/payment, and project P&L with HR manpower cost.

Do not mark these acceptance scenarios complete until the local database and app are running and the UAT runner records their results in this report.
