export interface BarcodeTrackCapabilities {
    focusMode?: string[];
    zoom?: {
        min?: number;
        max?: number;
    };
}

export interface BarcodeTrackEnhancements {
    focusMode?: 'continuous';
    zoom?: number;
}

export function buildBarcodeVideoConstraints(): MediaTrackConstraints {
    return {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
    };
}

export function pickTrackEnhancements(
    capabilities: BarcodeTrackCapabilities | null | undefined,
): BarcodeTrackEnhancements {
    if (!capabilities) {
        return {};
    }

    const enhancements: BarcodeTrackEnhancements = {};

    if (Array.isArray(capabilities.focusMode) && capabilities.focusMode.includes('continuous')) {
        enhancements.focusMode = 'continuous';
    }

    if (typeof capabilities.zoom?.max === 'number' && Number.isFinite(capabilities.zoom.max) && capabilities.zoom.max > 0) {
        enhancements.zoom = Math.min(2, capabilities.zoom.max);
    }

    return enhancements;
}
