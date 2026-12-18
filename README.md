<img width="1254" height="1254" alt="physique_logo" src="https://github.com/user-attachments/assets/fbc56772-23cb-4f0e-a764-7b02ef945b3a" />

# Physique

A personal health and fitness tracker for workouts, nutrition, body measurements, progress photos, and medical records.

The agreed product targets **desktop and mobile web/PWA**: Android Chrome, iPhone Safari, and current desktop Chrome/Edge/Safari, with optional home-screen installation. The interface and CSV are Brazilian Portuguese with metric units. Google accounts have separate private data; the intended audience is personal use followed by family and friends.

## Project status and documentation

The app has an Expo/React Native Web foundation, Google sign-in, Supabase/local adapters, workout and meal-plan screens, workout modals, measurement history, food OCR, photo/exam upload paths, and copyable LLM prompts. **These are partial implementations, not a claim that all agreed behavior works.** PWA installation, offline recovery and browser capabilities still need implementation/verification.

- [Requirements and product decisions](docs/requirements-and-functionalities.md) — authoritative agreed behavior, including explicit unresolved boundaries.
- [Implementation and bug-remediation plan](docs/plan.md) — source-based status, original-requirement coverage, dependencies and acceptance checks.
- [Workout execution and responsive UX plan](docs/workout-ux-and-responsiveness-plan.md) — focused execution/recovery work that retains existing UI improvements.

The September 2026 static review found final-set recording, prescribed-rest, CSV parsing, measurement consistency, photo-reminder and partial-write defects. See the plans for evidence and remaining work. Tests, deployed services and the browser matrix were not verified as part of that review.

## Development setup

1. Install dependencies with `npm ci` using `package-lock.json` and repository `.npmrc` (`legacy-peer-deps=true`).
2. Create `.env.local` using `.env.example` as the template:

   ```dotenv
   EXPO_PUBLIC_SUPABASE_URL=your-supabase-url
   EXPO_PUBLIC_SUPABASE_KEY=your-supabase-anon-key
   SUPABASE_DB_URL=your-supabase-db-url
   ```

   The `EXPO_PUBLIC_*` values configure the browser client. `SUPABASE_DB_URL` is a server-side PostgreSQL connection string for the migration runner; do not expose it as an `EXPO_PUBLIC_*` value.

3. Configure Google authentication in Supabase and permit your local/deployed application origins as OAuth redirect URLs. The current web sign-in redirects to `window.location.origin`.
4. Provision the intended Supabase database and `photos`/`exams` storage buckets. Review the numbered migrations and bucket policies before using real records. The repository does not establish the configuration of an existing deployment.
5. Run `npm run web` and use the URL Expo reports. Camera and other browser permissions require a secure context for deployed use.

`EXPO_PUBLIC_USE_LOCAL_DB=true` selects local repository adapters, but **does not bypass Supabase authentication or implement cloud synchronization**. It is not the planned offline-workout recovery feature.

The local CSV import stores meals, workouts and its retry identifier in one account-scoped browser-storage record; a failed storage write leaves the previous record readable, and repeating the same CSV does not append duplicates. Browser storage can still be evicted or cleared. This does not implement recurring active/pending plan versions, which belong to the later CSV/routine phase.

Workout execution now records the last set before Finish, accepts performed reps/load or timed-set seconds, uses prescribed rests with a 60-second fallback, and offers Resume, Save partial and confirmed Discard. Its countdown uses deadlines so delayed browser callbacks do not extend a timer or start extra sets. Session history uses recorded snapshots and can survive later workout-model deletion. Wake lock and final-second audio are best-effort browser capabilities; offline refresh/reopen recovery is separate P3 work. Schema migration `012_p1_actual_workout.sql` adds actual timed seconds and explicit partial status; only a disposable local PostgreSQL rehearsal has been run, not a deployed migration.

### Checks and deployment commands

