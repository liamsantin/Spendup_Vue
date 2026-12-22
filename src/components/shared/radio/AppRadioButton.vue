<script setup lang="ts">
/**
 * Boutons radio Spend.Up : rendu simple basé sur une liste d'options (couleur primaire du thème).
 * Pièces internes maison (`KitRadioGroup`, `KitRadio`) ; autres props / attrs / slots passent tels quels.
 */
import KitRadio from './KitRadio';
import KitRadioGroup from './KitRadioGroup';

defineOptions({ name: 'AppRadioButton', inheritAttrs: false });

type RadioItem = {
    title: string;
    value: string | number | boolean;
    disabled?: boolean;
};

withDefaults(
    defineProps<{
        items?: RadioItem[];
        color?: string;
        inline?: boolean;
        hideDetails?: boolean | 'auto';
        density?: 'default' | 'comfortable' | 'compact';
        disabled?: boolean;
    }>(),
    {
        items: () => [],
        color: 'primary',
        inline: false,
        hideDetails: true,
        density: 'default',
        disabled: false
    }
);

const model = defineModel<string | number | boolean | null>({ default: null });
</script>

<template>
    <KitRadioGroup
        v-model="model"
        :color="color"
        :inline="inline"
        :hide-details="hideDetails"
        :density="density"
        :disabled="disabled"
        v-bind="$attrs"
    >
        <template v-for="item in items" :key="String(item.value)">
            <KitRadio :label="item.title" :value="item.value" :disabled="disabled || item.disabled" />
        </template>

        <template v-for="(_, name) in $slots" #[name]="slotData">
            <slot :name="name" v-bind="slotData || {}" />
        </template>
    </KitRadioGroup>
</template>
