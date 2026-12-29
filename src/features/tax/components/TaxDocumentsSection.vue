<script setup lang="ts">
/** Justificatifs de l'étape ouverte : liste, ouverture, rattachement à une ligne, envoi ou choix dans la bibliothèque. */
defineOptions({ name: 'TaxDocumentsSection' });

import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { displayFileName } from '@/features/files/file-name-display';
import type { FileDto } from '@/features/files/types';
import type { TaxDocumentLink, TaxLine } from '@/features/tax/types';
import AttachmentActions from '@/features/transactions/components/forms/AttachmentActions.vue';
import { useVaultStore } from '@/features/vault/stores/vault-store';

// Ids des champs : chaque <label> visible est relié à son champ (WCAG 1.3.1, 3.3.2).
const fieldId = useId();

const attachLine = defineModel<string>('attachLine', { required: true });

const props = defineProps<{
    documents: TaxDocumentLink[];
    /** Lignes de l'étape : cibles possibles d'un rattachement. */
    lines: TaxLine[];
    /** Étape « Identité » : pas de choix de ligne. */
    showLinePicker: boolean;
    /** Étapes où un relevé fiscal eCH-0196 peut être importé. */
    showStatement: boolean;
    /** Tous les fichiers déjà rangés sur la déclaration. */
    attached: { publicId: string }[];
    library: FileDto[];
    uploading: boolean;
    saving: boolean;
    /** Dossier commun figé ou pas encore accepté : aucune action d'écriture proposée. */
    readonly?: boolean;
    /** Déclaration commune : l'autre adulte ouvre les pièces, elles partent en clair. */
    joint?: boolean;
}>();

const emit = defineEmits<{
    detach: [documentPublicId: string];
    open: [document: TaxDocumentLink];
    upload: [file: File];
    pickMany: [files: FileDto[]];
    statement: [event: Event];
}>();

const { t } = useI18n();
const vault = useVaultStore();

const lineItems = computed(() => props.lines.map((line) => ({ title: line.label, value: line.code })));
</script>

<template>
    <section class="tax-form">
        <h2 class="tax-form__legend">{{ t('taxPage.documentsTitle') }}</h2>
        <p v-if="joint && !readonly && vault.exists" class="tax-fiche__detail" data-test="joint-files-note">
            {{ t('taxPage.joint.files') }}
        </p>
        <article v-for="doc in documents" :key="doc.publicId" class="tax-fiche">
            <button v-if="doc.filePublicId" type="button" class="tax-fiche__open" data-test="tax-document-open" @click="emit('open', doc)">
                {{ displayFileName(doc.filePublicId, doc.fileName, t('vault.unreadable')) }}
            </button>
            <p v-else class="tax-fiche__title">{{ t('taxPage.documentGone', { name: doc.fileName }) }}</p>
            <button v-if="!readonly" type="button" class="su-btn" :disabled="saving" @click="emit('detach', doc.publicId)">
                {{ t('taxPage.fiches.remove') }}
            </button>
        </article>
        <div v-if="showLinePicker && !readonly" class="tax-form__row">
            <label :for="`${fieldId}-attach-line`" class="tax-form__label">{{ t('taxPage.attachLine') }}</label>
            <div class="tax-form__field">
                <AppSelect
                    :id="`${fieldId}-attach-line`"
                    v-model="attachLine"
                    :items="lineItems"
                    :label="t('taxPage.line')"
                    hide-details="auto"
                />
            </div>
        </div>
        <div v-if="!readonly" class="tax-form__actions">
            <AttachmentActions
                split
                :attached="attached"
                :library="library"
                :uploading="uploading"
                :acting="saving"
                :max="50"
                :upload-label="t('taxPage.attachUpload')"
                :select-label="t('taxPage.attachSelect')"
                @upload="emit('upload', $event)"
                @pick-many="emit('pickMany', $event)"
            />
            <label v-if="showStatement" class="su-btn">
                {{ t('taxPage.importStatement') }}
                <input class="tax-file" type="file" accept=".xml,text/xml" @change="emit('statement', $event)" />
            </label>
        </div>
    </section>
</template>