| Command | Current behavior |
|---|---|
| `npm run web` | Start Expo for web development. |
| `npm run test:domain` | Run domain tests only using `jest.domain.config.js`. |
| `npm test -- --runInBand` | Run the full configured Jest suite. |
| `npx playwright install chromium` | Install Chromium for browser tests (once per machine). |
| `npm run test:e2e` | Run Playwright browser flows against Expo Web on port 8081. |
| `npx tsc --noEmit` | Check TypeScript without emitting application files. |
| `npx expo export --platform web` | Export web assets without invoking the migration runner. |
| `npm run migrate` | Apply numbered SQL migrations to the database in `SUPABASE_DB_URL`. |
| `npm run build` | **Run migrations, then export web assets.** |

The full Jest configuration uses `setupFilesAfterEnv`, and its native matcher setup has a regression test. On 25/09/2026, `npm ci` removed and reinstalled the repository's existing `node_modules` from the new lockfile; the domain suite passed (115 tests), the full Jest suite passed (169 tests), `npx tsc --noEmit` passed, and `npx expo export --platform web` exported 24 static routes. The latter checks require explicit `@types/react-test-renderer` and `query-string` dependencies. The lockfile records resolved packages, but does not pin the Node/npm runtime or prove deployed services and browsers. No lint script is declared.

The browser suite uses isolated local data and a stubbed authenticated user; it does not validate deployed Google OAuth or Supabase. Its findings and desktop screenshots are in [the E2E report](docs/e2e-report.md).

`scripts/migrate.js` reads `.env.local`, tracks applied files in `schema_migrations`, and runs each numbered file from `src/infrastructure/supabase/migrations/` in its own transaction. A failure rolls back that file, not earlier migrations. Use an identified test database for migration verification; an existing schema without the runner's history may need reconciliation before running the initial migration.

Vercel is configured to run `npm run build` and serve `dist/`. Configure environment variables there accordingly. `npm run build` is not a database-free build check. The P0 migrations and client changes use owner-scoped exercise policies, private `photos`/`exams` buckets, and signed URLs for photo display (including old public-URL rows). They have only been rehearsed against disposable local PostgreSQL, not a deployed Supabase instance. Applying the bucket migration will invalidate old public links; reconcile legacy ownership and validate existing files/bucket settings before deploying it. Exam download and attachment UX remain P6 work.

## Reviewed behaviour to complete

- Recurring weekly meal/workout routines, with one active and one pending version. The first CSV data row anchors the next start in the device timezone, captured on each routine version at import; no fixed Monday-only rule.
- Strict, all-or-nothing CSV validation and preview, using the same contract the generated LLM prompts request.
- Actual workout values, final-set recording, **60-second default rest**, timed HIT and recovery of an already-loaded workout while offline.
- Free-text meal-consumption history, separate from the scheduled meal plan; no automatic meal nutrition calculation.
- Full structured nutrition labels using built-in UE/Portugal, Brasil, and blank templates with a searchable nutrient catalog (plus private custom nutrients), EAN/UPC barcode lookup via Open Food Facts (ODbL attribution), and cropped photo OCR dedicated to ingredients ("Ler ingredientes (foto)"); all foods marked available for planning feed the prompt.
- Dated measurements as the source of current values; goals with dated baselines.
- Monthly photo galleries, four primary angles, same-angle comparisons and honest handling of unavailable sensors.
- Exam date required before upload, timestamp-prefixed filenames, and matching download/prompt attachment names.
- Manual LLM workflow: review/copy the prompt, attach exams with the exact referenced names yourself, then import returned CSV. Defaults include actual meals/workouts for 30 days, measurements for 90 days and all exams from the last 12 months by examination date.
- In-app reminders plus separately opted-in Web Push. Photo pushes default to 8:00 AM in the device timezone, once daily for one week while incomplete; the internal reminder lasts until the current month's four photos are complete. The start of that one-week window remains an explicit open decision.

## CSV import: current interface and target contract

The Plan tab currently reads a combined meal/workout CSV. The intended contract uses **semicolon-separated** (`;`) CSV with a header and one row per scheduled activity:

