import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import React, { useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import {
    Image,
    Platform,
    ScrollView,
    Switch,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { recognizeNutritionLabel } from '../../src/adapters/ocr/TesseractOcrAdapter';
import {
    createFoodItem,
    FoodItem,
    FoodNutrient,
    NutritionColumn,
    NutrientCertainty,
    NutrientOrigin,
} from '../../src/domain/entities/FoodItem';
import {
    CustomNutrient,
    normalizeNutrientName,
    NutrientLocale,
} from '../../src/domain/entities/NutrientCatalog';
import {
    applyTemplate,
    buildTemplate,
    TemplateKind,
} from '../../src/domain/entities/NutritionTemplate';
import {
    ensureFoodNutrientsLinked,
    ensureSingleFoodItemLinked,
} from '../../src/domain/use-cases/food/LinkFoodNutrients';
import { OPEN_FOOD_FACTS_ATTRIBUTION } from '../../src/domain/use-cases/food/FormatFoodNutrition';
import {
    MergedFoodNutrient,
    mergeProductIntoTemplate,
} from '../../src/domain/use-cases/food/MergeProductIntoTemplate';
import { DuplicateBarcodeError } from '../../src/domain/ports/FoodItemRepository';
import { ProductLookupError } from '../../src/domain/ports/ProductLookup';
import { parseBarcode } from '../../src/domain/value-objects/Barcode';
import { generateId } from '../../src/domain/value-objects/UUID';
import { parseLocalizedDecimal } from '../../src/domain/value-objects/LocalizedDecimal';
import { Button } from '../../src/ui/components/Button';
import { Card } from '../../src/ui/components/Card';
import { Input } from '../../src/ui/components/Input';
import { BarcodeScannerModal } from '../../src/ui/components/food/BarcodeScannerModal';
import { IngredientsCropModal } from '../../src/ui/components/food/IngredientsCropModal';
import { ManualBarcodeModal } from '../../src/ui/components/food/ManualBarcodeModal';
import { NutrientOption, NutrientPickerModal } from '../../src/ui/components/food/NutrientPickerModal';
import { useRepositories } from '../../src/ui/hooks/useSupabase';
import { Colors, Radius, Spacing, Typography } from '../../src/ui/theme';
import { alertAsync, confirmAsync } from '../../src/ui/utils/dialogs';
import { FOOD_SCAN_RECOGNIZED_TEXT_LABEL } from './copy';
import { leaveFoodScan } from './navigation';

interface ColumnDraft {
    id: string;
    label: string;
    basisAmount: string;
    basisUnit: string;
}

interface NutrientValueDraft {
    amount: string;
    unit: string;
    dailyValuePercent: string;
    certainty: NutrientCertainty;
    origin: NutrientOrigin;
}

interface NutrientDraft {
    id: string;
    nutrientId: string | null;
    label: string;
    pendingCustomOffKey?: string;
    values: Record<string, NutrientValueDraft>;
}

const TEMPLATE_OPTIONS: Array<{ kind: TemplateKind; label: string }> = [
    { kind: 'eu', label: 'UE/Portugal' },
    { kind: 'br', label: 'Brasil' },
    { kind: 'blank', label: 'Em branco' },
];

function emptyColumn(): ColumnDraft {
    return { id: generateId(), label: 'Porção', basisAmount: '', basisUnit: '' };
}

function unknownValueDraft(defaultUnit = ''): NutrientValueDraft {
    return {
        amount: '',
        unit: defaultUnit,
        dailyValuePercent: '',
        certainty: 'unknown',
        origin: 'manual',
    };
}

function columnToDraft(column: NutritionColumn): ColumnDraft {
    return {
        id: column.id,
        label: column.label,
        basisAmount: column.basisAmount === null ? '' : String(column.basisAmount),
        basisUnit: column.basisUnit ?? '',
    };
}

function nutrientToDraft(nutrient: FoodNutrient | MergedFoodNutrient): NutrientDraft {
    return {
        id: nutrient.id,
        nutrientId: nutrient.nutrientId ?? null,
        label: nutrient.label,
        pendingCustomOffKey: 'pendingCustomOffKey' in nutrient ? nutrient.pendingCustomOffKey : undefined,
        values: Object.fromEntries(nutrient.values.map((value) => [value.columnId, {
            amount: value.amount === null ? '' : String(value.amount),
            unit: value.unit ?? '',
            dailyValuePercent: value.dailyValuePercent === null ? '' : String(value.dailyValuePercent),
            certainty: value.certainty,
            origin: value.origin,
        }])),
    };
}

function hasTypedNutritionValues(columns: ColumnDraft[], nutrients: NutrientDraft[]): boolean {
    const hasNutrientValue = nutrients.some((nutrient) =>
        Object.values(nutrient.values).some(
            (value) => value.amount.trim().length > 0 || value.dailyValuePercent.trim().length > 0,
        ),
    );
    if (hasNutrientValue) return true;
    return columns.some((column, index) =>
        index > 0 && (column.basisAmount.trim().length > 0 || column.basisUnit.trim().length > 0),
    );
}

export default function FoodScanScreen() {
    const { foodRepo, nutrientCatalogRepo, productLookup } = useRepositories();
    const params = useLocalSearchParams<{ id?: string }>();
    const foodItemId = Array.isArray(params.id) ? params.id[0] : params.id;
    const cameraRef = useRef<CameraView>(null);
    const [cameraPermission, requestCameraPermission] = useCameraPermissions();

    const [initialTemplate] = useState(() => buildTemplate('eu'));
    const [templateKind, setTemplateKind] = useState<TemplateKind>('eu');
    const [loading, setLoading] = useState(false);
    const [cameraOpen, setCameraOpen] = useState(false);
    const [pendingCropUri, setPendingCropUri] = useState<string | null>(null);
    const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false);
    const [manualBarcodeOpen, setManualBarcodeOpen] = useState(false);
    const [barcodeNotice, setBarcodeNotice] = useState<string | null>(null);
    const [existingItem, setExistingItem] = useState<FoodItem | null>(null);
    const [imageUri, setImageUri] = useState<string | null>(null);
    const [originalImagePreview, setOriginalImagePreview] = useState<string | null>(null);
    const [rawText, setRawText] = useState('');
    const [name, setName] = useState('');
    const [brand, setBrand] = useState('');
    const [barcode, setBarcode] = useState('');
    const [columns, setColumns] = useState<ColumnDraft[]>(() => initialTemplate.columns.map(columnToDraft));
    const [nutrients, setNutrients] = useState<NutrientDraft[]>(() => initialTemplate.nutrients.map(nutrientToDraft));
    const [customNutrients, setCustomNutrients] = useState<CustomNutrient[]>([]);
    const [pickerRowId, setPickerRowId] = useState<string | null>(null);
    const [ingredients, setIngredients] = useState('');
    const [availableForPlanning, setAvailableForPlanning] = useState(true);
    const [saved, setSaved] = useState(false);

    const dailyValueLabel = templateKind === 'eu' ? '% VR' : '% VD';
    const pickerLocale: NutrientLocale = templateKind === 'br' ? 'br' : 'eu';

    function populateFormFromItem(item: FoodItem) {
        setExistingItem(item);
        setName(item.name);
        setBrand(item.brandOrSource ?? '');
        setBarcode(item.barcode ?? '');
        setColumns(item.nutritionColumns.map(columnToDraft));
        setNutrients(item.nutrients.map(nutrientToDraft));
        setIngredients(item.ingredients ?? '');
        setRawText(item.rawOcrText ?? '');
        setAvailableForPlanning(item.availableForPlanning);
        setSaved(false);
    }

    React.useEffect(() => {
        let active = true;
        async function loadCatalog() {
            try {
                await ensureFoodNutrientsLinked(foodRepo, nutrientCatalogRepo);
                const list = await nutrientCatalogRepo.getCustomNutrients();
                if (active) setCustomNutrients(list);
            } catch (error) {
                console.warn('Failed to load custom nutrients:', error);
            }
        }
        loadCatalog();
        return () => { active = false; };
    }, [foodRepo, nutrientCatalogRepo]);

    React.useEffect(() => {
        if (!foodItemId) return;
        let cancelled = false;
        async function loadItem() {
            setLoading(true);
            try {
                const loaded = await foodRepo.getFoodItemById(foodItemId);
                if (!loaded) throw new Error('Food item not found');
                const item = await ensureSingleFoodItemLinked(loaded, foodRepo, nutrientCatalogRepo);
                if (cancelled) return;
                populateFormFromItem(item);
                if (item.originalImagePath) {
                    const image = await foodRepo.getOriginalImageUrl(item.originalImagePath);
                    if (!cancelled) setOriginalImagePreview(image);
                }
            } catch (cause) {
                if (!cancelled) {
                    await alertAsync('Erro', cause instanceof Error ? cause.message : 'Não foi possível carregar o alimento.');
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        loadItem();
        return () => { cancelled = true; };
    }, [foodItemId, foodRepo, nutrientCatalogRepo]);

    async function runIngredientsOcr(originalUri: string, croppedUri: string) {
        setLoading(true);
        setSaved(false);
        setImageUri(originalUri);
        setOriginalImagePreview(originalUri);
        try {
            const result = await recognizeNutritionLabel(croppedUri);
            setRawText(result.rawText);
            const extracted = result.ingredients ?? (result.rawText.trim() || null);
            if (!extracted) {
                await alertAsync('Aviso', 'Não foi possível identificar ingredientes na imagem. Preencha manualmente.');
                return;
            }
            if (ingredients.trim().length > 0) {
                const confirmed = await confirmAsync(
                    'Substituir ingredientes?',
                    'O campo Ingredientes já possui texto. Deseja substituir pelo texto lido da foto?',
                );
                if (!confirmed) return;
            }
            setIngredients(extracted);
        } catch {
            await alertAsync('Erro', 'Não foi possível ler os ingredientes. Preencha manualmente.');
        } finally {
            setLoading(false);
        }
    }

    async function pickIngredientsPhoto() {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.8,
        });

        if (result.canceled || !result.assets?.[0]?.uri) return;
        setPendingCropUri(result.assets[0].uri);
    }

    async function handleIngredientsCropConfirm(croppedUri: string) {
        const originalUri = pendingCropUri;
        setPendingCropUri(null);
        if (!originalUri) return;
        await runIngredientsOcr(originalUri, croppedUri);
    }

    async function captureFromInAppCamera() {
        if (!cameraRef.current) return;
        try {
            const photo = await cameraRef.current.takePictureAsync({ quality: 0.8 });
            if (!photo?.uri) {
                await alertAsync('Erro', 'Não foi possível capturar a imagem.');
                return;
            }

            setCameraOpen(false);
            setPendingCropUri(photo.uri);
        } catch {
            await alertAsync('Erro', 'Não foi possível capturar a imagem.');
        }
    }

    async function handleBarcodeLookup(rawCode: string) {
        setBarcodeScannerOpen(false);
        setManualBarcodeOpen(false);

        const parsed = parseBarcode(rawCode);
        if (!parsed) {
            await alertAsync('Código inválido', 'Informe um código EAN-13, EAN-8 ou UPC-A válido.');
            return;
        }

        setLoading(true);
        setBarcodeNotice(null);
        try {
            const alreadySaved = await foodRepo.getFoodItemByBarcode(parsed);
            if (alreadySaved) {
                const linked = await ensureSingleFoodItemLinked(alreadySaved, foodRepo, nutrientCatalogRepo);
                populateFormFromItem(linked);
                if (linked.originalImagePath) {
                    const image = await foodRepo.getOriginalImageUrl(linked.originalImagePath);
                    setOriginalImagePreview(image);
                }
                setBarcodeNotice('Este código de barras já está salvo. Abrindo para edição.');
                return;
            }

            const draft = await productLookup.findByBarcode(parsed);
            if (!draft) {
                setBarcode(parsed);
                setBarcodeNotice('Código de barras não encontrado no Open Food Facts. Preencha manualmente.');
                return;
            }

            const activeTemplate = buildTemplate(templateKind);
            const existingNutrientIds = new Set(
                nutrients
                    .map((nutrient) => nutrient.nutrientId)
                    .filter((id): id is string => Boolean(id)),
            );
            const merged = mergeProductIntoTemplate(activeTemplate, draft, { existingNutrientIds });
            setBarcode(merged.barcode);
            setName(merged.name);
            setBrand(merged.brandOrSource ?? '');
            setIngredients(merged.ingredients ?? '');
            setColumns(merged.columns.map(columnToDraft));
            setNutrients(merged.nutrients.map(nutrientToDraft));
            setSaved(false);
            setBarcodeNotice('Dados preenchidos via Open Food Facts. Revise antes de salvar.');
        } catch (cause) {
            setBarcode(parsed);
            await alertAsync(
                'Erro',
                cause instanceof ProductLookupError
                    ? cause.message
                    : 'Não foi possível consultar o código de barras.',
            );
        } finally {
            setLoading(false);
        }
    }

    async function switchTemplate(nextKind: TemplateKind) {
        if (nextKind === templateKind) return;
        if (hasTypedNutritionValues(columns, nutrients)) {
            const confirmed = await confirmAsync(
                'Trocar modelo',
                'Trocar o modelo substitui as colunas e linhas atuais da tabela nutricional. Deseja continuar?',
                'Trocar',
            );
            if (!confirmed) return;
        }
        const nextTemplate = buildTemplate(nextKind);
        const switched = applyTemplate(
            {
                name,
                brandOrSource: brand,
                ingredients,
                barcode: barcode.trim() || null,
                columns: [],
                nutrients: [],
            },
            nextTemplate,
        );
        setTemplateKind(nextKind);
        setColumns(switched.columns.map(columnToDraft));
        setNutrients(switched.nutrients.map(nutrientToDraft));
        setSaved(false);
    }

    function addColumn() {
        const newId = generateId();
        setColumns((current) => [...current, {
            id: newId,
            label: `Coluna ${current.length + 1}`,
            basisAmount: '',
            basisUnit: '',
        }]);
        setNutrients((current) => current.map((nutrient) => {
            const existingUnit = Object.values(nutrient.values).find((v) => v.unit.trim())?.unit ?? '';
            return {
                ...nutrient,
                values: {
                    ...nutrient.values,
                    [newId]: unknownValueDraft(existingUnit),
                },
            };
        }));
    }

    function updateColumn(id: string, field: keyof ColumnDraft, value: string) {
        setColumns((current) => current.map((column) => column.id === id ? { ...column, [field]: value } : column));
    }

    function removeColumn(id: string) {
        if (columns.length <= 1) return;
        setColumns((current) => current.filter((column) => column.id !== id));
        setNutrients((current) => current.map((nutrient) => {
            const values = { ...nutrient.values };
            delete values[id];
            return { ...nutrient, values };
        }));
    }

    function addNutrient() {
        setPickerRowId('__new__');
    }

    function handleSelectNutrient(option: NutrientOption) {
        if (!pickerRowId) return;
        if (pickerRowId === '__new__') {
            const id = generateId();
            setNutrients((current) => [...current, {
                id,
                nutrientId: option.id,
                label: option.label,
                values: Object.fromEntries(
                    columns.map((column) => [column.id, unknownValueDraft(option.defaultUnit ?? '')]),
                ),
            }]);
        } else {
            const targetId = pickerRowId;
            setNutrients((current) => current.map((nutrient) => {
                if (nutrient.id !== targetId) return nutrient;
                const nextValues = Object.fromEntries(
                    columns.map((column) => {
                        const existing = nutrient.values[column.id] ?? unknownValueDraft();
                        return [column.id, {
                            ...existing,
                            unit: option.defaultUnit ?? existing.unit,
                        }];
                    }),
                );
                return {
                    ...nutrient,
                    nutrientId: option.id,
                    label: option.label,
                    values: nextValues,
                };
            }));
        }
        setPickerRowId(null);
    }

    async function handleCreateCustomNutrient(customName: string) {
        try {
            const created = await nutrientCatalogRepo.createCustomNutrient(customName, null);
            if (created.isCustom) {
                setCustomNutrients((current) => {
                    if (current.some((item) => item.id === created.id)) return current;
                    return [...current, {
                        id: created.id,
                        name: created.name,
                        normalizedName: normalizeNutrientName(created.name),
                        defaultUnit: created.defaultUnit,
                        createdAt: new Date(),
                    }];
                });
            }
            handleSelectNutrient({
                id: created.id,
                label: created.name,
                secondaryLabel: created.isCustom ? 'Personalizado' : null,
                defaultUnit: created.defaultUnit,
                isCustom: created.isCustom,
            });
        } catch (cause) {
            await alertAsync(
                'Erro',
                cause instanceof Error ? cause.message : 'Não foi possível criar o nutriente personalizado.',
            );
        }
    }

    const excludedPickerIds = React.useMemo(
        () => new Set(
            nutrients
                .filter((nutrient) => nutrient.id !== pickerRowId && nutrient.nutrientId)
                .map((nutrient) => nutrient.nutrientId!),
        ),
        [nutrients, pickerRowId],
    );

    function updateNutrientValue(
        nutrientId: string,
        columnId: string,
        field: keyof Omit<NutrientValueDraft, 'certainty' | 'origin'>,
        value: string,
    ) {
        setNutrients((current) => current.map((nutrient) => {
            if (nutrient.id !== nutrientId) return nutrient;
            const existing = nutrient.values[columnId] ?? unknownValueDraft();
            const changedValue = {
                ...existing,
                [field]: value,
                certainty: field === 'amount'
                    ? value.trim() ? 'confirmed' as const : 'unknown' as const
                    : existing.certainty,
                origin: existing.origin === 'database' || (field === 'amount' && value.trim())
                    ? 'manual' as const
                    : existing.origin,
            };
            return { ...nutrient, values: { ...nutrient.values, [columnId]: changedValue } };
        }));
    }

    function setNutrientCertainty(nutrientId: string, columnId: string, certainty: NutrientCertainty) {
        setNutrients((current) => current.map((nutrient) => {
            if (nutrient.id !== nutrientId) return nutrient;
            const existing = nutrient.values[columnId] ?? unknownValueDraft();
            return {
                ...nutrient,
                values: {
                    ...nutrient.values,
                    [columnId]: { ...existing, certainty },
                },
            };
        }));
    }

    function removeNutrient(id: string) {
        setNutrients((current) => current.filter((nutrient) => nutrient.id !== id));
    }

    async function saveFood() {
        if (!name.trim()) {
            await alertAsync('Erro', 'Informe o nome do alimento.');
            return;
        }
        const nutritionColumns: NutritionColumn[] = [];
        for (const column of columns) {
            if (!column.label.trim()) {
                await alertAsync('Base inválida', 'Informe um nome para cada coluna da tabela nutricional.');
                return;
            }
            const basisAmount = column.basisAmount.trim() ? parseLocalizedDecimal(column.basisAmount) : null;
            if (column.basisAmount.trim() && basisAmount === null) {
                await alertAsync('Base inválida', 'Informe uma quantidade válida para cada base nutricional.');
                return;
            }
            if ((basisAmount === null) !== !column.basisUnit.trim()) {
                await alertAsync('Base incompleta', 'Informe quantidade e unidade da base, ou deixe ambas vazias se forem desconhecidas.');
                return;
            }
            nutritionColumns.push({
                id: column.id,
                label: column.label.trim(),
                basisAmount,
                basisUnit: basisAmount === null ? null : column.basisUnit.trim(),
            });
        }

        const parsedNutrients: FoodNutrient[] = [];
        for (const nutrient of nutrients) {
            if (!nutrient.label.trim()) {
                await alertAsync('Nutriente sem nome', 'Informe o nome de cada linha ou remova a linha vazia.');
                return;
            }
            const values = [];
            for (const column of columns) {
                const draft = nutrient.values[column.id] ?? unknownValueDraft();
                const amount = draft.amount.trim() ? parseLocalizedDecimal(draft.amount) : null;
                const dailyValuePercent = draft.dailyValuePercent.trim()
                    ? parseLocalizedDecimal(draft.dailyValuePercent)
                    : null;
                if ((draft.amount.trim() && amount === null)
                    || (draft.dailyValuePercent.trim() && dailyValuePercent === null)) {
                    await alertAsync('Valor inválido', `Revise os valores de ${nutrient.label}; use vírgula ou ponto decimal.`);
                    return;
                }
                if (amount !== null && !draft.unit.trim()) {
                    await alertAsync('Unidade ausente', `Informe a unidade do valor de ${nutrient.label}.`);
                    return;
                }
                values.push({
                    columnId: column.id,
                    amount,
                    unit: draft.unit.trim() || null,
                    dailyValuePercent,
                    certainty: amount === null ? 'unknown' : draft.certainty,
                    origin: draft.origin,
                });
            }
            parsedNutrients.push({
                id: nutrient.id,
                nutrientId: nutrient.nutrientId,
                label: nutrient.label.trim(),
                values,
            });
        }

        setLoading(true);
        try {
            const assignedCatalogIds = new Set(
                parsedNutrients
                    .map((nutrient) => nutrient.nutrientId)
                    .filter((id): id is string => Boolean(id)),
            );
            const resolvedNutrients: FoodNutrient[] = [];
            const newlyCreatedCustom: CustomNutrient[] = [];

            for (let index = 0; index < parsedNutrients.length; index += 1) {
                const parsed = parsedNutrients[index];
                const draft = nutrients[index];
                if (!parsed.nutrientId && draft?.pendingCustomOffKey) {
                    const defaultUnit = parsed.values.find((value) => value.unit)?.unit ?? null;
                    const created = await nutrientCatalogRepo.createCustomNutrient(parsed.label, defaultUnit);
                    if (created.isCustom) {
                        newlyCreatedCustom.push({
                            id: created.id,
                            name: created.name,
                            normalizedName: normalizeNutrientName(created.name),
                            defaultUnit: created.defaultUnit,
                            createdAt: new Date(),
                        });
                    }
                    const nextId = assignedCatalogIds.has(created.id) ? null : created.id;
                    if (nextId) assignedCatalogIds.add(nextId);
                    resolvedNutrients.push({ ...parsed, nutrientId: nextId });
                } else {
                    resolvedNutrients.push(parsed);
                }
            }

            if (newlyCreatedCustom.length > 0) {
                setCustomNutrients((current) => {
                    const existingIds = new Set(current.map((entry) => entry.id));
                    return [
                        ...current,
                        ...newlyCreatedCustom.filter((entry) => !existingIds.has(entry.id)),
                    ];
                });
            }

            const validated = createFoodItem({
                name: name.trim(),
                brandOrSource: brand.trim() || null,
                barcode: barcode.trim() || null,
                nutritionColumns,
                nutrients: resolvedNutrients,
                ingredients: ingredients.trim() || null,
                rawOcrText: rawText || null,
                originalImagePath: existingItem?.originalImagePath ?? null,
                availableForPlanning,
            });
            const item = existingItem
                ? { ...validated, id: existingItem.id, createdAt: existingItem.createdAt }
                : validated;
            const savedItem = existingItem
                ? await foodRepo.updateFoodItem(item, imageUri ?? undefined)
                : await foodRepo.saveFoodItem(item, imageUri ?? undefined);
            populateFormFromItem(savedItem);
            setImageUri(null);
            setSaved(true);
            await alertAsync('Salvo', `${item.name} salvo com sucesso!`);
            leaveFoodScan();
        } catch (cause) {
            if (cause instanceof DuplicateBarcodeError) {
                const duplicate = await foodRepo.getFoodItemById(cause.existingFoodItemId);
                if (duplicate) {
                    populateFormFromItem(duplicate);
                }
                setBarcodeNotice('Este código de barras já está salvo. Abrindo para edição.');
                await alertAsync('Código já cadastrado', 'Este código de barras já pertence a um alimento salvo.');
            } else {
                await alertAsync('Erro', cause instanceof Error ? cause.message : 'Não foi possível salvar o alimento.');
            }
        } finally {
            setLoading(false);
        }
    }

    if (cameraOpen) {
        return (
            <View style={styles.cameraContainer}>
                <CameraView ref={cameraRef} style={styles.cameraPreview} facing="back" />
                <View style={styles.cameraControls}>
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Cancelar captura"
                        style={styles.cameraSecondaryBtn}
                        onPress={() => setCameraOpen(false)}
                    >
                        <Text style={styles.cameraSecondaryBtnText}>Cancelar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Capturar rótulo"
                        style={styles.cameraCaptureBtn}
                        onPress={captureFromInAppCamera}
                    >
                        <Text style={styles.cameraCaptureBtnText}>Capturar</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.safe}>
            <View style={styles.topBar}>
                <TouchableOpacity onPress={() => leaveFoodScan()} style={styles.backBtn}>
                    <Text style={[Typography.label, { color: Colors.textSecondary }]}>← Voltar</Text>
                </TouchableOpacity>
                <Text style={styles.title}>{existingItem ? 'Corrigir Alimento' : 'Importar Alimento'}</Text>
                <View style={styles.topBarSpacer} />
            </View>
            <ScrollView style={styles.container} contentContainerStyle={styles.content}>
                <Text style={styles.subtitle}>
                    Escaneie o rótulo nutricional ou preencha manualmente.
                </Text>

            <View style={styles.barcodeActions}>
                <Button
                    label="Ler código de barras"
                    onPress={() => setBarcodeScannerOpen(true)}
                    variant="primary"
                    loading={loading}
                />
                <Button
                    label="Digitar código"
                    onPress={() => setManualBarcodeOpen(true)}
                    variant="secondary"
                    disabled={loading}
                />
                <Button
                    label="Ler ingredientes (foto)"
                    onPress={pickIngredientsPhoto}
                    variant="ghost"
                    loading={loading}
                />
            </View>

            {barcodeNotice ? (
                <Card style={styles.noticeCard}>
                    <Text style={styles.noticeText}>{barcodeNotice}</Text>
                </Card>
            ) : null}

            {originalImagePreview ? (
                <Card style={styles.imageCard}>
                    <Text style={styles.sectionTitle}>Imagem original do rótulo</Text>
                    <Image source={{ uri: originalImagePreview }} style={styles.labelImage} resizeMode="contain" />
                </Card>
            ) : null}

            {rawText ? (
                <Card style={styles.ocrCard}>
                    <Text style={styles.ocrLabel}>{FOOD_SCAN_RECOGNIZED_TEXT_LABEL}</Text>
                    <Text style={styles.ocrText}>
                        {rawText}
                    </Text>
                </Card>
            ) : null}

            <Card style={styles.formCard}>
                <Text style={styles.sectionTitle}>Informações</Text>
                <Input label="Nome do Alimento *" value={name} onChangeText={setName} placeholder="ex: Aveia Quaker" />
                <Input label="Marca / Fonte" value={brand} onChangeText={setBrand} placeholder="ex: Quaker" />
                <Input
                    label="Código de barras"
                    value={barcode}
                    onChangeText={setBarcode}
                    keyboardType="number-pad"
                    placeholder="ex: 7896004009377"
                />
                <View style={styles.switchRow}>
                    <Text style={styles.formLabel}>Disponível para planejamento</Text>
                    <Switch value={availableForPlanning} onValueChange={setAvailableForPlanning} />
                </View>
            </Card>

            <Card style={styles.formCard}>
                <Text style={styles.sectionTitle}>Tabela Nutricional</Text>
                <View style={styles.templateSection}>
                    <Text style={styles.formLabel}>Modelo de rótulo</Text>
                    <View style={styles.templateRow}>
                        {TEMPLATE_OPTIONS.map((option) => {
                            const selected = templateKind === option.kind;
                            return (
                                <TouchableOpacity
                                    key={option.kind}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    style={[
                                        styles.templateChip,
                                        selected && styles.templateChipSelected,
                                    ]}
                                    onPress={() => switchTemplate(option.kind)}
                                >
                                    <Text style={[
                                        styles.templateChipText,
                                        selected && styles.templateChipTextSelected,
                                    ]}>
                                        {option.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
                {columns.map((column, index) => (
                    <View key={column.id} style={styles.columnCard}>
                        <Text style={styles.formLabel}>Base {index + 1}</Text>
                        <Input label="Nome da coluna" value={column.label}
                            onChangeText={(value) => updateColumn(column.id, 'label', value)}
                            placeholder="Por porção, por 100 g, por 100 ml..." />
                        <View style={styles.inlineInputs}>
                            <Input label="Quantidade da base" value={column.basisAmount}
                                onChangeText={(value) => updateColumn(column.id, 'basisAmount', value)}
                                keyboardType="decimal-pad" placeholder="Desconhecida" style={styles.inlineInput} />
                            <Input label="Unidade da base" value={column.basisUnit}
                                onChangeText={(value) => updateColumn(column.id, 'basisUnit', value)}
                                placeholder="g, ml..." style={styles.inlineInput} />
                        </View>
                        {columns.length > 1 && (
                            <Button label={`Remover base ${index + 1}`} variant="ghost" onPress={() => removeColumn(column.id)} />
                        )}
                    </View>
                ))}
                <Button label="+ Adicionar coluna/base" variant="secondary" onPress={addColumn} />

                {nutrients.map((nutrient, nutrientIndex) => (
                    <View key={nutrient.id} style={styles.nutrientCard}>
                        <Text style={styles.formLabel}>Nutriente {nutrientIndex + 1}</Text>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={`Selecionar nutriente ${nutrientIndex + 1}`}
                            style={styles.pickerTrigger}
                            onPress={() => setPickerRowId(nutrient.id)}
                        >
                            <Text style={nutrient.label ? styles.pickerValueText : styles.pickerPlaceholderText}>
                                {nutrient.label || 'Selecionar nutriente...'}
                            </Text>
                            <Text style={styles.pickerChevron}>Alterar ▾</Text>
                        </TouchableOpacity>
                        {columns.map((column, columnIndex) => {
                            const value = nutrient.values[column.id] ?? unknownValueDraft();
                            const amountPlaceholder = columnIndex === 0
                                ? `Valor ${nutrientIndex + 1}`
                                : `Valor ${nutrientIndex + 1} (${column.label})`;
                            return (
                                <View key={column.id} style={styles.nutrientValue}>
                                    <Text style={styles.formLabel}>{column.label}</Text>
                                    <View style={styles.inlineInputs}>
                                        <Input label="Valor" value={value.amount}
                                            onChangeText={(next) => updateNutrientValue(nutrient.id, column.id, 'amount', next)}
                                            keyboardType="decimal-pad" placeholder={amountPlaceholder}
                                            style={styles.inlineInput} />
                                        <Input label="Unidade" value={value.unit}
                                            onChangeText={(next) => updateNutrientValue(nutrient.id, column.id, 'unit', next)}
                                            placeholder="g, mg, µg, kcal..." style={styles.inlineInput} />
                                        <Input label={dailyValueLabel} value={value.dailyValuePercent}
                                            onChangeText={(next) => updateNutrientValue(nutrient.id, column.id, 'dailyValuePercent', next)}
                                            keyboardType="decimal-pad" placeholder={dailyValueLabel}
                                            style={styles.inlineInput} />
                                    </View>
                                    <View style={styles.certaintyRow}>
                                        <Text style={styles.certaintyText}>
                                            {value.certainty === 'uncertain' ? 'Leitura OCR incerta'
                                                : value.certainty === 'unknown' ? 'Valor desconhecido'
                                                    : 'Valor revisado'}
                                        </Text>
                                        {value.certainty !== 'unknown' && (
                                            <Button
                                                label={value.certainty === 'uncertain' ? 'Confirmar' : 'Marcar incerto'}
                                                variant="ghost"
                                                onPress={() => setNutrientCertainty(
                                                    nutrient.id,
                                                    column.id,
                                                    value.certainty === 'uncertain' ? 'confirmed' : 'uncertain',
                                                )}
                                            />
                                        )}
                                        {value.origin === 'database' && value.amount.trim().length > 0 && (
                                            <View style={styles.offBadge}>
                                                <Text style={styles.offBadgeText}>Open Food Facts</Text>
                                            </View>
                                        )}
                                        {columnIndex === 0 && value.origin === 'derived' && (
                                            <Text style={styles.certaintyText}>Calculado</Text>
                                        )}
                                    </View>
                                </View>
                            );
                        })}
                        <Button label={`Remover ${nutrient.label || 'nutriente'}`} variant="ghost"
                            onPress={() => removeNutrient(nutrient.id)} />
                    </View>
                ))}
                {nutrients.some((nutrient) =>
                    Object.values(nutrient.values).some(
                        (value) => value.origin === 'database' && value.amount.trim().length > 0,
                    ),
                ) && (
                    <Text style={styles.offAttribution}>{OPEN_FOOD_FACTS_ATTRIBUTION}</Text>
                )}
                <Button label="+ Adicionar nutriente" variant="secondary" onPress={addNutrient} />
                <Input
                    label="Ingredientes"
                    value={ingredients}
                    onChangeText={setIngredients}
                    multiline
                    placeholder="Farinha de aveia, sal..."
                />
            </Card>

            <NutrientPickerModal
                visible={pickerRowId !== null}
                locale={pickerLocale}
                customNutrients={customNutrients}
                excludedIds={excludedPickerIds}
                onSelect={handleSelectNutrient}
                onCreateCustom={handleCreateCustomNutrient}
                onClose={() => setPickerRowId(null)}
            />

            <BarcodeScannerModal
                visible={barcodeScannerOpen}
                onDetected={handleBarcodeLookup}
                onFallbackToManual={() => {
                    setBarcodeScannerOpen(false);
                    setManualBarcodeOpen(true);
                }}
                onClose={() => setBarcodeScannerOpen(false)}
            />

            <ManualBarcodeModal
                visible={manualBarcodeOpen}
                initialValue={barcode}
                onSubmit={handleBarcodeLookup}
                onClose={() => setManualBarcodeOpen(false)}
            />

            <IngredientsCropModal
                visible={pendingCropUri !== null}
                imageUri={pendingCropUri}
                onConfirm={handleIngredientsCropConfirm}
                onClose={() => setPendingCropUri(null)}
            />

            <Button
                label={saved ? '✓ Salvo!' : existingItem ? 'Salvar Correções' : 'Salvar Alimento'}
                onPress={saveFood}
                variant={saved ? 'secondary' : 'primary'}
                loading={loading}
                style={styles.saveButton}
            />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: Colors.background,
    },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: Spacing.md,
        paddingTop: Spacing.md,
        paddingBottom: Spacing.sm,
    },
    backBtn: {
        width: 60,
    },
    topBarSpacer: {
        width: 60,
    },
    container: {
        flex: 1,
        backgroundColor: Colors.background,
    },
    content: {
        padding: Spacing.md,
        paddingBottom: Spacing.xxl,
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: Colors.textPrimary,
    },
    subtitle: {
        fontSize: 14,
        color: Colors.textSecondary,
        marginBottom: Spacing.lg,
    },
    scanButton: {
        marginBottom: Spacing.md,
    },
    barcodeActions: {
        gap: Spacing.xs,
        marginBottom: Spacing.md,
    },
    noticeCard: {
        marginBottom: Spacing.md,
        borderColor: Colors.primary,
    },
    noticeText: {
        color: Colors.textPrimary,
        fontSize: 13,
    },
    ocrCard: {
        marginBottom: Spacing.md,
    },
    imageCard: {
        marginBottom: Spacing.md,
    },
    labelImage: {
        width: '100%',
        height: 220,
        backgroundColor: Colors.surface,
    },
    ocrLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: Colors.textDisabled,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: Spacing.xs,
    },
    ocrText: {
        fontSize: 12,
        color: Colors.textSecondary,
        fontFamily: 'monospace',
    },
    formCard: {
        marginBottom: Spacing.md,
    },
    templateSection: {
        marginBottom: Spacing.md,
    },
    templateRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.xs,
    },
    templateChip: {
        paddingVertical: Spacing.xs + 2,
        paddingHorizontal: Spacing.md,
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: Colors.border,
        backgroundColor: Colors.surface,
    },
    templateChipSelected: {
        borderColor: Colors.primary,
        backgroundColor: Colors.surfaceElevated,
    },
    templateChipText: {
        color: Colors.textSecondary,
        fontSize: 13,
        fontWeight: '600',
    },
    templateChipTextSelected: {
        color: Colors.primary,
    },
    pickerTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: Colors.surface,
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: Radius.md,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.sm + 2,
        minHeight: 46,
        marginBottom: Spacing.xs,
    },
    pickerValueText: {
        color: Colors.textPrimary,
        fontSize: 14,
        fontWeight: '600',
    },
    pickerPlaceholderText: {
        color: Colors.textDisabled,
        fontSize: 14,
    },
    pickerChevron: {
        color: Colors.primary,
        fontSize: 12,
        fontWeight: '600',
    },
    columnCard: {
        padding: Spacing.sm,
        marginBottom: Spacing.sm,
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: 8,
    },
    nutrientCard: {
        padding: Spacing.sm,
        marginTop: Spacing.sm,
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: 8,
    },
    nutrientValue: {
        paddingTop: Spacing.xs,
        marginTop: Spacing.xs,
        borderTopWidth: 1,
        borderTopColor: Colors.border,
    },
    inlineInputs: {
        flexDirection: 'row',
        gap: Spacing.sm,
    },
    inlineInput: {
        flex: 1,
    },
    switchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: Spacing.sm,
    },
    formLabel: {
        color: Colors.textSecondary,
        fontSize: 12,
        fontWeight: '600',
        marginBottom: Spacing.xs,
    },
    certaintyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
    },
    certaintyText: {
        color: Colors.textSecondary,
        fontSize: 12,
    },
    offBadge: {
        paddingHorizontal: Spacing.xs + 2,
        paddingVertical: 2,
        borderRadius: Radius.sm,
        borderWidth: 1,
        borderColor: Colors.primary,
        backgroundColor: Colors.surfaceElevated,
    },
    offBadgeText: {
        color: Colors.primary,
        fontSize: 11,
        fontWeight: '600',
    },
    offAttribution: {
        color: Colors.textDisabled,
        fontSize: 12,
        marginTop: Spacing.sm,
        marginBottom: Spacing.xs,
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.textPrimary,
        marginBottom: Spacing.md,
    },
    saveButton: {
        marginTop: Spacing.sm,
    },
    cameraContainer: {
        flex: 1,
        backgroundColor: '#000',
    },
    cameraPreview: {
        flex: 1,
    },
    cameraControls: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.md,
        backgroundColor: Colors.surface,
    },
    cameraSecondaryBtn: {
        paddingVertical: Spacing.sm,
        paddingHorizontal: Spacing.md,
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: 8,
    },
    cameraSecondaryBtnText: {
        color: Colors.textSecondary,
        fontSize: 14,
        fontWeight: '600',
    },
    cameraCaptureBtn: {
        paddingVertical: Spacing.sm,
        paddingHorizontal: Spacing.md,
        borderRadius: 8,
        backgroundColor: Colors.primary,
    },
    cameraCaptureBtnText: {
        color: Colors.onPrimary,
        fontSize: 14,
        fontWeight: '700',
    },
});
