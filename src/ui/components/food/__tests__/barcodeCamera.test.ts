import {
    buildBarcodeVideoConstraints,
    pickTrackEnhancements,
} from '../barcodeCamera';

describe('barcodeCamera', () => {
    describe('buildBarcodeVideoConstraints', () => {
        it('requests rear HD video with continuous autofocus', () => {
            expect(buildBarcodeVideoConstraints()).toEqual({
                facingMode: { ideal: 'environment' },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
                advanced: [{ focusMode: 'continuous' }],
            });
        });
    });

    describe('pickTrackEnhancements', () => {
        it('picks continuous focusMode when supported', () => {
            expect(
                pickTrackEnhancements({
                    focusMode: ['manual', 'single-shot', 'continuous'],
                }),
            ).toEqual({
                focusMode: 'continuous',
            });
        });

        it('picks zoom capped at 2 when zoom is supported', () => {
            expect(
                pickTrackEnhancements({
                    zoom: { min: 1, max: 8 },
                }),
            ).toEqual({
                zoom: 2,
            });
        });

        it('uses max zoom when max is below 2', () => {
            expect(
                pickTrackEnhancements({
                    zoom: { min: 1, max: 1.5 },
                }),
            ).toEqual({
                zoom: 1.5,
            });
        });

        it('picks both focusMode and zoom when both are supported', () => {
            expect(
                pickTrackEnhancements({
                    focusMode: ['continuous'],
                    zoom: { min: 1, max: 4 },
                }),
            ).toEqual({
                focusMode: 'continuous',
                zoom: 2,
            });
        });

        it('returns nothing for unsupported capabilities', () => {
            expect(pickTrackEnhancements({})).toEqual({});
            expect(pickTrackEnhancements({ focusMode: ['manual'] })).toEqual({});
            expect(pickTrackEnhancements(null)).toEqual({});
            expect(pickTrackEnhancements(undefined)).toEqual({});
        });
    });
});
