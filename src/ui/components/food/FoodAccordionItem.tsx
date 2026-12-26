import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Colors, Spacing } from '../../theme';
import { Card } from '../Card';
import { Typography as TypographyText } from '../Typography';

interface FoodAccordionItemProps {
    id: string;
    name: string;
    expanded: boolean;
    incomplete: boolean;
    onToggle: () => void;
    children: React.ReactNode;
}

export const FoodAccordionItem = ({
    id,
    name,
    expanded,
    incomplete,
    onToggle,
    children,
}: FoodAccordionItemProps) => (
    <Card style={styles.card}>
        <TouchableOpacity
            testID={`food-item-header-${id}`}
            style={styles.header}
            onPress={onToggle}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
        >
            <TypographyText variant="h4" color={Colors.textPrimary} style={styles.name}>
                {name}
            </TypographyText>
            {incomplete && (
                <View accessible accessibilityLabel="Tabela incompleta">
                    <Ionicons name="warning-outline" size={18} color={Colors.warning} />
                </View>
            )}
            <Ionicons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={Colors.textSecondary}
            />
        </TouchableOpacity>

        {expanded && <View style={styles.body}>{children}</View>}
    </Card>
);

const styles = StyleSheet.create({
    card: { overflow: 'hidden' },
    header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
    name: { flex: 1, flexShrink: 1 },
    body: { gap: 4, marginTop: Spacing.xs },
});
