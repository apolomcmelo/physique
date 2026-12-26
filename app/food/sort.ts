import { FoodItem } from '../../src/domain/entities/FoodItem';

export type SortDirection = 'asc' | 'desc';

export function sortFoodsByName(foods: readonly FoodItem[], direction: SortDirection): FoodItem[] {
    const sign = direction === 'asc' ? 1 : -1;
    return [...foods].sort(
        (a, b) => sign * a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base', numeric: true }),
    );
}
