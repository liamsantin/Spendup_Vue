<script setup lang="ts">
/**
 * Fiche d'une projection : en-tête (solde de départ et sa source, solde final, variation, point bas), courbe du solde,
 * tableau mensuel (un clic déplie les occurrences du mois) et lignes groupées Entrées / Sorties (interrupteur actif,
 * modifier, dupliquer, supprimer ; import depuis les récurrences). Sur mobile, onglets Résultat / Lignes.
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { CopyIcon, DownloadIcon, PencilIcon, PlusIcon, RefreshIcon, TrashIcon } from 'vue-tabler-icons';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { formatAccountBalance } from '@/features/accounts/format';
import ProjectionBalanceChart from '@/features/projections/components/ProjectionBalanceChart.vue';
import { cadenceText, formatProjectionDate, formatProjectionMonth, splitLines } from '@/features/projections/format';
import { PROJECTION_MAX_LINES, type ProjectionDetail, type ProjectionLine } from '@/features/projections/types';

const props = defineProps<{ projection: ProjectionDetail; busy?: boolean }>();
const emit = defineEmits<{
    addLine: [];
    importLines: [];
    captureBalance: [];
    editLine: [line: ProjectionLine];
    duplicateLine: [line: ProjectionLine];
    toggleLine: [line: ProjectionLine];
    deleteLine: [line: ProjectionLine];
}>();

const { t, locale } = useI18n();

const money = (value: number) => formatAccountBalance(value, props.projection.currency, locale.value);
const signed = (value: number) => (value > 0 ? `+${money(value)}` : money(value));
const date = (value: string | null) => (value ? formatProjectionDate(value, locale.value) : '');

const result = computed(() => props.projection.result);
const groups = computed(() => splitLines(props.projection.lines));
const canAdd = computed(() => props.projection.lines.length < PROJECTION_MAX_LINES);

const span = computed(() =>
    t(
        props.projection.isPast ? 'projections.detail.spanPast' : 'projections.detail.span',
        { n: props.projection.horizonMonths, start: date(props.projection.startDate), end: date(props.projection.endDate) },
        props.projection.horizonMonths
    )
);

const balanceSource = computed(() => {
    const b = props.projection.startBalance;
    if (b.source === 'zero') return t('projections.source.zero');
    if (b.source === 'manual') return t('projections.source.manual');
    const names = b.accounts.map((a) => a.name).join(', ');
    // Jour de capture = date de départ (fuseau de l'utilisateur), `capturedAt` étant un instant UTC.
    return t('projections.source.accounts', { accounts: names, date: date(props.projection.startDate) });
});

const cadence = (line: ProjectionLine) => cadenceText(t, date, line);

function origin(line: ProjectionLine): string | null {
    if (line.origin === 'manual') return null;
    return t('projections.line.importedFrom', { name: line.originLabel ?? '—' });
}

/* ── onglets (mobile seulement ; sur grand écran tout est affiché) ── */
type DetailTab = 'result' | 'lines';
const tab = ref<DetailTab>('result');
const tabs = computed(() => [
    { value: 'result' as DetailTab, label: t('projections.tabs.result') },
    { value: 'lines' as DetailTab, label: t('projections.tabs.lines') }
]);

/* ── tableau mensuel ── */
const openMonths = ref<Set<string>>(new Set());
const monthKey = (year: number, month: number) => `${year}-${month}`;

function toggleMonth(key: string) {
    const next = new Set(openMonths.value);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    openMonths.value = next;
}
</script>

