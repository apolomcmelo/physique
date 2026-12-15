import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import FoodScanScreen from '../food/scan';
import { resetFoodNutrientsLinkedFlag } from '../../src/domain/use-cases/food/LinkFoodNutrients';

const mockSaveFoodItem = jest.fn();
const mockUpdateFoodItem = jest.fn();
const mockGetFoodItems = jest.fn();
const mockGetFoodItemById = jest.fn();
const mockGetCustomNutrients = jest.fn();
const mockCreateCustomNutrient = jest.fn();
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
            getOriginalImageUrl: jest.fn(),
        },
        nutrientCatalogRepo: {
            getCustomNutrients: (...args: unknown[]) => mockGetCustomNutrients(...args),
            createCustomNutrient: (...args: unknown[]) => mockCreateCustomNutrient(...args),
        },
    }),
}));

jest.mock('../../src/ui/utils/dialogs', () => ({
    confirmAsync: (...args: unknown[]) => mockConfirmAsync(...args),
    alertAsync: (...args: unknown[]) => mockAlertAsync(...args),
}));

describe('FoodScanScreen template switching and nutrient picker', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        resetFoodNutrientsLinkedFlag();
        mockGetFoodItems.mockResolvedValue([]);
        mockGetCustomNutrients.mockResolvedValue([]);
        mockSaveFoodItem.mockImplementation(async (item) => item);
        mockAlertAsync.mockResolvedValue(undefined);
    });

    it('starts with the UE template and switches directly when no values are typed', async () => {
        const { getByText, queryByText, getAllByPlaceholderText } = render(<FoodScanScreen />);
        await waitFor(() => expect(mockGetCustomNutrients).toHaveBeenCalled());

        expect(getByText('Energia (kJ)')).toBeTruthy();
        expect(getByText('Lípidos')).toBeTruthy();
        expect(getByText('Sal')).toBeTruthy();
        expect(getAllByPlaceholderText('% VR').length).toBeGreaterThan(0);

        fireEvent.press(getByText('Brasil'));

        await waitFor(() => {
            expect(getByText('Valor energético')).toBeTruthy();
            expect(getByText('Sódio')).toBeTruthy();
        });
        expect(queryByText('Sal')).toBeNull();
        expect(mockConfirmAsync).not.toHaveBeenCalled();
        expect(getAllByPlaceholderText('% VD').length).toBeGreaterThan(0);
    });

    it('asks before switching templates when values are typed and keeps name, brand and ingredients on confirm', async () => {
        mockConfirmAsync.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

        const { getByText, getByPlaceholderText, queryByText } = render(<FoodScanScreen />);
        await waitFor(() => expect(mockGetCustomNutrients).toHaveBeenCalled());

        fireEvent.changeText(getByPlaceholderText('ex: Aveia Quaker'), 'Iogurte');
        fireEvent.changeText(getByPlaceholderText('ex: Quaker'), 'Marca X');
        fireEvent.changeText(getByPlaceholderText('Farinha de aveia, sal...'), 'Leite');
        fireEvent.changeText(getByPlaceholderText('Valor 2'), '120');

        // First attempt: user cancels
        fireEvent.press(getByText('Brasil'));
        await waitFor(() => expect(mockConfirmAsync).toHaveBeenCalledTimes(1));
        expect(getByText('Lípidos')).toBeTruthy();
        expect(getByPlaceholderText('Valor 2').props.value).toBe('120');

        // Second attempt: user confirms
        fireEvent.press(getByText('Brasil'));
        await waitFor(() => {
            expect(mockConfirmAsync).toHaveBeenCalledTimes(2);
            expect(getByText('Gorduras totais')).toBeTruthy();
        });
        expect(queryByText('Lípidos')).toBeNull();
        expect(getByPlaceholderText('ex: Aveia Quaker').props.value).toBe('Iogurte');
        expect(getByPlaceholderText('ex: Quaker').props.value).toBe('Marca X');
        expect(getByPlaceholderText('Farinha de aveia, sal...').props.value).toBe('Leite');
    });

    it('creates a custom nutrient via the picker and saves nutrientIds on the food item', async () => {
        const customId = 'custom:22222222-2222-4222-8222-222222222222';
        mockCreateCustomNutrient.mockResolvedValue({
            id: customId,
            name: 'Vitamina K2',
            defaultUnit: null,
            isCustom: true,
        });

        const { getByText, getByPlaceholderText } = render(<FoodScanScreen />);
        await waitFor(() => expect(mockGetCustomNutrients).toHaveBeenCalled());

        fireEvent.changeText(getByPlaceholderText('ex: Aveia Quaker'), 'Queijo Curado');
        fireEvent.changeText(getByPlaceholderText('Valor 2'), '350');

        fireEvent.press(getByText('+ Adicionar nutriente'));
        fireEvent.changeText(
            getByPlaceholderText('Buscar nutriente (ex.: Vitamina C, Sódio, Lípidos)'),
            'Vitamina K2',
        );
        fireEvent.press(getByText('Criar «Vitamina K2»'));

        await waitFor(() => {
            expect(mockCreateCustomNutrient).toHaveBeenCalledWith('Vitamina K2', null);
            expect(getByText('Vitamina K2')).toBeTruthy();
        });

        fireEvent.press(getByText('Salvar Alimento'));

        await waitFor(() => expect(mockSaveFoodItem).toHaveBeenCalledTimes(1));
        const savedFood = mockSaveFoodItem.mock.calls[0][0];
        expect(savedFood.nutrients.find((n: { label: string }) => n.label === 'Energia (kcal)')?.nutrientId).toBe('energy-kcal');
        expect(savedFood.nutrients.find((n: { label: string }) => n.label === 'Vitamina K2')?.nutrientId).toBe(customId);
    });
});
