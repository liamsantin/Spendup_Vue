<script setup lang="ts">
/**
 * Dossier imprimé (roadmap phase 3, O5) : en-tête daté « état au … », avertissement juridique, liste « premiers jours »,
 * puis les parties remplies. Chaque élément porte son « où trouver l'original » et sa copie datée (établissement,
 * référence, montant indicatif) : le papier se lit sans l'application. Construit au moment de l'ouverture, sur
 * l'appareil, depuis le dossier déchiffré ; aucune donnée vivante du compte.
 *
 * Phase 7 : `tasks` imprime l'état de la liste « premiers jours » partagée entre les proches ; `notary` en fait l'export
 * pour le notaire (titre propre et liste des pièces de la bibliothèque citées, sans les fichiers eux-mêmes).
 */
defineOptions({ name: 'LegacyDossierPrint' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import LegacyPrintFrame from '@/features/legacy/components/print/LegacyPrintFrame.vue';
import { formatLegacyDate } from '@/features/legacy/format';
import { buildLegacyPrintModel, type LegacyPrintText } from '@/features/legacy/print/print-model';
import { legacySnapshotRows } from '@/features/legacy/snapshot-rows';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import type { LegacyTask } from '@/features/legacy/contacts';
import type { LegacyDossier } from '@/features/legacy/types';

const open = defineModel<boolean>({ required: true });

/** Dossier déjà déchiffré (lecture d'un proche). Absent : le dossier du propriétaire, dans le store. */
const props = defineProps<{
    source?: LegacyDossier | null;
    ownerName?: string | null;
    /** Export pour le notaire : pièces citées en annexe. */
    notary?: boolean;
    /** Liste partagée des proches (lecture d'un dossier ouvert pour décès). */
    tasks?: readonly LegacyTask[] | null;
}>();

const { t, locale } = useI18n();
const store = useLegacyStore();
const auth = useAuthStore();

/** Construit à l'ouverture (date « état au ») et seulement tant que la vue est ouverte. */
const model = computed(() => {
    if (!open.value) return null;
    const dossier = props.source ?? store.dossier;
    return dossier ? buildLegacyPrintModel(dossier, new Date(), { tasks: props.tasks ?? null }) : null;
});
const owner = computed(() => props.ownerName || auth.displayName || '');

function text(value: LegacyPrintText): string {
    if (!value) return '';
    return value.kind === 'locked' ? t('legacyPage.locked') : value.value;
}

function date(value: string | null): string {
    return formatLegacyDate(value, locale.value);
}

function doneLabel(done: { at: string; by: string | null; byMe: boolean }): string {
    const at = date(done.at);
    if (done.byMe) return t('legacyPage.firstDays.checklist.doneByMe', { date: at });
    if (!done.by) return t('legacyPage.firstDays.checklist.doneByErased', { date: at });
    return t('legacyPage.firstDays.checklist.doneBy', { date: at, name: done.by });
}

function sectionLabels(sections: readonly string[]): string {
    return sections.map((section) => t(`legacyPage.sections.${section}.label`)).join(', ');
}
</script>

<template>
    <LegacyPrintFrame
        v-model="open"
        :label="notary ? t('legacyPage.print.notary.label') : t('legacyPage.print.dossier.label')"
        :test-id="notary ? 'legacy-print-notary' : 'legacy-print-dossier'"
    >
        <template v-if="model">
            <header>
                <h1>{{ notary ? t('legacyPage.print.notary.title') : t('legacyPage.title') }}</h1>
                <p v-if="notary" data-test="legacy-print-notary-text">{{ t('legacyPage.print.notary.text') }}</p>
                <p v-if="owner" data-test="legacy-print-owner">{{ t('legacyPage.print.dossier.owner', { name: owner }) }}</p>
                <p class="legacy-print__muted" data-test="legacy-print-asof">
                    {{ t('legacyPage.print.dossier.asOf', { date: date(model.printedAt) }) }}
                    <template v-if="model.reviewedAt">
                        · {{ t('legacyPage.print.dossier.reviewed', { date: date(model.reviewedAt) }) }}</template
                    >
                </p>
                <p class="legacy-print__muted">{{ t('legacyPage.print.dossier.aging') }}</p>
            </header>

            <div class="legacy-print__notice" data-test="legacy-print-disclaimer">
                <strong>{{ t('legacyPage.disclaimer.title') }}.</strong>
                {{ t('legacyPage.disclaimer.text') }}
            </div>

            <section v-if="model.intro" class="legacy-print__block">
                <h2>{{ t('legacyPage.intro.title') }}</h2>
                <p class="legacy-print-dossier__pre">{{ text(model.intro) }}</p>
            </section>

            <section data-test="legacy-print-first-days">
                <h2>{{ t('legacyPage.firstDays.title') }}</h2>
                <p class="legacy-print__muted">{{ t('legacyPage.firstDays.intro') }}</p>
                <ol class="legacy-print-dossier__days">
                    <li
                        v-for="day in model.firstDays"
                        :key="day.key"
                        class="legacy-print__block"
                        :data-test="`legacy-print-day-${day.key}`"
                    >
                        <strong>{{ t(`legacyPage.firstDays.items.${day.key}.title`) }}</strong>
                        <span> — {{ t(`legacyPage.firstDays.items.${day.key}.text`) }}</span>
                        <span class="legacy-print__muted legacy-print-dossier__source">
                            {{ t('legacyPage.firstDays.source', { source: t(`legacyPage.firstDays.items.${day.key}.source`) }) }}
                            <template v-if="day.sections.length">
                                · {{ t('legacyPage.firstDays.see', { sections: sectionLabels(day.sections) }) }}
                            </template>
                        </span>
                        <span v-if="model.tracked" class="legacy-print-dossier__source" :data-test="`legacy-print-day-status-${day.key}`">
                            {{ day.done ? doneLabel(day.done) : t('legacyPage.firstDays.checklist.todo') }}
                        </span>
                    </li>
                </ol>
            </section>

            <section
                v-for="entry in model.sections"
                :key="entry.section"
                class="legacy-print-dossier__section"
                :data-test="`legacy-print-section-${entry.section}`"
            >
                <h2>{{ t(`legacyPage.sections.${entry.section}.label`) }}</h2>
                <div
                    v-for="item in entry.items"
                    :key="item.publicId"
                    class="legacy-print__block"
                    :data-test="`legacy-print-item-${item.publicId}`"
                >
                    <h3>{{ text(item.title) }}</h3>
                    <p v-if="item.body" class="legacy-print-dossier__pre">{{ text(item.body) }}</p>
                    <dl v-if="item.snapshot === 'locked'" class="legacy-print-dossier__rows">
                        <dt>{{ t('legacyPage.print.dossier.copy') }}</dt>
                        <dd>{{ t('legacyPage.locked') }}</dd>
                    </dl>
                    <dl v-else-if="item.snapshot" class="legacy-print-dossier__rows">
                        <template v-for="row in legacySnapshotRows(item.snapshot, t, locale)" :key="row.key">
                            <dt>{{ row.label }}</dt>
                            <dd>{{ row.value }}</dd>
                        </template>
                    </dl>
                    <p v-if="item.snapshot && item.snapshotAt" class="legacy-print__muted">
                        {{ t('legacyPage.print.dossier.copyAsOf', { date: date(item.snapshotAt) }) }}
                    </p>
                    <p :data-test="`legacy-print-location-${item.publicId}`">
                        <strong>{{ t('legacyPage.print.dossier.location') }}</strong>
                        {{ item.location ? text(item.location) : t('legacyPage.print.dossier.noLocation') }}
                    </p>
                </div>
            </section>

            <section v-if="notary" class="legacy-print__block" data-test="legacy-print-cited-files">
                <h2>{{ t('legacyPage.print.notary.filesTitle') }}</h2>
                <template v-if="model.citedFiles.length">
                    <p class="legacy-print__muted">{{ t('legacyPage.print.notary.filesIntro') }}</p>
                    <table class="legacy-print-dossier__files">
                        <thead>
                            <tr>
                                <th>{{ t('legacyPage.print.notary.file') }}</th>
                                <th>{{ t('legacyPage.print.notary.documentDate') }}</th>
                                <th>{{ t('legacyPage.print.notary.item') }}</th>
                                <th>{{ t('legacyPage.print.dossier.location') }}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for="file in model.citedFiles"
                                :key="file.itemPublicId"
                                :data-test="`legacy-print-cited-${file.itemPublicId}`"
                            >
                                <td>{{ file.fileName ?? t('legacyPage.print.notary.unnamed') }}</td>
                                <td>{{ file.documentDate ? date(file.documentDate) : '—' }}</td>
                                <td>{{ text(file.title) }} ({{ t(`legacyPage.sections.${file.section}.label`) }})</td>
                                <td>{{ file.location ? text(file.location) : t('legacyPage.print.dossier.noLocation') }}</td>
                            </tr>
                        </tbody>
                    </table>
                </template>
                <p v-else data-test="legacy-print-no-cited-files">{{ t('legacyPage.print.notary.noFiles') }}</p>
            </section>

            <section v-if="model.emptySections.length" class="legacy-print__block" data-test="legacy-print-empty">
                <h2>{{ t('legacyPage.print.dossier.emptyTitle') }}</h2>
                <p>{{ sectionLabels(model.emptySections) }}</p>
            </section>

            <footer class="legacy-print__muted legacy-print-dossier__footer">
                {{ t('legacyPage.print.dossier.footer', { date: date(model.printedAt) }) }}
            </footer>
        </template>
    </LegacyPrintFrame>
</template>

<style>
.legacy-print-dossier__pre {
    white-space: pre-line;
    overflow-wrap: anywhere;
}

.legacy-print-dossier__days {
    margin: 0;
    padding-left: 20px;
}

.legacy-print-dossier__source {
    display: block;
}

.legacy-print-dossier__rows {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 1px 12px;
    margin: 4px 0;
    font-size: 10pt;
}

.legacy-print-dossier__rows dt {
    color: #555;
}

.legacy-print-dossier__rows dd {
    margin: 0;
    overflow-wrap: anywhere;
}

.legacy-print-dossier__files {
    width: 100%;
    border-collapse: collapse;
    font-size: 10pt;
}

.legacy-print-dossier__files th,
.legacy-print-dossier__files td {
    padding: 3px 6px;
    border: 1px solid #999;
    text-align: left;
    vertical-align: top;
    overflow-wrap: anywhere;
}

.legacy-print-dossier__footer {
    margin-top: 20px;
    padding-top: 6px;
    border-top: 1px solid #999;
}
</style>
