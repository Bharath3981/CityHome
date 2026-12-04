# City Home (learning demo)

A furniture store demo modelled on how cityhome.com works. Design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Phases: [docs/phases/README.md](docs/phases/README.md).

## Rules
- Build one phase at a time and wait for the owner's go-ahead. The owner is learning: explain briefly, then ask
  a few interview questions.
- **Every phase gets its own document** `docs/phases/PHASE-<n>.md` (goal, what was built, how it works, why, how to
  run and check, what is not done, interview questions), and the table in `docs/phases/README.md` is updated.
- Never copy the real site's logo, photos, product text or other content. Use our own placeholder data.
- Payments are Stripe **test mode** only. No secrets in git.
- `apps/api` and `apps/web` are independent apps. Use `yarn`. TypeScript strict, ES modules.
- API layers with prefixed file names: `routes/route.x.ts`, `controllers/controller.x.ts`, `services/service.x.ts`,
  `repos/repo.x.ts`, `dtos/dto.x.ts`, `mappers/mapper.x.ts`, `middlewares/middleware.x.ts`.
- Ports: web 3200, API 5200, Postgres 5434, Redis 6380.
