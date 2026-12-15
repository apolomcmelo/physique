import React, { useEffect, useMemo, useState } from 'react';
import {
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import {
    BUILT_IN_NUTRIENTS,
    CustomNutrient,
    findNutrientByName,
    getNutrientDisplayName,
    normalizeNutrientName,
    NutrientLocale,
} from '../../../domain/entities/NutrientCatalog';
import { Colors, Radius, Spacing } from '../../theme';

export interface NutrientOption {
    id: string;
    label: string;
    secondaryLabel: string | null;
    defaultUnit: string | null;
    isCustom: boolean;
}

export interface NutrientSearchResult {
    options: NutrientOption[];
    canCreate: boolean;
    trimmedQuery: string;
}

export function searchNutrientOptions(
    query: string,
    locale: NutrientLocale,
    customNutrients: readonly CustomNutrient[],
    excludedIds: ReadonlySet<string>,
): NutrientSearchResult {
    const trimmedQuery = query.trim();
    const normalizedQuery = normalizeNutrientName(trimmedQuery);
    const altLocale: NutrientLocale = locale === 'eu' ? 'br' : 'eu';

    const builtInMatches: NutrientOption[] = [];
    for (const entry of BUILT_IN_NUTRIENTS) {
        if (excludedIds.has(entry.id)) continue;
        const searchable = [entry.names.eu, entry.names.br, ...entry.aliases];
        const matches = !normalizedQuery
            || searchable.some((term) => normalizeNutrientName(term).includes(normalizedQuery));
        if (!matches) continue;

        const primary = getNutrientDisplayName(entry, locale);
        const alt = getNutrientDisplayName(entry, altLocale);
        builtInMatches.push({
            id: entry.id,
            label: primary,
            secondaryLabel: alt !== primary ? alt : null,
            defaultUnit: entry.defaultUnit,
            isCustom: false,
        });
    }

    const customMatches: NutrientOption[] = [];
    for (const entry of customNutrients) {
        if (excludedIds.has(entry.id)) continue;
        const matches = !normalizedQuery || entry.normalizedName.includes(normalizedQuery);
        if (!matches) continue;
        customMatches.push({
            id: entry.id,
            label: entry.name,
            secondaryLabel: 'Personalizado',
            defaultUnit: entry.defaultUnit,
            isCustom: true,
        });
    }

    const exactBuiltIn = Boolean(normalizedQuery) && findNutrientByName(trimmedQuery) !== null;
    const exactCustom = Boolean(normalizedQuery)
        && customNutrients.some((entry) => entry.normalizedName === normalizedQuery);
    const canCreate = Boolean(normalizedQuery) && !exactBuiltIn && !exactCustom;

    return {
        options: [...customMatches, ...builtInMatches],
        canCreate,
        trimmedQuery,
    };
}

interface NutrientPickerModalProps {
    visible: boolean;
    locale: NutrientLocale;
    customNutrients: readonly CustomNutrient[];
    excludedIds: ReadonlySet<string>;
    onSelect: (option: NutrientOption) => void;
    onCreateCustom: (name: string) => Promise<void>;
    onClose: () => void;
}

export function NutrientPickerModal({
    visible,
    locale,
    customNutrients,
    excludedIds,
    onSelect,
    onCreateCustom,
    onClose,
}: NutrientPickerModalProps) {
    const [query, setQuery] = useState('');
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        if (visible) {
            setQuery('');
            setCreating(false);
        }
    }, [visible]);

    const { options, canCreate, trimmedQuery } = useMemo(
        () => searchNutrientOptions(query, locale, customNutrients, excludedIds),
        [query, locale, customNutrients, excludedIds],
    );

    async function handleCreate() {
        if (!canCreate || creating) return;
        setCreating(true);
        try {
            await onCreateCustom(trimmedQuery);
        } finally {
            setCreating(false);
        }
    }

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onClose}
        >
            <View style={styles.backdrop}>
                <View style={styles.sheet}>
                    <View style={styles.header}>
                        <Text style={styles.title}>Selecionar nutriente</Text>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Fechar seletor de nutriente"
                            onPress={onClose}
                            style={styles.closeBtn}
                        >
                            <Text style={styles.closeText}>Fechar</Text>
                        </TouchableOpacity>
                    </View>

                    <TextInput
                        style={styles.searchInput}
                        value={query}
                        onChangeText={setQuery}
                        placeholder="Buscar nutriente (ex.: Vitamina C, Sódio, Lípidos)"
                        placeholderTextColor={Colors.textDisabled}
                        autoFocus
                    />

                    {canCreate && (
                        <TouchableOpacity
                            accessibilityRole="button"
                            style={styles.createRow}
                            onPress={handleCreate}
                            disabled={creating}
                        >
                            <Text style={styles.createText}>
                                {creating ? 'Criando...' : `Criar «${trimmedQuery}»`}
                            </Text>
                        </TouchableOpacity>
                    )}

                    <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
                        {options.map((option) => (
                            <TouchableOpacity
                                key={option.id}
                                accessibilityRole="button"
                                style={styles.optionRow}
                                onPress={() => onSelect(option)}
                            >
                                <View style={styles.optionTextCol}>
                                    <Text style={styles.optionLabel}>{option.label}</Text>
                                    {option.secondaryLabel ? (
                                        <Text style={styles.optionSub}>{option.secondaryLabel}</Text>
                                    ) : null}
                                </View>
                                {option.defaultUnit ? (
                                    <Text style={styles.unitBadge}>{option.defaultUnit}</Text>
                                ) : null}
                            </TouchableOpacity>
                        ))}
                        {options.length === 0 && !canCreate && (
                            <Text style={styles.emptyText}>Nenhum nutriente disponível.</Text>
                        )}
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(9, 14, 23, 0.78)',
        justifyContent: 'center',
        padding: Spacing.md,
    },
    sheet: {
        backgroundColor: Colors.surfaceContainer,
        borderRadius: Radius.lg,
        borderWidth: 1,
        borderColor: Colors.border,
        padding: Spacing.md,
        maxHeight: '80%',
        width: '100%',
        maxWidth: 480,
        alignSelf: 'center',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: Spacing.sm,
    },
    title: {
        color: Colors.textPrimary,
        fontSize: 16,
        fontWeight: '700',
    },
    closeBtn: {
        paddingVertical: Spacing.xs,
        paddingHorizontal: Spacing.sm,
    },
    closeText: {
        color: Colors.textSecondary,
        fontSize: 13,
        fontWeight: '600',
    },
    searchInput: {
        backgroundColor: Colors.surface,
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: Radius.md,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.sm,
        color: Colors.textPrimary,
        fontSize: 14,
        minHeight: 44,
        marginBottom: Spacing.sm,
    },
    createRow: {
        backgroundColor: Colors.surfaceElevated,
        borderWidth: 1,
        borderColor: Colors.primary,
        borderRadius: Radius.md,
        paddingVertical: Spacing.sm,
        paddingHorizontal: Spacing.md,
        marginBottom: Spacing.sm,
    },
    createText: {
        color: Colors.primary,
        fontSize: 14,
        fontWeight: '700',
    },
    list: {
        flexGrow: 0,
    },
    optionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: Spacing.sm,
        paddingHorizontal: Spacing.xs,
        borderBottomWidth: 1,
        borderBottomColor: Colors.borderSubtle,
    },
    optionTextCol: {
        flex: 1,
        paddingRight: Spacing.sm,
    },
    optionLabel: {
        color: Colors.textPrimary,
        fontSize: 14,
        fontWeight: '600',
    },
    optionSub: {
        color: Colors.textSecondary,
        fontSize: 12,
        marginTop: 2,
    },
    unitBadge: {
        color: Colors.textSecondary,
        fontSize: 12,
        fontWeight: '600',
        backgroundColor: Colors.surface,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 2,
        borderRadius: Radius.sm,
    },
    emptyText: {
        color: Colors.textDisabled,
        fontSize: 13,
        textAlign: 'center',
        paddingVertical: Spacing.md,
    },
});
