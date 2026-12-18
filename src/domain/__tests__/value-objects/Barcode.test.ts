import { isValidBarcode, normalizeBarcode, parseBarcode } from '../../value-objects/Barcode';

describe('Barcode validation', () => {
    it.each([
        ['7896004009377', '7896004009377'], // EAN-13 (Sucrilhos)
        ['5601234567830', '5601234567830'], // EAN-13 with check digit 0
        ['96385074', '96385074'],           // EAN-8
        ['036000291452', '036000291452'],   // UPC-A
        [' 789 6004 009377 ', '7896004009377'], // spaces stripped
        ['9638 5074', '96385074'],          // EAN-8 with space
    ])('accepts valid barcode %s -> %s', (input, expected) => {
        expect(isValidBarcode(input)).toBe(true);
        expect(parseBarcode(input)).toBe(expected);
    });

    it.each([
        '7896004009378', // EAN-13 bad checksum
        '5601234567831', // EAN-13 bad checksum (expected 0)
        '96385075',      // EAN-8 bad checksum
        '036000291453',  // UPC-A bad checksum
    ])('rejects barcode with bad checksum %s', (input) => {
        expect(isValidBarcode(input)).toBe(false);
        expect(parseBarcode(input)).toBeNull();
    });

    it.each([
        '',
        '   ',
        '1234567',         // 7 digits
        '123456789',       // 9 digits
        '12345678901',     // 11 digits
        '12345678901234',  // 14 digits (GTIN-14 not in EAN-8/UPC-A/EAN-13)
    ])('rejects barcode with wrong length %s', (input) => {
        expect(isValidBarcode(input)).toBe(false);
        expect(parseBarcode(input)).toBeNull();
    });

    it.each([
        '789600400937a',
        '7896-0040-09377',
        'abcdefgh',
        '+7896004009377',
    ])('rejects barcode with non-digits %s', (input) => {
        expect(isValidBarcode(input)).toBe(false);
        expect(parseBarcode(input)).toBeNull();
    });

    it('normalizes spaces out of barcode strings', () => {
        expect(normalizeBarcode(' 789 6004\t009377 ')).toBe('7896004009377');
    });
});