<template>
    <div class="pj-detail" :class="`is-tab-${tab}`">
        <p class="pj-detail__span">{{ span }}</p>
        <p v-if="projection.description" class="pj-detail__note">{{ projection.description }}</p>

        <nav class="su-tabs pj-detail__tabs" :aria-label="t('projections.tabs.label')">
            <button
                v-for="item in tabs"
                :key="item.value"
                type="button"
                class="su-tab"
                :class="{ 'is-active': tab === item.value }"
                :aria-pressed="tab === item.value"
                :data-test="`tab-${item.value}`"
                @click="tab = item.value"
            >
                <span class="su-tab__label" :data-label="item.label">{{ item.label }}</span>
            </button>
        </nav>

        <!-- ── en-tête ── -->
        <div class="su-figs pj-detail__figs pj-detail__result">
            <div class="su-fig">
                <p class="su-fig__label">{{ t('projections.detail.startBalance') }}</p>
                <p class="su-fig__num">{{ money(result.startBalance) }}</p>
                <p class="su-fig__note">{{ balanceSource }}</p>
                <button type="button" class="pj-detail__capture" data-test="capture-open" :disabled="busy" @click="emit('captureBalance')">
                    <RefreshIcon :size="14" stroke-width="1.8" />
                    {{
                        projection.startBalance.source === 'accounts'
                            ? t('projections.source.recapture')
                            : t('projections.source.captureFirst')
                    }}
                </button>
            </div>
            <div class="su-fig">
                <p class="su-fig__label">{{ t('projections.detail.finalBalance') }}</p>
                <p class="su-fig__num" :class="{ 'su-neg': result.finalBalance < 0 }">{{ money(result.finalBalance) }}</p>
                <p class="su-fig__note">{{ t('projections.detail.finalNote', { date: date(result.endDate) }) }}</p>
            </div>
            <div class="su-fig">
                <p class="su-fig__label">{{ t('projections.detail.net') }}</p>
                <p class="su-fig__num">{{ signed(result.net) }}</p>
                <p class="su-fig__note">
                    {{ t('projections.detail.netNote', { inflows: money(result.totalInflows), outflows: money(result.totalOutflows) }) }}
                </p>
            </div>
            <div class="su-fig">
                <p class="su-fig__label">{{ t('projections.detail.lowest') }}</p>
                <p class="su-fig__num" :class="{ 'su-neg': result.lowestBalance < 0 }">{{ money(result.lowestBalance) }}</p>
                <p class="su-fig__note">
                    {{
                        result.firstNegativeDate
                            ? t('projections.detail.negativeFrom', { date: date(result.firstNegativeDate) })
                            : t('projections.detail.lowestOn', { date: date(result.lowestDate) })
                    }}
                </p>
            </div>
        </div>

        <!-- ── courbe ── -->
        <section class="su-section pj-detail__result">
            <header class="su-section__head">
                <h2>{{ t('projections.detail.chartTitle') }}</h2>
            </header>
            <ProjectionBalanceChart :result="result" :currency="projection.currency" />
        </section>

        <!-- ── lignes ── -->
        <section class="su-section pj-detail__lines">
            <header class="su-section__head pj-detail__lines-head">
                <h2>{{ t('projections.detail.linesTitle') }}</h2>
                <div class="pj-detail__line-actions">
                    <button
                        type="button"
                        class="su-btn su-btn--sm"
                        data-test="import-open"
                        :disabled="busy || !canAdd"
                        @click="emit('importLines')"
                    >
                        <DownloadIcon :size="16" stroke-width="1.8" />
                        {{ t('projections.actions.import') }}
                    </button>
                    <button type="button" class="su-btn su-btn--ink su-btn--sm" :disabled="busy || !canAdd" @click="emit('addLine')">
                        <PlusIcon :size="16" stroke-width="1.8" />
                        {{ t('projections.line.add') }}
                    </button>
                </div>
            </header>
            <p v-if="!projection.lines.length" class="pj-detail__muted">{{ t('projections.detail.noLines') }}</p>
            <p v-else-if="!canAdd" class="pj-detail__muted">{{ t('projections.detail.linesFull', { n: PROJECTION_MAX_LINES }) }}</p>

            <template v-for="group in ['inflows', 'outflows'] as const" :key="group">
                <div v-if="groups[group].length" class="pj-lines">
                    <h3 class="pj-lines__title">{{ t(`projections.detail.${group}`) }}</h3>
                    <ul class="pj-lines__list">
                        <li v-for="line in groups[group]" :key="line.publicId" class="pj-line" :class="{ 'is-disabled': !line.isEnabled }">
                            <div class="pj-line__main">
                                <p class="pj-line__label">
                                    {{ line.label }}
                                    <span v-if="!line.isEnabled" class="pj-line__tag">{{ t('projections.line.disabled') }}</span>
                                </p>
                                <p class="pj-line__sub">{{ cadence(line) }}</p>
                                <p v-if="origin(line)" class="pj-line__sub">{{ origin(line) }}</p>
                            </div>
                            <p class="pj-line__amount" :class="line.isInflow ? 'su-pos' : null">
                                {{ line.isInflow ? '+' : '−' }}{{ money(line.amount) }}
                            </p>
                            <div class="pj-line__actions">
                                <AppSwitch
                                    :model-value="line.isEnabled"
                                    :disabled="busy"
                                    :aria-label="t('projections.line.toggleNamed', { name: line.label })"
                                    :data-test="`toggle-${line.publicId}`"
                                    @update:model-value="emit('toggleLine', line)"
                                />
                                <button
                                    type="button"
                                    class="su-btn su-btn--sm su-btn--ghost"
                                    :disabled="busy"
                                    :aria-label="t('projections.line.editNamed', { name: line.label })"
                                    @click="emit('editLine', line)"
                                >
                                    <PencilIcon :size="16" stroke-width="1.6" />
                                </button>
                                <button
                                    type="button"
                                    class="su-btn su-btn--sm su-btn--ghost"
                                    :disabled="busy || !canAdd"
                                    :aria-label="t('projections.line.duplicateNamed', { name: line.label })"
                                    :data-test="`duplicate-${line.publicId}`"
                                    @click="emit('duplicateLine', line)"
                                >
                                    <CopyIcon :size="16" stroke-width="1.6" />
                                </button>
                                <button
                                    type="button"
                                    class="su-btn su-btn--sm su-btn--ghost"
                                    :disabled="busy"
                                    :aria-label="t('projections.line.deleteNamed', { name: line.label })"
                                    @click="emit('deleteLine', line)"
                                >
                                    <TrashIcon :size="16" stroke-width="1.6" />
                                </button>
                            </div>
                        </li>
                    </ul>
                </div>
            </template>
        </section>

        <!-- ── tableau mensuel ── -->
        <section class="su-section pj-detail__result">
            <header class="su-section__head">
                <h2>{{ t('projections.detail.tableTitle') }}</h2>
            </header>
            <div class="su-table-wrap">
                <table class="su-table pj-table">
                    <thead>
                        <tr>
                            <th scope="col">{{ t('projections.table.month') }}</th>
                            <th scope="col" class="is-num">{{ t('projections.table.inflows') }}</th>
                            <th scope="col" class="is-num">{{ t('projections.table.outflows') }}</th>
                            <th scope="col" class="is-num">{{ t('projections.table.closing') }}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <template v-for="month in result.months" :key="monthKey(month.year, month.month)">
                            <tr>
                                <th scope="row">
                                    <button
                                        type="button"
                                        class="pj-table__toggle"
                                        :aria-expanded="openMonths.has(monthKey(month.year, month.month))"
                                        :disabled="!month.occurrences.length"
                                        @click="toggleMonth(monthKey(month.year, month.month))"
                                    >
                                        <span class="pj-table__chevron" aria-hidden="true">{{
                                            openMonths.has(monthKey(month.year, month.month)) ? '▾' : '▸'
                                        }}</span>
                                        {{ formatProjectionMonth(month.year, month.month, locale) }}
                                    </button>
                                </th>
                                <td class="is-num">{{ month.inflows ? money(month.inflows) : '—' }}</td>
                                <td class="is-num">{{ month.outflows ? money(month.outflows) : '—' }}</td>
                                <td class="is-num" :class="{ 'su-neg': month.closingBalance < 0 }">
                                    {{ money(month.closingBalance) }}
                                    <span v-if="month.lowestBalance < month.closingBalance" class="pj-table__low">
                                        {{
                                            t('projections.table.lowShort', {
                                                amount: money(month.lowestBalance),
                                                date: date(month.lowestDate)
                                            })
                                        }}
                                    </span>
                                </td>
                            </tr>
                            <tr v-if="openMonths.has(monthKey(month.year, month.month))" class="pj-table__details">
                                <td colspan="4">
                                    <ul class="pj-occ">
                                        <li v-for="(occ, index) in month.occurrences" :key="`${occ.date}-${index}`" class="pj-occ__item">
                                            <span class="pj-occ__date">{{ date(occ.date) }}</span>
                                            <span class="pj-occ__label">{{ occ.label }}</span>
                                            <span class="pj-occ__amount" :class="occ.amount > 0 ? 'su-pos' : null">{{
                                                signed(occ.amount)
                                            }}</span>
                                        </li>
                                    </ul>
                                </td>
                            </tr>
                        </template>
                    </tbody>
                </table>
            </div>
        </section>

        <p class="pj-detail__disclaimer">{{ t('projections.disclaimer') }}</p>
    </div>
