import { FoodItem } from '../../entities/FoodItem';
import { BUILT_IN_NUTRIENTS, CustomNutrient } from '../../entities/NutrientCatalog';
import { IFoodItemRepository } from '../../ports/FoodItemRepository';
import { INutrientCatalogRepository, ResolvedNutrient } from '../../ports/NutrientCatalogRepository';
import {
    ensureFoodNutrientsLinked,
    ensureSingleFoodItemLinked,
    linkFoodNutrients,
    resetFoodNutrientsLinkedFlag,
} from '../../use-cases/food/LinkFoodNutrients';

function makeFood(
    id: string,
    rows: Array<{ id: string; label: string; unit?: string | null; nutrientId?: string | null }>,
): FoodItem {
    return {
        id,
        name: `Food ${id}`,
        brandOrSource: null,
        nutritionColumns: [{ id: 'col1', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' }],
        nutrients: rows.map((row) => ({
            id: row.id,
            ...(row.nutrientId !== undefined ? { nutrientId: row.nutrientId } : {}),
            label: row.label,
            values: [{
                columnId: 'col1',
                amount: 10,
                unit: row.unit ?? 'g',
                dailyValuePercent: null,
                certainty: 'confirmed',
                origin: 'manual',
            }],
        })),
        ingredients: null,
        rawOcrText: null,
        originalImagePath: null,
        availableForPlanning: true,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
    };
}

function makeFakeRepos(initialFoods: FoodItem[], initialCustom: CustomNutrient[] = []) {
    const foods = new Map(initialFoods.map((item) => [item.id, item]));
    const custom = [...initialCustom];
    let nextUuid = 1;

    const foodRepo: jest.Mocked<IFoodItemRepository> = {
        getFoodItems: jest.fn(async () => Array.from(foods.values())),
        saveFoodItem: jest.fn(async (item) => {
            foods.set(item.id, item);
            return item;
        }),
        updateFoodItem: jest.fn(async (item) => {
            foods.set(item.id, item);
            return item;
        }),
        getFoodItemById: jest.fn(async (id) => foods.get(id) ?? null),
        getFoodItemByBarcode: jest.fn(async (barcode) =>
            Array.from(foods.values()).find((item) => item.barcode === barcode) ?? null,
        ),
        getOriginalImageUrl: jest.fn(async (_path: string) => null),
    };

    const catalogRepo: jest.Mocked<INutrientCatalogRepository> = {
        getCustomNutrients: jest.fn(async () => [...custom]),
        createCustomNutrient: jest.fn(async (name: string, defaultUnit?: string | null): Promise<ResolvedNutrient> => {
            const trimmed = name.trim();
            const normalizedName = trimmed.toLowerCase();
            const existing = custom.find((c) => c.normalizedName === normalizedName);
            if (existing) {
                return { id: existing.id, name: existing.name, defaultUnit: existing.defaultUnit, isCustom: true };
            }
            const id = `custom:00000000-0000-4000-8000-${String(nextUuid++).padStart(12, '0')}`;
            const created: CustomNutrient = {
                id,
                name: trimmed,
                normalizedName,
                defaultUnit: defaultUnit ?? null,
                createdAt: new Date('2026-01-01T00:00:00.000Z'),
            };
            custom.push(created);
            return { id, name: created.name, defaultUnit: created.defaultUnit, isCustom: true };
        }),
    };

    return { foodRepo, catalogRepo, foods, custom };
}

describe('LinkFoodNutrients', () => {
    beforeEach(() => {
        resetFoodNutrientsLinkedFlag();
    });

    it('links legacy "Calorias" to energy-kcal via alias matching', () => {
        const item = makeFood('f1', [
            { id: 'n1', label: 'Calorias', unit: 'kcal' },
            { id: 'n2', label: 'Proteínas', unit: 'g' },
        ]);

        const result = linkFoodNutrients(item, BUILT_IN_NUTRIENTS, []);

        expect(result.changed).toBe(true);
        expect(result.unmatchedLabels).toEqual([]);
        expect(result.item.nutrients.map((n) => n.nutrientId)).toEqual(['energy-kcal', 'proteins']);
    });

    it('creates and links a custom nutrient for unmatched labels like "Vitamina K2"', async () => {
        const item = makeFood('f1', [
            { id: 'n1', label: 'Vitamina K2', unit: 'µg' },
        ]);
        const { foodRepo, catalogRepo, foods } = makeFakeRepos([item]);

        await ensureFoodNutrientsLinked(foodRepo, catalogRepo);

        expect(catalogRepo.createCustomNutrient).toHaveBeenCalledWith('Vitamina K2', 'µg');
        expect(foodRepo.updateFoodItem).toHaveBeenCalledTimes(1);
        expect(foods.get('f1')?.nutrients[0].nutrientId).toMatch(/^custom:/);
    });

    it('keeps the second row unlinked when two rows map to the same nutrientId ("Calorias" + "Energia (kcal)")', () => {
        const item = makeFood('f1', [
            { id: 'n1', label: 'Calorias', unit: 'kcal' },
            { id: 'n2', label: 'Energia (kcal)', unit: 'kcal' },
        ]);

        const result = linkFoodNutrients(item, BUILT_IN_NUTRIENTS, []);

        expect(result.changed).toBe(true);
        expect(result.item.nutrients.map((n) => n.nutrientId)).toEqual(['energy-kcal', null]);
    });

    it('makes no writes on a second run (both within session and across sessions)', async () => {
        const item = makeFood('f1', [
            { id: 'n1', label: 'Calorias', unit: 'kcal' },
            { id: 'n2', label: 'Energia (kcal)', unit: 'kcal' },
            { id: 'n3', label: 'Vitamina K2', unit: 'µg' },
        ]);
        const { foodRepo, catalogRepo } = makeFakeRepos([item]);

        await ensureFoodNutrientsLinked(foodRepo, catalogRepo);
        expect(foodRepo.updateFoodItem).toHaveBeenCalledTimes(1);

        // Second run in same session: skipped immediately via flag
        await ensureFoodNutrientsLinked(foodRepo, catalogRepo);
        expect(foodRepo.getFoodItems).toHaveBeenCalledTimes(1);
        expect(foodRepo.updateFoodItem).toHaveBeenCalledTimes(1);

        // Next session after flag reset: items already linked, still no writes
        resetFoodNutrientsLinkedFlag();
        await ensureFoodNutrientsLinked(foodRepo, catalogRepo);
        expect(foodRepo.getFoodItems).toHaveBeenCalledTimes(2);
        expect(foodRepo.updateFoodItem).toHaveBeenCalledTimes(1);
        expect(catalogRepo.createCustomNutrient).toHaveBeenCalledTimes(1);
    });

    it('links a single opened food item and persists only if changed', async () => {
        const item = makeFood('f1', [
            { id: 'n1', label: 'Calorias', unit: 'kcal' },
            { id: 'n2', label: 'Vitamina K2', unit: 'µg' },
        ]);
        const { foodRepo, catalogRepo } = makeFakeRepos([item]);

        const linked = await ensureSingleFoodItemLinked(item, foodRepo, catalogRepo);
        expect(linked.nutrients[0].nutrientId).toBe('energy-kcal');
        expect(linked.nutrients[1].nutrientId).toMatch(/^custom:/);
        expect(foodRepo.updateFoodItem).toHaveBeenCalledTimes(1);

        const second = await ensureSingleFoodItemLinked(linked, foodRepo, catalogRepo);
        expect(second).toBe(linked);
        expect(foodRepo.updateFoodItem).toHaveBeenCalledTimes(1);
    });

    it('logs repository errors and never throws to the caller', async () => {
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const { foodRepo, catalogRepo } = makeFakeRepos([]);
        foodRepo.getFoodItems.mockRejectedValueOnce(new Error('network down'));

        await expect(ensureFoodNutrientsLinked(foodRepo, catalogRepo)).resolves.toBeUndefined();
        expect(warnSpy).toHaveBeenCalled();

        const item = makeFood('f1', [{ id: 'n1', label: 'Vitamina K2', unit: 'µg' }]);
        catalogRepo.getCustomNutrients.mockRejectedValueOnce(new Error('db error'));
        await expect(ensureSingleFoodItemLinked(item, foodRepo, catalogRepo)).resolves.toBe(item);

        warnSpy.mockRestore();
    });
});
