<script setup lang="ts">
/**
 * Alternative textuelle d'un graphique (WCAG 1.1.1) : tableau des données derrière un
 * « Voir les données » natif (`<details>`), utilisable au clavier et au lecteur d'écran.
 */
import { useI18n } from 'vue-i18n';

defineProps<{
    caption: string;
    columns: string[];
    /** Première cellule = en-tête de ligne. */
    rows: string[][];
}>();

const { t } = useI18n();
</script>

<template>
    <details class="app-chart-data">
        <summary class="app-chart-data__toggle">{{ t('common.chartData') }}</summary>
        <!-- eslint-disable-next-line vuejs-accessibility/no-noninteractive-tabindex -- zone qui défile sans élément cliquable : atteinte au clavier -->
        <div class="app-chart-data__scroll" role="group" tabindex="0" :aria-label="caption">
            <table class="app-chart-data__table">
                <caption class="d-sr-only">
                    {{
                        caption
                    }}
                </caption>
                <thead>
                    <tr>
                        <th v-for="column in columns" :key="column" scope="col">{{ column }}</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="(row, index) in rows" :key="index">
                        <template v-for="(cell, cellIndex) in row" :key="cellIndex">
                            <th v-if="cellIndex === 0" scope="row">{{ cell }}</th>
                            <td v-else>{{ cell }}</td>
                        </template>
                    </tr>
                </tbody>
            </table>
        </div>
    </details>
</template>

<style scoped>
.app-chart-data {
    margin-top: 8px;
    font-size: 13px;
}

.app-chart-data__toggle {
    display: inline-block;
    min-height: 24px;
    color: var(--gray);
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 2px;
}

.app-chart-data__toggle:hover {
    color: var(--ink);
}

.app-chart-data__toggle:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
}

.app-chart-data__scroll:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: -2px;
}

.app-chart-data__scroll {
    max-height: 280px;
    margin-top: 8px;
    overflow: auto;
}

.app-chart-data__table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
}

.app-chart-data__table th,
.app-chart-data__table td {
    padding: 6px 8px;
    border-bottom: 1px solid var(--line);
    text-align: right;
    white-space: nowrap;
}

.app-chart-data__table th:first-child {
    padding-left: 0;
    text-align: left;
}

.app-chart-data__table thead th {
    color: var(--gray);
    font-weight: 400;
}

.app-chart-data__table tbody th {
    font-weight: 400;
}
</style>
