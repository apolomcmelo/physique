import React, { useEffect, useRef, useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Button } from '../Button';
import { Colors, Radius, Spacing } from '../../theme';
import {
    BarcodeTrackCapabilities,
    buildBarcodeVideoConstraints,
    pickTrackEnhancements,
} from './barcodeCamera';

function createWebBarcodeReader() {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { BrowserMultiFormatReader } = require('@zxing/browser') as typeof import('@zxing/browser');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { BarcodeFormat, DecodeHintType } = require('@zxing/library') as typeof import('@zxing/library');

    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
    ]);
    hints.set(DecodeHintType.TRY_HARDER, true);

    return new BrowserMultiFormatReader(hints);
}

interface BarcodeScannerModalProps {
    visible: boolean;
    onDetected: (code: string) => void;
    onFallbackToManual: () => void;
    onClose: () => void;
}

export function BarcodeScannerModal({
    visible,
    onDetected,
    onFallbackToManual,
    onClose,
}: BarcodeScannerModalProps) {
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [photoError, setPhotoError] = useState<string | null>(null);
    const [decodingPhoto, setDecodingPhoto] = useState(false);
    const [permission, requestPermission] = useCameraPermissions();
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const detectedRef = useRef(false);
    const stopControlsRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        if (!visible) {
            setCameraError(null);
            setPhotoError(null);
            setDecodingPhoto(false);
            detectedRef.current = false;
            return;
        }
        if (Platform.OS !== 'web') {
            if (!permission?.granted) {
                requestPermission().then((res) => {
                    if (!res.granted) {
                        setCameraError('Permissão de câmera negada. Você pode digitar o código manualmente.');
                    }
                }).catch(() => {
                    setCameraError('Não foi possível acessar a câmera. Você pode digitar o código manualmente.');
                });
            }
            return;
        }

        let cancelled = false;

        async function startWebScanner() {
            if (!globalThis.navigator?.mediaDevices?.getUserMedia) {
                setCameraError('Câmera indisponível neste navegador. Use "Digitar código".');
                return;
            }
            try {
                if (cancelled || !videoRef.current) return;

                const reader = createWebBarcodeReader();
                const controls = await reader.decodeFromConstraints(
                    { video: buildBarcodeVideoConstraints() },
                    videoRef.current,
                    (result) => {
                        if (result && !detectedRef.current && !cancelled) {
                            detectedRef.current = true;
                            controls.stop();
                            onDetected(result.getText());
                        }
                    },
                );
                if (cancelled) {
                    controls.stop();
                    return;
                }
                stopControlsRef.current = () => controls.stop();

                try {
                    const capabilities = controls.streamVideoCapabilitiesGet?.(
                        (track) => [track],
                    ) as BarcodeTrackCapabilities | undefined;
                    const enhancements = pickTrackEnhancements(capabilities);
                    if (Object.keys(enhancements).length > 0) {
                        await controls.streamVideoConstraintsApply?.({
                            advanced: [enhancements as MediaTrackConstraintSet],
                        });
                    }
                } catch {
                    // Ignore unsupported camera track enhancements
                }
            } catch {
                if (!cancelled) {
                    setCameraError('Não foi possível abrir a câmera. Verifique as permissões ou digite o código.');
                }
            }
        }

        startWebScanner();

        return () => {
            cancelled = true;
            stopControlsRef.current?.();
            stopControlsRef.current = null;
        };
    }, [visible, onDetected, permission?.granted, requestPermission]);

    async function handleCapturePhoto() {
        setPhotoError(null);
        setDecodingPhoto(true);
        try {
            const picked = await ImagePicker.launchCameraAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                quality: 1,
            });
            if (picked.canceled || !picked.assets?.[0]?.uri) {
                return;
            }

            const reader = createWebBarcodeReader();
            const result = await reader.decodeFromImageUrl(picked.assets[0].uri);
            if (!detectedRef.current) {
                detectedRef.current = true;
                stopControlsRef.current?.();
                onDetected(result.getText());
            }
        } catch {
            setPhotoError('Não foi possível ler o código na foto. Tente novamente ou digite o código.');
        } finally {
            setDecodingPhoto(false);
        }
    }

    return (
        <Modal
            visible={visible}
            animationType="slide"
            transparent
            onRequestClose={onClose}
        >
            <View style={styles.backdrop}>
                <View style={styles.sheet}>
                    <View style={styles.header}>
                        <Text style={styles.title}>Ler código de barras</Text>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Fechar leitor de código de barras"
                            onPress={onClose}
                        >
                            <Text style={styles.closeText}>Fechar</Text>
                        </TouchableOpacity>
                    </View>

                    {cameraError ? (
                        <View style={styles.errorBox}>
                            <Text style={styles.errorText}>{cameraError}</Text>
                        </View>
                    ) : Platform.OS === 'web' ? (
                        <View style={styles.videoWrapper}>
                            {React.createElement('video', {
                                ref: videoRef,
                                playsInline: true,
                                muted: true,
                                autoPlay: true,
                                style: {
                                    width: '100%',
                                    height: 260,
                                    objectFit: 'cover',
                                    borderRadius: 8,
                                    backgroundColor: '#000',
                                },
                            })}
                            <Text style={styles.hint}>Aponte a câmera para um código EAN-13, EAN-8 ou UPC-A.</Text>
                        </View>
                    ) : (
                        <View style={styles.videoWrapper}>
                            <CameraView
                                style={styles.nativeCamera}
                                facing="back"
                                barcodeScannerSettings={{
                                    barcodeTypes: ['ean13', 'ean8', 'upc_a'],
                                }}
                                onBarcodeScanned={({ data }) => {
                                    if (!detectedRef.current && data) {
                                        detectedRef.current = true;
                                        onDetected(data);
                                    }
                                }}
                            />
                            <Text style={styles.hint}>Aponte a câmera para um código EAN-13, EAN-8 ou UPC-A.</Text>
                        </View>
                    )}

                    {photoError ? (
                        <View style={styles.errorBox}>
                            <Text style={styles.errorText}>{photoError}</Text>
                        </View>
                    ) : null}

                    <View style={styles.actions}>
                        {Platform.OS === 'web' ? (
                            <Button
                                label={decodingPhoto ? 'Lendo foto...' : 'Tirar foto do código'}
                                variant="secondary"
                                disabled={decodingPhoto}
                                onPress={handleCapturePhoto}
                            />
                        ) : null}
                        <Button
                            label="Digitar código"
                            variant="secondary"
                            onPress={onFallbackToManual}
                        />
                        <Button
                            label="Cancelar"
                            variant="ghost"
                            onPress={onClose}
                        />
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.65)',
        justifyContent: 'center',
        padding: Spacing.md,
    },
    sheet: {
        backgroundColor: Colors.surface,
        borderRadius: Radius.lg,
        padding: Spacing.md,
        borderWidth: 1,
        borderColor: Colors.border,
        gap: Spacing.sm,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    title: {
        color: Colors.textPrimary,
        fontSize: 16,
        fontWeight: '700',
    },
    closeText: {
        color: Colors.primary,
        fontSize: 14,
        fontWeight: '600',
    },
    videoWrapper: {
        gap: Spacing.xs,
    },
    nativeCamera: {
        width: '100%',
        height: 260,
        borderRadius: Radius.md,
        overflow: 'hidden',
    },
    hint: {
        color: Colors.textSecondary,
        fontSize: 12,
        textAlign: 'center',
    },
    errorBox: {
        padding: Spacing.md,
        borderRadius: Radius.md,
        backgroundColor: Colors.surfaceElevated,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    errorText: {
        color: Colors.warning,
        fontSize: 13,
    },
    actions: {
        gap: Spacing.xs,
        marginTop: Spacing.xs,
    },
});
