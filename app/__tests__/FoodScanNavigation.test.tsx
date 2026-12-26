import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FoodItem } from '../../src/domain/entities/FoodItem';
import { DuplicateBarcodeError } from '../../src/domain/ports/FoodItemRepository';
import { resetFoodNutrientsLinkedFlag } from '../../src/domain/use-cases/food/LinkFoodNutrients';

const mockGetCustomNutrients = jest.fn();
const mockGetFoodItems = jest.fn();
const mockGetFoodItemById = jest.fn();
const mockSaveFoodItem = jest.fn();
const mockUpdateFoodItem = jest.fn();
const mockAlertAsync = jest.fn();
const mockLeaveFoodScan = jest.fn();
let mockSearchParams: { id?: string } = {};

jest.mock('expo-router', () => ({
    useLocalSearchParams: () => mockSearchParams,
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

const mockRepositories = {
    foodRepo: {
        getFoodItems: (...args: unknown[]) => mockGetFoodItems(...args),
        saveFoodItem: (...args: unknown[]) => mockSaveFoodItem(...args),
        updateFoodItem: (...args: unknown[]) => mockUpdateFoodItem(...args),
        getFoodItemById: (...args: unknown[]) => mockGetFoodItemById(...args),
        getFoodItemByBarcode: jest.fn(),
        getOriginalImageUrl: jest.fn(async () => null),
    },
    nutrientCatalogRepo: {
        getCustomNutrients: (...args: unknown[]) => mockGetCustomNutrients(...args),
        createCustomNutrient: jest.fn(),
    },
    productLookup: {
        findByBarcode: jest.fn(),
    },
};

jest.mock('../../src/ui/hooks/useSupabase', () => ({
    useRepositories: () => mockRepositories,
}));

jest.mock('../../src/ui/utils/dialogs', () => ({
    confirmAsync: jest.fn(),
    alertAsync: (...args: unknown[]) => mockAlertAsync(...args),
}));

jest.mock('../food/navigation', () => ({
    leaveFoodScan: (...args: unknown[]) => mockLeaveFoodScan(...args),
}));

const FoodScanScreen = require('../food/scan').default;

const EXISTING_FOOD: FoodItem = {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Aveia Quaker',
    brandOrSource: 'Quaker',
    barcode: '7896004009377',
    nutritionColumns: [
        { id: 'c100', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' },
    ],
    nutrients: [
        {
            id: 'n1',
            nutrientId: 'energy-kcal',
            label: 'Energia (kcal)',
            values: [
                {
                    columnId: 'c100',
                    amount: 370,
                    unit: 'kcal',
                    dailyValuePercent: null,
                    certainty: 'confirmed',
                    origin: 'label',
                },
            ],
        },
    ],
    ingredients: 'Aveia integral',
    rawOcrText: null,
    originalImagePath: null,
    availableForPlanning: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
};

describe('FoodScanScreen navigation', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        resetFoodNutrientsLinkedFlag();
        mockSearchParams = {};
        mockGetFoodItems.mockResolvedValue([]);
        mockGetCustomNutrients.mockResolvedValue([]);
        mockGetFoodItemById.mockResolvedValue(null);
        mockSaveFoodItem.mockImplementation(async (item: FoodItem) => item);
        mockUpdateFoodItem.mockImplementation(async (item: FoodItem) => item);
        mockAlertAsync.mockResolvedValue(undefined);
    });

    it('renders a "Voltar" button that calls leaveFoodScan when pressed', async () => {
        render(<FoodScanScreen />);
        await waitFor(() => expect(mockGetCustomNutrients).toHaveBeenCalled());

        const backButton = screen.getByText(/Voltar/);
        expect(backButton).toBeTruthy();

        fireEvent.press(backButton);
        expect(mockLeaveFoodScan).toHaveBeenCalledTimes(1);
    });

    it('calls leaveFoodScan after the "Salvo" alert when saving a new item', async () => {
        let resolveAlert!: () => void;
        mockAlertAsync.mockImplementation(() => new Promise<void>((resolve) => {
            resolveAlert = resolve;
        }));

        render(<FoodScanScreen />);
        await waitFor(() => expect(mockGetCustomNutrients).toHaveBeenCalled());

        fireEvent.changeText(screen.getByPlaceholderText('ex: Aveia Quaker'), 'Granola');
        fireEvent.press(screen.getByText('Salvar Alimento'));

        await waitFor(() => expect(mockAlertAsync).toHaveBeenCalledWith('Salvo', 'Granola salvo com sucesso!'));
        expect(mockLeaveFoodScan).not.toHaveBeenCalled();

        resolveAlert();
        await waitFor(() => expect(mockLeaveFoodScan).toHaveBeenCalledTimes(1));
    });

    it('calls leaveFoodScan after the "Salvo" alert when saving a correction', async () => {
        mockSearchParams = { id: EXISTING_FOOD.id };
        mockGetFoodItemById.mockResolvedValue(EXISTING_FOOD);

        render(<FoodScanScreen />);
        await waitFor(() => {
            expect(screen.getByPlaceholderText('ex: Aveia Quaker').props.value).toBe('Aveia Quaker');
        });

        fireEvent.press(screen.getByText('Salvar Correções'));

        await waitFor(() => expect(mockAlertAsync).toHaveBeenCalledWith('Salvo', 'Aveia Quaker salvo com sucesso!'));
        expect(mockUpdateFoodItem).toHaveBeenCalledTimes(1);
        expect(mockLeaveFoodScan).toHaveBeenCalledTimes(1);
    });

    it('does not call leaveFoodScan on DuplicateBarcodeError', async () => {
        mockSaveFoodItem.mockRejectedValue(
            new DuplicateBarcodeError('7896004009377', EXISTING_FOOD.id),
        );
        mockGetFoodItemById.mockResolvedValue(EXISTING_FOOD);

        render(<FoodScanScreen />);
        await waitFor(() => expect(mockGetCustomNutrients).toHaveBeenCalled());

        fireEvent.changeText(screen.getByPlaceholderText('ex: Aveia Quaker'), 'Granola');
        fireEvent.press(screen.getByText('Salvar Alimento'));

        await waitFor(() => {
            expect(mockAlertAsync).toHaveBeenCalledWith(
                'Código já cadastrado',
                'Este código de barras já pertence a um alimento salvo.',
            );
        });
        expect(mockLeaveFoodScan).not.toHaveBeenCalled();
    });
});
