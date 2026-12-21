<script setup lang="ts">
/**
 * Puce (`v-chip`) : enveloppe de la puce maison `KitChip` (sortie de Vuetify, phase 3).
 * Props Spend.Up : `closable` + `visible` (présence du chip, distinct de la sélection).
 * Autres props / attrs / slots de `v-chip` passent telles quelles.
 */
defineOptions({ name: 'AppChip', inheritAttrs: false });

import { computed, ref } from 'vue';
import KitChip from '@/components/shared/chip/KitChip';

const props = withDefaults(
    defineProps<{
        /** Affiche l’icône de fermeture (`closable` de la puce). */
        closable?: boolean;
        /**
         * Présence du chip (optionnel).
         * Distinct de `modelValue` / sélection Vuetify — utiliser `v-model:visible`.
         */
        visible?: boolean;
    }>(),
    {
        closable: false,
        visible: undefined
    }
);

const emit = defineEmits<{
    'update:visible': [value: boolean];
    'click:close': [event: MouseEvent];
    dismiss: [];
}>();

const internalVisible = ref(true);
const isControlled = computed(() => props.visible !== undefined);
const isVisible = computed(() => (isControlled.value ? props.visible !== false : internalVisible.value));

function onClose(event: MouseEvent) {
    event.stopPropagation();
    emit('click:close', event);
    if (!isControlled.value) {
        internalVisible.value = false;
    }
    emit('update:visible', false);
    emit('dismiss');
}
</script>

<template>
    <KitChip v-if="isVisible" :closable="closable" v-bind="$attrs" @click:close="onClose">
        <template v-for="(_, name) in $slots" #[name]="slotData">
            <slot :name="name" v-bind="slotData || {}" />
        </template>
    </KitChip>
</template>
