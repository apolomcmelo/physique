import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { resetFoodNutrientsLinkedFlag } from '../../src/domain/use-cases/food/LinkFoodNutrients';

const mockGetCustomNutrients = jest.fn();
const mockGetFoodItems = jest.fn();
const mockLeaveFoodScan = jest.fn();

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

const mockRepositories = {
    foodRepo: {
        getFoodItems: (...args: unknown[]) => mockGetFoodItems(...args),
        saveFoodItem: jest.fn(),
        updateFoodItem: jest.fn(),
        getFoodItemById: jest.fn(),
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

jest.mock('../food/navigation', () => ({
    leaveFoodScan: (...args: unknown[]) => mockLeaveFoodScan(...args),
}));

const FoodScanScreen = require('../food/scan').default;

describe('FoodScanScreen back navigation', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        resetFoodNutrientsLinkedFlag();
        mockGetFoodItems.mockResolvedValue([]);
        mockGetCustomNutrients.mockResolvedValue([]);
    });

    it('renders a "Voltar" button that calls leaveFoodScan when pressed', async () => {
        render(<FoodScanScreen />);
        await waitFor(() => expect(mockGetCustomNutrients).toHaveBeenCalled());

        const backButton = screen.getByText(/Voltar/);
        expect(backButton).toBeTruthy();

        fireEvent.press(backButton);
        expect(mockLeaveFoodScan).toHaveBeenCalledTimes(1);
    });
});
