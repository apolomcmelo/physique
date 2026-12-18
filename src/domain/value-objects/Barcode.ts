const SUPPORTED_LENGTHS = new Set([8, 12, 13]);

export function normalizeBarcode(input: string): string {
    return input.replace(/\s+/g, '');
}

function hasValidGs1Checksum(digits: string): boolean {
    let sum = 0;
    const payloadLength = digits.length - 1;
    for (let index = 0; index < payloadLength; index += 1) {
        const digit = digits.charCodeAt(index) - 48;
        const distanceFromCheck = payloadLength - index;
        const weight = distanceFromCheck % 2 === 1 ? 3 : 1;
        sum += digit * weight;
    }
    const expectedCheck = (10 - (sum % 10)) % 10;
    const actualCheck = digits.charCodeAt(payloadLength) - 48;
    return expectedCheck === actualCheck;
}

export function parseBarcode(input: string): string | null {
    const normalized = normalizeBarcode(input);
    if (!SUPPORTED_LENGTHS.has(normalized.length) || !/^\d+$/.test(normalized)) {
        return null;
    }
    return hasValidGs1Checksum(normalized) ? normalized : null;
}

export function isValidBarcode(input: string): boolean {
    return parseBarcode(input) !== null;
}
