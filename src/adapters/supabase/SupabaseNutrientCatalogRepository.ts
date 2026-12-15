import {
    CustomNutrient,
    findNutrientByName,
    normalizeNutrientName,
} from '../../domain/entities/NutrientCatalog';
import {
    INutrientCatalogRepository,
    ResolvedNutrient,
} from '../../domain/ports/NutrientCatalogRepository';
import { supabase } from '../../infrastructure/supabase/client';
import { requireAuthUserId } from './currentAuthUser';

interface CustomNutrientRow {
    id: string;
    user_id: string;
    name: string;
    normalized_name: string;
    default_unit: string | null;
    created_at: string;
}

function rowToCustomNutrient(row: CustomNutrientRow): CustomNutrient {
    return {
        id: `custom:${row.id}`,
        name: row.name,
        normalizedName: row.normalized_name,
        defaultUnit: row.default_unit ?? null,
        createdAt: new Date(row.created_at),
    };
}

function toResolvedCustom(entry: CustomNutrient): ResolvedNutrient {
    return {
        id: entry.id,
        name: entry.name,
        defaultUnit: entry.defaultUnit,
        isCustom: true,
    };
}

export class SupabaseNutrientCatalogRepository implements INutrientCatalogRepository {
    async getCustomNutrients(): Promise<CustomNutrient[]> {
        const { data, error } = await supabase
            .from('custom_nutrients')
            .select('*')
            .order('created_at', { ascending: true });

        if (error) throw new Error(`Failed to get custom nutrients: ${error.message}`);
        return (data as CustomNutrientRow[]).map(rowToCustomNutrient);
    }

    async createCustomNutrient(name: string, defaultUnit?: string | null): Promise<ResolvedNutrient> {
        const trimmed = name.trim();
        const normalizedName = normalizeNutrientName(trimmed);
        if (!trimmed || !normalizedName) {
            throw new Error('Nutrient name is required');
        }

        const unit = defaultUnit?.trim() || null;

        const builtIn = findNutrientByName(trimmed, unit);
        if (builtIn) {
            return {
                id: builtIn.id,
                name: builtIn.names.eu,
                defaultUnit: builtIn.defaultUnit,
                isCustom: false,
            };
        }

        const userId = await requireAuthUserId();
        const existing = await this.findByNormalizedName(userId, normalizedName);
        if (existing) {
            return toResolvedCustom(existing);
        }

        const { data, error } = await supabase
            .from('custom_nutrients')
            .insert({
                user_id: userId,
                name: trimmed,
                normalized_name: normalizedName,
                default_unit: unit,
            })
            .select('*')
            .single();

        if (error) {
            if ((error as { code?: string }).code === '23505') {
                const raced = await this.findByNormalizedName(userId, normalizedName);
                if (raced) return toResolvedCustom(raced);
            }
            throw new Error(`Failed to create custom nutrient: ${error.message}`);
        }

        return toResolvedCustom(rowToCustomNutrient(data as CustomNutrientRow));
    }

    private async findByNormalizedName(
        userId: string,
        normalizedName: string,
    ): Promise<CustomNutrient | null> {
        const { data, error } = await supabase
            .from('custom_nutrients')
            .select('*')
            .eq('user_id', userId)
            .eq('normalized_name', normalizedName)
            .maybeSingle();

        if (error) throw new Error(`Failed to look up custom nutrient: ${error.message}`);
        return data ? rowToCustomNutrient(data as CustomNutrientRow) : null;
    }
}
