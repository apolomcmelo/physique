import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import FoodScanScreen from '../food/scan';
import { FoodItem } from '../../src/domain/entities/FoodItem';
import { ProductDraft } from '../../src/domain/ports/ProductLookup';
import { resetFoodNutrientsLinkedFlag } from '../../src/domain/use-cases/food/LinkFoodNutrients';

const mockSaveFoodItem = jest.fn();
const mockUpdateFoodItem = jest.fn();
const mockGetFoodItems = jest.fn();
const mockGetFoodItemById = jest.fn();
const mockGetFoodItemByBarcode = jest.fn();
const mockGetCustomNutrients = jest.fn();
const mockCreateCustomNutrient = jest.fn();
const mockFindByBarcode = jest.fn();
const mockConfirmAsync = jest.fn();
const mockAlertAsync = jest.fn();

jest.mock('expo-router', () => ({
    useLocalSearchParams: () => ({}),
}));

jest.mock('expo-camera', () => ({
    CameraView: 'CameraView',
    useCameraPermissions: () => [{ granted: true }, jest.fn()],
}));

jest.mock('expo-image-picker', () => ({
    MediaTypeOptions: { Images: 'Images' },
    launchCameraAsync: jest.fn(),
}));

jest.mock('../../src/adapters/ocr/TesseractOcrAdapter', () => ({
    recognizeNutritionLabel: jest.fn(),
}));

jest.mock('../../src/ui/hooks/useSupabase', () => ({
    useRepositories: () => ({
        foodRepo: {
            getFoodItems: (...args: unknown[]) => mockGetFoodItems(...args),
            saveFoodItem: (...args: unknown[]) => mockSaveFoodItem(...args),
            updateFoodItem: (...args: unknown[]) => mockUpdateFoodItem(...args),
            getFoodItemById: (...args: unknown[]) => mockGetFoodItemById(...args),
            getFoodItemByBarcode: (...args: unknown[]) => mockGetFoodItemByBarcode(...args),
            getOriginalImageUrl: jest.fn(async () => null),
        },
        nutrientCatalogRepo: {
            getCustomNutrients: (...args: unknown[]) => mockGetCustomNutrients(...args),
            createCustomNutrient: (...args: unknown[]) => mockCreateCustomNutrient(...args),
        },
        productLookup: {
            findByBarcode: (...args: unknown[]) => mockFindByBarcode(...args),
        },
    }),
}));

jest.mock('../../src/ui/utils/dialogs', () => ({
    confirmAsync: (...args: unknown[]) => mockConfirmAsync(...args),
    alertAsync: (...args: unknown[]) => mockAlertAsync(...args),
}));

