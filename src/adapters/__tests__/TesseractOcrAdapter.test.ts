import { createWorker, PSM } from 'tesseract.js';
import { extractIngredients, recognizeNutritionLabel } from '../ocr/TesseractOcrAdapter';

jest.mock('tesseract.js', () => ({
    createWorker: jest.fn(),
    PSM: { SINGLE_BLOCK: '6' },
}));

const mockRecognize = jest.fn();
const mockSetParameters = jest.fn(async () => ({}));
const mockTerminate = jest.fn(async () => {});
const mockCreateWorker = jest.mocked(createWorker);

beforeEach(() => {
    mockRecognize.mockReset();
    mockSetParameters.mockClear();
    mockTerminate.mockClear();
    mockCreateWorker.mockReset();
    mockCreateWorker.mockResolvedValue({
        recognize: mockRecognize,
        setParameters: mockSetParameters,
        terminate: mockTerminate,
    } as unknown as Awaited<ReturnType<typeof createWorker>>);
});

describe('extractIngredients', () => {
    it('extracts ingredients from "Ingredientes:" through the end of the paragraph', () => {
        const text = [
            'Aveia em Flocos',
            'Ingredientes: Farinha de aveia integral,',
            'açúcar mascavo, sal marinho.',
            '',
            'Informação Nutricional',
            'Porção 30 g',
        ].join('\n');

        expect(extractIngredients(text)).toBe(
            'Farinha de aveia integral, açúcar mascavo, sal marinho.',
        );
    });

    it('includes allergen lines such as "Contém glúten" after the ingredients paragraph', () => {
        const text = [
            'INGREDIENTES: Farinha de trigo, água, fermento biológico, sal.',
            'Contém glúten.',
            '',
            'ALÉRGICOS: CONTÉM DERIVADOS DE TRIGO. PODE CONTER SOJA.',
            '',
            'Conservar em local seco e fresco.',
        ].join('\n');

        expect(extractIngredients(text)).toBe(
            'Farinha de trigo, água, fermento biológico, sal. Contém glúten. ALÉRGICOS: CONTÉM DERIVADOS DE TRIGO. PODE CONTER SOJA.',
        );
    });

    it('handles "Ingredientes:" followed by a newline before the list', () => {
        const text = [
            'Ingredientes:',
            'Leite pasteurizado integral, fermento lácteo.',
            'Não contém glúten.',
        ].join('\n');

        expect(extractIngredients(text)).toBe(
            'Leite pasteurizado integral, fermento lácteo. Não contém glúten.',
        );
    });

    it('returns null when no ingredients section is present', () => {
        expect(extractIngredients('Informação Nutricional\nCalorias 120 kcal')).toBeNull();
        expect(extractIngredients('   ')).toBeNull();
    });
});

describe('recognizeNutritionLabel', () => {
    it('uses Portuguese language, single-block PSM, returns rawText and ingredients, and terminates the worker', async () => {
        const rawText = 'Ingredientes: Aveia em flocos, sal.\nContém glúten.';
        mockRecognize.mockResolvedValue({ data: { text: rawText } });

        const result = await recognizeNutritionLabel('label.png');

        expect(mockCreateWorker).toHaveBeenCalledWith('por');
        expect(mockSetParameters).toHaveBeenCalledWith({
            tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        });
        expect(result).toEqual({
            rawText,
            ingredients: 'Aveia em flocos, sal. Contém glúten.',
        });
        expect(mockTerminate).toHaveBeenCalledTimes(1);
    });
});
