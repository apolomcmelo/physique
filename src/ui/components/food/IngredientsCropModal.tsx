import React, { useEffect, useState } from 'react';
import { Image, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CropAreaPixels, cropImageDataUrl } from '../../../adapters/ocr/ImagePreprocessor';
import { Button } from '../Button';
import { Colors, Radius, Spacing } from '../../theme';

interface IngredientsCropModalProps {
    visible: boolean;
    imageUri: string | null;
    onConfirm: (croppedUri: string) => void;
    onClose: () => void;
}

type WebCropperComponent = React.ComponentType<{
    image: string;
    crop: { x: number; y: number };
    zoom: number;
    aspect?: number;
    onCropChange: (location: { x: number; y: number }) => void;
    onZoomChange?: (zoom: number) => void;
    onCropComplete?: (croppedArea: CropAreaPixels, croppedAreaPixels: CropAreaPixels) => void;
}>;

let cachedWebCropper: WebCropperComponent | null = null;

function getWebCropper(): WebCropperComponent | null {
    if (Platform.OS !== 'web') return null;
    if (cachedWebCropper) return cachedWebCropper;
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        require('react-easy-crop/react-easy-crop.css');
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const mod = require('react-easy-crop');
        cachedWebCropper = (mod.default ?? mod) as WebCropperComponent;
        return cachedWebCropper;
    } catch {
        return null;
    }
}

export function IngredientsCropModal({
    visible,
    imageUri,
    onConfirm,
    onClose,
}: IngredientsCropModalProps) {
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<CropAreaPixels | null>(null);
    const [cropping, setCropping] = useState(false);

    useEffect(() => {
        if (visible) {
            setCrop({ x: 0, y: 0 });
            setZoom(1);
            setCroppedAreaPixels(null);
            setCropping(false);
        }
    }, [visible, imageUri]);

    async function handleConfirm() {
        if (!imageUri) return;
        setCropping(true);
        try {
            const outputUri = croppedAreaPixels
                ? await cropImageDataUrl(imageUri, croppedAreaPixels)
                : imageUri;
            onConfirm(outputUri);
        } finally {
            setCropping(false);
        }
    }

    const WebCropper = visible && imageUri ? getWebCropper() : null;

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
                        <Text style={styles.title}>Recortar ingredientes</Text>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Fechar recorte de ingredientes"
                            onPress={onClose}
                        >
                            <Text style={styles.closeText}>Fechar</Text>
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.hint}>
                        Enquadre apenas o bloco de ingredientes para melhorar a leitura.
                    </Text>

                    <View style={styles.cropStage}>
                        {imageUri && WebCropper ? (
                            <WebCropper
                                image={imageUri}
                                crop={crop}
                                zoom={zoom}
                                aspect={3 / 2}
                                onCropChange={setCrop}
                                onZoomChange={setZoom}
                                onCropComplete={(_area, areaPixels) => setCroppedAreaPixels(areaPixels)}
                            />
                        ) : imageUri ? (
                            <Image source={{ uri: imageUri }} style={styles.fallbackImage} resizeMode="contain" />
                        ) : null}
                    </View>

                    {WebCropper ? (
                        <View style={styles.zoomRow}>
                            <Button
                                label="− Zoom"
                                variant="ghost"
                                onPress={() => setZoom((prev) => Math.max(1, Number((prev - 0.25).toFixed(2))))}
                            />
                            <Text style={styles.zoomLabel}>{Math.round(zoom * 100)}%</Text>
                            <Button
                                label="+ Zoom"
                                variant="ghost"
                                onPress={() => setZoom((prev) => Math.min(3, Number((prev + 0.25).toFixed(2))))}
                            />
                        </View>
                    ) : null}

                    <View style={styles.actions}>
                        <Button
                            label="Confirmar recorte"
                            variant="primary"
                            onPress={handleConfirm}
                            loading={cropping}
                        />
                        <Button label="Cancelar" variant="ghost" onPress={onClose} disabled={cropping} />
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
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
        color: Colors.textSecondary,
        fontSize: 14,
        fontWeight: '600',
    },
    hint: {
        color: Colors.textSecondary,
        fontSize: 13,
    },
    cropStage: {
        position: 'relative',
        width: '100%',
        height: 300,
        borderRadius: Radius.md,
        overflow: 'hidden',
        backgroundColor: Colors.background,
    },
    fallbackImage: {
        width: '100%',
        height: '100%',
    },
    zoomRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.md,
    },
    zoomLabel: {
        color: Colors.textSecondary,
        fontSize: 13,
        fontWeight: '600',
        minWidth: 44,
        textAlign: 'center',
    },
    actions: {
        gap: Spacing.xs,
    },
});
