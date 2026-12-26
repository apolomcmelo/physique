import React, { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FoodItem, derivePer100g } from '../../src/domain/entities/FoodItem';
import {
    hasDatabaseOriginValues,
    OPEN_FOOD_FACTS_ATTRIBUTION,
} from '../../src/domain/use-cases/food/FormatFoodNutrition';
import { ensureFoodNutrientsLinked } from '../../src/domain/use-cases/food/LinkFoodNutrients';
import { Button } from '../../src/ui/components/Button';
import { EmptyState } from '../../src/ui/components/EmptyState';
import { FoodAccordionItem } from '../../src/ui/components/food/FoodAccordionItem';
import { Typography as TypographyText } from '../../src/ui/components/Typography';
import { useRepositories } from '../../src/ui/hooks/useSupabase';
import { Colors, Spacing } from '../../src/ui/theme';
import {
    FOOD_IMPORT_ACTION_LABEL,
    FOOD_IMPORT_HINT,
} from '../food/copy';
import { formatMacroLine, formatNutrientValue, hasIncompleteNutrition } from '../food/format';
import { navigateToFoodScan } from '../food/navigation';
import { SortDirection, sortFoodsByName } from '../food/sort';

export default function NutritionScreen() {
    const { foodRepo, nutrientCatalogRepo } = useRepositories();

    const [foods, setFoods] = useState<FoodItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set());
    const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
    const sortedFoods = sortFoodsByName(foods, sortDirection);

    const toggleItem = (id: string) => {
        setExpandedIds((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const allExpanded = foods.length > 0 && foods.every((food) => expandedIds.has(food.id));

    const toggleAll = () => {
        setExpandedIds(allExpanded ? new Set() : new Set(foods.map((food) => food.id)));
    };

    useFocusEffect(useCallback(() => {
        let active = true;
        async function loadFoodItems() {
            try {
                setLoading(true);
                setError(null);
                setExpandedIds(new Set());
                setSortDirection('asc');
                await ensureFoodNutrientsLinked(foodRepo, nutrientCatalogRepo);
                const data = await foodRepo.getFoodItems();
                if (active) setFoods(data);
            } catch {
                if (active) setError('Erro ao carregar alimentos');
            } finally {
                if (active) setLoading(false);
            }
        }

        loadFoodItems();
        return () => { active = false; };
    }, [foodRepo, nutrientCatalogRepo]));

    if (loading) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator color={Colors.primary} size="large" />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.safe}>
            <View style={styles.topBar}>
                <TypographyText variant="h2" color={Colors.textPrimary}>
                    Nutrição
                </TypographyText>
                <TouchableOpacity style={styles.importBtn} onPress={() => navigateToFoodScan()}>
                    <TypographyText variant="label" color={Colors.primary}>
                        {FOOD_IMPORT_ACTION_LABEL}
                    </TypographyText>
                </TouchableOpacity>
            </View>

            <TypographyText variant="bodySmall" color={Colors.textSecondary} style={styles.hint}>
                {FOOD_IMPORT_HINT}
            </TypographyText>

            {error && (
                <TypographyText variant="body" color={Colors.error} style={styles.errorText}>
                    {error}
                </TypographyText>
            )}

            {foods.length === 0 ? (
                <EmptyState
                    icon="🥗"
                    title="Sem alimentos cadastrados"
                    message="Importe um rótulo com a câmera ou cadastre manualmente sua tabela nutricional."
                    action={{
                        label: FOOD_IMPORT_ACTION_LABEL,
                        onPress: () => navigateToFoodScan(),
                    }}
                />
            ) : (
                <>
                    <View style={styles.listActions}>
                        <TouchableOpacity
                            style={styles.listActionBtn}
                            onPress={() => setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')}
                            accessibilityRole="button"
                            accessibilityLabel={sortDirection === 'asc' ? 'Ordenar por nome, A a Z' : 'Ordenar por nome, Z a A'}
                        >
                            <TypographyText variant="label" color={Colors.primary}>
                                {sortDirection === 'asc' ? 'Nome A→Z' : 'Nome Z→A'}
                            </TypographyText>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.listActionBtn}
                            onPress={toggleAll}
                            accessibilityRole="button"
                        >
                            <TypographyText variant="label" color={Colors.primary}>
                                {allExpanded ? 'Recolher todos' : 'Expandir todos'}
                            </TypographyText>
                        </TouchableOpacity>
                    </View>
                    <ScrollView
                        style={styles.list}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                    >
                        {sortedFoods.map((item) => (
                            <FoodAccordionItem
                                key={item.id}
                                id={item.id}
                                name={item.name}
                                expanded={expandedIds.has(item.id)}
                                incomplete={hasIncompleteNutrition(item)}
                                onToggle={() => toggleItem(item.id)}
                            >
                                <FoodDetails item={item} />
                            </FoodAccordionItem>
                        ))}
                    </ScrollView>
                </>
            )}
        </SafeAreaView>
    );
}

