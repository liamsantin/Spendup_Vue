<script setup lang="ts">
/**
 * Shell de page à onglets — en-tête Swiss (h1, onglets texte, filet 2 px) + corps scrollable.
 * `#actions` : boutons libres à droite de l'en-tête (ex. « + Ajouter un compte »).
 */
defineOptions({ name: 'AppTabsShell' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppPageBodyScroll from '@/components/shared/page-shell/AppPageBodyScroll.vue';
import { useTabBar } from '@/components/shared/tabs/useTabBar';
import { FriendLiveChips } from '@/features/notifications';

export type ShellTab = {
    value: string;
    label: string;
    /** Composant icône vue-tabler (optionnel). */
    icon?: unknown;
    /** Compteur / chip affiché à droite du label (ex. demandes reçues). */
    chip?: string | number;
};

const props = withDefaults(
    defineProps<{
        tabs: ShellTab[];
        modelValue: string;
        title?: string;
        subtitle?: string;
        saveDisabled?: boolean;
        cancelDisabled?: boolean;
        saveLoading?: boolean;
        /** Masquer la barre d’actions (onglets sans save). */
        hideActions?: boolean;
        /** Alignement des onglets — conservé pour compatibilité. */
        alignTabs?: 'start' | 'title' | 'center' | 'end';
        /**
         * Mode modal / embarqué : pas de FriendLiveChips,
         * contenu sans scroll forcé plein écran.
         */
        embedded?: boolean;
        /** Conservé pour compatibilité (les onglets verre sont toujours pill). */
        pilled?: boolean;
        /** Classes additionnelles sur le hero (ex. état recherche Discover). */
        heroClass?: string | Record<string, boolean> | Array<string | Record<string, boolean>>;
        /**
         * Corps en perfect-scrollbar (desktop) / scroll natif (mobile).
         * Ignoré si `embedded` (overflow visible).
         */
        bodyScroll?: boolean;
    }>(),
    {
        title: undefined,
        subtitle: undefined,
        saveDisabled: true,
        cancelDisabled: true,
        saveLoading: false,
        hideActions: false,
        alignTabs: 'start',
        embedded: false,
        pilled: true,
        heroClass: undefined,
        bodyScroll: true
    }
);

const emit = defineEmits<{
    'update:modelValue': [value: string];
    save: [];
    cancel: [];
}>();

const { t } = useI18n();

const useBodyScroll = computed(() => props.bodyScroll && !props.embedded);

const currentTab = computed({
    get: () => props.modelValue,
    set: (value: string) => emit('update:modelValue', value)
});

const { tabAttrs, panelAttrs } = useTabBar(() => props.tabs, currentTab);

function selectTab(value: string) {
    currentTab.value = value;
}
</script>

<template>
    <div class="su-page" :class="{ 'su-page--embedded': props.embedded }">
        <header class="su-hero" :class="props.heroClass">
            <div class="su-hero__top">
                <div class="su-hero__heading">
                    <h1 v-if="title">{{ title }}</h1>
                </div>
                <div class="su-tabs" role="tablist" :aria-label="title">
                    <button
                        v-for="item in tabs"
                        :key="item.value"
                        v-bind="tabAttrs(item.value)"
                        type="button"
                        class="su-tab"
                        :class="{ 'is-active': currentTab === item.value }"
                        @click="selectTab(item.value)"
                    >
                        <component :is="item.icon" v-if="item.icon" :size="18" stroke-width="1.6" />
                        <span class="su-tab__label" :data-label="item.label">{{ item.label }}</span>
                        <span v-if="item.chip" class="su-tab__chip">{{ item.chip }}</span>
                    </button>
                </div>
                <div v-if="!hideActions || $slots.actions" class="su-hero__actions">
                    <slot name="actions" />
                    <template v-if="!hideActions">
                        <button type="button" class="su-btn" :disabled="cancelDisabled" @click="emit('cancel')">
                            {{ t('shell.cancel') }}
                        </button>
                        <button type="button" class="su-btn su-btn--ink" :disabled="saveDisabled || saveLoading" @click="emit('save')">
                            {{ t('shell.save') }}
                        </button>
                    </template>
                </div>
            </div>
            <p v-if="subtitle">{{ subtitle }}</p>
            <div v-if="$slots.toolbar" class="su-toolbar">
                <slot name="toolbar" />
            </div>
        </header>

        <FriendLiveChips v-if="!props.embedded" />

        <AppPageBodyScroll v-if="useBodyScroll" v-bind="panelAttrs(currentTab)">
            <slot />
        </AppPageBodyScroll>
        <div v-else class="su-body" v-bind="panelAttrs(currentTab)">
            <slot />
        </div>
    </div>
</template>
