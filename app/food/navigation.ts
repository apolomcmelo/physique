import { router } from 'expo-router';

export function navigateToFoodScan(foodItemId?: string) {
    const id = typeof foodItemId === 'string' && foodItemId.trim().length > 0
        ? foodItemId
        : undefined;
    router.push(id
        ? { pathname: '/food/scan', params: { id } }
        : '/food/scan');
}

export function leaveFoodScan() {
    if (router.canGoBack()) {
        router.back();
    } else {
        router.replace('/(tabs)/nutrition');
    }
}
