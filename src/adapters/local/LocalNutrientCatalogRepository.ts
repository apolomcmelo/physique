import {
    CustomNutrient,
    findNutrientByName,
    normalizeNutrientName,
} from '../../domain/entities/NutrientCatalog';
import {
    INutrientCatalogRepository,
    ResolvedNutrient,
} from '../../domain/ports/NutrientCatalogRepository';
import { generateId } from '../../domain/value-objects/UUID';
import { getItem, setItem } from './LocalStorage';

const KEY = '@physique/custom_nutrients';

interface StoredCustomNutrient {
    id: string;
    name: string;
    normalizedName: string;
    defaultUnit: string | null;
    createdAt: string | Date;
}

function parseCustomNutrient(raw: StoredCustomNutrient): CustomNutrient {
    return {
        id: raw.id,
        name: raw.name,
        normalizedName: raw.normalizedName,
        defaultUnit: raw.defaultUnit ?? null,
        createdAt: new Date(raw.createdAt),
    };
}

export class LocalNutrientCatalogRepository implements INutrientCatalogRepository {
    async getCustomNutrients(): Promise<CustomNutrient[]> {
        const raw = await getItem<StoredCustomNutrient[]>(KEY);
        return (raw ?? []).map(parseCustomNutrient);
    }

    async createCustomNutrient(name: string, defaultUnit?: string | null): Promise<ResolvedNutrient> {
        const trimmed = name.trim();
        const normalizedName = normalizeNutrientName(trimmed);
        if (!trimmed || !normalizedName) {
            throw new Error('Nutrient name is required');
        }

        const unit = defaultUnit?.trim() || null;

        const existing = await this.getCustomNutrients();

        const builtIn = findNutrientByName(trimmed, unit);
        if (builtIn) {
            return {
                id: builtIn.id,
                name: builtIn.names.eu,
                defaultUnit: builtIn.defaultUnit,
                isCustom: false,
            };
        }

        const duplicate = existing.find((entry) => entry.normalizedName === normalizedName);
        if (duplicate) {
            return {
                id: duplicate.id,
                name: duplicate.name,
                defaultUnit: duplicate.defaultUnit,
                isCustom: true,
            };
        }

        const created: CustomNutrient = {
            id: `custom:${generateId()}`,
            name: trimmed,
            normalizedName,
            defaultUnit: unit,
            createdAt: new Date(),
        };

        await setItem(KEY, [...existing, created]);

        return {
            id: created.id,
            name: created.name,
            defaultUnit: created.defaultUnit,
            isCustom: true,
        };
    }
}
