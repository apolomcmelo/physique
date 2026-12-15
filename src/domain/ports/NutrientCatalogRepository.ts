import { CustomNutrient } from '../entities/NutrientCatalog';

export interface ResolvedNutrient {
    id: string;
    name: string;
    defaultUnit: string | null;
    isCustom: boolean;
}

export interface INutrientCatalogRepository {
    getCustomNutrients(): Promise<CustomNutrient[]>;
    createCustomNutrient(name: string, defaultUnit?: string | null): Promise<ResolvedNutrient>;
}