```text
dia;horário;atividade/refeição;o que fazer/o que comer;foco/motivo
```

| Column | Meaning                                                                                                                                                           |
|---|-------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `dia` | Portuguese weekday, e.g. `Segunda-feira`, `Terça-feira`; the first data row determines the weekly starting point in the agreed target behavior.                   |
| `horário` | Start time in `HH:MM`, e.g. `07:00`.                                                                                                                              |
| `atividade/refeição` | Workout type `Calistenia`, `HIT`, or `Musculação`; otherwise a meal label under the current classifier. Stricter ambiguity handling is part of the contract work. |
| `o que fazer/o que comer` | Meal description or workout exercise prescriptions.                                                                                                               |
| `foco/motivo` | Meal biological objective/context or workout name/focus.                                                                                                          |

**Current limitation:** a new `readRoutineCsv` reader validates the header and quoted fields with line errors, and `validateRoutineCsv` can construct an in-memory preview. The Plan screen applies structural validation but still passes content to the legacy parsers and saves without a complete confirmation preview; strict import and recurring version activation are **not yet delivered**. O1–O3 in the requirements must be resolved before completing that contract. Cloud/local multi-entity writes retain the P0 transactional/snapshot safeguards, but those do not make the legacy parsers strict.

### Prescription examples and known gaps

Workout exercises use `+` separators and sequential `orderIndex`. The existing documented pattern is:

```text
<sets>x <reps or duration> <name> (<weight>) (<rest intervals>)
```

These examples describe intended meanings and compatibility work. They are **not** a claim that every form currently parses correctly. The complete strict grammar and numeric boundaries must be consolidated before implementation; both prompt generators and importers must then use that same contract.

| Form | Intended meaning / current caveat |
|---|---|
| `4x 10-12 Flexão declinada` | Four sets, target reps currently use the lower bound. |
| `3x 10 Supino reto (7kg)` | Three sets of ten with 7 kg prescribed load. |
| `4x 45s Wall sit` | Four timed sets of 45 seconds. |
| `3x 1:20min Prancha` | Intended as 80-second sets; standalone colon duration is a known parser gap. |
| `(4.5kg)` / `(2 anilhas de 1.5kg)` | Numeric kg extraction; additional annotation can be retained as notes. |
| `(descanso: 15s / 30s transição)` | 15 seconds between sets and 30 before the next exercise. Weight in a separate preceding parenthesis is currently lost in this combination. |
| `(transição: 30s)` | Explicit transition-only rest. |
| `+ 15s rest` | Intended to apply transition rest to the preceding exercise; a nonterminal segment is currently assigned incorrectly. |
| `3 séries: 45s prancha + 35s wall sit + 26 shoulder taps` | Shared set count. |
| `3x 12 Bicep curl (4kg) / KB halo (7.5kg)` | Alternative retained in notes. |
| `1x 25min Treino HIT` | Agreed HIT representation: one exercise, one set, defined duration, normally 20–30 minutes; no fabricated reps/load. |

The former notes-only HIT example (`20 a 25 minutos de treino HIT ou Tabata`) is not the agreed strict representation. Unknown/malformed workout prescriptions must invalidate an import, not fall back to a notes exercise. Existing code still needs that change.

### Illustrative target CSV

```csv
dia;horário;atividade/refeição;o que fazer/o que comer;foco/motivo
Segunda-feira;07:00;Café da Manhã;2 fatias de pão integral + 3 ovos mexidos + 1 banana;Energia e proteína
Terça-feira;18:30;Musculação;3x 10 Supino reto (7kg) (descanso: 20s / 30s transição) + 3x 45s Prancha;Peitoral e Core
Quarta-feira;06:30;HIT;1x 25min Treino HIT;Cardio
```

This deliberately includes the combined weight/rest case that needs correction. Treat it as an acceptance example for the target contract, not a verified current import fixture. The [requirements](docs/requirements-and-functionalities.md#14-fronteiras-ainda-abertas--open) record unresolved activation and grammar boundaries.
