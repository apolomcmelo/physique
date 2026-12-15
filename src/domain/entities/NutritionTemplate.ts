import { generateId } from '../value-objects/UUID';
import { FoodNutrient, NutritionColumn } from './FoodItem';
import { getNutrientById, getNutrientDisplayName, NutrientLocale } from './NutrientCatalog';

export type TemplateKind = 'eu' | 'br' | 'blank';

export interface TemplateNutrientRow {
    nutrientId: string;
    label: string;
    defaultUnit: string;
}

export interface NutritionTemplate {
    kind: TemplateKind;
    dailyValueLabel: string;
    columns: NutritionColumn[];
    rows: TemplateNutrientRow[];
    nutrients: FoodNutrient[];
}

export interface FoodFormDraft {
    name: string;
    brandOrSource: string;
    ingredients: string;
    barcode?: string | null;
    columns: NutritionColumn[];
    nutrients: FoodNutrient[];
}

export const EU_TEMPLATE_NUTRIENT_IDS: readonly string[] = [
    'energy-kj',
    'energy-kcal',
    'fat',
    'saturated-fat',
    'carbohydrates',
    'sugars',
    'fiber',
    'proteins',
    'salt',
];

export const BR_TEMPLATE_NUTRIENT_IDS: readonly string[] = [
    'energy-kcal',
    'carbohydrates',
    'sugars',
    'added-sugars',
    'proteins',
    'fat',
    'saturated-fat',
    'trans-fat',
    'fiber',
    'sodium',
];

function buildDefaultColumns(): NutritionColumn[] {
    return [
        { id: generateId(), label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' },
        { id: generateId(), label: 'Por porção', basisAmount: null, basisUnit: null },
    ];
}

function resolveTemplateRows(ids: readonly string[], locale: NutrientLocale): TemplateNutrientRow[] {
    return ids.map((id) => {
        const entry = getNutrientById(id);
        if (!entry) {
            throw new Error(`Unknown template nutrient id: ${id}`);
        }
        return {
            nutrientId: entry.id,
            label: getNutrientDisplayName(entry, locale),
            defaultUnit: entry.defaultUnit,
        };
    });
}

export function buildTemplate(kind: TemplateKind): NutritionTemplate {
    const columns = buildDefaultColumns();
    const dailyValueLabel = kind === 'eu' ? '% VR' : '% VD';
    const rows = kind === 'eu'
        ? resolveTemplateRows(EU_TEMPLATE_NUTRIENT_IDS, 'eu')
        : kind === 'br'
            ? resolveTemplateRows(BR_TEMPLATE_NUTRIENT_IDS, 'br')
            : [];

    const nutrients: FoodNutrient[] = rows.map((row) => ({
        id: generateId(),
        nutrientId: row.nutrientId,
        label: row.label,
        values: columns.map((column) => ({
            columnId: column.id,
            amount: null,
            unit: row.defaultUnit,
            dailyValuePercent: null,
            certainty: 'unknown',
            origin: 'manual',
        })),
    }));

    return {
        kind,
        dailyValueLabel,
        columns,
        rows,
        nutrients,
    };
}

export function applyTemplate<T extends FoodFormDraft>(
    draft: T,
    template: NutritionTemplate,
): T {
    return {
        ...draft,
        columns: template.columns.map((column) => ({ ...column })),
        nutrients: template.nutrients.map((nutrient) => ({
            ...nutrient,
            values: nutrient.values.map((value) => ({ ...value })),
        })),
    };
}
