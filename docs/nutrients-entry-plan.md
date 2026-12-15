# Plan 1 — Food entry: nutrient catalog, label templates, barcode lookup, ingredients-only OCR

Replaces the unreliable label OCR as the main way to add products. Focus: Portugal (EU) first, Brazil supported, nothing country-mandatory.

Revision 2: applies the plan-reviewer findings (all blockers, should-fix and nice-to-have) and the user's follow-up decisions.

## Decisions (agreed)

| Topic                        | Decision                                                                                                                                                                                                                                                                                 |
|------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Starting rows                | Picker on the food form: **UE/Portugal** (default), **Brasil**, **Em branco**. Rows are only a starting point — always removable/addable.                                                                                                                                                |
| Nutrient names               | One catalog entry per nutrient; display name depends on the template (`fat` → "Lípidos" in UE, "Gorduras totais" in BR). Picker searches all names/aliases.                                                                                                                              |
| Custom nutrients             | Private to the user who creates them.                                                                                                                                                                                                                                                    |
| Open Food Facts values       | Filled as confirmed with new origin `database`, shown with an "Open Food Facts" badge.                                                                                                                                                                                                   |
| OFF nutrients not in catalog | Become the user's custom nutrients — created **on save**, not on lookup, so a cancelled lookup leaves the catalog untouched. Name derived from the OFF key (e.g. `vitamin-k2` → "Vitamin K2"); dedupe via `createCustomNutrient`.                                                        |
| Barcode                      | Stored on the food item; scanning an already-saved barcode opens that item for editing. **Camera is the primary button**; "Digitar código" is the fallback.                                                                                                                              |
| Existing foods               | Free-text labels auto-linked by name/alias; unmatched labels become the user's custom nutrients.                                                                                                                                                                                         |
| Energy                       | Two catalog ids, `energy-kj` and `energy-kcal`; UE template shows two rows. Alias "Valor energético"/"Energia" → `energy-kcal` unless the text or unit says kJ.                                                                                                                          |
| Salt / sodium                | Both in the catalog. UE template uses **salt**, BR uses **sodium**. OFF always returns both (derived from each other): keep only the one in the active template's rows, unless the user already has the other row.                                                                       |
| Template switch              | Allowed anytime; with typed values it asks first, then replaces all columns and rows, keeping name, brand, ingredients and barcode.                                                                                                                                                      |
| LLM paste option             | Dropped.                                                                                                                                                                                                                                                                                 |
| Catalog storage              | Built-in catalog lives in code (versioned, works in local mode, no seed migration); only custom nutrients live in a DB table.                                                                                                                                                            |
| Libraries                    | `@zxing/browser` (MIT) + `@zxing/library` (Apache-2.0) for EAN/UPC on web (expo-camera web is QR-only, verified in `../node_modules/expo-camera/build/web/useWebQRScanner.js`). `react-easy-crop` (MIT) for the ingredients crop. Open Food Facts API (data ODbL, attribution required). |

## Facts verified

- EU Reg. 1169/2011 Annex XV order: energy (kJ/kcal), fat, of which saturates, mono-unsaturates, polyunsaturates, carbohydrate, of which sugars, polyols, starch, fibre, protein, salt, vitamins & minerals. Mandatory: energy, fat, saturates, carbohydrate, sugars, protein, salt; per 100 g/100 ml mandatory, per portion optional.
- OFF `GET /api/v2/product/{code}.json?fields=...`: `status: 1` found / `status: 0` not found; `nutriments.<key>_100g`, `<key>_serving`, `<key>_unit`; `serving_quantity` + `serving_quantity_unit`; `ingredients_text_pt`. `energy_100g` is kJ (fixture: 1485 vs `energy-kcal_100g` 347). Values carry float noise (`0.300000011920929`). Brazilian coverage is partial.
- OFF allows browser calls: `access-control-allow-origin: *` (checked with an `Origin` header).
- Only `TesseractOcrAdapter.ts` imports `NutritionLabelParser` (outside tests).
- `createFoodItem` requires column amount and unit both set or both null, and amount > 0 (`FoodItem.ts:57-61`).

## Unverified — check at the start of the named increment

- BR mandatory rows/order (ANVISA RDC 429/2020 + IN 75/2020) — before A2.
- OFF `_100g` values for mg/µg nutrients are normalised to grams — before B2 (fetch a fixture with vitamins/minerals).
- `@zxing/browser` bundles and runs under Expo web/Metro — spike at start of B6.
- Camera (`getUserMedia`) in an iOS home-screen PWA — manual check on a real iPhone early in B6.
- `react-easy-crop` renders under React Native Web — spike at start of C3.
- tesseract.js v5 `setParameters({ tessedit_pageseg_mode })` (type exists in `index.d.ts`) — C2.
- Migrations 018/019 are not executed against Postgres in tests (same limitation as 016).

## Working rules

