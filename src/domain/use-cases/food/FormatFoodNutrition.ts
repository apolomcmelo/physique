import { derivePer100g, FoodItem, NutrientValue, NutritionColumn } from '../../entities/FoodItem';

export const OPEN_FOOD_FACTS_ATTRIBUTION = 'Dados: Open Food Facts (ODbL)';

export function hasDatabaseOriginValues(item: Pick<FoodItem, 'nutrients'>): boolean {
    return item.nutrients.some((nutrient) =>
        nutrient.values.some((value) => value.origin === 'database' && value.amount !== null),
    );
}

function formatBasis(column: NutritionColumn | undefined): string {
    if (!column) return 'unknown basis';
    return column.basisAmount !== null && column.basisUnit
        ? `${column.basisAmount} ${column.basisUnit}`
        : column.label;
}

function formatReading(
    value: Pick<NutrientValue, 'amount' | 'unit' | 'dailyValuePercent' | 'certainty'>,
    basis: string,
): string {
    const amount = value.amount === null ? 'unknown' : `${value.amount} ${value.unit ?? 'unit unknown'}`;
    const notes = [
        ...(value.dailyValuePercent === null ? [] : [`${value.dailyValuePercent}% DV`]),
        ...(value.certainty === 'uncertain' ? ['uncertain'] : []),
    ];
    return `${amount}${notes.length ? ` (${notes.join(', ')})` : ''} per ${basis}`;
}

export function formatFoodNutritionForPrompt(item: FoodItem): string {
    const columns = new Map(item.nutritionColumns.map((column) => [column.id, column]));
    const rows = item.nutrients.map((nutrient) => {
        const values = nutrient.values.map((value) =>
            formatReading(value, formatBasis(columns.get(value.columnId))));
        const derived = derivePer100g(nutrient, item.nutritionColumns);
        if (derived) values.push(formatReading(derived, '100 g'));
        return `  - ${nutrient.label}: ${values.join('; ') || 'unknown'}`;
    });
    return [
        `- ${item.name}${item.brandOrSource ? ` (${item.brandOrSource})` : ''}`,
        ...(item.ingredients ? [`  Ingredients: ${item.ingredients}`] : []),
        ...(rows.length ? rows : ['  Nutritional table: unknown']),
    ].join('\n');
}
