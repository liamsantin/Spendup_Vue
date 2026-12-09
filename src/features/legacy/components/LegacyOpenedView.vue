<script setup lang="ts">
/**
 * Lecture d'un dossier ouvert (phase 5) : déchiffrement sur cet appareil, parties choisies seulement, impression.
 * Chaque consultation est déjà journalisée par la route de lecture.
 */
defineOptions({ name: 'LegacyOpenedView' });

import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowLeftIcon, PrinterIcon } from 'vue-tabler-icons';
import LegacyDossierPrint from '@/features/legacy/components/print/LegacyDossierPrint.vue';
import { LEGACY_SECTIONS } from '@/features/legacy/sections';
import { useLegacyContactsStore } from '@/features/legacy/stores/legacy-contacts-store';
import type { LegacyDossier } from '@/features/legacy/types';

const props = defineProps<{ publicId: string }>();
const emit = defineEmits<{ back: [] }>();

const { t } = useI18n();
const store = useLegacyContactsStore();

const ownerName = ref('');
const reason = ref('');
const dossier = ref<LegacyDossier | null>(null);
const printOpen = ref(false);
const failed = ref(false);

onMounted(async () => {
    try {
        const opened = await store.readAccess(props.publicId);
        ownerName.value = opened.ownerName;
        reason.value = opened.reason;
        dossier.value = opened.dossier;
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
            </div>
        </header>
        <p v-if="failed" data-test="legacy-opened-error">{{ store.error }}</p>
        <template v-else-if="dossier">
            <p v-if="dossier.intro" class="legacy-opened__intro" data-test="legacy-opened-intro">{{ dossier.intro }}</p>
            <ul class="legacy-opened__list">
                <li v-for="item in dossier.items" :key="item.publicId" data-test="legacy-opened-item">
                    <strong>{{ sectionOf(item.section) }}</strong>
                    <span>{{ item.title }}</span>
                    <span v-if="item.location">{{ item.location }}</span>
                </li>
            </ul>
        </template>
        <LegacyDossierPrint v-model="printOpen" :source="dossier" :owner-name="ownerName" />
    </section>
</template>

<style scoped>
.legacy-opened__actions {
    display: flex;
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
