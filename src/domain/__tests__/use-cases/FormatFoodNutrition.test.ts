import { createFoodItem } from '../../entities/FoodItem';
import {
    formatFoodNutritionForPrompt,
    hasDatabaseOriginValues,
    OPEN_FOOD_FACTS_ATTRIBUTION,
} from '../../use-cases/food/FormatFoodNutrition';

describe('formatFoodNutritionForPrompt', () => {
    it('states amounts and basis without naming the data source or attribution', () => {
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
        expect(output).toContain('Proteínas: 6.1 g per 100 g');
        expect(output).toContain('Lípidos: 0.3 g per 100 g');
        expect(output).not.toContain('Open Food Facts');
        expect(output).not.toContain('Por 100 g');
        expect(output).not.toContain(OPEN_FOOD_FACTS_ATTRIBUTION);
        expect(OPEN_FOOD_FACTS_ATTRIBUTION).toBe('Dados: Open Food Facts (ODbL)');
    });

    it('reports daily value and uncertainty compactly and adds the per-100 g equivalent for other bases', () => {
        const item = createFoodItem({
            name: 'Cereal',
            brandOrSource: null,
            nutritionColumns: [{ id: 'portion', label: 'Porção', basisAmount: 30, basisUnit: 'g' }],
            nutrients: [{
                id: 'r1',
                label: 'Vitamina C',
                values: [{
                    columnId: 'portion', amount: 12, unit: 'mg', dailyValuePercent: 20,
                    certainty: 'uncertain', origin: 'label',
                }],
            }],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
        });

        expect(formatFoodNutritionForPrompt(item)).toContain(
            'Vitamina C: 12 mg (20% DV, uncertain) per 30 g; 40 mg (uncertain) per 100 g',
        );
    });

    it('falls back to the column label when the basis amount is unknown', () => {
        const item = createFoodItem({
            name: 'Barra',
            brandOrSource: null,
            nutritionColumns: [{ id: 'unit', label: 'Por unidade', basisAmount: null, basisUnit: null }],
            nutrients: [{
                id: 'r1',
                label: 'Proteínas',
                values: [{
                    columnId: 'unit', amount: 5, unit: 'g', dailyValuePercent: null,
                    certainty: 'confirmed', origin: 'manual',
                }],
            }],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
        });

        expect(formatFoodNutritionForPrompt(item)).toContain('Proteínas: 5 g per Por unidade');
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
