<script setup lang="ts">
/** Une feuille : son type, le champ de chaque colonne, puis ce qui manque ou n'a pas été reconnu. */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { SettingsIcon, TemplateIcon } from 'vue-tabler-icons';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import DataTemplateNameModal from '@/features/data-imports/components/DataTemplateNameModal.vue';
import { fieldsOf, type AnyField } from '@/features/data-imports/definitions';
import { matchKey } from '@/features/data-imports/definitions/world';
import { fieldOf, typeName } from '@/features/data-imports/format';
import { columnsOf, dataRows, missingFields, unknownValues } from '@/features/data-imports/mapping';
import { useDataImportDraftStore, type DraftTable } from '@/features/data-imports/stores/data-import-draft-store';
import { DATA_TYPES, isDataType, labelOf } from '@/features/data-imports/types';
import { IMPORT_DATE_FORMATS, IMPORT_DECIMAL_SEPARATORS, IMPORT_ENCODINGS, IMPORT_SEPARATORS } from '@/features/imports/types';

const props = defineProps<{ item: DraftTable }>();

const { t, locale } = useI18n();
const draft = useDataImportDraftStore();

const optionsOpen = ref(false);
const templateOpen = ref(false);

const id = computed(() => props.item.table.id);
const mapping = computed(() => props.item.mapping);
const isCsv = computed(() => props.item.table.kind === 'csv');
const rowCount = computed(() => dataRows(props.item.table, mapping.value).length);
const columns = computed(() => (mapping.value.type ? columnsOf(props.item.table, mapping.value) : []));

/** « comptes.csv », ou « Comptes — reprise.xlsx » pour une feuille d'un classeur. */
const title = computed(() => (isCsv.value ? props.item.table.name : `${props.item.table.name} — ${props.item.fileName}`));

const typeItems = computed(() => [
    { title: t('dataImport.columns.skipSheet'), value: '' },
    ...DATA_TYPES.map((value) => ({ title: typeName(value, locale.value), value }))
]);

function fieldLabel(field: AnyField): string {
    return `${labelOf(field.labels, locale.value)}${field.required ? ' *' : ''}`;
}

const fieldItems = computed(() => [
    { title: t('dataImport.columns.skipColumn'), value: '' },
    ...(mapping.value.type ? fieldsOf(mapping.value.type).map((field) => ({ title: fieldLabel(field), value: field.key })) : [])
]);

function fieldAt(index: number): string {
    return Object.keys(mapping.value.columns).find((key) => mapping.value.columns[key] === index) ?? '';
}

function assign(index: number, field: string) {
    const current = fieldAt(index);
    if (field) draft.setColumn(id.value, field, index);
    else if (current) draft.setColumn(id.value, current, null);
}

/** Champs obligatoires sans colonne : une même valeur peut servir à toutes les lignes, sauf pour un nom ou une date. */
const missing = computed(() =>
    mapping.value.type
        ? fieldsOf(mapping.value.type)
              .filter((field) => field.required && !(field.key in mapping.value.columns))
              .filter((field) => mapping.value.defaults[field.key] || missingFields(mapping.value).includes(field))
              .map((field) => ({ field, items: defaultItems(field) }))
        : []
);

function defaultItems(field: AnyField): { title: string; value: string }[] {
    if (field.choices) return field.choices.map((choice) => ({ title: labelOf(choice.labels, locale.value), value: choice.value }));
    if (field.link !== 'account') return [];
    return (draft.known?.account ?? [])
        .filter((account) => account.isActive && account.isFamily !== true && account.myRole !== 'viewer')
        .map((account) => ({ title: account.name, value: account.publicId }));
}

const LEAVE_EMPTY = '-';

const unknown = computed(() =>
    mapping.value.type
        ? unknownValues(props.item.table, mapping.value).map((value) => {
              const field = fieldOf(mapping.value.type!, value.field) as AnyField;
              return {
                  ...value,
                  label: labelOf(field.labels, locale.value),
                  chosen: settled(value),
                  items: [
                      { title: t('dataImport.columns.leaveEmpty'), value: LEAVE_EMPTY },
                      ...(field.choices ?? []).map((choice) => ({ title: labelOf(choice.labels, locale.value), value: choice.value }))
                  ]
              };
          })
        : []
);

/** Équivalent déjà choisi ; vide : rien n'est choisi. */
function settled({ field, text }: { field: string; text: string }): string {
    const value = mapping.value.values[field]?.[matchKey(text)];
    return value === undefined ? '' : value || LEAVE_EMPTY;
}

function settle(field: string, text: string, value: string) {
    draft.setValue(id.value, field, text, value === LEAVE_EMPTY ? '' : value);
}

