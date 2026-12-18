import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { parseBarcode } from '../../../domain/value-objects/Barcode';
import { Button } from '../Button';
import { Input } from '../Input';
import { Colors, Radius, Spacing } from '../../theme';

interface ManualBarcodeModalProps {
    visible: boolean;
    initialValue?: string;
    onSubmit: (barcode: string) => void;
    onClose: () => void;
}

export function ManualBarcodeModal({
    visible,
    initialValue = '',
    onSubmit,
    onClose,
}: ManualBarcodeModalProps) {
    const [code, setCode] = useState(initialValue);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (visible) {
            setCode(initialValue);
            setError(null);
        }
    }, [visible, initialValue]);

    function handleConfirm() {
        const parsed = parseBarcode(code);
        if (!parsed) {
            setError('Código inválido. Informe um EAN-13, EAN-8 ou UPC-A válido.');
            return;
        }
        setError(null);
        onSubmit(parsed);
    }

    return (
        <Modal
            visible={visible}
            animationType="fade"
            transparent
            onRequestClose={onClose}
        >
            <View style={styles.backdrop}>
                <View style={styles.sheet}>
                    <View style={styles.header}>
                        <Text style={styles.title}>Digitar código de barras</Text>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Fechar digitação de código"
                            onPress={onClose}
                        >
                            <Text style={styles.closeText}>Fechar</Text>
                        </TouchableOpacity>
                    </View>

                    <Input
                        label="Código de barras (EAN-13, EAN-8 ou UPC-A)"
                        value={code}
                        onChangeText={(next) => {
                            setCode(next);
                            if (error) setError(null);
                        }}
                        placeholder="Ex.: 7896004009377"
                        keyboardType="number-pad"
                    />

                    {error ? <Text style={styles.errorText}>{error}</Text> : null}

                    <View style={styles.actions}>
                        <Button label="Buscar produto" variant="primary" onPress={handleConfirm} />
                        <Button label="Cancelar" variant="ghost" onPress={onClose} />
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
        gap: Spacing.xs,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: Spacing.xs,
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
    errorText: {
        color: Colors.error,
        fontSize: 12,
    },
    actions: {
        gap: Spacing.xs,
        marginTop: Spacing.xs,
    },
});
