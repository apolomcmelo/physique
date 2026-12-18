import { createFoodItem, derivePer100g } from '../../entities/FoodItem';

function createSample(amount: number | null) {
    return createFoodItem({
        name: 'Rótulo',
        brandOrSource: null,
        nutritionColumns: [{ id: 'serving', label: 'Porção', basisAmount: 30, basisUnit: 'g' }],
        nutrients: [{
            id: 'sodium',
            label: 'Sódio',
            values: [{
                columnId: 'serving',
                amount,
                unit: amount === null ? null : 'mg',
                dailyValuePercent: null,
                certainty: amount === null ? 'unknown' : 'confirmed',
                origin: 'manual',
            }],
        }],
        ingredients: null,
        rawOcrText: null,
        originalImagePath: null,
        availableForPlanning: true,
    });
}

describe('FoodItem', () => {
    it('allows a reviewed but incomplete table and preserves unknown separately from zero', () => {
        const unknown = createSample(null);
        const zero = createSample(0);

        expect(unknown.nutrients[0].values[0].certainty).toBe('unknown');
        expect(unknown.nutrients[0].values[0].amount).toBeNull();
        expect(zero.nutrients[0].values[0].amount).toBe(0);
        expect(zero.nutrients[0].values[0].certainty).toBe('confirmed');
    });

    it('derives a per-100-gram value only from a known mass basis', () => {
        const item = createSample(15);
        expect(derivePer100g(item.nutrients[0], item.nutritionColumns)).toEqual(expect.objectContaining({
            amount: 50,
            unit: 'mg',
            origin: 'derived',
        }));

        const volumeColumn = [{ id: 'serving', label: 'Porção', basisAmount: 30, basisUnit: 'ml' }];
        expect(derivePer100g(item.nutrients[0], volumeColumn)).toBeNull();
    });

    it('rejects values attached to a missing nutrition basis', () => {
        expect(() => createFoodItem({
            name: 'Rótulo',
            brandOrSource: null,
            nutritionColumns: [{ id: 'serving', label: 'Porção', basisAmount: null, basisUnit: null }],
            nutrients: [{
                id: 'sodium',
                label: 'Sódio',
                values: [{
                    columnId: 'unknown',
                    amount: 10,
                    unit: 'mg',
                    dailyValuePercent: null,
                    certainty: 'confirmed',
                    origin: 'manual',
                }],
            }],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
        })).toThrow('Nutrient value refers to an unknown basis');
    });

    it('accepts valid catalog and custom nutrientIds, as well as absent or null nutrientIds', () => {
        const customId = 'custom:11111111-1111-4111-8111-111111111111';
        const item = createFoodItem({
            name: 'Produto',
            brandOrSource: null,
            nutritionColumns: [{ id: '100g', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' }],
            nutrients: [
                { id: 'r1', nutrientId: 'proteins', label: 'Proteínas', values: [] },
                { id: 'r2', nutrientId: customId, label: 'Vitamina K2', values: [] },
                { id: 'r3', nutrientId: null, label: 'Sem vínculo', values: [] },
                { id: 'r4', label: 'Legado', values: [] },
            ],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
        });

        expect(item.nutrients.map((n) => n.nutrientId)).toEqual(['proteins', customId, null, null]);
    });

    it('rejects duplicate non-null nutrientIds in the same food item', () => {
        expect(() => createFoodItem({
            name: 'Duplicado',
            brandOrSource: null,
            nutritionColumns: [{ id: '100g', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' }],
            nutrients: [
                { id: 'r1', nutrientId: 'proteins', label: 'Proteínas', values: [] },
                { id: 'r2', nutrientId: 'proteins', label: 'Proteína', values: [] },
            ],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
        })).toThrow('Duplicate nutrient catalog ID');
    });

    it('rejects invalid nutrientId formats', () => {
        for (const badId of ['', '   ', 'unknown-catalog-id', 'custom:', 'custom:not-a-uuid']) {
            expect(() => createFoodItem({
                name: 'Inválido',
                brandOrSource: null,
                nutritionColumns: [{ id: '100g', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' }],
                nutrients: [
                    { id: 'r1', nutrientId: badId, label: 'Algo', values: [] },
                ],
                ingredients: null,
                rawOcrText: null,
                originalImagePath: null,
                availableForPlanning: true,
            })).toThrow('Invalid nutrient catalog ID');
        }
    });

    it('accepts database origin for Open Food Facts nutrient values', () => {
        const item = createFoodItem({
            name: 'Sucrilhos',
            brandOrSource: "Kellogg's",
            nutritionColumns: [{ id: '100g', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' }],
            nutrients: [{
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
            }],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
        });

        expect(item.nutrients[0].values[0].origin).toBe('database');
    });

    it('normalizes absent or empty barcode to null and preserves a provided barcode', () => {
        const withoutBarcode = createSample(10);
        expect(withoutBarcode.barcode).toBeNull();

        const withBarcode = createFoodItem({
            name: 'Sucrilhos',
            brandOrSource: "Kellogg's",
            barcode: ' 789 6004 009377 ',
            nutritionColumns: [{ id: '100g', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' }],
            nutrients: [],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
        });
        expect(withBarcode.barcode).toBe('7896004009377');
    });
});