- TDD per increment: failing test → minimal code → refactor. One increment at a time.
- New fields on existing types are **optional** (`?: T | null`) and normalised to `null` on read, so existing fixtures and stored data keep working without editing passing tests. Checks use "absent or null", never `=== null` alone.
- **No commits by the agent**; list changed files at the end of each increment.
- Gate: `npm run test:domain`, `npm test -- --runInBand --silent`, `npx tsc --noEmit`, `npx expo export --platform web --output-dir /tmp/physique-dist`, `npm run test:e2e`. Never run `npm run build` (it runs migrations).

## Phase A — Nutrient catalog and templates

- **A1 Built-in catalog (domain).** `src/domain/entities/NutrientCatalog.ts`: entries `{ id, names: { eu, br }, aliases, defaultUnit, parentId? }`.
  Content:
  - Macros: energy-kj, energy-kcal, fat, saturated-fat, mono/polyunsaturated-fat, trans-fat, carbohydrates, sugars, added-sugars, polyols, starch, fiber, proteins, salt, sodium.
  - Vitamins/minerals limited to EU Reg. 1169/2011 Annex XIII Part A.
  - `added-sugars` and `trans-fat` are catalog-only (not in the UE template).

  `findNutrientByName` is case/accent-insensitive, with the energy rule from Decisions.
  Tests: "PROTEINA", "Lípidos", "Gorduras totais" resolve correctly; "Valor energético" → energy-kcal; "Energia (kJ)" → energy-kj; unknown → null.
- **A2 Templates (domain).** `buildTemplate('eu' | 'br' | 'blank')` → columns + rows with template names and default units.
  - Columns: "Por 100 g" `{100, 'g'}` and "Por porção" `{null, null}`. An empty text field maps to `null`, never 0.
  - Daily-value label: "% VR" (UE) / "% VD" (BR).
  - UE rows include both energy rows and salt; BR rows use sodium.

  Tests: exact EU order; BR order per the verified source; blank has no rows; **a UE- or BR-template food with only a name passes `createFoodItem`**.
- **A3 `FoodNutrient.nutrientId?`.** `string | null`, optional; the value is a catalog id or `custom:<uuid>`. `createFoodItem` rejects the same non-null `nutrientId` twice in one item.
  Tests: valid ids accepted; duplicate rejected; absent/null allowed; existing fixtures untouched.
- **A4 Custom nutrients — port, local adapter, wiring.**
  - Port: `INutrientCatalogRepository { getCustomNutrients(); createCustomNutrient(name, defaultUnit) }`.
  - `createCustomNutrient` trims and rejects empty names. If the normalised name matches a built-in alias or an existing custom entry, it returns that entry.
  - Add `nutrientCatalogRepo` to `../src/ui/hooks/useSupabase.ts` (local branch).

  Tests: `LocalNutrientCatalogRepository.test.ts`, including user isolation (as in `LocalStorageIsolation.test.ts`).
- **A5 Supabase custom nutrients.**
  - Migration `018_custom_nutrients.sql`: `custom_nutrients (id, user_id, name, normalized_name, default_unit, created_at)`, owner RLS, unique `(user_id, normalized_name)`.
  - Add `SupabaseNutrientCatalogRepository` and wire it in `useSupabase.ts`. A unique-violation on create means "fetch and return the existing entry".

  Tests: mocked-client tests in the existing Supabase adapter style, including the create race returning the existing entry.
- **A6 Link existing foods.** Pure `linkFoodNutrients(item, catalog, custom)` plus use case `ensureFoodNutrientsLinked(foodRepo, catalogRepo)`.
  - For nutrients with absent/null `nutrientId`: alias match, else find or create a custom entry.
  - If two rows in one item map to the same id, only the first gets it; the rest stay null.
  - Persists only changed items.
  - Runs **once per session** (module-level flag) when the nutrition list or food form opens, and for the single item when it opens. Failures are logged and never block rendering.

  Tests:
  - Legacy "Calorias" → energy-kcal.
  - "Vitamina K2" → custom.
  - "Calorias" + "Energia (kcal)" in one item → second row unlinked.
  - A second run makes no writes.
  - A repository error does not throw to the caller.
- **A7 Legacy columns.** `SupabaseFoodItemRepository.foodItemToRow` derives values by `nutrientId` first, label fallback:
  - calories = `energy-kcal`, or `energy-kj` ÷ 4.184 when only kJ exists.
  - protein = `proteins`, carbs = `carbohydrates`, fat = `fat`.

  Tests: EU-named item ("Lípidos", "Hidratos de carbono") fills `fat_grams`/`carbs_grams`; kJ-only item fills calories; an old item without `nutrientId` still works via labels.
- **A8 Template switching (domain + form).**
  - Pure `applyTemplate(draft, template)` keeps name, brand, ingredients and barcode, and replaces columns and rows.
  - Form: new foods start with UE. Switching with no typed values applies directly; with typed values it asks first.

  Tests: domain tests for `applyTemplate`, including that custom and OFF rows are discarded.
