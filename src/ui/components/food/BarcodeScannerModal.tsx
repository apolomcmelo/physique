import React, { useEffect, useRef, useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Button } from '../Button';
import { Colors, Radius, Spacing } from '../../theme';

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
    const [permission, requestPermission] = useCameraPermissions();
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const detectedRef = useRef(false);

    useEffect(() => {
        if (!visible) {
            setCameraError(null);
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
        let stopControls: (() => void) | null = null;

        async function startWebScanner() {
            if (!globalThis.navigator?.mediaDevices?.getUserMedia) {
                setCameraError('Câmera indisponível neste navegador. Use "Digitar código".');
                return;
            }
            try {
                // eslint-disable-next-line @typescript-eslint/no-var-requires
                const { BrowserMultiFormatReader } = require('@zxing/browser') as typeof import('@zxing/browser');
                // eslint-disable-next-line @typescript-eslint/no-var-requires
                const { BarcodeFormat, DecodeHintType } = require('@zxing/library') as typeof import('@zxing/library');
                if (cancelled || !videoRef.current) return;

                const hints = new Map();
                hints.set(DecodeHintType.POSSIBLE_FORMATS, [
                    BarcodeFormat.EAN_13,
                    BarcodeFormat.EAN_8,
                    BarcodeFormat.UPC_A,
                ]);

                const reader = new BrowserMultiFormatReader(hints);
                const controls = await reader.decodeFromConstraints(
                    { video: { facingMode: { ideal: 'environment' } } },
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
                stopControls = () => controls.stop();
            } catch {
                if (!cancelled) {
                    setCameraError('Não foi possível abrir a câmera. Verifique as permissões ou digite o código.');
                }
            }
        }

        startWebScanner();

        return () => {
            cancelled = true;
            stopControls?.();
        };
    }, [visible, onDetected, permission?.granted, requestPermission]);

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

                    <View style={styles.actions}>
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
