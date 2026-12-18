import { FoodNutrient, NutrientValue, NutritionColumn } from '../../entities/FoodItem';
import {
    BUILT_IN_NUTRIENTS,
    getNutrientById,
    getNutrientDisplayName,
    NutrientLocale,
} from '../../entities/NutrientCatalog';
import { NutritionTemplate } from '../../entities/NutritionTemplate';
import { ProductDraft, ProductLookupNutrient } from '../../ports/ProductLookup';
import { generateId } from '../../value-objects/UUID';

export interface MergedFoodNutrient extends FoodNutrient {
    pendingCustomOffKey?: string;
}

export interface MergedProductDraft {
    barcode: string;
    name: string;
    brandOrSource: string | null;
    ingredients: string | null;
    columns: [NutritionColumn, NutritionColumn];
    nutrients: MergedFoodNutrient[];
}

export interface MergeProductOptions {
    existingNutrientIds?: ReadonlySet<string>;
}

const CATALOG_ORDER = new Map<string, number>(
    BUILT_IN_NUTRIENTS.map((entry, index) => [entry.id, index]),
);

function buildColumnValue(
    columnId: string,
    amount: number | null,
    unit: string,
): NutrientValue {
    if (amount === null) {
        return {
            columnId,
            amount: null,
            unit,
            dailyValuePercent: null,
            certainty: 'unknown',
            origin: 'manual',
        };
    }
    return {
        columnId,
        amount,
        unit,
        dailyValuePercent: null,
        certainty: 'confirmed',
        origin: 'database',
    };
}

function buildRowValues(
    columns: [NutritionColumn, NutritionColumn],
    match: ProductLookupNutrient | undefined,
    fallbackUnit: string,
): NutrientValue[] {
    const unit = match?.unit ?? fallbackUnit;
    return [
        buildColumnValue(columns[0].id, match?.per100g ?? null, unit),
        buildColumnValue(columns[1].id, match?.perServing ?? null, unit),
    ];
}

export function mergeProductIntoTemplate(
    template: NutritionTemplate,
    draft: ProductDraft,
    options?: MergeProductOptions,
): MergedProductDraft {
    const columns: [NutritionColumn, NutritionColumn] = [
        { ...draft.columns[0] },
        { ...draft.columns[1] },
    ];
    const locale: NutrientLocale = template.kind === 'br' ? 'br' : 'eu';
    const templateIds = new Set(template.rows.map((row) => row.nutrientId));
    const existingIds = options?.existingNutrientIds ?? new Set<string>();

    const offByCatalogId = new Map<string, ProductLookupNutrient>();
    const unknownRows: ProductLookupNutrient[] = [];
    for (const nutrient of draft.nutrients) {
        if (nutrient.nutrientId) {
            if (!offByCatalogId.has(nutrient.nutrientId)) {
                offByCatalogId.set(nutrient.nutrientId, nutrient);
            }
        } else {
            unknownRows.push(nutrient);
        }
    }

    const hasBothSaltAndSodium = offByCatalogId.has('salt') && offByCatalogId.has('sodium');
    const shouldDropSodium = hasBothSaltAndSodium
        && templateIds.has('salt')
        && !templateIds.has('sodium')
        && !existingIds.has('sodium');
    const shouldDropSalt = hasBothSaltAndSodium
        && templateIds.has('sodium')
        && !templateIds.has('salt')
        && !existingIds.has('salt');

    const nutrients: MergedFoodNutrient[] = template.rows.map((row) => {
        const match = offByCatalogId.get(row.nutrientId);
        return {
            id: generateId(),
            nutrientId: row.nutrientId,
            label: row.label,
            values: buildRowValues(columns, match, row.defaultUnit),
        };
    });

    const extraCatalog = [...offByCatalogId.entries()]
        .filter(([id]) => {
            if (templateIds.has(id)) return false;
            if (id === 'sodium' && shouldDropSodium) return false;
            if (id === 'salt' && shouldDropSalt) return false;
            return true;
        })
        .sort(([a], [b]) => (CATALOG_ORDER.get(a) ?? Number.MAX_SAFE_INTEGER) - (CATALOG_ORDER.get(b) ?? Number.MAX_SAFE_INTEGER));

    for (const [id, match] of extraCatalog) {
        const entry = getNutrientById(id);
        nutrients.push({
            id: generateId(),
            nutrientId: id,
            label: entry ? getNutrientDisplayName(entry, locale) : match.label,
            values: buildRowValues(columns, match, entry?.defaultUnit ?? match.unit),
        });
    }

    for (const unknown of unknownRows) {
        nutrients.push({
            id: generateId(),
            nutrientId: null,
            label: unknown.label,
            pendingCustomOffKey: unknown.offKey,
            values: buildRowValues(columns, unknown, unknown.unit),
        });
    }

    return {
        barcode: draft.barcode,
        name: draft.name,
        brandOrSource: draft.brandOrSource,
        ingredients: draft.ingredients,
        columns,
        nutrients,
    };
}
