import { getNutrientById } from '../../domain/entities/NutrientCatalog';
import {
    IProductLookup,
    ProductDraft,
    ProductLookupError,
    ProductLookupNutrient,
} from '../../domain/ports/ProductLookup';
import { generateId } from '../../domain/value-objects/UUID';

const OFF_BASE_URL = 'https://world.openfoodfacts.org/api/v2/product';
const OFF_FIELDS = [
    'product_name',
    'product_name_pt',
    'brands',
    'ingredients_text',
    'ingredients_text_pt',
    'serving_quantity',
    'serving_quantity_unit',
    'nutriments',
].join(',');

const OFF_KEY_TO_CATALOG_ID: Record<string, string> = {
    'vitamin-b1': 'thiamin',
    'vitamin-b2': 'riboflavin',
    'vitamin-b3': 'niacin',
    'vitamin-pp': 'niacin',
    'vitamin-b5': 'pantothenic-acid',
    'vitamin-b7': 'biotin',
    'vitamin-b9': 'folic-acid',
    folates: 'folic-acid',
};

const IGNORED_OFF_KEYS = new Set([
    'nova-group',
    'collagen-meat-protein-ratio',
    'cocoa',
    'fruits-vegetables-nuts',
    'fruits-vegetables-nuts-estimate',
    'fruits-vegetables-nuts-estimate-from-ingredients',
    'fruits-vegetables-legumes-estimate-from-ingredients',
]);

const IGNORED_OFF_PREFIXES = [
    'nutrition-score-',
    'fruits-vegetables-',
    'carbon-footprint-',
];

interface OffProductPayload {
    product_name?: string | null;
    product_name_pt?: string | null;
    brands?: string | null;
    ingredients_text?: string | null;
    ingredients_text_pt?: string | null;
    serving_quantity?: number | string | null;
    serving_quantity_unit?: string | null;
    nutriments?: Record<string, unknown> | null;
}