function FoodDetails({ item }: { item: FoodItem }) {
    return (
        <>
            {item.brandOrSource ? (
                <TypographyText variant="bodySmall" color={Colors.textSecondary}>
                    {item.brandOrSource}
                </TypographyText>
            ) : null}

            <TypographyText variant="body" color={Colors.textSecondary} style={styles.macroLine}>
                {formatMacroLine(item)}
            </TypographyText>

            <TypographyText variant="bodySmall" color={Colors.textDisabled}>
                {item.nutritionColumns.map((column) => {
                    const basis = column.basisAmount === null || !column.basisUnit
                        ? 'base desconhecida'
                        : `${column.basisAmount.toLocaleString('pt-BR')} ${column.basisUnit}`;
                    return `${column.label}: ${basis}`;
                }).join(' • ')}
            </TypographyText>
            {hasIncompleteNutrition(item) && (
                <TypographyText variant="bodySmall" color={Colors.warning}>
                    Tabela incompleta ou com valores incertos — revise antes do planejamento.
                </TypographyText>
            )}

            <View style={styles.nutritionTable}>
                {item.nutrients.map((nutrient) => {
                    const values = nutrient.values.map((value) => formatNutrientValue(nutrient, value));
                    const derived = derivePer100g(nutrient, item.nutritionColumns);
                    if (derived) {
                        values.push(`${nutrient.label}: ${derived.amount!.toLocaleString('pt-BR')} ${derived.unit} (calculado por 100 g)`);
                    }
                    return (
                        <TypographyText key={nutrient.id} variant="bodySmall" color={Colors.textSecondary}>
                            {values.join(' • ')}
                        </TypographyText>
                    );
                })}
                {item.nutrients.length === 0 && (
                    <TypographyText variant="bodySmall" color={Colors.textDisabled}>
                        Tabela incompleta — nenhum nutriente informado.
                    </TypographyText>
                )}
            </View>

            {item.ingredients ? (
                <TypographyText variant="bodySmall" color={Colors.textSecondary} style={styles.ingredients}>
                    Ingredientes: {item.ingredients}
                </TypographyText>
            ) : null}
            <TypographyText variant="bodySmall" color={Colors.textDisabled}>
                {item.availableForPlanning ? 'Disponível para planejamento' : 'Indisponível para planejamento'}
            </TypographyText>
            {item.originalImagePath && (
                <TypographyText variant="bodySmall" color={Colors.textDisabled}>
                    Imagem original preservada
                </TypographyText>
            )}
            {hasDatabaseOriginValues(item) && (
                <TypographyText variant="bodySmall" color={Colors.textDisabled}>
                    {OPEN_FOOD_FACTS_ATTRIBUTION}
                </TypographyText>
            )}
            <Button label="Corrigir rótulo" variant="ghost" onPress={() => navigateToFoodScan(item.id)} />
        </>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: Colors.background },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.background },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: Spacing.md,
        paddingTop: Spacing.md,
        paddingBottom: Spacing.sm,
    },
    importBtn: {
        paddingVertical: Spacing.xs,
        paddingHorizontal: Spacing.sm,
        borderWidth: 1,
        borderColor: Colors.primary,
        borderRadius: 8,
    },
    hint: { paddingHorizontal: Spacing.md, marginBottom: Spacing.sm },
    errorText: { paddingHorizontal: Spacing.md, marginBottom: Spacing.sm },
    listActions: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing.md, marginBottom: Spacing.xs },
    listActionBtn: { paddingVertical: Spacing.xs, paddingHorizontal: Spacing.sm },
    list: { flex: 1 },
    listContent: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.lg, gap: Spacing.sm },
    macroLine: { marginTop: 2, flexShrink: 1 },
    nutritionTable: { gap: 3, marginTop: Spacing.xs },
    ingredients: { marginTop: 4, flexShrink: 1 },
});
