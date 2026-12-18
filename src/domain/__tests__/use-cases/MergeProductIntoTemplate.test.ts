import { buildTemplate } from '../../entities/NutritionTemplate';
import { ProductDraft } from '../../ports/ProductLookup';
import { mergeProductIntoTemplate } from '../../use-cases/food/MergeProductIntoTemplate';

function makeFullDraft(): ProductDraft {
    return {
        barcode: '7613034626844',
        name: 'Cereais Chocapic',
        brandOrSource: 'Nestlé',
        ingredients: 'Trigo integral, chocolate',
        columns: [
            { id: 'c100', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' },
            { id: 'cserv', label: 'Por porção', basisAmount: 30, basisUnit: 'g' },
        ],
        nutrients: [
            { nutrientId: 'iron', label: 'Ferro', unit: 'mg', per100g: 12, perServing: 4 },
            { nutrientId: 'calcium', label: 'Cálcio', unit: 'mg', per100g: 502, perServing: 151 },
            { nutrientId: 'energy-kcal', label: 'Energia (kcal)', unit: 'kcal', per100g: 388, perServing: 116 },
            { nutrientId: 'energy-kj', label: 'Energia (kJ)', unit: 'kJ', per100g: 1638, perServing: 491 },
            { nutrientId: 'proteins', label: 'Proteínas', unit: 'g', per100g: 8.8, perServing: 2.6 },
            { nutrientId: 'salt', label: 'Sal', unit: 'g', per100g: 0.2, perServing: 0.1 },
            { nutrientId: 'sodium', label: 'Sódio', unit: 'mg', per100g: 88, perServing: 26 },
            { nutrientId: null, offKey: 'vitamin-k2', label: 'Vitamin K2', unit: 'µg', per100g: 45, perServing: null },
        ],
    };
}

describe('mergeProductIntoTemplate', () => {
    it('fills EU template rows, drops sodium, appends extra catalog rows in catalog order, then unknown keys', () => {
        const template = buildTemplate('eu');
        const merged = mergeProductIntoTemplate(template, makeFullDraft());

        expect(merged.barcode).toBe('7613034626844');
        expect(merged.name).toBe('Cereais Chocapic');
        expect(merged.brandOrSource).toBe('Nestlé');
        expect(merged.ingredients).toBe('Trigo integral, chocolate');
        expect(merged.columns[1]).toMatchObject({ basisAmount: 30, basisUnit: 'g' });

        // Template rows in EU order, then calcium before iron (catalog order), then unknown vitamin-k2; sodium dropped
        expect(merged.nutrients.map((n) => n.nutrientId)).toEqual([
            'energy-kj',
            'energy-kcal',
            'fat',
            'saturated-fat',
            'carbohydrates',
            'sugars',
            'fiber',
            'proteins',
            'salt',
            'calcium',
            'iron',
            null,
        ]);

        // Filled row has confirmed + database origin
        const proteins = merged.nutrients.find((n) => n.nutrientId === 'proteins')!;
        expect(proteins.values).toEqual([
            { columnId: 'c100', amount: 8.8, unit: 'g', dailyValuePercent: null, certainty: 'confirmed', origin: 'database' },
            { columnId: 'cserv', amount: 2.6, unit: 'g', dailyValuePercent: null, certainty: 'confirmed', origin: 'database' },
        ]);

        // Unmatched template row stays unknown + manual
        const fat = merged.nutrients.find((n) => n.nutrientId === 'fat')!;
        expect(fat.label).toBe('Lípidos');
        expect(fat.values).toEqual([
            { columnId: 'c100', amount: null, unit: 'g', dailyValuePercent: null, certainty: 'unknown', origin: 'manual' },
            { columnId: 'cserv', amount: null, unit: 'g', dailyValuePercent: null, certainty: 'unknown', origin: 'manual' },
        ]);

        // Unknown-key row carries pendingCustomOffKey
        const unknownRow = merged.nutrients[merged.nutrients.length - 1];
        expect(unknownRow).toMatchObject({
            nutrientId: null,
            label: 'Vitamin K2',
            pendingCustomOffKey: 'vitamin-k2',
        });
        expect(unknownRow.values[0]).toMatchObject({ amount: 45, unit: 'µg', certainty: 'confirmed', origin: 'database' });
        expect(unknownRow.values[1]).toMatchObject({ amount: null, unit: 'µg', certainty: 'unknown', origin: 'manual' });
    });

    it('fills BR template rows, keeps sodium and drops salt, and uses BR display names', () => {
        const template = buildTemplate('br');
        const merged = mergeProductIntoTemplate(template, makeFullDraft());

        expect(merged.nutrients.map((n) => n.nutrientId)).toContain('sodium');
        expect(merged.nutrients.map((n) => n.nutrientId)).not.toContain('salt');
        // energy-kj is not in BR template so it's appended in catalog order before calcium & iron
        const extraIds = merged.nutrients.slice(template.rows.length).map((n) => n.nutrientId);
        expect(extraIds).toEqual(['energy-kj', 'calcium', 'iron', null]);

        const extraEnergyKj = merged.nutrients.find((n) => n.nutrientId === 'energy-kj')!;
        expect(extraEnergyKj.label).toBe('Valor energético (kJ)');
    });

    it('keeps the other of salt/sodium if the user already has that row in the form', () => {
        const template = buildTemplate('eu');
        const merged = mergeProductIntoTemplate(template, makeFullDraft(), {
            existingNutrientIds: new Set(['sodium']),
        });

        expect(merged.nutrients.map((n) => n.nutrientId)).toContain('salt');
        expect(merged.nutrients.map((n) => n.nutrientId)).toContain('sodium');
    });

    it('appends all OFF nutrients in catalog order when merging into a blank template', () => {
        const template = buildTemplate('blank');
        const merged = mergeProductIntoTemplate(template, makeFullDraft());

        expect(merged.nutrients.map((n) => n.nutrientId)).toEqual([
            'energy-kj',
            'energy-kcal',
            'proteins',
            'salt',
            'sodium',
            'calcium',
            'iron',
            null,
        ]);
    });
});
