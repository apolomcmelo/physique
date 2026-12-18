import { createWorker, PSM } from 'tesseract.js';
import { preprocessImageForOcr, PreprocessOptions } from './ImagePreprocessor';

export interface OcrResult {
    rawText: string;
    ingredients: string | null;
}

const INGREDIENTS_COLON_HEADER = /\b(?:ingredientes?|ingredients?)\s*:\s*/i;
const INGREDIENTS_LINE_HEADER = /(?:^|\n)\s*(?:ingredientes?|ingredients?)\s+/i;
const ALLERGEN_LINE_PATTERN = /^(?:n[ãa]o\s+cont[ée]m|cont[ée]m|pode\s+conter|al[ée]rgicos|alerg[ée]nios|al[ée]rgenos|contains|may\s+contain|allergens?)\b/i;
const NUTRITION_SECTION_PATTERN = /^(?:informa[çc][ãa]o\s+nutricional|declara[çc][ãa]o\s+nutricional|tabela\s+nutricional|nutrition\s+facts)\b/i;

function collapseWhitespace(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
}

export function extractIngredients(rawText: string): string | null {
    const normalized = rawText.replace(/\r\n?/g, '\n');
    const match = INGREDIENTS_COLON_HEADER.exec(normalized) ?? INGREDIENTS_LINE_HEADER.exec(normalized);
    if (!match) return null;

    const afterHeader = normalized.slice(match.index + match[0].length);
    const rawParagraphs = afterHeader.split(/\n\s*\n/);
    const kept: string[] = [];

    for (let index = 0; index < rawParagraphs.length; index += 1) {
        const lines = rawParagraphs[index]
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean);

        const keptLines: string[] = [];
        for (const line of lines) {
            if (NUTRITION_SECTION_PATTERN.test(line)) break;
            keptLines.push(line);
        }

        const paragraph = collapseWhitespace(keptLines.join(' '));
        if (!paragraph) {
            if (index === 0) continue;
            break;
        }

        if (kept.length === 0) {
            kept.push(paragraph);
            continue;
        }

        if (ALLERGEN_LINE_PATTERN.test(paragraph)) {
            kept.push(paragraph);
            continue;
        }

        break;
    }

    return kept.length > 0 ? kept.join(' ') : null;
}

export async function recognizeNutritionLabel(
    imageUri: string,
    options?: PreprocessOptions,
): Promise<OcrResult> {
    const mockOcr = (
        globalThis as { __PHYSIQUE_MOCK_OCR__?: (uri: string) => Promise<OcrResult> | OcrResult }
    ).__PHYSIQUE_MOCK_OCR__;
    if (typeof mockOcr === 'function') {
        return await mockOcr(imageUri);
    }

    const processedUri = await preprocessImageForOcr(imageUri, options);
    const worker = await createWorker('por');

    try {
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
        const { data } = await worker.recognize(processedUri);
        const rawText = data.text ?? '';

        return {
            rawText,
            ingredients: extractIngredients(rawText),
        };
    } finally {
        await worker.terminate();
    }
}
