import { FoodItem } from '../entities/FoodItem';

export class DuplicateBarcodeError extends Error {
    constructor(
        readonly barcode: string,
        readonly existingFoodItemId: string,
    ) {
        super(`Food item with barcode ${barcode} already exists`);
        this.name = 'DuplicateBarcodeError';
    }
}

export interface IFoodItemRepository {
    getFoodItems(): Promise<FoodItem[]>;
    saveFoodItem(item: FoodItem, originalImageUri?: string): Promise<FoodItem>;
    updateFoodItem(item: FoodItem, originalImageUri?: string): Promise<FoodItem>;
    getFoodItemById(id: string): Promise<FoodItem | null>;
    getFoodItemByBarcode(barcode: string): Promise<FoodItem | null>;
    getOriginalImageUrl(path: string): Promise<string | null>;
}
