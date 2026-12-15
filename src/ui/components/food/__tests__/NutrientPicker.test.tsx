import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { CustomNutrient } from '../../../../domain/entities/NutrientCatalog';
import { NutrientPickerModal, searchNutrientOptions } from '../NutrientPickerModal';

const customNutrients: CustomNutrient[] = [
    {
        id: 'custom:11111111-1111-4111-8111-111111111111',
        name: 'Vitamina K2',
        normalizedName: 'vitamina k2',
        defaultUnit: 'µg',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
    },
];

describe('searchNutrientOptions', () => {
    it('displays EU names in eu locale and BR names in br locale, while searching all aliases', () => {
        const euResults = searchNutrientOptions('gorduras totais', 'eu', [], new Set());
        expect(euResults.options[0]).toMatchObject({
            id: 'fat',
            label: 'Lípidos',
            defaultUnit: 'g',
            isCustom: false,
        });

        const brResults = searchNutrientOptions('lípidos', 'br', [], new Set());
        expect(brResults.options[0]).toMatchObject({
            id: 'fat',
            label: 'Gorduras totais',
            defaultUnit: 'g',
            isCustom: false,
        });
    });

    it('includes custom nutrients and excludes already-used ids', () => {
        const result = searchNutrientOptions('vitamina k2', 'eu', customNutrients, new Set());
        expect(result.options).toEqual([
            expect.objectContaining({
                id: 'custom:11111111-1111-4111-8111-111111111111',
                label: 'Vitamina K2',
                defaultUnit: 'µg',
                isCustom: true,
            }),
        ]);
        expect(result.canCreate).toBe(false);

        const excluded = searchNutrientOptions(
            'proteina',
            'eu',
            customNutrients,
            new Set(['proteins']),
        );
        expect(excluded.options.some((o) => o.id === 'proteins')).toBe(false);
    });

    it('enables creating a custom nutrient only when no built-in alias or custom nutrient matches exactly', () => {
        expect(searchNutrientOptions('Creatina', 'eu', customNutrients, new Set()).canCreate).toBe(true);
        expect(searchNutrientOptions('Lípidos', 'eu', customNutrients, new Set()).canCreate).toBe(false);
        expect(searchNutrientOptions('Vitamina K2', 'eu', customNutrients, new Set()).canCreate).toBe(false);
        expect(searchNutrientOptions('   ', 'eu', customNutrients, new Set()).canCreate).toBe(false);
    });
});

describe('NutrientPickerModal', () => {
    it('filters by alias and calls onSelect with catalog defaultUnit', () => {
        const onSelect = jest.fn();
        const onCreateCustom = jest.fn();
        const onClose = jest.fn();

        const { getByPlaceholderText, getByText } = render(
            <NutrientPickerModal
                visible
                locale="eu"
                customNutrients={customNutrients}
                excludedIds={new Set()}
                onSelect={onSelect}
                onCreateCustom={onCreateCustom}
                onClose={onClose}
            />,
        );

        fireEvent.changeText(
            getByPlaceholderText('Buscar nutriente (ex.: Vitamina C, Sódio, Lípidos)'),
            'vitamina c',
        );
        fireEvent.press(getByText('Vitamina C'));

        expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({
            id: 'vitamin-c',
            label: 'Vitamina C',
            defaultUnit: 'mg',
            isCustom: false,
        }));
    });

    it('offers "Criar «texto»" for an unknown nutrient and calls onCreateCustom', async () => {
        const onSelect = jest.fn();
        const onCreateCustom = jest.fn().mockResolvedValue(undefined);
        const onClose = jest.fn();

        const { getByPlaceholderText, getByText } = render(
            <NutrientPickerModal
                visible
                locale="eu"
                customNutrients={customNutrients}
                excludedIds={new Set()}
                onSelect={onSelect}
                onCreateCustom={onCreateCustom}
                onClose={onClose}
            />,
        );

        fireEvent.changeText(
            getByPlaceholderText('Buscar nutriente (ex.: Vitamina C, Sódio, Lípidos)'),
            'Beta-alanina',
        );
        fireEvent.press(getByText('Criar «Beta-alanina»'));

        await waitFor(() => {
            expect(onCreateCustom).toHaveBeenCalledWith('Beta-alanina');
        });
    });
});
