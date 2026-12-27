<script setup lang="ts">
/** Après une annulation : ce qui est resté en place, et pourquoi. */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import type { RevertDataImportResult } from '@/features/data-imports/api';
import { typeName } from '@/features/data-imports/format';

const props = defineProps<{ result: RevertDataImportResult }>();
const emit = defineEmits<{ dismiss: [] }>();

const { t, locale } = useI18n();

const alert = ref<InstanceType<typeof AppAlert> | null>(null);
// L'annulation se demande plus bas dans la page : sans défilement, le bilan passerait inaperçu.
onMounted(() => (alert.value?.$el as HTMLElement | undefined)?.scrollIntoView?.({ block: 'center' }));

const SHOWN = 20;
const kept = computed(() => props.result.kept.slice(0, SHOWN));
</script>

<template>
    <AppAlert ref="alert" :type="result.kept.length ? 'warning' : 'success'" class="su-alert" closable @dismiss="emit('dismiss')">
        <p class="data-import-kept__lead">
            {{
                result.kept.length
                    ? t('dataImport.reverted.partial', { count: result.kept.length }, result.kept.length)
                    : t('dataImport.reverted.all')
            }}
        </p>
        <ul v-if="kept.length" class="data-import-kept__list">
            <li v-for="item in kept" :key="item.publicId">
                {{ typeName(item.type, locale) }} : {{ item.name }} — {{ t(`dataImport.reverted.${item.reason}`) }}
            </li>
            <li v-if="result.kept.length > SHOWN">{{ t('dataImport.reverted.more', { count: result.kept.length - SHOWN }) }}</li>
        </ul>
    </AppAlert>
</template>

<style scoped>
.data-import-kept__lead {
    margin: 0;
}

.data-import-kept__list {
    margin: 6px 0 0;
    padding-left: 18px;
}
</style>
