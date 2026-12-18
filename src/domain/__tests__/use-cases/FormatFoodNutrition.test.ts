import { createFoodItem } from '../../entities/FoodItem';
import {
    formatFoodNutritionForPrompt,
    hasDatabaseOriginValues,
    OPEN_FOOD_FACTS_ATTRIBUTION,
} from '../../use-cases/food/FormatFoodNutrition';

describe('formatFoodNutritionForPrompt', () => {
    it('marks database-origin values as from Open Food Facts and includes ODbL attribution', () => {
        const item = createFoodItem({
            name: 'Sucrilhos',
            brandOrSource: "Kellogg's",
            nutritionColumns: [{ id: '100g', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' }],
            nutrients: [
                {
                    id: 'r1',
                    nutrientId: 'proteins',
                    label: 'Proteínas',
                    values: [{
                        columnId: '100g',
                        amount: 6.1,
                        unit: 'g',
                        dailyValuePercent: null,
                        certainty: 'confirmed',
                        origin: 'database',
                    }],
                },
                {
                    id: 'r2',
                    nutrientId: 'fat',
                    label: 'Lípidos',
                    values: [{
                        columnId: '100g',
                        amount: 0.3,
                        unit: 'g',
                        dailyValuePercent: null,
                        certainty: 'confirmed',
                        origin: 'manual',
                    }],
                },
            ],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
        });

        expect(hasDatabaseOriginValues(item)).toBe(true);
        const output = formatFoodNutritionForPrompt(item);
        expect(output).toContain('Proteínas: 6.1 g, from Open Food Facts per Por 100 g (100 g)');
        expect(output).toContain('Lípidos: 0.3 g per Por 100 g (100 g)');
        expect(output).toContain(OPEN_FOOD_FACTS_ATTRIBUTION);
        expect(OPEN_FOOD_FACTS_ATTRIBUTION).toBe('Dados: Open Food Facts (ODbL)');
    });

    it('omits Open Food Facts attribution when no values have database origin', () => {
        const item = createFoodItem({
            name: 'Aveia',
            brandOrSource: null,
            nutritionColumns: [{ id: '100g', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' }],
            nutrients: [{
                id: 'r1',
                nutrientId: 'proteins',
                label: 'Proteínas',
                values: [{
                    columnId: '100g',
                    amount: 14,
                    unit: 'g',
                    dailyValuePercent: null,
                    certainty: 'confirmed',
                    origin: 'manual',
                }],
            }],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
        });

        expect(hasDatabaseOriginValues(item)).toBe(false);
        const output = formatFoodNutritionForPrompt(item);
        expect(output).not.toContain('Open Food Facts');
        expect(output).not.toContain(OPEN_FOOD_FACTS_ATTRIBUTION);
    });
});
