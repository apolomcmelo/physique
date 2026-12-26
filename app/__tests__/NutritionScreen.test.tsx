import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { FoodItem } from '../../src/domain/entities/FoodItem';
import { resetFoodNutrientsLinkedFlag } from '../../src/domain/use-cases/food/LinkFoodNutrients';

const mockGetFoodItems = jest.fn();
const mockGetCustomNutrients = jest.fn();
const mockPush = jest.fn();

jest.mock('@expo/vector-icons/Ionicons', () => () => null);

let mockFocusCallback: (() => void) | null = null;

jest.mock('expo-router', () => ({
    router: { push: (...args: unknown[]) => mockPush(...args) },
    useFocusEffect: (callback: () => void) => {
        mockFocusCallback = callback;
        require('react').useEffect(callback, [callback]);
    },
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

const INCOMPLETE_FOOD: FoodItem = {
    ...SAMPLE_FOOD,
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Granola',
    brandOrSource: null,
    ingredients: null,
    nutritionColumns: [
        { id: 'c1', label: 'Porção', basisAmount: null, basisUnit: null },
    ],
    nutrients: [],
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

    it('hides the expand/collapse-all control when there are no foods', async () => {
        mockGetFoodItems.mockResolvedValue([]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Sem alimentos cadastrados')).toBeTruthy());
        expect(screen.queryByText('Expandir todos')).toBeNull();
        expect(screen.queryByText('Recolher todos')).toBeNull();
    });

    it('hides the sort button when there are no foods', async () => {
        mockGetFoodItems.mockResolvedValue([]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Sem alimentos cadastrados')).toBeTruthy());
        expect(screen.queryByText(/^Nome [AZ]→[AZ]$/)).toBeNull();
    });

    it('shows only the food name while an item is collapsed', async () => {
        mockGetFoodItems.mockResolvedValue([SAMPLE_FOOD]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Aveia em Flocos')).toBeTruthy());
        expect(screen.queryByText('Quaker')).toBeNull();
        expect(screen.queryByText(/^Energia 370 kcal/)).toBeNull();
        expect(screen.queryByText('Ingredientes: Aveia integral')).toBeNull();
        expect(screen.queryByText('Corrigir rótulo')).toBeNull();
    });

    it('expands an item when its name is pressed and collapses it on the next press', async () => {
        mockGetFoodItems.mockResolvedValue([SAMPLE_FOOD]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Aveia em Flocos')).toBeTruthy());
        const header = screen.getByTestId(`food-item-header-${SAMPLE_FOOD.id}`);
        expect(header).toHaveAccessibilityState({ expanded: false });

        fireEvent.press(screen.getByText('Aveia em Flocos'));

        expect(screen.getByText('Quaker')).toBeTruthy();
        expect(screen.getByText('Ingredientes: Aveia integral')).toBeTruthy();
        expect(screen.getByText('Corrigir rótulo')).toBeTruthy();
        expect(header).toHaveAccessibilityState({ expanded: true });

        fireEvent.press(screen.getByText('Aveia em Flocos'));

        expect(screen.queryByText('Corrigir rótulo')).toBeNull();
        expect(header).toHaveAccessibilityState({ expanded: false });
    });

    it('marks collapsed items whose nutrition table is incomplete', async () => {
        mockGetFoodItems.mockResolvedValue([SAMPLE_FOOD, INCOMPLETE_FOOD]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Granola')).toBeTruthy());
        const markers = screen.getAllByLabelText('Tabela incompleta');
        expect(markers).toHaveLength(1);
        expect(within(screen.getByTestId(`food-item-header-${INCOMPLETE_FOOD.id}`))
            .getByLabelText('Tabela incompleta')).toBeTruthy();
    });

    it('expands every item with "Expandir todos" and then offers "Recolher todos"', async () => {
        mockGetFoodItems.mockResolvedValue([SAMPLE_FOOD, INCOMPLETE_FOOD]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Expandir todos')).toBeTruthy());
        fireEvent.press(screen.getByText('Expandir todos'));

        expect(screen.getAllByText('Corrigir rótulo')).toHaveLength(2);
        expect(screen.getByText('Recolher todos')).toBeTruthy();
        expect(screen.queryByText('Expandir todos')).toBeNull();
    });

    it('collapses every item with "Recolher todos"', async () => {
        mockGetFoodItems.mockResolvedValue([SAMPLE_FOOD, INCOMPLETE_FOOD]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Expandir todos')).toBeTruthy());
        fireEvent.press(screen.getByText('Expandir todos'));
        fireEvent.press(screen.getByText('Recolher todos'));

        expect(screen.queryByText('Corrigir rótulo')).toBeNull();
        expect(screen.getByText('Expandir todos')).toBeTruthy();
    });

    it('offers "Recolher todos" only once every item is expanded by hand', async () => {
        mockGetFoodItems.mockResolvedValue([SAMPLE_FOOD, INCOMPLETE_FOOD]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Expandir todos')).toBeTruthy());
        fireEvent.press(screen.getByText('Aveia em Flocos'));
        expect(screen.getByText('Expandir todos')).toBeTruthy();

        fireEvent.press(screen.getByText('Granola'));
        expect(screen.getByText('Recolher todos')).toBeTruthy();
    });

    it('collapses every item again when the screen regains focus', async () => {
        mockGetFoodItems.mockResolvedValue([SAMPLE_FOOD]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Aveia em Flocos')).toBeTruthy());
        fireEvent.press(screen.getByText('Aveia em Flocos'));
        expect(screen.getByText('Corrigir rótulo')).toBeTruthy();

        await act(async () => { mockFocusCallback!(); });

        await waitFor(() => expect(screen.getByText('Aveia em Flocos')).toBeTruthy());
        expect(screen.queryByText('Corrigir rótulo')).toBeNull();
    });

    it('opens sorted A→Z with the current order on the button', async () => {
        mockGetFoodItems.mockResolvedValue([INCOMPLETE_FOOD, SAMPLE_FOOD]);

        render(<NutritionScreen />);

        await waitFor(() => expect(screen.getByText('Nome A→Z')).toBeTruthy());
        expect(screen.getAllByTestId(/^food-item-header-/).map((header) => header.props.testID)).toEqual([
            `food-item-header-${SAMPLE_FOOD.id}`,
            `food-item-header-${INCOMPLETE_FOOD.id}`,
        ]);
        expect(screen.getByLabelText('Ordenar por nome, A a Z')).toBeTruthy();
    });

    it('toggles between A→Z and Z→A', async () => {
        mockGetFoodItems.mockResolvedValue([INCOMPLETE_FOOD, SAMPLE_FOOD]);
        const headerIds = () =>
            screen.getAllByTestId(/^food-item-header-/).map((header) => header.props.testID);
        const aveia = `food-item-header-${SAMPLE_FOOD.id}`;
        const granola = `food-item-header-${INCOMPLETE_FOOD.id}`;

        render(<NutritionScreen />);
        await waitFor(() => expect(screen.getByText('Nome A→Z')).toBeTruthy());

        fireEvent.press(screen.getByText('Nome A→Z'));
        expect(headerIds()).toEqual([granola, aveia]);
        expect(screen.getByText('Nome Z→A')).toBeTruthy();
        expect(screen.getByLabelText('Ordenar por nome, Z a A')).toBeTruthy();

        fireEvent.press(screen.getByText('Nome Z→A'));
        expect(headerIds()).toEqual([aveia, granola]);
        expect(screen.getByText('Nome A→Z')).toBeTruthy();
    });

    it('keeps expanded items open after sorting', async () => {
        mockGetFoodItems.mockResolvedValue([INCOMPLETE_FOOD, SAMPLE_FOOD]);

        render(<NutritionScreen />);
        await waitFor(() => expect(screen.getByText('Nome A→Z')).toBeTruthy());

        fireEvent.press(screen.getByText('Aveia em Flocos'));
        fireEvent.press(screen.getByText('Nome A→Z'));

        expect(screen.getByText('Ingredientes: Aveia integral')).toBeTruthy();
    });

    it('resets to A→Z when the screen regains focus', async () => {
        mockGetFoodItems.mockResolvedValue([INCOMPLETE_FOOD, SAMPLE_FOOD]);

        render(<NutritionScreen />);
        await waitFor(() => expect(screen.getByText('Nome A→Z')).toBeTruthy());

        fireEvent.press(screen.getByText('Nome A→Z'));
        expect(screen.getByText('Nome Z→A')).toBeTruthy();

        await act(async () => { mockFocusCallback!(); });

        await waitFor(() => expect(screen.getByText('Nome A→Z')).toBeTruthy());
        expect(screen.getAllByTestId(/^food-item-header-/).map((header) => header.props.testID)).toEqual([
            `food-item-header-${SAMPLE_FOOD.id}`,
            `food-item-header-${INCOMPLETE_FOOD.id}`,
        ]);
    });
});
