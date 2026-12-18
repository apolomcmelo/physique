import { NutritionColumn } from '../entities/FoodItem';

export interface ProductLookupNutrient {
    nutrientId: string | null;
    offKey?: string;
    label: string;
    unit: string;
    per100g: number | null;
    perServing: number | null;
}

export interface ProductDraft {
    barcode: string;
    name: string;
    brandOrSource: string | null;
    ingredients: string | null;
    columns: [NutritionColumn, NutritionColumn];
    nutrients: ProductLookupNutrient[];
}

export class ProductLookupError extends Error {
    constructor(message: string, readonly cause?: unknown) {
        super(message);
        this.name = 'ProductLookupError';
    }
}

export interface IProductLookup {
    findByBarcode(code: string): Promise<ProductDraft | null>;
}