const SAMPLE_DRAFT: ProductDraft = {
    barcode: '7896004009377',
    name: 'Sucrilhos',
    brandOrSource: "Kellogg's",
    ingredients: 'Milho, açúcar',
    columns: [
        { id: 'c100', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' },
        { id: 'cserv', label: 'Por porção', basisAmount: 30, basisUnit: 'g' },
    ],
    nutrients: [
        { nutrientId: 'energy-kcal', label: 'Energia (kcal)', unit: 'kcal', per100g: 347, perServing: 104 },
        { nutrientId: 'proteins', label: 'Proteínas', unit: 'g', per100g: 6.1, perServing: 1.8 },
        { nutrientId: 'salt', label: 'Sal', unit: 'g', per100g: 0.5, perServing: 0.2 },
        { nutrientId: 'sodium', label: 'Sódio', unit: 'mg', per100g: 200, perServing: 60 },
        { nutrientId: null, offKey: 'vitamin-k2', label: 'Vitamin K2', unit: 'µg', per100g: 45, perServing: null },
    ],
};

describe('FoodScanScreen barcode lookup', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        resetFoodNutrientsLinkedFlag();
        mockGetFoodItems.mockResolvedValue([]);
        mockGetFoodItemByBarcode.mockResolvedValue(null);
        mockGetCustomNutrients.mockResolvedValue([]);
        mockSaveFoodItem.mockImplementation(async (item) => item);
        mockAlertAsync.mockResolvedValue(undefined);
    });

    it('looks up a typed barcode on OFF, shows badges & ODbL credit, and creates custom nutrients only on save', async () => {
        const customId = 'custom:33333333-3333-4333-8333-333333333333';
        mockFindByBarcode.mockResolvedValue(SAMPLE_DRAFT);
        mockCreateCustomNutrient.mockResolvedValue({
            id: customId,
            name: 'Vitamin K2',
            defaultUnit: 'µg',
            isCustom: true,
        });

        const { getByText, getAllByText, getByPlaceholderText, queryByText } = render(<FoodScanScreen />);
        await waitFor(() => expect(mockGetCustomNutrients).toHaveBeenCalled());

        fireEvent.press(getByText('Digitar código'));
        fireEvent.changeText(getByPlaceholderText('Ex.: 7896004009377'), '7896004009377');
        fireEvent.press(getByText('Buscar produto'));

        await waitFor(() => {
            expect(getByPlaceholderText('ex: Aveia Quaker').props.value).toBe('Sucrilhos');
        });
        expect(getByPlaceholderText('ex: Quaker').props.value).toBe("Kellogg's");
        expect(getByPlaceholderText('Farinha de aveia, sal...').props.value).toBe('Milho, açúcar');
        expect(getAllByText('Open Food Facts').length).toBeGreaterThan(0);
        expect(getByText('Dados: Open Food Facts (ODbL)')).toBeTruthy();
        expect(getByText('Vitamin K2')).toBeTruthy();
        // Custom nutrient NOT created on lookup
        expect(mockCreateCustomNutrient).not.toHaveBeenCalled();
        // Sodium dropped on EU template
        expect(queryByText('Sódio')).toBeNull();

        // Editing a database value switches its origin to manual
        const badgeCountBefore = getAllByText('Open Food Facts').length;
        fireEvent.changeText(getByPlaceholderText('Valor 2'), '350');
        await waitFor(() => {
            expect(getAllByText('Open Food Facts').length).toBe(badgeCountBefore - 1);
        });

        // Saving creates the custom nutrient for Vitamin K2 and persists barcode
        fireEvent.press(getByText('Salvar Alimento'));
        await waitFor(() => expect(mockSaveFoodItem).toHaveBeenCalledTimes(1));

        expect(mockCreateCustomNutrient).toHaveBeenCalledWith('Vitamin K2', 'µg');
        const saved: FoodItem = mockSaveFoodItem.mock.calls[0][0];
        expect(saved.barcode).toBe('7896004009377');
        expect(saved.nutrients.find((n) => n.label === 'Vitamin K2')?.nutrientId).toBe(customId);
        expect(saved.nutrients.find((n) => n.nutrientId === 'energy-kcal')?.values[0].origin).toBe('manual');
        expect(saved.nutrients.find((n) => n.nutrientId === 'proteins')?.values[0].origin).toBe('database');
    });

    it('shows notice and keeps barcode when product is not found on OFF', async () => {
        mockFindByBarcode.mockResolvedValue(null);

        const { getByText, getByPlaceholderText } = render(<FoodScanScreen />);
        await waitFor(() => expect(mockGetCustomNutrients).toHaveBeenCalled());

        fireEvent.press(getByText('Digitar código'));
        fireEvent.changeText(getByPlaceholderText('Ex.: 7896004009377'), '96385074');
        fireEvent.press(getByText('Buscar produto'));

        await waitFor(() => {
            expect(getByText(/não encontrado no Open Food Facts/i)).toBeTruthy();
        });
        expect(getByPlaceholderText('ex: 7896004009377').props.value).toBe('96385074');
    });

    it('opens an already-saved food item for editing without calling OFF', async () => {
        const existing: FoodItem = {
            id: 'existing-1',
            name: 'Sucrilhos Salvo',
            brandOrSource: "Kellogg's",
            barcode: '7896004009377',
            nutritionColumns: [{ id: '100g', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' }],
            nutrients: [{
                id: 'n1',
                nutrientId: 'proteins',
                label: 'Proteínas',
                values: [{
                    columnId: '100g',
                    amount: 6.1,
                    unit: 'g',
                    dailyValuePercent: null,
                    certainty: 'confirmed',
                    origin: 'database',
                }],
            }],
            ingredients: 'Milho',
            rawOcrText: null,
            originalImagePath: null,
            availableForPlanning: true,
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
        };
        mockGetFoodItemByBarcode.mockResolvedValue(existing);

        const { getByText, getByPlaceholderText } = render(<FoodScanScreen />);
        await waitFor(() => expect(mockGetCustomNutrients).toHaveBeenCalled());

        fireEvent.press(getByText('Digitar código'));
        fireEvent.changeText(getByPlaceholderText('Ex.: 7896004009377'), '7896004009377');
        fireEvent.press(getByText('Buscar produto'));

        await waitFor(() => {
            expect(getByText('Corrigir Alimento')).toBeTruthy();
            expect(getByText(/já está salvo/i)).toBeTruthy();
        });
        expect(getByPlaceholderText('ex: Aveia Quaker').props.value).toBe('Sucrilhos Salvo');
        expect(mockFindByBarcode).not.toHaveBeenCalled();
    });
});
