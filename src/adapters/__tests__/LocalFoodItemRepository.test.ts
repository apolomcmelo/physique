import { FoodItem } from '../../domain/entities/FoodItem';
import { DuplicateBarcodeError } from '../../domain/ports/FoodItemRepository';
import { LocalFoodItemRepository } from '../local/LocalFoodItemRepository';

const mockGetItem = jest.fn();
const mockSetItem = jest.fn();

jest.mock('../local/LocalStorage', () => ({
    getItem: (...args: unknown[]) => mockGetItem(...args),
    setItem: (...args: unknown[]) => mockSetItem(...args),
}));

describe('LocalFoodItemRepository', () => {
    let repository: LocalFoodItemRepository;

    beforeEach(() => {
        jest.clearAllMocks();
        repository = new LocalFoodItemRepository();
    });

    it('migrates and persists legacy macro-only catalog items on read', async () => {
        mockGetItem.mockResolvedValue([{
            id: 'legacy-food',
            name: 'Aveia legada',
            brandOrSource: 'Marca',
            servingSizeGrams: 40,
            calories: 150,
            proteinGrams: 5,
            carbsGrams: 27,
            fatGrams: 3,
            ingredients: 'Aveia',
            rawOcrText: 'Calorias 150 kcal',
            createdAt: '2024-01-01T00:00:00.000Z',
        }]);

        const [item] = await repository.getFoodItems();

        expect(item).toMatchObject({
            id: 'legacy-food',
            name: 'Aveia legada',
            nutritionColumns: [{ id: 'serving', label: 'Porção', basisAmount: 40, basisUnit: 'g' }],
            nutrients: [
                { id: 'energy', label: 'Calorias', values: [expect.objectContaining({ amount: 150, unit: 'kcal' })] },
                { id: 'protein', label: 'Proteínas', values: [expect.objectContaining({ amount: 5, unit: 'g' })] },
                { id: 'carbohydrates', label: 'Carboidratos', values: [expect.objectContaining({ amount: 27, unit: 'g' })] },
                { id: 'total-fat', label: 'Gorduras totais', values: [expect.objectContaining({ amount: 3, unit: 'g' })] },
            ],
            ingredients: 'Aveia',
            rawOcrText: 'Calorias 150 kcal',
            originalImagePath: null,
            availableForPlanning: true,
        });
        expect(item.createdAt).toEqual(new Date('2024-01-01T00:00:00.000Z'));
        expect(mockSetItem).toHaveBeenCalledWith('@physique/food_items', [item]);
    });

    it('does not rewrite already structured catalog items', async () => {
        mockGetItem.mockResolvedValue([{
            id: 'new-food',
            name: 'Novo alimento',
            brandOrSource: null,
            nutritionColumns: [{ id: 'portion', label: 'Porção', basisAmount: null, basisUnit: null }],
            nutrients: [],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
            createdAt: '2024-01-01T00:00:00.000Z',
        }]);

        const [item] = await repository.getFoodItems();

        expect(item.createdAt).toEqual(new Date('2024-01-01T00:00:00.000Z'));
        expect(item.barcode).toBeNull();
        expect(mockSetItem).not.toHaveBeenCalled();
    });

    it('persists barcode, looks up by barcode, and rejects duplicate barcode with DuplicateBarcodeError', async () => {
        let stored: FoodItem[] = [];
        mockGetItem.mockImplementation(async () => stored);
        mockSetItem.mockImplementation(async (_key: string, value: FoodItem[]) => {
            stored = value;
        });

        const first: FoodItem = {
            id: 'food-1',
            name: 'Sucrilhos',
            brandOrSource: "Kellogg's",
            barcode: '7896004009377',
            nutritionColumns: [{ id: '100g', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' }],
            nutrients: [],
            ingredients: null,
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
        };

        await repository.saveFoodItem(first);

        const found = await repository.getFoodItemByBarcode(' 789 6004 009377 ');
        expect(found?.id).toBe('food-1');
        expect(found?.barcode).toBe('7896004009377');
        expect(await repository.getFoodItemByBarcode('96385074')).toBeNull();

        const duplicate: FoodItem = { ...first, id: 'food-2', name: 'Outro' };
        let caught: unknown;
        try {
            await repository.saveFoodItem(duplicate);
        } catch (error) {
            caught = error;
        }
        expect(caught).toBeInstanceOf(DuplicateBarcodeError);
        expect((caught as DuplicateBarcodeError).existingFoodItemId).toBe('food-1');
        expect((caught as DuplicateBarcodeError).barcode).toBe('7896004009377');
    });
});
