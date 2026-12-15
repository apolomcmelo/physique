import {
    BUILT_IN_NUTRIENTS,
    findNutrientByName,
    getNutrientById,
    normalizeNutrientName,
} from '../../entities/NutrientCatalog';

describe('NutrientCatalog', () => {
    it('defines unique ids for all built-in macros and EU Annex XIII Part A vitamins and minerals', () => {
        const ids = BUILT_IN_NUTRIENTS.map((entry) => entry.id);
        expect(new Set(ids).size).toBe(ids.length);

        const requiredMacros = [
            'energy-kj',
            'energy-kcal',
            'fat',
            'saturated-fat',
            'monounsaturated-fat',
            'polyunsaturated-fat',
            'trans-fat',
            'carbohydrates',
            'sugars',
            'added-sugars',
            'polyols',
            'starch',
            'fiber',
            'proteins',
            'salt',
            'sodium',
        ];
        const annexXiiiVitaminsAndMinerals = [
            'vitamin-a',
            'vitamin-d',
            'vitamin-e',
            'vitamin-k',
            'vitamin-c',
            'thiamin',
            'riboflavin',
            'niacin',
            'vitamin-b6',
            'folic-acid',
            'vitamin-b12',
            'biotin',
            'pantothenic-acid',
            'potassium',
            'chloride',
            'calcium',
            'phosphorus',
            'magnesium',
            'iron',
            'zinc',
            'copper',
            'manganese',
            'fluoride',
            'selenium',
            'chromium',
            'molybdenum',
            'iodine',
        ];

        for (const id of [...requiredMacros, ...annexXiiiVitaminsAndMinerals]) {
            expect(getNutrientById(id)).not.toBeNull();
        }
        expect(BUILT_IN_NUTRIENTS).toHaveLength(requiredMacros.length + annexXiiiVitaminsAndMinerals.length);
    });

    it('resolves Portuguese EU and BR names and aliases case- and accent-insensitively', () => {
        expect(findNutrientByName('PROTEINA')?.id).toBe('proteins');
        expect(findNutrientByName('Lípidos')?.id).toBe('fat');
        expect(findNutrientByName('Gorduras totais')?.id).toBe('fat');
        expect(findNutrientByName('Hidratos de carbono')?.id).toBe('carbohydrates');
        expect(findNutrientByName('dos quais saturados')?.id).toBe('saturated-fat');
        expect(findNutrientByName('Fibra alimentar')?.id).toBe('fiber');
        expect(findNutrientByName('Vitamina B1')?.id).toBe('thiamin');
        expect(findNutrientByName('Ácido fólico')?.id).toBe('folic-acid');
        expect(findNutrientByName('Selênio')?.id).toBe('selenium');
        expect(findNutrientByName('Selénio')?.id).toBe('selenium');
    });

    it('resolves generic energy names to energy-kcal unless text or unit indicates kJ', () => {
        expect(findNutrientByName('Valor energético')?.id).toBe('energy-kcal');
        expect(findNutrientByName('Energia')?.id).toBe('energy-kcal');
        expect(findNutrientByName('Calorias')?.id).toBe('energy-kcal');
        expect(findNutrientByName('Energia (kJ)')?.id).toBe('energy-kj');
        expect(findNutrientByName('Valor energético (kJ)')?.id).toBe('energy-kj');
        expect(findNutrientByName('Valor energético', 'kJ')?.id).toBe('energy-kj');
        expect(findNutrientByName('Energia', 'kj')?.id).toBe('energy-kj');
        expect(findNutrientByName('Energia (kcal)')?.id).toBe('energy-kcal');
    });

    it('returns null for unknown nutrient names or empty input', () => {
        expect(findNutrientByName('Vitamina K2')).toBeNull();
        expect(findNutrientByName('Creatina')).toBeNull();
        expect(findNutrientByName('   ')).toBeNull();
    });

    it('normalizes names consistently', () => {
        expect(normalizeNutrientName('  Ácido   Fólico ')).toBe('acido folico');
    });
});
