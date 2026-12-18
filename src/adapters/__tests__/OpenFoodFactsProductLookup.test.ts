import { ProductLookupError } from '../../domain/ports/ProductLookup';
import { OpenFoodFactsProductLookup } from '../off/OpenFoodFactsProductLookup';

const SUCRILHOS_FIXTURE = {
    code: '7896004009377',
    status: 1,
    status_verbose: 'product found',
    product: {
        product_name: 'Sucrilhos 60%  menos açucares',
        brands: "Kellogg's",
        serving_quantity: 30,
        serving_quantity_unit: 'g',
        nutriments: {
            carbohydrates_100g: 80,
            carbohydrates_serving: 24,
            carbohydrates_unit: 'g',
            energy_100g: 1485.19999843836,
            energy_serving: 446,
            energy_unit: 'kJ',
            'energy-kcal_100g': 347,
            'energy-kcal_serving': 104,
            'energy-kcal_unit': 'kcal',
            'energy-kj_100g': 1485.19999843836,
            'energy-kj_serving': 446,
            'energy-kj_unit': 'kJ',
            fat_100g: 0.300000011920929,
            fat_serving: 0.09,
            fat_unit: 'g',
            fiber_100g: 1.29999995231628,
            fiber_serving: 0.39,
            fiber_unit: 'g',
            proteins_100g: 6.09999990463257,
            proteins_serving: 1.83,
            proteins_unit: 'g',
            'saturated-fat_100g': 0.200000002980232,
            'saturated-fat_serving': 0.06,
            'saturated-fat_unit': 'g',
            sugars_100g: 15,
            sugars_serving: 4.5,
            sugars_unit: 'g',
        },
    },
};

const FORTIFIED_CEREAL_FIXTURE = {
    code: '7613034626844',
    status: 1,
    product: {
        product_name: 'Céréales Chocapic',
        product_name_pt: 'Cereais Chocapic',
        brands: 'Nestlé, Chocapic',
        ingredients_text: 'Whole wheat, chocolate',
        ingredients_text_pt: 'Trigo integral, chocolate',
        serving_quantity: '30',
        serving_quantity_unit: 'g',
        nutriments: {
            calcium_100g: 0.502,
            calcium_serving: 0.151,
            calcium_unit: 'g',
            iron_100g: 0.012,
            iron_serving: 0.0036,
            iron_unit: 'g',
            'vitamin-d_100g': 3.1e-6,
            'vitamin-d_serving': 9.3e-7,
            'vitamin-d_unit': 'g',
            'vitamin-pp_100g': 0.015,
            'vitamin-pp_serving': 0.0045,
            'vitamin-pp_unit': 'g',
            sodium_100g: 0.088,
            sodium_serving: 0.0264,
            sodium_unit: 'g',
            salt_100g: 0.22,
            salt_serving: 0.066,
            salt_unit: 'g',
            'vitamin-k2_100g': 0.000045,
            'vitamin-k2_unit': 'µg',
            'nova-group_100g': 4,
            'fruits-vegetables-nuts-estimate-from-ingredients_100g': 0,
            'nutrition-score-fr_100g': 12,
        },
    },
};

function makeFetch(response: { ok?: boolean; status?: number; json?: unknown; rejectWith?: Error }) {
    return jest.fn(async () => {
        if (response.rejectWith) throw response.rejectWith;
        return {
            ok: response.ok ?? true,
            status: response.status ?? 200,
            json: async () => response.json,
        } as unknown as Response;
    });
}

