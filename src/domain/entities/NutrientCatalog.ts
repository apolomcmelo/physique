export type NutrientLocale = 'eu' | 'br';

export interface NutrientCatalogEntry {
    id: string;
    names: {
        eu: string;
        br: string;
    };
    aliases: string[];
    defaultUnit: string;
    parentId?: string;
}

export interface CustomNutrient {
    id: string;
    name: string;
    normalizedName: string;
    defaultUnit: string | null;
    createdAt: Date;
}

export function normalizeNutrientName(name: string): string {
    return name
        .toLocaleLowerCase('pt-BR')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

export const BUILT_IN_NUTRIENTS: readonly NutrientCatalogEntry[] = [
    // Macros (EU Reg. 1169/2011 Annex XV + BR ANVISA RDC 429/2020)
    {
        id: 'energy-kj',
        names: { eu: 'Energia (kJ)', br: 'Valor energético (kJ)' },
        aliases: ['energia kj', 'valor energetico kj', 'quilojoules', 'kj', 'energy kj'],
        defaultUnit: 'kJ',
    },
    {
        id: 'energy-kcal',
        names: { eu: 'Energia (kcal)', br: 'Valor energético' },
        aliases: [
            'energia',
            'energia kcal',
            'valor energetico',
            'valor energetico kcal',
            'calorias',
            'caloria',
            'quilocalorias',
            'kcal',
            'energy',
            'energy kcal',
            'calories',
        ],
        defaultUnit: 'kcal',
    },
    {
        id: 'fat',
        names: { eu: 'Lípidos', br: 'Gorduras totais' },
        aliases: ['lipidos', 'lipido', 'gorduras totais', 'gordura total', 'gorduras', 'gordura', 'fat', 'total fat'],
        defaultUnit: 'g',
    },
    {
        id: 'saturated-fat',
        names: { eu: 'Lípidos saturados', br: 'Gorduras saturadas' },
        aliases: [
            'dos quais saturados',
            'saturados',
            'acidos gordos saturados',
            'gorduras saturadas',
            'gordura saturada',
            'gord saturadas',
            'saturated fat',
            'saturates',
        ],
        defaultUnit: 'g',
        parentId: 'fat',
    },
    {
        id: 'monounsaturated-fat',
        names: { eu: 'Lípidos monoinsaturados', br: 'Gorduras monoinsaturadas' },
        aliases: [
            'dos quais monoinsaturados',
            'monoinsaturados',
            'acidos gordos monoinsaturados',
            'gorduras monoinsaturadas',
            'gordura monoinsaturada',
            'gord monoinsaturadas',
            'monounsaturated fat',
            'mono-unsaturates',
        ],
        defaultUnit: 'g',
        parentId: 'fat',
    },
    {
        id: 'polyunsaturated-fat',
        names: { eu: 'Lípidos polinsaturados', br: 'Gorduras poli-insaturadas' },
        aliases: [
            'dos quais polinsaturados',
            'dos quais poli insaturados',
            'polinsaturados',
            'poli insaturados',
            'acidos gordos polinsaturados',
            'gorduras poli insaturadas',
            'gorduras polinsaturadas',
            'gordura poli insaturada',
            'gord poli insaturadas',
            'polyunsaturated fat',
            'polyunsaturates',
        ],
        defaultUnit: 'g',
        parentId: 'fat',
    },
    {
        id: 'trans-fat',
        names: { eu: 'Gorduras trans', br: 'Gorduras trans' },
        aliases: ['gordura trans', 'gord trans', 'acidos gordos trans', 'trans fat'],
        defaultUnit: 'g',
        parentId: 'fat',
    },
    {
        id: 'carbohydrates',
        names: { eu: 'Hidratos de carbono', br: 'Carboidratos' },
        aliases: ['hidratos de carbono', 'hidratos', 'carboidratos', 'carboidrato', 'carbohydrate', 'carbohydrates', 'carbs'],
        defaultUnit: 'g',
    },
    {
        id: 'sugars',
        names: { eu: 'Açúcares', br: 'Açúcares totais' },
        aliases: ['dos quais acucares', 'acucares', 'acucar', 'acucares totais', 'acucar total', 'sugars', 'total sugars'],
        defaultUnit: 'g',
        parentId: 'carbohydrates',
    },
    {
        id: 'added-sugars',
        names: { eu: 'Açúcares adicionados', br: 'Açúcares adicionados' },
        aliases: ['acucar adicionado', 'ac adicionados', 'added sugars', 'added sugar'],
        defaultUnit: 'g',
        parentId: 'sugars',
    },
    {
        id: 'polyols',
        names: { eu: 'Polióis', br: 'Poliois totais' },
        aliases: ['dos quais poliois', 'poliois', 'poliois totais', 'poliol', 'polyols', 'sugar alcohols'],
        defaultUnit: 'g',
        parentId: 'carbohydrates',
    },
    {
        id: 'starch',
        names: { eu: 'Amido', br: 'Amido' },
        aliases: ['dos quais amido', 'amido', 'starch'],
        defaultUnit: 'g',
        parentId: 'carbohydrates',
    },
    {
        id: 'fiber',
        names: { eu: 'Fibra', br: 'Fibras alimentares' },
        aliases: ['fibra', 'fibras', 'fibra alimentar', 'fibras alimentares', 'fibre', 'fiber', 'dietary fiber'],
        defaultUnit: 'g',
    },
    {
        id: 'proteins',
        names: { eu: 'Proteínas', br: 'Proteínas' },
        aliases: ['proteinas', 'proteina', 'protein', 'proteins'],
        defaultUnit: 'g',
    },
    {
        id: 'salt',
        names: { eu: 'Sal', br: 'Sal' },
        aliases: ['sal', 'salt'],
        defaultUnit: 'g',
    },
    {
        id: 'sodium',
        names: { eu: 'Sódio', br: 'Sódio' },
        aliases: ['sodio', 'sodium'],
        defaultUnit: 'mg',
    },

    // Vitamins & minerals — EU Reg. 1169/2011 Annex XIII Part A
    {
        id: 'vitamin-a',
        names: { eu: 'Vitamina A', br: 'Vitamina A' },
        aliases: ['vit a', 'vitamin a', 'retinol'],
        defaultUnit: 'µg',
    },
    {
        id: 'vitamin-d',
        names: { eu: 'Vitamina D', br: 'Vitamina D' },
        aliases: ['vit d', 'vitamin d'],
        defaultUnit: 'µg',
    },
    {
        id: 'vitamin-e',
        names: { eu: 'Vitamina E', br: 'Vitamina E' },
        aliases: ['vit e', 'vitamin e'],
        defaultUnit: 'mg',
    },
    {
        id: 'vitamin-k',
        names: { eu: 'Vitamina K', br: 'Vitamina K' },
        aliases: ['vit k', 'vitamin k'],
        defaultUnit: 'µg',
    },
    {
        id: 'vitamin-c',
        names: { eu: 'Vitamina C', br: 'Vitamina C' },
        aliases: ['vit c', 'vitamin c', 'acido ascorbico'],
        defaultUnit: 'mg',
    },
    {
        id: 'thiamin',
        names: { eu: 'Tiamina', br: 'Vitamina B1' },
        aliases: ['tiamina', 'vitamina b1', 'vit b1', 'thiamin', 'thiamine', 'vitamin b1'],
        defaultUnit: 'mg',
    },
    {
        id: 'riboflavin',
        names: { eu: 'Riboflavina', br: 'Vitamina B2' },
        aliases: ['riboflavina', 'vitamina b2', 'vit b2', 'riboflavin', 'vitamin b2'],
        defaultUnit: 'mg',
    },
    {
        id: 'niacin',
        names: { eu: 'Niacina', br: 'Vitamina B3' },
        aliases: ['niacina', 'vitamina b3', 'vit b3', 'niacin', 'vitamin b3'],
        defaultUnit: 'mg',
    },
    {
        id: 'vitamin-b6',
        names: { eu: 'Vitamina B6', br: 'Vitamina B6' },
        aliases: ['vit b6', 'piridoxina', 'vitamin b6', 'pyridoxine'],
        defaultUnit: 'mg',
    },
    {
        id: 'folic-acid',
        names: { eu: 'Ácido fólico', br: 'Vitamina B9' },
        aliases: ['acido folico', 'ac folico', 'folato', 'vitamina b9', 'vit b9', 'folic acid', 'folate', 'vitamin b9'],
        defaultUnit: 'µg',
    },
    {
        id: 'vitamin-b12',
        names: { eu: 'Vitamina B12', br: 'Vitamina B12' },
        aliases: ['vit b12', 'cianocobalamina', 'cobalamina', 'vitamin b12'],
        defaultUnit: 'µg',
    },
    {
        id: 'biotin',
        names: { eu: 'Biotina', br: 'Vitamina B7' },
        aliases: ['biotina', 'vitamina b7', 'vit b7', 'biotin', 'vitamin b7'],
        defaultUnit: 'µg',
    },
    {
        id: 'pantothenic-acid',
        names: { eu: 'Ácido pantoténico', br: 'Vitamina B5' },
        aliases: [
            'acido pantotenico',
            'ac pantotenico',
            'vitamina b5',
            'vit b5',
            'pantothenic acid',
            'vitamin b5',
        ],
        defaultUnit: 'mg',
    },
    {
        id: 'potassium',
        names: { eu: 'Potássio', br: 'Potássio' },
        aliases: ['potassio', 'potassium'],
        defaultUnit: 'mg',
    },
    {
        id: 'chloride',
        names: { eu: 'Cloreto', br: 'Cloreto' },
        aliases: ['cloreto', 'cloro', 'chloride'],
        defaultUnit: 'mg',
    },
    {
        id: 'calcium',
        names: { eu: 'Cálcio', br: 'Cálcio' },
        aliases: ['calcio', 'calcium'],
        defaultUnit: 'mg',
    },
    {
        id: 'phosphorus',
        names: { eu: 'Fósforo', br: 'Fósforo' },
        aliases: ['fosforo', 'phosphorus'],
        defaultUnit: 'mg',
    },
    {
        id: 'magnesium',
        names: { eu: 'Magnésio', br: 'Magnésio' },
        aliases: ['magnesio', 'magnesium'],
        defaultUnit: 'mg',
    },
    {
        id: 'iron',
        names: { eu: 'Ferro', br: 'Ferro' },
        aliases: ['ferro', 'iron'],
        defaultUnit: 'mg',
    },
    {
        id: 'zinc',
        names: { eu: 'Zinco', br: 'Zinco' },
        aliases: ['zinco', 'zinc'],
        defaultUnit: 'mg',
    },
    {
        id: 'copper',
        names: { eu: 'Cobre', br: 'Cobre' },
        aliases: ['cobre', 'copper'],
        defaultUnit: 'mg',
    },
    {
        id: 'manganese',
        names: { eu: 'Manganês', br: 'Manganês' },
        aliases: ['manganes', 'manganese'],
        defaultUnit: 'mg',
    },
    {
        id: 'fluoride',
        names: { eu: 'Fluoreto', br: 'Flúor' },
        aliases: ['fluoreto', 'fluor', 'fluoride'],
        defaultUnit: 'mg',
    },
    {
        id: 'selenium',
        names: { eu: 'Selénio', br: 'Selênio' },
        aliases: ['selenio', 'selenium'],
        defaultUnit: 'µg',
    },
    {
        id: 'chromium',
        names: { eu: 'Crómio', br: 'Cromo' },
        aliases: ['cromio', 'cromo', 'chromium'],
        defaultUnit: 'µg',
    },
    {
        id: 'molybdenum',
        names: { eu: 'Molibdénio', br: 'Molibdênio' },
        aliases: ['molibdenio', 'molybdenum'],
        defaultUnit: 'µg',
    },
    {
        id: 'iodine',
        names: { eu: 'Iodo', br: 'Iodo' },
        aliases: ['iodo', 'iodine'],
        defaultUnit: 'µg',
    },
];

const BY_ID = new Map<string, NutrientCatalogEntry>(
    BUILT_IN_NUTRIENTS.map((entry) => [entry.id, entry]),
);

const ALIAS_INDEX = new Map<string, NutrientCatalogEntry>();
for (const entry of BUILT_IN_NUTRIENTS) {
    const terms = [entry.names.eu, entry.names.br, ...entry.aliases];
    for (const term of terms) {
        const key = normalizeNutrientName(term);
        if (key && !ALIAS_INDEX.has(key)) {
            ALIAS_INDEX.set(key, entry);
        }
    }
}

const GENERIC_ENERGY_TERMS = new Set(['valor energetico', 'energia', 'energy']);

export function getNutrientById(id: string): NutrientCatalogEntry | null {
    return BY_ID.get(id) ?? null;
}

export function getNutrientDisplayName(entry: NutrientCatalogEntry, locale: NutrientLocale): string {
    return entry.names[locale];
}

export function findNutrientByName(
    name: string,
    unitHint?: string | null,
): NutrientCatalogEntry | null {
    const normalized = normalizeNutrientName(name);
    if (!normalized) return null;

    const unitIsKj = unitHint ? normalizeNutrientName(unitHint) === 'kj' : false;
    const textHasKj = /\bkj\b/.test(normalized);

    if (GENERIC_ENERGY_TERMS.has(normalized) && (unitIsKj || textHasKj)) {
        return BY_ID.get('energy-kj') ?? null;
    }

    const match = ALIAS_INDEX.get(normalized);
    if (match) {
        if (match.id === 'energy-kcal' && (unitIsKj || textHasKj)) {
            return BY_ID.get('energy-kj') ?? null;
        }
        return match;
    }

    return null;
}
