import React from 'react';
import { Platform } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { BarcodeScannerModal } from '../BarcodeScannerModal';
import { buildBarcodeVideoConstraints } from '../barcodeCamera';

const mockDecodeFromConstraints = jest.fn();
const mockDecodeFromImageUrl = jest.fn();
const mockReaderConstructor = jest.fn();

jest.mock('expo-camera', () => ({
    CameraView: 'CameraView',
    useCameraPermissions: () => [{ granted: true }, jest.fn()],
}));

jest.mock('expo-image-picker', () => ({
    MediaTypeOptions: { Images: 'Images' },
    launchCameraAsync: jest.fn(),
}));

jest.mock('@zxing/browser', () => ({
    BrowserMultiFormatReader: jest.fn().mockImplementation((hints) => {
        mockReaderConstructor(hints);
        return {
            decodeFromConstraints: (...args: unknown[]) => mockDecodeFromConstraints(...args),
            decodeFromImageUrl: (...args: unknown[]) => mockDecodeFromImageUrl(...args),
        };
    }),
}));

jest.mock('@zxing/library', () => ({
    BarcodeFormat: {
        EAN_13: 'EAN_13',
        EAN_8: 'EAN_8',
        UPC_A: 'UPC_A',
    },
    DecodeHintType: {
        POSSIBLE_FORMATS: 'POSSIBLE_FORMATS',
        TRY_HARDER: 'TRY_HARDER',
    },
}));

describe('BarcodeScannerModal (web)', () => {
    const originalOS = Platform.OS;
    const originalNavigator = globalThis.navigator;

    beforeEach(() => {
        jest.clearAllMocks();
        Object.defineProperty(Platform, 'OS', {
            configurable: true,
            get: () => 'web',
        });
        Object.defineProperty(globalThis, 'navigator', {
            configurable: true,
            value: {
                mediaDevices: {
                    getUserMedia: jest.fn(),
                },
            },
        });
    });

    afterEach(() => {
        Object.defineProperty(Platform, 'OS', {
            configurable: true,
            get: () => originalOS,
        });
        Object.defineProperty(globalThis, 'navigator', {
            configurable: true,
            value: originalNavigator,
        });
    });

    it('starts web scanner with HD autofocus constraints, TRY_HARDER hint, and applies track enhancements', async () => {
        const mockStop = jest.fn();
        const mockStreamVideoCapabilitiesGet = jest.fn().mockReturnValue({
            focusMode: ['manual', 'continuous'],
            zoom: { min: 1, max: 5 },
        });
        const mockStreamVideoConstraintsApply = jest.fn().mockResolvedValue(undefined);

        mockDecodeFromConstraints.mockResolvedValue({
            stop: mockStop,
            streamVideoCapabilitiesGet: mockStreamVideoCapabilitiesGet,
            streamVideoConstraintsApply: mockStreamVideoConstraintsApply,
        });

        render(
            <BarcodeScannerModal
                visible
                onDetected={jest.fn()}
                onFallbackToManual={jest.fn()}
                onClose={jest.fn()}
            />,
            {
                createNodeMock: (element) => (element.type === 'video' ? {} : null),
            },
        );

        await waitFor(() => {
            expect(mockDecodeFromConstraints).toHaveBeenCalledTimes(1);
        });

        const hints = mockReaderConstructor.mock.calls[0][0] as Map<string, unknown>;
        expect(hints.get('POSSIBLE_FORMATS')).toEqual(['EAN_13', 'EAN_8', 'UPC_A']);
        expect(hints.get('TRY_HARDER')).toBe(true);

        expect(mockDecodeFromConstraints.mock.calls[0][0]).toEqual({
            video: buildBarcodeVideoConstraints(),
        });

        await waitFor(() => {
            expect(mockStreamVideoCapabilitiesGet).toHaveBeenCalledTimes(1);
            expect(mockStreamVideoConstraintsApply).toHaveBeenCalledWith({
                advanced: [{ focusMode: 'continuous', zoom: 2 }],
            });
        });
    });

    it('decodes a captured barcode photo and calls onDetected', async () => {
        const mockStop = jest.fn();
        mockDecodeFromConstraints.mockResolvedValue({ stop: mockStop });
        (ImagePicker.launchCameraAsync as jest.Mock).mockResolvedValue({
            canceled: false,
            assets: [{ uri: 'blob:http://localhost/barcode-photo.jpg' }],
        });
        mockDecodeFromImageUrl.mockResolvedValue({
            getText: () => '7891000100103',
        });

        const onDetected = jest.fn();
        const onClose = jest.fn();

        const { getByText } = render(
            <BarcodeScannerModal
                visible
                onDetected={onDetected}
                onFallbackToManual={jest.fn()}
                onClose={onClose}
            />,
            {
                createNodeMock: (element) => (element.type === 'video' ? {} : null),
            },
        );

        await waitFor(() => {
            expect(mockDecodeFromConstraints).toHaveBeenCalledTimes(1);
        });

        fireEvent.press(getByText('Tirar foto do código'));

        await waitFor(() => {
            expect(onDetected).toHaveBeenCalledWith('7891000100103');
        });

        expect(ImagePicker.launchCameraAsync).toHaveBeenCalledWith(
            expect.objectContaining({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
            }),
        );
        expect(mockDecodeFromImageUrl).toHaveBeenCalledWith('blob:http://localhost/barcode-photo.jpg');
        const photoReaderHints = mockReaderConstructor.mock.calls[mockReaderConstructor.mock.calls.length - 1][0] as Map<string, unknown>;
        expect(photoReaderHints.get('POSSIBLE_FORMATS')).toEqual(['EAN_13', 'EAN_8', 'UPC_A']);
        expect(photoReaderHints.get('TRY_HARDER')).toBe(true);
        expect(mockStop).toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('shows an error and keeps the modal open when photo decode fails', async () => {
        mockDecodeFromConstraints.mockResolvedValue({ stop: jest.fn() });
        (ImagePicker.launchCameraAsync as jest.Mock).mockResolvedValue({
            canceled: false,
            assets: [{ uri: 'blob:http://localhost/blurry.jpg' }],
        });
        mockDecodeFromImageUrl.mockRejectedValue(new Error('No MultiFormat Readers were able to detect the code.'));

        const onDetected = jest.fn();
        const onClose = jest.fn();

        const { getByText } = render(
            <BarcodeScannerModal
                visible
                onDetected={onDetected}
                onFallbackToManual={jest.fn()}
                onClose={onClose}
            />,
            {
                createNodeMock: (element) => (element.type === 'video' ? {} : null),
            },
        );

        fireEvent.press(getByText('Tirar foto do código'));

        await waitFor(() => {
            expect(getByText(/Não foi possível ler o código na foto/i)).toBeTruthy();
        });

        expect(onDetected).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });
});
