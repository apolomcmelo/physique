import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FoodItem } from '../../src/domain/entities/FoodItem';
import { resetFoodNutrientsLinkedFlag } from '../../src/domain/use-cases/food/LinkFoodNutrients';

const mockGetFoodItems = jest.fn();
const mockGetCustomNutrients = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
    router: { push: (...args: unknown[]) => mockPush(...args) },
    useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));

const mockRepositories = {
    foodRepo: {
        getFoodItems: (...args: unknown[]) => mockGetFoodItems(...args),
        updateFoodItem: jest.fn(),
    },
    nutrientCatalogRepo: {
        getCustomNutrients: (...args: unknown[]) => mockGetCustomNutrients(...args),
    },
};

jest.mock('../../src/ui/hooks/useSupabase', () => ({
    useRepositories: () => mockRepositories,
}));

const NutritionScreen = require('../(tabs)/nutrition').default;

const SAMPLE_FOOD: FoodItem = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Aveia em Flocos',
    brandOrSource: 'Quaker',
    barcode: null,
    nutritionColumns: [
        { id: 'c100', label: 'Por 100 g', basisAmount: 100, basisUnit: 'g' },
    ],
    nutrients: [
        {
            id: 'n1',
            nutrientId: 'energy-kcal',
            label: 'Energia',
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

describe('NutritionScreen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        resetFoodNutrientsLinkedFlag();
        mockGetCustomNutrients.mockResolvedValue([]);
    });

    it('renders only one "Importar rótulo" control when the food list is non-empty', async () => {
        mockGetFoodItems.mockResolvedValue([SAMPLE_FOOD]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Aveia em Flocos')).toBeTruthy());
        expect(screen.getAllByText('Importar rótulo')).toHaveLength(1);
    });

    it('navigates to /food/scan without an id param when pressing the empty-state "Importar rótulo" button', async () => {
        mockGetFoodItems.mockResolvedValue([]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Sem alimentos cadastrados')).toBeTruthy());
        const importButtons = screen.getAllByText('Importar rótulo');
        fireEvent.press(importButtons[1], { nativeEvent: {} });

        expect(mockPush).toHaveBeenCalledWith('/food/scan');
    });
});
