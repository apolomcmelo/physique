import {
    computePreprocessDimensions,
    preprocessImagePixels,
} from '../ocr/ImagePreprocessor';

describe('preprocessImagePixels', () => {
    it('converts RGBA pixels to greyscale without mutating the input buffer', () => {
        // Pixel 1: pure red (255, 0, 0, 255) -> round(0.299 * 255) = 76
        // Pixel 2: pure green (0, 255, 0, 200) -> round(0.587 * 255) = 150
        // Pixel 3: white (255, 255, 255, 255) -> 255
        const input = new Uint8ClampedArray([
            255, 0, 0, 255,
            0, 255, 0, 200,
            255, 255, 255, 255,
        ]);

        const output = preprocessImagePixels(input);

        expect(output).not.toBe(input);
        expect(Array.from(output)).toEqual([
            76, 76, 76, 255,
            150, 150, 150, 200,
            255, 255, 255, 255,
        ]);
        // Input unchanged
        expect(input[0]).toBe(255);
        expect(input[1]).toBe(0);
    });

    it('applies optional binary contrast threshold when provided', () => {
        // Grey values: 76 (< 128 -> 0), 150 (>= 128 -> 255), 128 (>= 128 -> 255)
        const input = new Uint8ClampedArray([
            255, 0, 0, 255,
            0, 255, 0, 255,
            128, 128, 128, 255,
        ]);

        const output = preprocessImagePixels(input, { threshold: 128 });

        expect(Array.from(output)).toEqual([
            0, 0, 0, 255,
            255, 255, 255, 255,
            255, 255, 255, 255,
        ]);
    });
});

describe('computePreprocessDimensions', () => {
    it('upscales crops narrower than 1000 px proportionally', () => {
        expect(computePreprocessDimensions(500, 200)).toEqual({
            width: 1000,
            height: 400,
            scale: 2,
        });
    });

    it('does not upscale crops that are already at least 1000 px wide', () => {
        expect(computePreprocessDimensions(1000, 400)).toEqual({
            width: 1000,
            height: 400,
            scale: 1,
        });
        expect(computePreprocessDimensions(1600, 900)).toEqual({
            width: 1600,
            height: 900,
            scale: 1,
        });
    });

    it('handles non-positive dimensions safely without scaling', () => {
        expect(computePreprocessDimensions(0, 0)).toEqual({
            width: 0,
            height: 0,
            scale: 1,
        });
    });
});