- **A9 Form: nutrient picker.** The row label becomes a searchable picker (template names + aliases + custom). "Criar «texto»" creates a custom nutrient. Unit defaults from the catalog.
  E2E: add a food via the UE template with only some values; create a custom nutrient and pick it on a second food.

## Phase B — Barcode lookup (Open Food Facts)

- **B1 Barcode validation (domain).** EAN-13 / EAN-8 / UPC-A checksum; strips spaces.
  Tests: valid codes, bad checksum, wrong length, non-digits.
- **B2 OFF adapter.** Port `IProductLookup.findByBarcode(code)` → `ProductDraft | null`. `OpenFoodFactsProductLookup` requests only the needed fields with `lc=pt`.
  - Columns: `_100g` → "Por 100 g"; `_serving` → "Por porção" `{serving_quantity, serving_quantity_unit}`, or `{null, null}` when missing.
  - Energy: `energy-kcal_*` → energy-kcal; `energy-kj_*`, else `energy_*` (kJ) → energy-kj.
  - Units: g → mg/µg per catalog default unit.
  - Rounding: g 1 decimal, mg 0, µg 1, kcal/kJ 0.
  - Known keys → catalog ids; unknown keys → `{ offKey, label }` rows flagged for custom creation on save.
  - Name `product_name_pt || product_name`; ingredients `ingredients_text_pt || ingredients_text`.
  - `status: 0` → null; HTTP/network failure → a distinct error.

  Tests with recorded fixtures: full product (Sucrilhos `7896004009377`); a product with vitamins/minerals (unit conversion); a product without nutriments; one without `serving_quantity`; not found; network error.
- **B3 Merge OFF draft into the template (domain).** Pure `mergeProductIntoTemplate(template, draft)`:
  - Template rows are filled by `nutrientId`; rows with no OFF value stay empty (unknown).
  - The salt/sodium rule from Decisions applies.
  - Extra catalog rows are appended in catalog order, then unknown-key rows.

  Tests: UE + full fixture; BR + full fixture (sodium kept, salt dropped); unknown key appended.
- **B4 Origin `database`.** Add to `NutrientOrigin`.
  - The prompt formatter marks values "from Open Food Facts".
  - The form shows a badge; the value switches to `manual` when the user edits it.
  - The ODbL credit "Dados: Open Food Facts (ODbL)" shows wherever such values appear (form, food detail, prompt text).

  Tests: formatter output; entity accepts the origin.
- **B5 Barcode on `FoodItem`.**
  - `barcode?: string | null`, normalised to null on read.
  - Migration `019_food_barcode.sql`: `food_items.barcode text` + partial unique index `(user_id, barcode) where barcode is not null`.
  - Local and Supabase adapters persist it; `getFoodItemByBarcode` added to the port.
  - On save, a unique-violation maps to a typed "already saved" error that carries the existing id.

  Tests: round-trip in both adapters; lookup returns only the current user's item; duplicate save → typed error.
- **B6 Form: scan / type barcode.**
  - Buttons: "Ler código de barras" (primary; camera + `@zxing/browser`, EAN/UPC only) and "Digitar código" (fallback, also offered when the camera fails or is denied).
  - Flow: validate → already saved? open for editing with a notice → OFF lookup → B3 merge into the active template → not found: notice + template form with barcode kept. On save, unknown-key rows create custom nutrients first.

  E2E with OFF mocked via Playwright route: typed barcode found, not found, already saved; an unknown OFF nutrient becomes a custom nutrient after saving. The camera path is tested manually (desktop Chrome + iPhone).

## Phase C — OCR for ingredients only

- **C1a Approval checkpoint.** List the exact `NutritionLabelParser` / `TesseractOcrAdapter` table-parsing tests to delete. **The user approves before anything is removed.**
- **C1b Remove table OCR.**
  - The OCR adapter returns `{ rawText, ingredients }` only. Delete the approved table-parsing code and tests in the same increment.
  - The scan flow no longer touches nutrients.

  Tests: ingredient extraction from "Ingredientes:" through the paragraph end, including allergen lines ("Contém glúten").
- **C2 Preprocessing.** A pure function on pixel data: greyscale, with optional contrast threshold; upscale only when the crop is narrower than ~1000 px. Tesseract `por` only, single-block page mode. Compare results on a fixture photo with and without the threshold before enabling it by default.
  Tests: the pure pixel function; canvas glue untested.
- **C3 Form: "Ler ingredientes (foto)".** Take/pick a photo → crop (`react-easy-crop`) → OCR → fills Ingredientes. Asks before overwriting typed text. The original image is kept as today.
  E2E: OCR mocked; crop confirm fills the field.

## Done

All increments green; `verify` gate passes; `plan.md` P5 entry and `README.md` food section updated to describe the new flow.
