import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import FoodScanScreen from '../food/scan';
import { recognizeNutritionLabel } from '../../src/adapters/ocr/TesseractOcrAdapter';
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
    launchImageLibraryAsync: jest.fn(),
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

const mockLaunchImageLibrary = jest.mocked(ImagePicker.launchImageLibraryAsync);
const mockRecognize = jest.mocked(recognizeNutritionLabel);

beforeEach(() => {
    jest.clearAllMocks();
    resetFoodNutrientsLinkedFlag();
    mockGetFoodItems.mockResolvedValue([]);
    mockGetCustomNutrients.mockResolvedValue([]);
    mockGetFoodItemByBarcode.mockResolvedValue(null);
    mockConfirmAsync.mockResolvedValue(true);
    mockAlertAsync.mockResolvedValue(undefined);
});

describe('FoodScanScreen — Ler ingredientes (foto)', () => {
    it('picks a photo, opens the crop modal, runs OCR on confirm, fills Ingredientes, and keeps nutrients untouched', async () => {
        mockLaunchImageLibrary.mockResolvedValue({
            canceled: false,
            assets: [{ uri: 'file:///original-label.png' }],
        } as unknown as ImagePicker.ImagePickerResult);
        mockRecognize.mockResolvedValue({
            rawText: 'Ingredientes: Farinha de aveia, sal.\nContém glúten.',
            ingredients: 'Farinha de aveia, sal. Contém glúten.',
        });

        const screen = render(<FoodScanScreen />);

        fireEvent.changeText(screen.getByPlaceholderText('ex: Aveia Quaker'), 'Aveia');
        fireEvent.changeText(screen.getByPlaceholderText('Valor 1'), '1500');

        fireEvent.press(screen.getByText('Ler ingredientes (foto)'));

        await waitFor(() => {
            expect(screen.getByText('Recortar ingredientes')).toBeTruthy();
        });

        fireEvent.press(screen.getByText('Confirmar recorte'));

        await waitFor(() => {
            expect(screen.getByPlaceholderText('Farinha de aveia, sal...').props.value).toBe(
                'Farinha de aveia, sal. Contém glúten.',
            );
        });

        expect(mockRecognize).toHaveBeenCalledTimes(1);
        expect(screen.getByText('Imagem original do rótulo')).toBeTruthy();
        expect(screen.getByPlaceholderText('ex: Aveia Quaker').props.value).toBe('Aveia');
        expect(screen.getByPlaceholderText('Valor 1').props.value).toBe('1500');
    });

    it('asks before overwriting existing typed ingredients and keeps them when cancelled', async () => {
        mockLaunchImageLibrary.mockResolvedValue({
            canceled: false,
            assets: [{ uri: 'file:///label-2.png' }],
        } as unknown as ImagePicker.ImagePickerResult);
        mockRecognize.mockResolvedValue({
            rawText: 'Ingredientes: Açúcar, cacau.',
            ingredients: 'Açúcar, cacau.',
        });
        mockConfirmAsync.mockResolvedValue(false);

        const screen = render(<FoodScanScreen />);

        fireEvent.changeText(
            screen.getByPlaceholderText('Farinha de aveia, sal...'),
            'Texto digitado antes',
        );

        fireEvent.press(screen.getByText('Ler ingredientes (foto)'));
        await waitFor(() => {
            expect(screen.getByText('Confirmar recorte')).toBeTruthy();
        });
        fireEvent.press(screen.getByText('Confirmar recorte'));

        await waitFor(() => {
            expect(mockConfirmAsync).toHaveBeenCalledTimes(1);
        });

        expect(screen.getByPlaceholderText('Farinha de aveia, sal...').props.value).toBe(
            'Texto digitado antes',
        );
    });

    it('falls back to trimmed rawText when the cropped image omits the "Ingredientes:" prefix', async () => {
        mockLaunchImageLibrary.mockResolvedValue({
            canceled: false,
            assets: [{ uri: 'file:///tight-crop.png' }],
        } as unknown as ImagePicker.ImagePickerResult);
        mockRecognize.mockResolvedValue({
            rawText: '  Leite integral, fermento lácteo.  ',
            ingredients: null,
        });

        const screen = render(<FoodScanScreen />);

        fireEvent.press(screen.getByText('Ler ingredientes (foto)'));
        await waitFor(() => {
            expect(screen.getByText('Confirmar recorte')).toBeTruthy();
        });
        fireEvent.press(screen.getByText('Confirmar recorte'));

        await waitFor(() => {
            expect(screen.getByPlaceholderText('Farinha de aveia, sal...').props.value).toBe(
                'Leite integral, fermento lácteo.',
            );
        });
    });
});
