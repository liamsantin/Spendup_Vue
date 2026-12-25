<script setup lang="ts">
/**
 * Lecture d'un dossier ouvert (phase 5) : déchiffrement sur cet appareil, parties choisies seulement, impression.
 * Chaque consultation est déjà journalisée par la route de lecture. Phase 7 : date d'effacement annoncée, liste
 * « premiers jours » partagée (ouverture pour décès seulement) et export pour le notaire.
 */
defineOptions({ name: 'LegacyOpenedView' });

import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowLeftIcon, FileTextIcon, PrinterIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import LegacyFirstDaysChecklist from '@/features/legacy/components/LegacyFirstDaysChecklist.vue';
import LegacyDossierPrint from '@/features/legacy/components/print/LegacyDossierPrint.vue';
import type { LegacyTask } from '@/features/legacy/contacts';
import { formatLegacyDate } from '@/features/legacy/format';
import { LEGACY_SECTIONS } from '@/features/legacy/sections';
import { useLegacyContactsStore } from '@/features/legacy/stores/legacy-contacts-store';
import type { LegacyDossier } from '@/features/legacy/types';

const props = defineProps<{ publicId: string }>();
const emit = defineEmits<{ back: [] }>();

const { t, locale } = useI18n();
const store = useLegacyContactsStore();

const ownerName = ref('');
const reason = ref('');
const dossier = ref<LegacyDossier | null>(null);
const erasesAt = ref<string | null>(null);
const tasks = ref<LegacyTask[]>([]);
const printOpen = ref(false);
const notaryOpen = ref(false);
const failed = ref(false);

onMounted(async () => {
    try {
        const opened = await store.readAccess(props.publicId);
        ownerName.value = opened.ownerName;
        reason.value = opened.reason;
        dossier.value = opened.dossier;
        erasesAt.value = opened.erasesAt;
    } catch {
        failed.value = true;
    }
});

function sectionOf(section: string): string {
    return (LEGACY_SECTIONS as readonly string[]).includes(section) ? t(`legacyPage.sections.${section}.label`) : section;
}
</script>

<template>
    <section data-test="legacy-opened">
        <header class="su-section__head">
            <div>
                <h2>{{ t('legacyPage.access.reading', { name: ownerName }) }}</h2>
                <p v-if="reason">{{ t(`legacyPage.access.reasons.${reason}`) }}</p>
            </div>
            <div class="legacy-opened__actions">
                <button type="button" class="su-btn su-btn--sm" data-test="legacy-opened-back" @click="emit('back')">
                    <ArrowLeftIcon size="16" aria-hidden="true" />
                    {{ t('legacyPage.access.back') }}
                </button>
                <button
                    type="button"
                    class="su-btn su-btn--sm su-btn--ink"
                    data-test="legacy-opened-print"
                    :disabled="!dossier"
                    @click="printOpen = true"
                >
                    <PrinterIcon size="16" aria-hidden="true" />
                    {{ t('legacyPage.print.openDossier') }}
                </button>
                <button
                    type="button"
                    class="su-btn su-btn--sm"
                    data-test="legacy-opened-notary"
                    :disabled="!dossier"
                    @click="notaryOpen = true"
                >
                    <FileTextIcon size="16" aria-hidden="true" />
                    {{ t('legacyPage.print.openNotary') }}
                </button>
            </div>
        </header>
        <p v-if="failed" data-test="legacy-opened-error">{{ store.error }}</p>
        <template v-else-if="dossier">
            <AppAlert v-if="erasesAt" type="info" class="mb-3" data-test="legacy-opened-erases-at">
                {{ t('legacyPage.access.erasesAt', { date: formatLegacyDate(erasesAt, locale) }) }}
            </AppAlert>
            <p v-if="dossier.intro" class="legacy-opened__intro" data-test="legacy-opened-intro">{{ dossier.intro }}</p>
            <ul class="legacy-opened__list">
                <li v-for="item in dossier.items" :key="item.publicId" data-test="legacy-opened-item">
                    <strong>{{ sectionOf(item.section) }}</strong>
                    <span>{{ item.title }}</span>
                    <span v-if="item.location">{{ item.location }}</span>
                </li>
            </ul>
            <LegacyFirstDaysChecklist v-if="reason === 'death'" v-model:tasks="tasks" :public-id="publicId" :items="dossier.items" />
        </template>
        <LegacyDossierPrint v-model="printOpen" :source="dossier" :owner-name="ownerName" :tasks="reason === 'death' ? tasks : null" />
        <LegacyDossierPrint
            v-model="notaryOpen"
            notary
            :source="dossier"
            :owner-name="ownerName"
            :tasks="reason === 'death' ? tasks : null"
        />
    </section>
</template>

<style scoped>
.su-section__head {
    flex-wrap: wrap;
    gap: 12px 16px;
}

.legacy-opened__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.legacy-opened__intro {
    margin: 0 0 12px;
}

.legacy-opened__list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.legacy-opened__list li {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
}
</style>
