import { SupabaseNutrientCatalogRepository } from '../supabase/SupabaseNutrientCatalogRepository';

const mockFrom = jest.fn();
const mockRequireAuthUserId = jest.fn();

jest.mock('../../infrastructure/supabase/client', () => ({
    supabase: {
        from: (...args: unknown[]) => mockFrom(...args),
    },
}));

jest.mock('../supabase/currentAuthUser', () => ({
    requireAuthUserId: (...args: unknown[]) => mockRequireAuthUserId(...args),
}));

interface ChainOptions {
    orderResult?: { data: unknown; error: unknown };
    maybeSingleResult?: { data: unknown; error: unknown };
    singleResult?: { data: unknown; error: unknown };
}

function buildChain(options: ChainOptions = {}) {
    const chain: Record<string, jest.Mock> = {};
    chain.select = jest.fn().mockReturnValue(chain);
    chain.eq = jest.fn().mockReturnValue(chain);
    chain.order = jest.fn().mockResolvedValue(options.orderResult ?? { data: [], error: null });
    chain.insert = jest.fn().mockReturnValue(chain);
    chain.maybeSingle = jest.fn().mockResolvedValue(options.maybeSingleResult ?? { data: null, error: null });
    chain.single = jest.fn().mockResolvedValue(options.singleResult ?? { data: null, error: null });
    return chain;
}

const sampleRow = {
    id: '11111111-1111-4111-8111-111111111111',
    user_id: 'user-1',
    name: 'Vitamina K2',
    normalized_name: 'vitamina k2',
    default_unit: 'µg',
    created_at: '2026-01-01T00:00:00.000Z',
};

describe('SupabaseNutrientCatalogRepository', () => {
    let repo: SupabaseNutrientCatalogRepository;

    beforeEach(() => {
        jest.clearAllMocks();
        mockRequireAuthUserId.mockResolvedValue('user-1');
        repo = new SupabaseNutrientCatalogRepository();
    });

    it('lists and maps custom nutrients with custom:<uuid> ids', async () => {
        const chain = buildChain({ orderResult: { data: [sampleRow], error: null } });
        mockFrom.mockReturnValue(chain);

        const result = await repo.getCustomNutrients();

        expect(mockFrom).toHaveBeenCalledWith('custom_nutrients');
        expect(result).toEqual([{
            id: 'custom:11111111-1111-4111-8111-111111111111',
            name: 'Vitamina K2',
            normalizedName: 'vitamina k2',
            defaultUnit: 'µg',
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
        }]);
    });

    it('throws when listing custom nutrients fails', async () => {
        mockFrom.mockReturnValue(buildChain({ orderResult: { data: null, error: { message: 'db down' } } }));

        await expect(repo.getCustomNutrients()).rejects.toThrow('Failed to get custom nutrients: db down');
    });

    it('rejects empty names', async () => {
        await expect(repo.createCustomNutrient('   ')).rejects.toThrow('Nutrient name is required');
        expect(mockFrom).not.toHaveBeenCalled();
    });

    it('returns a built-in entry without querying or inserting when matching a built-in alias', async () => {
        const result = await repo.createCustomNutrient('  Proteína ', 'g');

        expect(result).toEqual({
            id: 'proteins',
            name: 'Proteínas',
            defaultUnit: 'g',
            isCustom: false,
        });
        expect(mockFrom).not.toHaveBeenCalled();
    });

    it('returns the existing custom entry without inserting when normalized_name already exists', async () => {
        const lookupChain = buildChain({ maybeSingleResult: { data: sampleRow, error: null } });
        mockFrom.mockReturnValueOnce(lookupChain);

        const result = await repo.createCustomNutrient('  VITAMINA K2 ', 'mg');

        expect(result).toEqual({
            id: 'custom:11111111-1111-4111-8111-111111111111',
            name: 'Vitamina K2',
            defaultUnit: 'µg',
            isCustom: true,
        });
        expect(lookupChain.eq).toHaveBeenCalledWith('user_id', 'user-1');
        expect(lookupChain.eq).toHaveBeenCalledWith('normalized_name', 'vitamina k2');
        expect(mockFrom).toHaveBeenCalledTimes(1);
    });

    it('inserts a new custom nutrient when not found', async () => {
        const lookupChain = buildChain({ maybeSingleResult: { data: null, error: null } });
        const insertChain = buildChain({ singleResult: { data: sampleRow, error: null } });
        mockFrom.mockReturnValueOnce(lookupChain).mockReturnValueOnce(insertChain);

        const result = await repo.createCustomNutrient('  Vitamina K2 ', ' µg ');

        expect(insertChain.insert).toHaveBeenCalledWith({
            user_id: 'user-1',
            name: 'Vitamina K2',
            normalized_name: 'vitamina k2',
            default_unit: 'µg',
        });
        expect(result).toEqual({
            id: 'custom:11111111-1111-4111-8111-111111111111',
            name: 'Vitamina K2',
            defaultUnit: 'µg',
            isCustom: true,
        });
    });

    it('fetches and returns the existing entry when insert races with a unique violation (23505)', async () => {
        const initialLookup = buildChain({ maybeSingleResult: { data: null, error: null } });
        const insertChain = buildChain({
            singleResult: {
                data: null,
                error: { code: '23505', message: 'duplicate key value violates unique constraint' },
            },
        });
        const retryLookup = buildChain({ maybeSingleResult: { data: sampleRow, error: null } });
        mockFrom
            .mockReturnValueOnce(initialLookup)
            .mockReturnValueOnce(insertChain)
            .mockReturnValueOnce(retryLookup);

        const result = await repo.createCustomNutrient('Vitamina K2', 'µg');

        expect(result).toEqual({
            id: 'custom:11111111-1111-4111-8111-111111111111',
            name: 'Vitamina K2',
            defaultUnit: 'µg',
            isCustom: true,
        });
        expect(mockFrom).toHaveBeenCalledTimes(3);
    });
});
