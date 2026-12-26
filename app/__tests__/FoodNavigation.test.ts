const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn();

jest.mock('expo-router', () => ({
    router: {
        push: (...args: unknown[]) => mockPush(...args),
        back: (...args: unknown[]) => mockBack(...args),
        replace: (...args: unknown[]) => mockReplace(...args),
        canGoBack: (...args: unknown[]) => mockCanGoBack(...args),
    },
}));

const { navigateToFoodScan, leaveFoodScan } = require('../food/navigation');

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

describe('leaveFoodScan', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('calls router.back() when router.canGoBack() is true', () => {
        mockCanGoBack.mockReturnValue(true);

        leaveFoodScan();

        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('calls router.replace("/(tabs)/nutrition") when router.canGoBack() is false', () => {
        mockCanGoBack.mockReturnValue(false);

        leaveFoodScan();

        expect(mockReplace).toHaveBeenCalledWith('/(tabs)/nutrition');
        expect(mockBack).not.toHaveBeenCalled();
    });
});
