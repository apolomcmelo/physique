export interface PreprocessOptions {
    threshold?: number | null;
    minWidth?: number;
}

export interface PreprocessDimensions {
    width: number;
    height: number;
    scale: number;
}

export interface CropAreaPixels {
    x: number;
    y: number;
    width: number;
    height: number;
}

const DEFAULT_MIN_WIDTH = 1000;

export function preprocessImagePixels(
    data: Uint8ClampedArray,
    options: Pick<PreprocessOptions, 'threshold'> = {},
): Uint8ClampedArray {
    const output = new Uint8ClampedArray(data.length);
    const threshold = typeof options.threshold === 'number' ? options.threshold : null;

    for (let index = 0; index < data.length; index += 4) {
        const grey = Math.round(
            0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2],
        );
        const value = threshold === null ? grey : grey >= threshold ? 255 : 0;
        output[index] = value;
        output[index + 1] = value;
        output[index + 2] = value;
        output[index + 3] = data[index + 3];
    }

    return output;
}

export function computePreprocessDimensions(
    width: number,
    height: number,
    minWidth: number = DEFAULT_MIN_WIDTH,
): PreprocessDimensions {
    if (width <= 0 || height <= 0 || width >= minWidth) {
        return { width, height, scale: 1 };
    }
    const scale = minWidth / width;
    return {
        width: minWidth,
        height: Math.round(height * scale),
        scale,
    };
}

function loadHtmlImage(uri: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = (event) => reject(event);
        img.src = uri;
    });
}

export async function preprocessImageForOcr(
    imageUri: string,
    options: PreprocessOptions = {},
): Promise<string> {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
        return imageUri;
    }

    try {
        const img = await loadHtmlImage(imageUri);
        const { width, height } = computePreprocessDimensions(
            img.naturalWidth || img.width,
            img.naturalHeight || img.height,
            options.minWidth,
        );
        if (width <= 0 || height <= 0) return imageUri;

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return imageUri;

        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const processed = preprocessImagePixels(imageData.data, options);
        imageData.data.set(processed);
        ctx.putImageData(imageData, 0, 0);

        return canvas.toDataURL('image/png');
    } catch {
        return imageUri;
    }
}

export async function cropImageDataUrl(
    imageUri: string,
    area: CropAreaPixels,
): Promise<string> {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
        return imageUri;
    }
    if (area.width <= 0 || area.height <= 0) {
        return imageUri;
    }

    try {
        const img = await loadHtmlImage(imageUri);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(area.width);
        canvas.height = Math.round(area.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return imageUri;

        ctx.drawImage(
            img,
            Math.round(area.x),
            Math.round(area.y),
            Math.round(area.width),
            Math.round(area.height),
            0,
            0,
            canvas.width,
            canvas.height,
        );
        return canvas.toDataURL('image/png');
    } catch {
        return imageUri;
    }
}