</template>

<style scoped>
.pj-detail {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
}

.pj-detail__span,
.pj-detail__note {
    margin: 0;
    color: var(--gray);
    font-size: 14px;
}

.pj-detail__note {
    white-space: pre-line;
}

.pj-detail__figs {
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
}

.pj-detail__tabs {
    display: none;
}

.pj-detail__capture {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-top: 6px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--blue-ink);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
}

.pj-detail__capture:hover:not(:disabled) {
    text-decoration: underline;
}

.pj-detail__capture:disabled {
    color: var(--gray);
    cursor: default;
}

.pj-detail__line-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.pj-detail__muted {
    margin: 0 0 12px;
    color: var(--gray);
    font-size: 13px;
}

.pj-detail__disclaimer {
    margin: 0;
    color: var(--gray);
    font-size: 12.5px;
}

.pj-lines + .pj-lines {
    margin-top: 20px;
}

.pj-lines__title {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 700;
}

.pj-lines__list {
    margin: 0;
    padding: 0;
    list-style: none;
}

.pj-line {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 12px;
    padding: 10px 0;
    border-top: 1px solid var(--line);
}

.pj-line.is-disabled .pj-line__main,
.pj-line.is-disabled .pj-line__amount {
    opacity: 0.5;
}

.pj-line__main p {
    margin: 0;
}

