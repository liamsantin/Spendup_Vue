<script setup lang="ts">
/**
 * Page Projections (Outils) : liste `/app/planning/projections` (cartes, mini-courbe, état vide) et fiche
 * `/app/planning/projections/:publicId` (en-tête, courbe, lignes, tableau mensuel). Création en deux étapes, modification,
 * duplication, suppression, reprise du solde des comptes ; lignes ajoutées, importées des récurrences, activées ou
 * désactivées, dupliquées, modifiées ou supprimées. Hypothèses saisies, pas une prévision.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeftIcon, DotsIcon, PencilIcon, PlusIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import ProjectionCaptureModal from '@/features/projections/components/ProjectionCaptureModal.vue';
import ProjectionCard from '@/features/projections/components/ProjectionCard.vue';
import ProjectionCreateModal from '@/features/projections/components/ProjectionCreateModal.vue';
import PlanUpsell from '@/features/subscription/components/PlanUpsell.vue';
import ProjectionDetailView from '@/features/projections/components/ProjectionDetailView.vue';
import ProjectionEditModal from '@/features/projections/components/ProjectionEditModal.vue';
import ProjectionImportModal from '@/features/projections/components/ProjectionImportModal.vue';
import ProjectionLineModal from '@/features/projections/components/ProjectionLineModal.vue';
import { copyLabel } from '@/features/projections/format';
import { PROJECTIONS_PATH, projectionDetailPath, projectionPublicIdFromPath } from '@/features/projections/paths';
import { useProjectionsStore } from '@/features/projections/stores/projections-store';
import { PROJECTION_MAX_SAVED, type ProjectionDetail, type ProjectionLine, type ProjectionSummary } from '@/features/projections/types';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useProjectionsStore();

const createOpen = ref(false);
const editOpen = ref(false);
const lineOpen = ref(false);
const importOpen = ref(false);
const captureOpen = ref(false);
const editingLine = ref<ProjectionLine | null>(null);
const confirm = ref<{ kind: 'delete' } | { kind: 'deleteLine'; line: ProjectionLine } | null>(null);
const notFound = ref(false);
const actionError = ref<string | null>(null);

/* ── fiche ── */
const detailId = computed(() => projectionPublicIdFromPath(route.path));
const detail = computed(() => (detailId.value && store.detail?.publicId === detailId.value ? store.detail : null));
const detailTitle = computed(() => detail.value?.name ?? t('projections.detail.title'));

async function loadDetail(publicId: string) {
    notFound.value = false;
    actionError.value = null;
    try {
        await store.loadDetail(publicId);
    } catch (e: unknown) {
        if (AppError.fromUnknown(e).status === 404) notFound.value = true;
        else actionError.value = getErrorMessage(e);
    }
}

watch(
    detailId,
    (id) => {
        if (id) void loadDetail(id);
        else {
            store.clearDetail();
            void store.loadList();
        }
    },
    { immediate: true }
);

function backToList() {
    void router.push(PROJECTIONS_PATH);
}

function openProjection(projection: ProjectionSummary | ProjectionDetail) {
    void router.push(projectionDetailPath(projection.publicId));
}

function openAddLine() {
    editingLine.value = null;
    lineOpen.value = true;
}

function openEditLine(line: ProjectionLine) {
    editingLine.value = line;
    lineOpen.value = true;
}

const confirmOpen = computed({
    get: () => confirm.value !== null,
    set: (value: boolean) => {
        if (!value) confirm.value = null;
    }
});

const confirmTexts = computed(() => {
    const c = confirm.value;
    if (c?.kind === 'deleteLine') {
        return {
            title: t('projections.deleteLineModal.title'),
            body: t('projections.deleteLineModal.body', { name: c.line.label }),
            label: t('projections.actions.delete')
        };
    }
    return {
        title: t('projections.deleteModal.title'),
        body: t('projections.deleteModal.body', { name: detail.value?.name ?? '' }),
        label: t('projections.actions.delete')
    };
});

async function onConfirm() {
    const c = confirm.value;
    const p = detail.value;
    if (!c || !p) return;
    actionError.value = null;
    try {
        if (c.kind === 'delete') {
            await store.remove(p.publicId);
            confirm.value = null;
            backToList();
            return;
        }
        await store.removeLine(p.publicId, c.line.publicId);
    } catch (e: unknown) {
        actionError.value = getErrorMessage(e);
    }
    confirm.value = null;
}

async function run(action: () => Promise<unknown>) {
    actionError.value = null;
    try {
        await action();
    } catch (e: unknown) {
        // refus faute d'offre : l'invitation à l'offre remplace le message d'erreur
        if (!store.planRequired) actionError.value = getErrorMessage(e);
    }
}

function duplicateProjection() {
    const p = detail.value;
    if (!p) return;
    void run(async () => openProjection(await store.duplicate(p.publicId)));
}

function toggleLine(line: ProjectionLine) {
    const p = detail.value;
    if (p) void run(() => store.toggleLine(p.publicId, line));
}

function duplicateLine(line: ProjectionLine) {
    const p = detail.value;
    if (p) void run(() => store.duplicateLine(p.publicId, line, copyLabel(line.label, t('projections.line.copySuffix'))));
}

/* ── liste ── */
const quotaReached = computed(() => store.items.length >= PROJECTION_MAX_SAVED);
</script>