const auto = computed(() => ({ title: t('importsPage.mapping.auto'), value: '' }));
const SEPARATOR_KEYS: Readonly<Record<string, string>> = { ';': 'semicolon', ',': 'comma', '|': 'pipe', tab: 'tab' };
const encodingItems = computed(() => IMPORT_ENCODINGS.map((value) => ({ title: value, value })));
const separatorItems = computed(() =>
    IMPORT_SEPARATORS.map((value) => ({ title: t(`importsPage.mapping.separators.${SEPARATOR_KEYS[value]}`), value }))
);
const dateItems = computed(() => [auto.value, ...IMPORT_DATE_FORMATS.map((value) => ({ title: value, value }))]);
const decimalItems = computed(() => [
    auto.value,
    ...IMPORT_DECIMAL_SEPARATORS.map((value) => ({ title: t(`importsPage.mapping.decimals.${value === '.' ? 'dot' : 'comma'}`), value }))
]);

/** Numéro de ligne tel qu'affiché dans un tableur ; `0` : pas d'en-tête. */
const headerRow = computed({
    get: () => (mapping.value.headerRow === null ? '0' : String(props.item.table.rows[mapping.value.headerRow]?.rowNumber ?? 1)),
    set: (value: string) => {
        const wanted = Number(value.trim());
        if (!value.trim() || !Number.isInteger(wanted) || wanted < 0) return;
        const index = props.item.table.rows.findIndex((row) => row.rowNumber === wanted);
        if (wanted === 0) draft.setHeaderRow(id.value, null);
        else if (index >= 0) draft.setHeaderRow(id.value, index);
    }
});

function reread(options: { encoding?: string; separator?: string }) {
    const { encoding, separator } = props.item.table;
    draft.rereadCsv(id.value, { encoding, separator, ...options });
}
</script>