.pj-line__label {
    font-size: 14px;
    font-weight: 600;
}

.pj-line__tag {
    margin-left: 6px;
    color: var(--gray);
    font-size: 12px;
    font-weight: 400;
}

.pj-line__sub {
    color: var(--gray);
    font-size: 13px;
}

.pj-line__amount {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.pj-line__actions {
    display: flex;
    align-items: center;
    gap: 4px;
}

.pj-table__toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
}

.pj-table__toggle:disabled {
    cursor: default;
}

.pj-table__toggle:disabled .pj-table__chevron {
    visibility: hidden;
}

.pj-table__chevron {
    width: 10px;
    color: var(--gray);
}

.pj-table__low {
    display: block;
    color: var(--gray);
    font-size: 12px;
    font-weight: 400;
}

.pj-table__details td {
    padding-top: 0;
}

.pj-occ {
    margin: 0;
    padding: 0 0 0 16px;
    list-style: none;
}

.pj-occ__item {
    display: grid;
    grid-template-columns: 8rem minmax(0, 1fr) auto;
    gap: 12px;
    padding: 4px 0;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
}

.pj-occ__date {
    color: var(--gray);
}

@media (max-width: 700px) {
    .pj-detail__tabs {
        display: flex;
    }

    .pj-detail.is-tab-result .pj-detail__lines,
    .pj-detail.is-tab-lines .pj-detail__result {
        display: none;
    }
}

@media (max-width: 600px) {
    /* titre au-dessus : « Importer… » est aussi large que l'écran */
    .pj-detail__lines-head {
        flex-wrap: wrap;
    }

    .pj-line {
        grid-template-columns: minmax(0, 1fr) auto;
    }

    .pj-line__actions {
        grid-column: 1 / -1;
        justify-content: flex-end;
    }

    .pj-occ__item {
        grid-template-columns: minmax(0, 1fr) auto;
    }

    .pj-occ__date {
        grid-column: 1 / -1;
    }
}
</style>
