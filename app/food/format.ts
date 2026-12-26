import { FoodItem, FoodNutrient, NutrientValue } from '../../src/domain/entities/FoodItem';
import { normalizeNutrientName } from '../../src/domain/entities/NutrientCatalog';

export function getNutrientValue(
    item: FoodItem,
    aliases: string[],
    nutrientId?: string,
): NutrientValue | null {
    const column = item.nutritionColumns[0];
    if (!column) return null;
    const byId = nutrientId
        ? item.nutrients.find((row) => row.nutrientId === nutrientId)
        : undefined;
    if (byId) {
        return byId.values.find((value) => value.columnId === column.id) ?? null;
    }
    const accepted = new Set(aliases.map(normalizeNutrientName));
    const nutrient = item.nutrients.find((row) => accepted.has(normalizeNutrientName(row.label)));
    return nutrient?.values.find((value) => value.columnId === column.id) ?? null;
}

export function formatNutrientValue(nutrient: FoodNutrient, value: NutrientValue): string {
    if (value.amount === null || value.certainty === 'unknown') return `${nutrient.label}: Desconhecido`;
    const amount = value.amount.toLocaleString('pt-BR');
    const unit = value.unit ? ` ${value.unit}` : '';
    const dailyValue = value.dailyValuePercent === null
        ? ''
        : ` (${value.dailyValuePercent.toLocaleString('pt-BR')}% VD)`;
    const uncertain = value.certainty === 'uncertain' ? ' [incerto]' : '';
    return `${nutrient.label}: ${amount}${unit}${dailyValue}${uncertain}`;
}

export function hasIncompleteNutrition(item: FoodItem): boolean {
    return item.nutritionColumns.some((column) => column.basisAmount === null)
        || item.nutrients.some((nutrient) => nutrient.values.some(
            (value) => value.certainty !== 'confirmed' || value.amount === null,
        ));
}

export function formatMacroLine(item: FoodItem): string {
    const format = (nutrientId: string, aliases: string[], label: string) => {
        const value = getNutrientValue(item, aliases, nutrientId);
        if (!value || value.amount === null || value.certainty === 'unknown') return `${label} —`;
        const unit = value.unit === 'kcal' ? ` ${value.unit}` : value.unit ?? '';
        return `${label} ${value.amount.toLocaleString('pt-BR')}${unit}`;
    };
    return [
        format('energy-kcal', ['Calorias', 'Valor energético', 'Energia (kcal)', 'Energia'], 'Energia'),
        format('proteins', ['Proteínas', 'Proteína'], 'P'),
        format('carbohydrates', ['Carboidratos', 'Carboidrato', 'Hidratos de carbono'], 'C'),
        format('fat', ['Gorduras totais', 'Gordura total', 'Lípidos'], 'G'),
    ].join(' • ');
}
