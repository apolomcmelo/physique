import AsyncStorage from '@react-native-async-storage/async-storage';
import { LocalNutrientCatalogRepository } from '../local/LocalNutrientCatalogRepository';
import { isValidNutrientCatalogId } from '../../domain/entities/FoodItem';

let mockCurrentUserId: string | null = 'account-a';
const mockRecords = new Map<string, string>();

jest.mock('../../infrastructure/supabase/client', () => ({
    supabase: {
        auth: {
            getUser: async () => ({
                data: { user: mockCurrentUserId ? { id: mockCurrentUserId } : null },
                error: null,
            }),
        },
    },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async (key: string) => mockRecords.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
        mockRecords.set(key, value);
    }),
}));

describe('LocalNutrientCatalogRepository', () => {
    let repo: LocalNutrientCatalogRepository;

    beforeEach(() => {
        jest.clearAllMocks();
        mockRecords.clear();
        mockCurrentUserId = 'account-a';
        repo = new LocalNutrientCatalogRepository();
    });

    it('creates, trims, and persists a custom nutrient with a valid custom:<uuid> id', async () => {
        const created = await repo.createCustomNutrient('  Vitamina K2  ', ' µg ');

        expect(created.isCustom).toBe(true);
        expect(created.name).toBe('Vitamina K2');
        expect(created.defaultUnit).toBe('µg');
        expect(created.id).toMatch(/^custom:/);
        expect(isValidNutrientCatalogId(created.id)).toBe(true);

        const listed = await repo.getCustomNutrients();
        expect(listed).toHaveLength(1);
        expect(listed[0]).toMatchObject({
            id: created.id,
            name: 'Vitamina K2',
            normalizedName: 'vitamina k2',
            defaultUnit: 'µg',
        });
        expect(listed[0].createdAt).toBeInstanceOf(Date);
    });

    it('rejects empty or whitespace-only names', async () => {
        await expect(repo.createCustomNutrient('')).rejects.toThrow('Nutrient name is required');
        await expect(repo.createCustomNutrient('   ')).rejects.toThrow('Nutrient name is required');
        await expect(repo.createCustomNutrient('---')).rejects.toThrow('Nutrient name is required');
    });

    it('returns the built-in entry without storing a custom nutrient when matching a built-in alias', async () => {
        const result = await repo.createCustomNutrient('  Lípidos ', 'g');

        expect(result).toEqual({
            id: 'fat',
            name: 'Lípidos',
            defaultUnit: 'g',
            isCustom: false,
        });
        expect(await repo.getCustomNutrients()).toEqual([]);

        const energyKj = await repo.createCustomNutrient('Valor energético', 'kJ');
        expect(energyKj).toEqual({
            id: 'energy-kj',
            name: 'Energia (kJ)',
            defaultUnit: 'kJ',
            isCustom: false,
        });
        expect(await repo.getCustomNutrients()).toEqual([]);
    });

    it('returns the existing custom entry when creating a duplicate normalized name', async () => {
        const first = await repo.createCustomNutrient('Creatina', 'g');
        const duplicate = await repo.createCustomNutrient('  CREATINA ', 'mg');

        expect(duplicate).toEqual(first);
        expect(await repo.getCustomNutrients()).toHaveLength(1);
    });

    it('isolates custom nutrients per authenticated account and fails closed when signed out', async () => {
        mockRecords.set('@physique/custom_nutrients', JSON.stringify([{ id: 'custom:00000000-0000-4000-8000-000000000099', name: 'Legacy' }]));
        const createdA = await repo.createCustomNutrient('Taurina', 'mg');

        mockCurrentUserId = 'account-b';
        expect(await repo.getCustomNutrients()).toEqual([]);
        const createdB = await repo.createCustomNutrient('Taurina', 'mg');
        expect(createdB.id).not.toBe(createdA.id);

        mockCurrentUserId = 'account-a';
        const listA = await repo.getCustomNutrients();
        expect(listA.map((item) => item.id)).toEqual([createdA.id]);
        expect(AsyncStorage.getItem).not.toHaveBeenCalledWith('@physique/custom_nutrients');

        mockCurrentUserId = null;
        await expect(repo.getCustomNutrients()).rejects.toThrow('No authenticated user');
        await expect(repo.createCustomNutrient('Cafeína', 'mg')).rejects.toThrow('No authenticated user');
    });
});