interface OffApiResponse {
    status?: number;
    product?: OffProductPayload;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function isIgnoredOffKey(key: string): boolean {
    return IGNORED_OFF_KEYS.has(key)
        || IGNORED_OFF_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function parseNonNegativeNumber(raw: unknown): number | null {
    if (raw === null || raw === undefined || raw === '') return null;
    const parsed = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function parsePositiveNumber(raw: unknown): number | null {
    const parsed = parseNonNegativeNumber(raw);
    return parsed !== null && parsed > 0 ? parsed : null;
}

function normalizeUnit(rawUnit: unknown): string {
    if (typeof rawUnit !== 'string') return 'g';
    const trimmed = rawUnit.trim();
    if (!trimmed) return 'g';
    const lower = trimmed.toLowerCase();
    if (lower === 'ug' || lower === 'mcg' || lower === 'µg' || lower === 'μg') return 'µg';
    if (lower === 'mg') return 'mg';
    if (lower === 'g') return 'g';
    if (lower === 'kcal') return 'kcal';
    if (lower === 'kj') return 'kJ';
    return trimmed;
}

function convertFromGrams(valueInGrams: number, targetUnit: string): number {
    if (targetUnit === 'mg') return valueInGrams * 1000;
    if (targetUnit === 'µg') return valueInGrams * 1_000_000;
    return valueInGrams;
}

function roundForUnit(value: number, unit: string): number {
    if (unit === 'mg' || unit === 'kcal' || unit === 'kJ') {
        return Math.round(value);
    }
    return Math.round(value * 10) / 10;
}

function convertAndRound(value: number | null, unit: string, isEnergy: boolean): number | null {
    if (value === null) return null;
    const converted = isEnergy ? value : convertFromGrams(value, unit);
    return roundForUnit(converted, unit);
}

function formatOffKeyLabel(offKey: string): string {
    return offKey
        .split('-')
        .filter(Boolean)
        .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
        .join(' ');
}

function resolveCatalogId(offKey: string): string | null {
    if (getNutrientById(offKey)) return offKey;
    return OFF_KEY_TO_CATALOG_ID[offKey] ?? null;
}

function parseNutriments(nutriments: Record<string, unknown> | null | undefined): ProductLookupNutrient[] {
    if (!nutriments) return [];

    const baseKeys = new Set<string>();
    for (const rawKey of Object.keys(nutriments)) {
        if (rawKey.endsWith('_100g')) {
            baseKeys.add(rawKey.slice(0, -'_100g'.length));
        } else if (rawKey.endsWith('_serving')) {
            baseKeys.add(rawKey.slice(0, -'_serving'.length));
        }
    }

    const hasExplicitEnergyKj = baseKeys.has('energy-kj')
        && (parseNonNegativeNumber(nutriments['energy-kj_100g']) !== null
            || parseNonNegativeNumber(nutriments['energy-kj_serving']) !== null);

    const results: ProductLookupNutrient[] = [];
    const seenCatalogIds = new Set<string>();

    for (const key of baseKeys) {
        if (isIgnoredOffKey(key)) continue;

        const raw100g = parseNonNegativeNumber(nutriments[`${key}_100g`]);
        const rawServing = parseNonNegativeNumber(nutriments[`${key}_serving`]);
        if (raw100g === null && rawServing === null) continue;

        if (key === 'energy') {
            if (hasExplicitEnergyKj) continue;
            const energyUnit = normalizeUnit(nutriments.energy_unit ?? 'kJ');
            if (energyUnit !== 'kJ') continue;
            if (seenCatalogIds.has('energy-kj')) continue;
            seenCatalogIds.add('energy-kj');
            const entry = getNutrientById('energy-kj')!;
            results.push({
                nutrientId: entry.id,
                label: entry.names.eu,
                unit: entry.defaultUnit,
                per100g: convertAndRound(raw100g, entry.defaultUnit, true),
                perServing: convertAndRound(rawServing, entry.defaultUnit, true),
            });
            continue;
        }

        const catalogId = resolveCatalogId(key);
        if (catalogId) {
            if (seenCatalogIds.has(catalogId)) continue;
            seenCatalogIds.add(catalogId);
            const entry = getNutrientById(catalogId)!;
            const isEnergy = catalogId === 'energy-kcal' || catalogId === 'energy-kj';
            results.push({
                nutrientId: entry.id,
                label: entry.names.eu,
                unit: entry.defaultUnit,
                per100g: convertAndRound(raw100g, entry.defaultUnit, isEnergy),
                perServing: convertAndRound(rawServing, entry.defaultUnit, isEnergy),
            });
            continue;
        }

        const unit = normalizeUnit(nutriments[`${key}_unit`]);
        const isMassBased = unit === 'g' || unit === 'mg' || unit === 'µg';
        results.push({
            nutrientId: null,
            offKey: key,
            label: formatOffKeyLabel(key),
            unit,
            per100g: convertAndRound(raw100g, unit, !isMassBased),
            perServing: convertAndRound(rawServing, unit, !isMassBased),
        });
    }

    return results;
}

export class OpenFoodFactsProductLookup implements IProductLookup {
    private readonly fetchImpl: FetchLike;

    constructor(fetchImpl?: FetchLike) {
        this.fetchImpl = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
    }

    async findByBarcode(code: string): Promise<ProductDraft | null> {
        const url = `${OFF_BASE_URL}/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}&lc=pt`;

        let response: Response;
        try {
            response = await this.fetchImpl(url, {
                headers: { Accept: 'application/json' },
            });
        } catch (cause) {
            throw new ProductLookupError('Não foi possível consultar o Open Food Facts.', cause);
        }

        if (response.status === 404) {
            try {
                const body = (await response.json()) as OffApiResponse;
                if (body?.status === 0) return null;
            } catch {
                // Fall through to error below
            }
            throw new ProductLookupError(`Open Food Facts retornou HTTP ${response.status}.`);
        }

        if (!response.ok) {
            throw new ProductLookupError(`Open Food Facts retornou HTTP ${response.status}.`);
        }

        let payload: OffApiResponse;
        try {
            payload = (await response.json()) as OffApiResponse;
        } catch (cause) {
            throw new ProductLookupError('Resposta inválida do Open Food Facts.', cause);
        }

        if (payload.status === 0 || !payload.product) {
            return null;
        }

        const product = payload.product;
        const name = (product.product_name_pt?.trim() || product.product_name?.trim() || '');
        const brandOrSource = product.brands?.trim() || null;
        const ingredients = product.ingredients_text_pt?.trim() || product.ingredients_text?.trim() || null;

        const servingAmount = parsePositiveNumber(product.serving_quantity);
        const servingUnit = product.serving_quantity_unit?.trim() || null;
        const hasValidServing = servingAmount !== null && servingUnit !== null;

        return {
            barcode: code,
            name,
            brandOrSource,
            ingredients,
            columns: [
                { id: generateId(), label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' },
                {
                    id: generateId(),
                    label: 'Por porção',
                    basisAmount: hasValidServing ? servingAmount : null,
                    basisUnit: hasValidServing ? servingUnit : null,
                },
            ],
            nutrients: parseNutriments(product.nutriments),
        };
    }
}