<template>
    <section class="su-section data-import-table" :aria-labelledby="`data-import-table-${id}`">
        <header class="su-section__head">
            <h2 :id="`data-import-table-${id}`">{{ title }}</h2>
            <span class="data-import-table__count">{{ t('dataImport.filesStep.lines', { count: rowCount }, rowCount) }}</span>
        </header>

        <div class="data-import-table__type">
            <AppSelect
                :model-value="mapping.type ?? ''"
                :items="typeItems"
                :label="t('dataImport.columns.content')"
                float-label
                hide-details
                @update:model-value="draft.setType(id, isDataType($event) ? $event : null)"
            />
            <span v-if="item.template" class="su-chip data-import-table__template">
                {{ t('dataImport.columns.template', { name: item.template.name }) }}
            </span>
        </div>

        <template v-if="mapping.type">
            <div class="su-table-wrap">
                <table class="su-table data-import-table__columns">
                    <thead>
                        <tr>
                            <th scope="col">{{ t('dataImport.columns.fileColumn') }}</th>
                            <th scope="col" class="data-import-table__samples">{{ t('dataImport.columns.samples') }}</th>
                            <th scope="col">{{ t('dataImport.columns.target') }}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="column in columns" :key="column.index">
                            <th scope="row">
                                {{ column.header ?? t('importsPage.mapping.columnIndex', { n: column.index + 1 }) }}
                                <!-- téléphone : les exemples passent sous le nom, le tableau tient dans l'écran -->
                                <span class="data-import-table__inline">{{ column.samples.join(', ') }}</span>
                            </th>
                            <td class="data-import-table__samples">{{ column.samples.join(', ') || '—' }}</td>
                            <td class="data-import-table__target">
                                <AppSelect
                                    :model-value="fieldAt(column.index)"
                                    :items="fieldItems"
                                    :label="
                                        t('dataImport.columns.targetFor', {
                                            name: column.header ?? t('importsPage.mapping.columnIndex', { n: column.index + 1 })
                                        })
                                    "
                                    searchable
                                    hide-details
                                    @update:model-value="assign(column.index, $event)"
                                />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div v-if="missing.length" class="data-import-table__block">
                <h3 class="data-import-table__subtitle">{{ t('dataImport.columns.missing') }}</h3>
                <div class="data-import-table__grid">
                    <template v-for="{ field, items } in missing" :key="field.key">
                        <AppSelect
                            v-if="items.length"
                            :model-value="mapping.defaults[field.key] ?? ''"
                            :items="items"
                            :label="fieldLabel(field)"
                            :hint="t('dataImport.columns.sameForAll')"
                            persistent-hint
                            float-label
                            @update:model-value="draft.setDefault(id, field.key, $event)"
                        />
                        <p v-else class="data-import-table__needed">
                            {{ t('dataImport.columns.needsColumn', { name: labelOf(field.labels, locale) }) }}
                        </p>
                    </template>
                </div>
            </div>

            <div v-if="unknown.length" class="data-import-table__block">
                <h3 class="data-import-table__subtitle">{{ t('dataImport.columns.unknown') }}</h3>
                <p class="data-import-table__hint">{{ t('dataImport.columns.unknownHint') }}</p>
                <div class="data-import-table__grid">
                    <AppSelect
                        v-for="value in unknown"
                        :key="`${value.field}-${value.text}`"
                        :model-value="value.chosen"
                        :items="value.items"
                        :label="`${value.label} : « ${value.text} »`"
                        :hint="t('dataImport.filesStep.lines', { count: value.count }, value.count)"
                        persistent-hint
                        float-label
                        @update:model-value="settle(value.field, value.text, $event)"
                    />
                </div>
            </div>

            <div class="data-import-table__actions">
                <button type="button" class="su-btn su-btn--sm" :aria-expanded="optionsOpen" @click="optionsOpen = !optionsOpen">
                    <SettingsIcon :size="16" stroke-width="1.6" aria-hidden="true" />
                    {{ t('dataImport.columns.options') }}
                </button>
                <button v-if="!item.template" type="button" class="su-btn su-btn--sm" @click="templateOpen = true">
                    <TemplateIcon :size="16" stroke-width="1.6" aria-hidden="true" />
                    {{ t('importsPage.actions.saveAsTemplate') }}
                </button>
            </div>
            <div v-if="optionsOpen" class="data-import-table__grid">
                <AppTextField
                    :model-value="headerRow"
                    :label="t('importsPage.mapping.headerRow')"
                    :hint="t('dataImport.columns.headerRowHint')"
                    persistent-hint
                    inputmode="numeric"
                    variant="outlined"
                    @change="headerRow = ($event.target as HTMLInputElement).value"
                />
                <AppSelect
                    :model-value="mapping.dateFormat ?? ''"
                    :items="dateItems"
                    :label="t('importsPage.mapping.dateFormat')"
                    float-label
                    hide-details
                    @update:model-value="draft.setFormat(id, { dateFormat: $event || null })"
                />
                <AppSelect
                    :model-value="mapping.decimalSeparator ?? ''"
                    :items="decimalItems"
                    :label="t('importsPage.mapping.decimalSeparator')"
                    float-label
                    hide-details
                    @update:model-value="draft.setFormat(id, { decimalSeparator: $event === '.' || $event === ',' ? $event : null })"
                />
                <template v-if="isCsv">
                    <AppSelect
                        :model-value="item.table.encoding ?? ''"
                        :items="encodingItems"
                        :label="t('importsPage.mapping.encoding')"
                        float-label
                        hide-details
                        @update:model-value="reread({ encoding: $event })"
                    />
                    <AppSelect
                        :model-value="item.table.separator ?? ''"
                        :items="separatorItems"
                        :label="t('importsPage.mapping.separator')"
                        float-label
                        hide-details
                        @update:model-value="reread({ separator: $event })"
                    />
                </template>
            </div>
        </template>

        <DataTemplateNameModal
            v-model="templateOpen"
            :title="t('importsPage.templateForm.createTitle')"
            :initial-name="item.table.name"
            :save="(name) => draft.saveTemplate(id, name)"
        />
    </section>
</template>

<style scoped>
.data-import-table {
    display: flex;
    flex-direction: column;
    gap: 20px;
}

.data-import-table .su-section__head {
    margin-bottom: 0;
}

.data-import-table__count,
.data-import-table__hint {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.data-import-table__type {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
}

.data-import-table__type > :first-child {
    flex: 0 1 320px;
}

.data-import-table__template {
    --chip-color: var(--blue);
}

.data-import-table__columns tbody th {
    padding: 8px;
    color: var(--ink);
    font-size: 14px;
    font-weight: 700;
    white-space: normal;
}

.data-import-table__columns td {
    padding: 8px;
}

.data-import-table__samples {
    max-width: 280px;
    overflow: hidden;
    color: var(--gray);
    text-overflow: ellipsis;
    white-space: nowrap;
}

.data-import-table__inline {
    display: none;
}

.data-import-table__target {
    width: 300px;
    min-width: 200px;
}

.data-import-table__block {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.data-import-table__subtitle {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
}

.data-import-table__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
    gap: 16px;
}

.data-import-table__needed {
    margin: 0;
    color: var(--danger);
    font-size: 14px;
}

.data-import-table__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

@media (max-width: 767px) {
    .data-import-table__columns .data-import-table__samples {
        display: none;
    }

    .data-import-table__inline {
        display: block;
        color: var(--gray);
        font-size: 13px;
        font-weight: 400;
        overflow-wrap: anywhere;
    }

    .data-import-table__columns th:first-child {
        padding-left: 0;
    }

    .data-import-table__target {
        width: 55%;
        min-width: 0;
    }

    .data-import-table__columns .data-import-table__target {
        padding-right: 0;
    }
}
</style>
