<script setup lang="ts">
/** Onglet « Modèles » des imports : les modèles d'import de données. */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { PencilIcon, TemplateIcon, TrashIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import type { DataImportTemplate } from '@/features/data-imports/api';
import DataTemplateNameModal from '@/features/data-imports/components/DataTemplateNameModal.vue';
import { typeName } from '@/features/data-imports/format';
import { useDataImportsStore } from '@/features/data-imports/stores/data-imports-store';
import { getErrorMessage } from '@/utils/errors/app-error';

const { t, locale } = useI18n();
const store = useDataImportsStore();

const localError = ref<string | null>(null);
const renameTarget = ref<DataImportTemplate | null>(null);
const deleteTarget = ref<DataImportTemplate | null>(null);

const renameOpen = computed({
    get: () => !!renameTarget.value,
    set: (value: boolean) => {
        if (!value) renameTarget.value = null;
    }
});
const deleteOpen = computed({
    get: () => !!deleteTarget.value,
    set: (value: boolean) => {
        if (!value) deleteTarget.value = null;
    }
});

async function attempt(action: () => Promise<unknown>) {
    localError.value = null;
    try {
        await action();
    } catch (error: unknown) {
        localError.value = getErrorMessage(error);
    }
}

onMounted(() => attempt(store.loadTemplates));

async function rename(name: string) {
    if (renameTarget.value) await store.updateTemplate(renameTarget.value, { name });
}

async function confirmDelete() {
    const target = deleteTarget.value;
    if (target) await attempt(() => store.removeTemplate(target.publicId));
    deleteTarget.value = null;
}
</script>

<template>
    <section class="su-section data-templates">
        <header class="su-section__head">
            <h2>{{ t('dataImport.templates.title') }}</h2>
        </header>
        <AppAlert v-if="localError" type="error" class="su-alert" closable @dismiss="localError = null">{{ localError }}</AppAlert>
        <p v-if="store.templatesLoaded && !store.templates.length" class="data-templates__empty">{{ t('dataImport.templates.empty') }}</p>
        <div v-for="template in store.templates" :key="template.publicId" class="su-person data-templates__row">
            <span class="su-person__avatar su-person__avatar--tile su-tile--blue">
                <TemplateIcon :size="18" stroke-width="1.7" aria-hidden="true" />
            </span>
            <div class="su-person__meta">
                <p class="su-person__name">
                    {{ template.name }}
                    <span v-if="!template.isActive" class="data-templates__flag">{{ t('importsPage.templates.inactive') }}</span>
                </p>
                <p class="su-person__sub">{{ typeName(template.dataType, locale) }}</p>
            </div>
            <div class="su-person__actions data-templates__actions">
                <AppSwitch
                    :model-value="template.isActive"
                    :disabled="store.acting"
                    :aria-label="t('dataImport.templates.active', { name: template.name })"
                    @update:model-value="attempt(() => store.updateTemplate(template, { isActive: !!$event }))"
                />
                <button
                    type="button"
                    class="su-orb"
                    :disabled="store.acting"
                    :aria-label="t('dataImport.templates.rename', { name: template.name })"
                    @click="renameTarget = template"
                >
                    <PencilIcon :size="16" stroke-width="1.6" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    class="su-orb su-orb--danger"
                    :disabled="store.acting"
                    :aria-label="t('dataImport.templates.delete', { name: template.name })"
                    @click="deleteTarget = template"
                >
                    <TrashIcon :size="16" stroke-width="1.6" aria-hidden="true" />
                </button>
            </div>
        </div>

        <DataTemplateNameModal
            v-model="renameOpen"
            :title="t('importsPage.templateForm.editTitle')"
            :initial-name="renameTarget?.name ?? ''"
            :save="rename"
        />
        <AppConfirmationModal
            v-model="deleteOpen"
            :title="t('importsPage.templates.deleteModal.title')"
            :message="t('importsPage.templates.deleteModal.body', { name: deleteTarget?.name ?? '' })"
            :confirm-label="t('importsPage.actions.delete')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmDelete"
        />
    </section>
</template>

<style scoped>
.data-templates {
    margin-top: var(--section-gap);
}

.data-templates__empty {
    margin: 0;
    padding: 8px 0;
    color: var(--gray);
    font-size: 14px;
}

.data-templates__row {
    cursor: default;
}

.data-templates__flag {
    margin-left: 8px;
    color: var(--gray);
    font-size: 13px;
    font-weight: 400;
}

.data-templates__actions {
    flex-wrap: nowrap;
    gap: 8px;
}

/* téléphone : le nom garde toute la largeur, les boutons passent dessous */
@media (max-width: 599px) {
    .data-templates__row {
        flex-wrap: wrap;
        gap: 8px 14px;
    }

    .data-templates__row .su-person__meta {
        flex-basis: calc(100% - 50px);
    }

    .data-templates__actions {
        padding-left: 50px;
    }
}
</style>