describe('OpenFoodFactsProductLookup', () => {
    it('requests only needed fields with lc=pt and parses a full product (Sucrilhos)', async () => {
        const fetchMock = makeFetch({ json: SUCRILHOS_FIXTURE });
        const adapter = new OpenFoodFactsProductLookup(fetchMock);

        const draft = await adapter.findByBarcode('7896004009377');

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const requestedUrl = String((fetchMock.mock.calls[0] as unknown[])[0]);
        expect(requestedUrl).toContain('/api/v2/product/7896004009377.json');
        expect(requestedUrl).toContain('fields=');
        expect(requestedUrl).toContain('lc=pt');

        expect(draft).not.toBeNull();
        expect(draft!.barcode).toBe('7896004009377');
        expect(draft!.name).toBe('Sucrilhos 60%  menos açucares');
        expect(draft!.brandOrSource).toBe("Kellogg's");
        expect(draft!.ingredients).toBeNull();

        expect(draft!.columns[0]).toMatchObject({ label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' });
        expect(draft!.columns[1]).toMatchObject({ label: 'Por porção', basisAmount: 30, basisUnit: 'g' });

        const byId = new Map(draft!.nutrients.map((n) => [n.nutrientId, n]));
        expect(byId.get('energy-kcal')).toMatchObject({ unit: 'kcal', per100g: 347, perServing: 104 });
        expect(byId.get('energy-kj')).toMatchObject({ unit: 'kJ', per100g: 1485, perServing: 446 });
        expect(byId.get('fat')).toMatchObject({ unit: 'g', per100g: 0.3, perServing: 0.1 });
        expect(byId.get('saturated-fat')).toMatchObject({ unit: 'g', per100g: 0.2, perServing: 0.1 });
        expect(byId.get('carbohydrates')).toMatchObject({ unit: 'g', per100g: 80, perServing: 24 });
        expect(byId.get('sugars')).toMatchObject({ unit: 'g', per100g: 15, perServing: 4.5 });
        expect(byId.get('fiber')).toMatchObject({ unit: 'g', per100g: 1.3, perServing: 0.4 });
        expect(byId.get('proteins')).toMatchObject({ unit: 'g', per100g: 6.1, perServing: 1.8 });
    });

    it('converts mg and µg nutrients from grams, maps OFF aliases, keeps unknown keys, and ignores metadata', async () => {
        const fetchMock = makeFetch({ json: FORTIFIED_CEREAL_FIXTURE });
        const adapter = new OpenFoodFactsProductLookup(fetchMock);

        const draft = await adapter.findByBarcode('7613034626844');

        expect(draft).not.toBeNull();
        expect(draft!.name).toBe('Cereais Chocapic');
        expect(draft!.ingredients).toBe('Trigo integral, chocolate');

        const byId = new Map(draft!.nutrients.filter((n) => n.nutrientId).map((n) => [n.nutrientId!, n]));
        expect(byId.get('calcium')).toMatchObject({ unit: 'mg', per100g: 502, perServing: 151 });
        expect(byId.get('iron')).toMatchObject({ unit: 'mg', per100g: 12, perServing: 4 });
        expect(byId.get('vitamin-d')).toMatchObject({ unit: 'µg', per100g: 3.1, perServing: 0.9 });
        expect(byId.get('niacin')).toMatchObject({ unit: 'mg', per100g: 15, perServing: 5 });
        expect(byId.get('sodium')).toMatchObject({ unit: 'mg', per100g: 88, perServing: 26 });
        expect(byId.get('salt')).toMatchObject({ unit: 'g', per100g: 0.2, perServing: 0.1 });

        const unknown = draft!.nutrients.filter((n) => n.nutrientId === null);
        expect(unknown).toEqual([
            {
                nutrientId: null,
                offKey: 'vitamin-k2',
                label: 'Vitamin K2',
                unit: 'µg',
                per100g: 45,
                perServing: null,
            },
        ]);
    });

    it('falls back to energy_* (kJ) when energy-kj_* is absent', async () => {
        const fetchMock = makeFetch({
            json: {
                code: '5601234567830',
                status: 1,
                product: {
                    product_name: 'Bolacha Maria',
                    nutriments: {
                        energy_100g: 1850.4,
                        energy_serving: 277.6,
                        energy_unit: 'kJ',
                    },
                },
            },
        });
        const adapter = new OpenFoodFactsProductLookup(fetchMock);

        const draft = await adapter.findByBarcode('5601234567830');

        expect(draft!.nutrients).toEqual([
            expect.objectContaining({
                nutrientId: 'energy-kj',
                unit: 'kJ',
                per100g: 1850,
                perServing: 278,
            }),
        ]);
    });

    it('handles a product without nutriments', async () => {
        const fetchMock = makeFetch({
            json: {
                code: '96385074',
                status: 1,
                product: {
                    product_name: 'Água Mineral',
                    brands: 'Luso',
                },
            },
        });
        const adapter = new OpenFoodFactsProductLookup(fetchMock);

        const draft = await adapter.findByBarcode('96385074');

        expect(draft).not.toBeNull();
        expect(draft!.name).toBe('Água Mineral');
        expect(draft!.nutrients).toEqual([]);
        expect(draft!.columns[1]).toMatchObject({ label: 'Por porção', basisAmount: null, basisUnit: null });
    });

    it('sets serving column basis to null/null when serving_quantity is missing even if unit is present', async () => {
        const fetchMock = makeFetch({
            json: {
                code: '3017620422003',
                status: 1,
                product: {
                    product_name: 'Nutella',
                    serving_quantity_unit: 'g',
                    nutriments: {
                        fat_100g: 30.9,
                    },
                },
            },
        });
        const adapter = new OpenFoodFactsProductLookup(fetchMock);

        const draft = await adapter.findByBarcode('3017620422003');

        expect(draft!.columns[1]).toMatchObject({
            label: 'Por porção',
            basisAmount: null,
            basisUnit: null,
        });
    });

    it('returns null when status is 0 (product not found)', async () => {
        const fetchMock = makeFetch({
            json: { code: '00000000', status: 0, status_verbose: 'product not found' },
        });
        const adapter = new OpenFoodFactsProductLookup(fetchMock);

        await expect(adapter.findByBarcode('00000000')).resolves.toBeNull();
    });

    it('throws ProductLookupError on HTTP failure', async () => {
        const fetchMock = makeFetch({ ok: false, status: 503 });
        const adapter = new OpenFoodFactsProductLookup(fetchMock);

        await expect(adapter.findByBarcode('7896004009377')).rejects.toBeInstanceOf(ProductLookupError);
    });

    it('throws ProductLookupError on network failure', async () => {
        const fetchMock = makeFetch({ rejectWith: new TypeError('Network request failed') });
        const adapter = new OpenFoodFactsProductLookup(fetchMock);

        await expect(adapter.findByBarcode('7896004009377')).rejects.toBeInstanceOf(ProductLookupError);
    });
});
