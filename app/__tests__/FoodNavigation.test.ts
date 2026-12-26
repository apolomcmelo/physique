const mockPush = jest.fn();

jest.mock('expo-router', () => ({
    router: {
        push: (...args: unknown[]) => mockPush(...args),
    },
}));

const { navigateToFoodScan } = require('../food/navigation');

describe('navigateToFoodScan', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('pushes /food/scan without params when called with a non-string argument', () => {
        navigateToFoodScan({ nativeEvent: { target: 1 } });

        expect(mockPush).toHaveBeenCalledWith('/food/scan');
    });

    it('pushes /food/scan without params when called with no argument or an empty string', () => {
        navigateToFoodScan();
        navigateToFoodScan('');

        expect(mockPush).toHaveBeenNthCalledWith(1, '/food/scan');
        expect(mockPush).toHaveBeenNthCalledWith(2, '/food/scan');
    });

    it('pushes /food/scan with id param when called with a non-empty string id', () => {
        const id = '11111111-1111-4111-8111-111111111111';
        navigateToFoodScan(id);

        expect(mockPush).toHaveBeenCalledWith({
            pathname: '/food/scan',
            params: { id },
        });
    });
});
