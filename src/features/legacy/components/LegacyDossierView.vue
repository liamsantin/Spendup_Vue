<script setup lang="ts">
/**
 * Dossier du propriétaire, Coffre ouvert (ou démo) : création s'il n'existe pas, sinon complétude, mot d'introduction,
 * les 14 parties et la suppression (confirmation puis step-up). Les écritures soumises à l'offre affichent l'offre
 * requise sur refus du serveur ; lecture et suppression ne le sont jamais. Phase 2 : revue périodique (jamais soumise à
 * l'offre), entités du compte relues à chaque ouverture pour les propositions et les écarts. Phase 3 : impression
 * et kit de récupération du Coffre (jamais soumis à l'offre). Phase 4 : proches de confiance.
 */
defineOptions({ name: 'LegacyDossierView' });

import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { LockIcon, PencilIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import PlanUpsell from '@/features/subscription/components/PlanUpsell.vue';
import LegacyContactsCard from '@/features/legacy/components/LegacyContactsCard.vue';
import LegacyGapsBanner from '@/features/legacy/components/LegacyGapsBanner.vue';
import LegacyPrintCard from '@/features/legacy/components/LegacyPrintCard.vue';
import LegacyReviewCard from '@/features/legacy/components/LegacyReviewCard.vue';
import LegacyInactivityCard from '@/features/legacy/components/LegacyInactivityCard.vue';
import LegacySectionCard from '@/features/legacy/components/LegacySectionCard.vue';
import LegacyItemEditorModal from '@/features/legacy/components/modals/LegacyItemEditorModal.vue';
import LegacyIntroEditorModal from '@/features/legacy/components/modals/LegacyIntroEditorModal.vue';
import { isLegacyCipher } from '@/features/legacy/cipher';
import { itemsOfSection, LEGACY_SECTIONS } from '@/features/legacy/sections';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import type { LegacyProposal } from '@/features/legacy/prefill/types';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';
import AppProgressLinear from '@/components/shared/progress/AppProgressLinear.vue';

const { t } = useI18n();
const store = useLegacyStore();

const editorOpen = ref(false);
const editorItem = ref<LegacyItem | null>(null);
const editorSection = ref<LegacySection>('essentials');
const introOpen = ref(false);
const itemToDelete = ref<LegacyItem | null>(null);
const confirmDossierDelete = ref(false);

const sections = computed(() =>
    LEGACY_SECTIONS.map((section) => ({
        section,
        items: itemsOfSection(store.items, section),
        proposals: store.proposalsBySection.get(section) ?? []
    }))
);
const progress = computed(() => Math.round((store.filledCount / store.sectionTotal) * 100));
const intro = computed(() => store.dossier?.intro ?? null);
const itemDeleteOpen = computed({
    get: () => itemToDelete.value != null,
    set: (value: boolean) => {
        if (!value) itemToDelete.value = null;
    }
});
const itemToDeleteTitle = computed(() => {
    const title = itemToDelete.value?.title ?? '';
    return isLegacyCipher(title) ? t('legacyPage.locked') : title;
});

/** Entités du compte relues à chaque ouverture du dossier (propositions et écarts). */
function loadEntities() {
    if (store.hasDossier) void store.loadEntities({ retirementProfile: t('legacyPage.prefill.retirementProfile') });
}

onMounted(loadEntities);
watch(
    () => store.dossier?.publicId,
    (id, previous) => {
        if (id && id !== previous) loadEntities();
    }
);

async function addProposal(proposal: LegacyProposal) {
    try {
        await store.addProposal(proposal);
    } catch {
        // erreur et offre requise exposées par le store
    }
}

async function refreshItem(item: LegacyItem) {
    const proposal = store.gaps.byItem[item.publicId]?.proposal;
    if (!proposal) return;
    try {
        await store.refreshItemSnapshot(item.publicId, proposal);
    } catch {
        // erreur et offre requise exposées par le store
    }
}

async function createDossier() {
    try {
        await store.createDossier();
    } catch {
        // erreur et offre requise exposées par le store
    }
}

function openCreate(section: LegacySection) {
    store.clearError();
    editorItem.value = null;
    editorSection.value = section;
    editorOpen.value = true;
}

function openEdit(item: LegacyItem) {
    store.clearError();
    editorItem.value = item;
    editorSection.value = item.section;
    editorOpen.value = true;
}

function openIntro() {
    store.clearError();
    introOpen.value = true;
}

async function move(item: LegacyItem, direction: -1 | 1) {
    try {
        await store.moveItem(item.publicId, direction);
    } catch {
        // erreur exposée par le store
    }
}

async function confirmItemDelete() {
    const item = itemToDelete.value;
    if (!item) return;
    try {
        await store.deleteItem(item.publicId);
        itemToDelete.value = null;
    } catch {
        // erreur exposée par le store
    }
}

async function deleteDossier() {
    try {
        await store.deleteDossier();
        confirmDossierDelete.value = false;
    } catch {
        confirmDossierDelete.value = false;
    }
}
</script>

<template>
    <div class="legacy-dossier">
        <PlanUpsell
            v-if="store.planRequired && !editorOpen && !introOpen"
            compact
            data-test="legacy-plan-upsell"
            :feature-code="store.planRequired.featureCode"
            :required-plan-code="store.planRequired.requiredPlanCode"
            :feature-name="t('legacyPage.plan.feature')"
        />

        <section v-if="!store.hasDossier" class="su-section" data-test="legacy-start">
            <header class="su-section__head">
                <div>
                    <h2>{{ t('legacyPage.start.title') }}</h2>
                    <p>{{ t('legacyPage.start.text') }}</p>
                </div>
            </header>
            <p class="legacy-dossier__hint">
                <LockIcon size="14" aria-hidden="true" />
                {{ t('legacyPage.start.encrypted') }}
            </p>
            <button type="button" class="su-btn su-btn--ink" data-test="legacy-create" :disabled="store.acting" @click="createDossier">
                {{ t('legacyPage.start.create') }}
            </button>
        </section>

        <template v-else>
            <AppAlert v-if="store.keyUnreadable" type="warning" data-test="legacy-key-unreadable">
                {{ t('legacyPage.keyUnreadable') }}
            </AppAlert>

            <section class="su-section legacy-dossier__summary" data-test="legacy-summary">
                <header class="su-section__head">
                    <div>
                        <h2>{{ t('legacyPage.summary.completeness', { filled: store.filledCount, total: store.sectionTotal }) }}</h2>
                        <p>{{ t('legacyPage.summary.items', { count: store.items.length }, store.items.length) }}</p>
                    </div>
                </header>
                <AppProgressLinear
                    :model-value="progress"
                    color="primary"
                    height="6"
                    rounded
                    :aria-label="t('legacyPage.summary.completeness', { filled: store.filledCount, total: store.sectionTotal })"
                />
            </section>

            <LegacyGapsBanner :counts="store.gaps.counts" :new-count="store.proposals.length" />

            <LegacyReviewCard />
            <LegacyInactivityCard />

            <LegacyPrintCard />

            <LegacyContactsCard />

            <section class="su-section" data-test="legacy-intro">
                <header class="su-section__head">
                    <div>
                        <h2>{{ t('legacyPage.intro.title') }}</h2>
                    </div>
                    <button
                        v-if="store.canWrite"
                        type="button"
                        class="su-btn su-btn--sm"
                        data-test="legacy-intro-edit"
                        :disabled="store.acting"
                        @click="openIntro"
                    >
                        <PencilIcon size="16" aria-hidden="true" />
                        {{ intro ? t('legacyPage.intro.edit') : t('legacyPage.intro.add') }}
                    </button>
                </header>
                <p v-if="intro && isLegacyCipher(intro)" class="legacy-dossier__intro">
                    <LockIcon size="14" aria-hidden="true" /> {{ t('legacyPage.locked') }}
                </p>
                <p v-else-if="intro" class="legacy-dossier__intro">{{ intro }}</p>
                <p v-else class="legacy-dossier__hint">{{ t('legacyPage.intro.empty') }}</p>
            </section>

            <LegacySectionCard
                v-for="entry in sections"
                :key="entry.section"
                :section="entry.section"
                :items="entry.items"
                :proposals="entry.proposals"
                :gaps="store.gaps.byItem"
                :can-write="store.canWrite"
                :acting="store.acting"
                @add="openCreate"
                @edit="openEdit"
                @remove="itemToDelete = $event"
                @move="move"
                @add-proposal="addProposal"
                @dismiss-proposal="store.dismissProposal"
                @refresh="refreshItem"
            />

            <div class="legacy-dossier__danger">
                <button
                    type="button"
                    class="su-btn su-btn--danger"
                    data-test="legacy-delete-dossier"
                    :disabled="store.acting"
                    @click="confirmDossierDelete = true"
                >
                    {{ t('legacyPage.deleteDossier.action') }}
                </button>
            </div>
        </template>

        <LegacyItemEditorModal v-model="editorOpen" :item="editorItem" :section="editorSection" />
        <LegacyIntroEditorModal v-model="introOpen" :intro="intro && !isLegacyCipher(intro) ? intro : null" />
        <AppConfirmationModal
            v-model="itemDeleteOpen"
            :title="t('legacyPage.deleteItem.title')"
            :message="t('legacyPage.deleteItem.message', { title: itemToDeleteTitle })"
            :confirm-label="t('legacyPage.deleteItem.confirm')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmItemDelete"
        />
        <AppConfirmationModal
            v-model="confirmDossierDelete"
            :title="t('legacyPage.deleteDossier.title')"
            :message="t('legacyPage.deleteDossier.message')"
            :confirm-label="t('legacyPage.deleteDossier.confirm')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="deleteDossier"
        />
    </div>
</template>

<style scoped>
.legacy-dossier {
    display: flex;
    flex-direction: column;
    gap: 24px;
}

.legacy-dossier__hint {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 12px;
    color: var(--gray);
    font-size: 13px;
}

.legacy-dossier__intro {
    margin: 0;
    white-space: pre-line;
    overflow-wrap: anywhere;
}

.legacy-dossier__danger {
    display: flex;
    justify-content: flex-end;
}
</style>
