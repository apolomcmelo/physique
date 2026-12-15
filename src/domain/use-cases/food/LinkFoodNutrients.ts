import { FoodItem, FoodNutrient } from '../../entities/FoodItem';
import {
    BUILT_IN_NUTRIENTS,
    CustomNutrient,
    findNutrientByName,
    normalizeNutrientName,
    NutrientCatalogEntry,
} from '../../entities/NutrientCatalog';
import { IFoodItemRepository } from '../../ports/FoodItemRepository';
import { INutrientCatalogRepository } from '../../ports/NutrientCatalogRepository';

export interface UnmatchedNutrientLabel {
    nutrientRowId: string;
    label: string;
    defaultUnit: string | null;
}

export interface LinkFoodNutrientsResult {
    item: FoodItem;
    changed: boolean;
    unmatchedLabels: UnmatchedNutrientLabel[];
}

function firstUnitHint(nutrient: FoodNutrient): string | null {
    for (const value of nutrient.values) {
        if (value.unit && value.unit.trim()) {
            return value.unit.trim();
        }
    }
    return null;
}

function findInCatalog(
    catalog: readonly NutrientCatalogEntry[],
    label: string,
    unitHint: string | null,
): NutrientCatalogEntry | null {
    if (catalog === BUILT_IN_NUTRIENTS) {
        return findNutrientByName(label, unitHint);
    }
    const normalized = normalizeNutrientName(label);
    if (!normalized) return null;

    const unitIsKj = unitHint ? normalizeNutrientName(unitHint) === 'kj' : false;
    const textHasKj = /\bkj\b/.test(normalized);

    for (const entry of catalog) {
        const terms = [entry.names.eu, entry.names.br, ...entry.aliases];
        if (terms.some((term) => normalizeNutrientName(term) === normalized)) {
            if (entry.id === 'energy-kcal' && (unitIsKj || textHasKj)) {
                return catalog.find((candidate) => candidate.id === 'energy-kj') ?? entry;
            }
            return entry;
        }
    }
    return null;
}

export function linkFoodNutrients(
    item: FoodItem,
    catalog: readonly NutrientCatalogEntry[],
    custom: readonly CustomNutrient[],
): LinkFoodNutrientsResult {
    const usedIds = new Set<string>();
    for (const nutrient of item.nutrients) {
        if (nutrient.nutrientId) {
            usedIds.add(nutrient.nutrientId);
        }
    }

    const customByNormalized = new Map<string, CustomNutrient>(
        custom.map((entry) => [entry.normalizedName, entry]),
    );

    let changed = false;
    const unmatchedLabels: UnmatchedNutrientLabel[] = [];

    const nextNutrients = item.nutrients.map((nutrient) => {
        if (nutrient.nutrientId) {
            return nutrient;
        }

        const unitHint = firstUnitHint(nutrient);
        const builtIn = findInCatalog(catalog, nutrient.label, unitHint);
        if (builtIn) {
            if (usedIds.has(builtIn.id)) {
                return nutrient.nutrientId === null ? nutrient : { ...nutrient, nutrientId: null };
            }
            usedIds.add(builtIn.id);
            changed = true;
            return { ...nutrient, nutrientId: builtIn.id };
        }

        const normalized = normalizeNutrientName(nutrient.label);
        if (!normalized) {
            return nutrient.nutrientId === null ? nutrient : { ...nutrient, nutrientId: null };
        }

        const customMatch = customByNormalized.get(normalized);
        if (customMatch) {
            if (usedIds.has(customMatch.id)) {
                return nutrient.nutrientId === null ? nutrient : { ...nutrient, nutrientId: null };
            }
            usedIds.add(customMatch.id);
            changed = true;
            return { ...nutrient, nutrientId: customMatch.id };
        }

        unmatchedLabels.push({
            nutrientRowId: nutrient.id,
            label: nutrient.label.trim(),
            defaultUnit: unitHint,
        });
        return nutrient.nutrientId === null ? nutrient : { ...nutrient, nutrientId: null };
    });

    return {
        item: changed ? { ...item, nutrients: nextNutrients } : item,
        changed,
        unmatchedLabels,
    };
}

let linkedThisSession = false;
let linkingPromise: Promise<void> | null = null;

export function resetFoodNutrientsLinkedFlag(): void {
    linkedThisSession = false;
    linkingPromise = null;
}

async function resolveAndPersistItem(
    item: FoodItem,
    foodRepo: IFoodItemRepository,
    catalogRepo: INutrientCatalogRepository,
    custom: CustomNutrient[],
): Promise<FoodItem> {
    let linked = linkFoodNutrients(item, BUILT_IN_NUTRIENTS, custom);

    if (linked.unmatchedLabels.length > 0) {
        const seenNormalized = new Set(custom.map((entry) => entry.normalizedName));
        for (const unmatched of linked.unmatchedLabels) {
            const normalized = normalizeNutrientName(unmatched.label);
            if (!normalized || seenNormalized.has(normalized)) continue;
            const resolved = await catalogRepo.createCustomNutrient(unmatched.label, unmatched.defaultUnit);
            seenNormalized.add(normalized);
            if (resolved.isCustom) {
                custom.push({
                    id: resolved.id,
                    name: resolved.name,
                    normalizedName: normalized,
                    defaultUnit: resolved.defaultUnit,
                    createdAt: new Date(),
                });
            }
        }
        linked = linkFoodNutrients(item, BUILT_IN_NUTRIENTS, custom);
    }

    if (linked.changed) {
        return await foodRepo.updateFoodItem(linked.item);
    }
    return item;
}

export async function ensureFoodNutrientsLinked(
    foodRepo: IFoodItemRepository,
    catalogRepo: INutrientCatalogRepository,
): Promise<void> {
    if (linkedThisSession) return;
    if (linkingPromise) return linkingPromise;

    linkingPromise = (async () => {
        try {
            const [items, custom] = await Promise.all([
                foodRepo.getFoodItems(),
                catalogRepo.getCustomNutrients(),
            ]);
            const mutableCustom = [...custom];
            for (const item of items) {
                if (item.nutrients.every((nutrient) => Boolean(nutrient.nutrientId))) continue;
                await resolveAndPersistItem(item, foodRepo, catalogRepo, mutableCustom);
            }
            linkedThisSession = true;
        } catch (error) {
            console.warn('Failed to link food nutrients:', error);
        } finally {
            linkingPromise = null;
        }
    })();

    return linkingPromise;
}

export async function ensureSingleFoodItemLinked(
    item: FoodItem,
    foodRepo: IFoodItemRepository,
    catalogRepo: INutrientCatalogRepository,
): Promise<FoodItem> {
    if (item.nutrients.every((nutrient) => Boolean(nutrient.nutrientId))) {
        return item;
    }
    try {
        const custom = await catalogRepo.getCustomNutrients();
        return await resolveAndPersistItem(item, foodRepo, catalogRepo, [...custom]);
    } catch (error) {
        console.warn('Failed to link food item nutrients:', error);
        return item;
    }
}