<template>
    <!-- ── fiche ── -->
    <AppPageShell v-if="detailId" :key="`detail-${detailId}`" :title="detailTitle">
        <template #actions>
            <button type="button" class="su-btn" @click="backToList">
                <ArrowLeftIcon :size="16" stroke-width="1.6" />
                {{ t('common.back') }}
            </button>
            <button v-if="detail" type="button" class="su-btn su-btn--ink" :disabled="store.acting" @click="editOpen = true">
                <PencilIcon :size="16" stroke-width="1.6" />
                {{ t('projections.actions.edit') }}
            </button>
            <AppMenu v-if="detail" location="bottom end" :offset="4">
                <template #activator="{ props: menuProps }">
                    <button v-bind="menuProps" type="button" class="su-btn" :disabled="store.acting" :aria-label="t('common.more')">
                        <DotsIcon :size="16" stroke-width="1.75" />
                    </button>
                </template>
                <AppSheet class="su-menu">
                    <button type="button" class="su-menu-item" data-test="projection-duplicate" @click="duplicateProjection">
                        <span class="su-menu-item__title">{{ t('projections.actions.duplicate') }}</span>
                    </button>
                    <button
                        type="button"
                        class="su-menu-item projections-page__danger"
                        data-test="projection-delete"
                        @click="confirm = { kind: 'delete' }"
                    >
                        <span class="su-menu-item__title">{{ t('projections.actions.delete') }}</span>
                    </button>
                </AppSheet>
            </AppMenu>
        </template>

        <PlanUpsell
            v-if="store.planRequired"
            compact
            data-test="projections-plan-upsell"
            :feature-code="store.planRequired.featureCode"
            :required-plan-code="store.planRequired.requiredPlanCode"
            :feature-name="t('projections.plan.feature')"
        />
        <AppAlert v-if="actionError" type="error" class="su-alert" closable @dismiss="actionError = null">{{ actionError }}</AppAlert>
        <div v-if="notFound" class="su-empty">
            <p>{{ t('projections.detail.notFound') }}</p>
            <button type="button" class="su-link" @click="backToList">{{ t('projections.detail.backToList') }}</button>
        </div>
        <p v-else-if="!detail" class="projections-page__muted">{{ t('projections.loading') }}</p>
        <ProjectionDetailView
            v-else
            :projection="detail"
            :busy="store.acting"
            @add-line="openAddLine"
            @import-lines="importOpen = true"
            @capture-balance="captureOpen = true"
            @edit-line="openEditLine"
            @duplicate-line="duplicateLine"
            @toggle-line="toggleLine"
            @delete-line="(line) => (confirm = { kind: 'deleteLine', line })"
        />

        <ProjectionEditModal v-model="editOpen" :projection="detail" />
        <ProjectionLineModal v-model="lineOpen" :projection="detail" :line="editingLine" />
        <ProjectionImportModal v-model="importOpen" :projection="detail" />
        <ProjectionCaptureModal v-model="captureOpen" :projection="detail" />
        <AppConfirmationModal
            v-model="confirmOpen"
            :title="confirmTexts.title"
            :message="confirmTexts.body"
            :confirm-label="confirmTexts.label"
            confirm-color="error"
            :loading="store.acting"
            @confirm="onConfirm"
        />
    </AppPageShell>

    <!-- ── liste ── -->
    <AppPageShell v-else :title="t('projections.title')" :subtitle="t('projections.subtitle')">
        <template #actions>
            <button type="button" class="su-btn su-btn--ink" :disabled="store.acting || quotaReached" @click="createOpen = true">
                <PlusIcon :size="16" stroke-width="1.8" />
                {{ t('projections.actions.create') }}
            </button>
        </template>

        <div class="projections-page">
            <PlanUpsell
                v-if="store.planRequired"
                compact
                data-test="projections-plan-upsell"
                :feature-code="store.planRequired.featureCode"
                :required-plan-code="store.planRequired.requiredPlanCode"
                :feature-name="t('projections.plan.feature')"
            />
            <AppAlert v-if="store.error" type="error" class="su-alert">{{ store.error }}</AppAlert>
            <p v-if="quotaReached" class="projections-page__muted">{{ t('projections.quotaReached', { n: PROJECTION_MAX_SAVED }) }}</p>

            <p v-if="store.loading && !store.initialized" class="projections-page__muted">{{ t('projections.loading') }}</p>
            <div v-else-if="store.initialized && !store.items.length" class="su-empty projections-page__empty">
                <p class="projections-page__empty-lead">{{ t('projections.empty.lead') }}</p>
                <p>{{ t('projections.empty.example') }}</p>
                <button type="button" class="su-btn su-btn--ink" @click="createOpen = true">
                    <PlusIcon :size="16" stroke-width="1.8" />
                    {{ t('projections.actions.create') }}
                </button>
            </div>
            <div v-else class="projections-page__grid">
                <ProjectionCard v-for="item in store.items" :key="item.publicId" :projection="item" @open="openProjection" />
            </div>

            <p class="projections-page__disclaimer">{{ t('projections.disclaimer') }}</p>
        </div>

        <ProjectionCreateModal v-model="createOpen" @created="openProjection" />
    </AppPageShell>
</template>

<style scoped>
.projections-page {
    display: grid;
    gap: 16px;
}

.projections-page__grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
}

.projections-page__muted,
.projections-page__disclaimer {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.projections-page__disclaimer {
    font-size: 12.5px;
}

.projections-page__empty {
    display: grid;
    justify-items: start;
    gap: 8px;
    max-width: 40rem;
}

.projections-page__empty p {
    margin: 0;
}

.projections-page__empty-lead {
    font-weight: 600;
}

.projections-page__danger {
    color: var(--danger);
}

@media (max-width: 1100px) {
    .projections-page__grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 700px) {
    .projections-page__grid {
        grid-template-columns: minmax(0, 1fr);
    }
}
</style>
