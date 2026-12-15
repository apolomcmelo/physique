import { createFoodItem } from '../../entities/FoodItem';
import { applyTemplate, buildTemplate, FoodFormDraft } from '../../entities/NutritionTemplate';

describe('NutritionTemplate', () => {
    it('builds the EU/Portugal template in EU Reg. 1169/2011 Annex XV order with both energy rows and salt', () => {
        const template = buildTemplate('eu');

        expect(template.dailyValueLabel).toBe('% VR');
        expect(template.columns.map((c) => ({
            label: c.label,
            basisAmount: c.basisAmount,
            basisUnit: c.basisUnit,
        }))).toEqual([
            { label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' },
            { label: 'Por porção', basisAmount: null, basisUnit: null },
        ]);

        expect(template.rows.map((r) => [r.nutrientId, r.label, r.defaultUnit])).toEqual([
            ['energy-kj', 'Energia (kJ)', 'kJ'],
            ['energy-kcal', 'Energia (kcal)', 'kcal'],
            ['fat', 'Lípidos', 'g'],
            ['saturated-fat', 'Lípidos saturados', 'g'],
            ['carbohydrates', 'Hidratos de carbono', 'g'],
            ['sugars', 'Açúcares', 'g'],
            ['fiber', 'Fibra', 'g'],
            ['proteins', 'Proteínas', 'g'],
            ['salt', 'Sal', 'g'],
        ]);

        for (const nutrient of template.nutrients) {
            expect(nutrient.values).toHaveLength(2);
            for (const value of nutrient.values) {
                expect(value.amount).toBeNull();
                expect(value.certainty).toBe('unknown');
                expect(value.dailyValuePercent).toBeNull();
            }
        }
    });

    it('builds the Brazil template in ANVISA RDC 429/2020 + IN 75/2020 Anexo XI mandatory order with sodium', () => {
        const template = buildTemplate('br');

        expect(template.dailyValueLabel).toBe('% VD');
        expect(template.columns.map((c) => ({
            label: c.label,
            basisAmount: c.basisAmount,
            basisUnit: c.basisUnit,
        }))).toEqual([
            { label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' },
            { label: 'Por porção', basisAmount: null, basisUnit: null },
        ]);

        expect(template.rows.map((r) => [r.nutrientId, r.label, r.defaultUnit])).toEqual([
            ['energy-kcal', 'Valor energético', 'kcal'],
            ['carbohydrates', 'Carboidratos', 'g'],
            ['sugars', 'Açúcares totais', 'g'],
            ['added-sugars', 'Açúcares adicionados', 'g'],
            ['proteins', 'Proteínas', 'g'],
            ['fat', 'Gorduras totais', 'g'],
            ['saturated-fat', 'Gorduras saturadas', 'g'],
            ['trans-fat', 'Gorduras trans', 'g'],
            ['fiber', 'Fibras alimentares', 'g'],
            ['sodium', 'Sódio', 'mg'],
        ]);
    });

    it('builds the blank template with default columns and no rows', () => {
        const template = buildTemplate('blank');

        expect(template.columns).toHaveLength(2);
        expect(template.rows).toEqual([]);
        expect(template.nutrients).toEqual([]);
    });

    it('produces a valid FoodItem when saving a UE-, BR-, or blank-template food with only a name', () => {
        for (const kind of ['eu', 'br', 'blank'] as const) {
            const template = buildTemplate(kind);
            const item = createFoodItem({
                name: `Alimento ${kind}`,
                brandOrSource: null,
                nutritionColumns: template.columns,
                nutrients: template.nutrients,
                ingredients: null,
                rawOcrText: null,
                originalImagePath: null,
                availableForPlanning: true,
            });
            expect(item.name).toBe(`Alimento ${kind}`);
            expect(item.nutritionColumns).toHaveLength(2);
            expect(item.nutrients).toHaveLength(template.rows.length);
        }
    });

    it('applyTemplate keeps name, brand, ingredients and barcode while replacing columns and rows (discarding custom and OFF rows)', () => {
        const eu = buildTemplate('eu');
        const br = buildTemplate('br');
        const colId = eu.columns[0].id;

        const draft: FoodFormDraft = {
            name: 'Iogurte Natural',
            brandOrSource: 'Marca PT',
            ingredients: 'Leite, fermentos lácteos',
            barcode: '5601234567890',
            columns: [
                ...eu.columns,
                { id: 'extra-col', label: 'Embalagem', basisAmount: 125, basisUnit: 'g' },
            ],
            nutrients: [
                ...eu.nutrients,
                {
                    id: 'custom-row',
                    nutrientId: 'custom:11111111-1111-4111-8111-111111111111',
                    label: 'Vitamina K2',
                    values: [{
                        columnId: colId,
                        amount: 15,
                        unit: 'µg',
                        dailyValuePercent: null,
                        certainty: 'confirmed',
                        origin: 'manual',
                    }],
                },
                {
                    id: 'off-row',
                    nutrientId: null,
                    label: 'Beta-glucanos',
                    values: [{
                        columnId: colId,
                        amount: 3,
                        unit: 'g',
                        dailyValuePercent: null,
                        certainty: 'confirmed',
                        origin: 'label',
                    }],
                },
            ],
        };

        const switched = applyTemplate(draft, br);

        expect(switched.name).toBe('Iogurte Natural');
        expect(switched.brandOrSource).toBe('Marca PT');
        expect(switched.ingredients).toBe('Leite, fermentos lácteos');
        expect(switched.barcode).toBe('5601234567890');
        expect(switched.columns).toHaveLength(2);
        expect(switched.nutrients.map((n) => n.nutrientId)).toEqual(br.rows.map((r) => r.nutrientId));
        expect(switched.nutrients.some((n) => n.id === 'custom-row' || n.id === 'off-row')).toBe(false);
        expect(switched.nutrients.every((n) => n.values.every((v) => v.amount === null))).toBe(true);
    });
});
