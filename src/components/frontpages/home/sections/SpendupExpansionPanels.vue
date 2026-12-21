<script setup lang="ts">
import AppExpansionPanel from '@/components/shared/expansion-panels/AppExpansionPanel.vue';
import AppExpansionPanels from '@/components/shared/expansion-panels/AppExpansionPanels.vue';
import AppExpansionPanelText from '@/components/shared/expansion-panels/AppExpansionPanelText.vue';
import AppExpansionPanelTitle from '@/components/shared/expansion-panels/AppExpansionPanelTitle.vue';
export interface SpendupExpansionPanelItem {
    key: string | number;
    disabled?: boolean;
}

withDefaults(
    defineProps<{
        items: SpendupExpansionPanelItem[];
        multiple?: boolean;
        panelElevation?: number;
        titleClass?: string;
        textClass?: string;
        panelsClass?: string;
    }>(),
    {
        multiple: false,
        panelElevation: 10,
        titleClass: 'text-h6',
        textClass: 'text-subtitle-1 text-medium-emphasis',
        panelsClass: ''
    }
);
</script>

<template>
    <!-- Même structure que FAQ.vue + ui-components/expansionpanel/Basic.vue -->
    <div class="lp-faq spendup-expansion-panels">
        <AppExpansionPanels elevation="0" :multiple="multiple" :class="panelsClass">
            <AppExpansionPanel
                v-for="(item, index) in items"
                :key="item.key"
                :elevation="panelElevation"
                :disabled="item.disabled"
                class="mb-4"
            >
                <AppExpansionPanelTitle :class="titleClass" collapse-icon="$minus" expand-icon="$plus">
                    <slot name="title" :item="item" :index="index" />
                </AppExpansionPanelTitle>
                <AppExpansionPanelText :class="textClass">
                    <slot name="text" :item="item" :index="index" />
                </AppExpansionPanelText>
            </AppExpansionPanel>
        </AppExpansionPanels>
    </div>
</template>

<style scoped lang="scss">
@use '@/scss/frontpages/home/expansion-panels';
</style>
