import { FoodItem } from '../../src/domain/entities/FoodItem';
import { sortFoodsByName } from '../food/sort';

function food(id: string, name: string): FoodItem {
    return {
        id,
        name,
        brandOrSource: null,
        barcode: null,
        nutritionColumns: [],
        nutrients: [],
        ingredients: null,
        rawOcrText: null,
        originalImagePath: null,
        availableForPlanning: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
    };
}

const names = (items: FoodItem[]) => items.map((item) => item.name);

describe('sortFoodsByName', () => {
    const input = [food('1', 'banana'), food('2', 'Açaí'), food('3', 'abacate')];

    it('sorts ascending ignoring case and accents', () => {
        expect(names(sortFoodsByName(input, 'asc'))).toEqual(['abacate', 'Açaí', 'banana']);
    });

    it('sorts descending as the reverse order', () => {
        expect(names(sortFoodsByName(input, 'desc'))).toEqual(['banana', 'Açaí', 'abacate']);
    });

    it('orders numbers inside names numerically', () => {
        const items = [food('1', 'Pão 10'), food('2', 'Pão 2')];
        expect(names(sortFoodsByName(items, 'asc'))).toEqual(['Pão 2', 'Pão 10']);
    });

    it('keeps input order for equal names and does not mutate the input', () => {
        const items = [food('1', 'Arroz'), food('2', 'arroz'), food('3', 'Aveia')];
        const snapshot = [...items];

        const sorted = sortFoodsByName(items, 'asc');

        expect(sorted.map((item) => item.id)).toEqual(['1', '2', '3']);
        expect(items).toEqual(snapshot);
        expect(sorted).not.toBe(items);
    });
});
