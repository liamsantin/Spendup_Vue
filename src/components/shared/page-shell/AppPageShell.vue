<script setup lang="ts">
/**
 * Shell de page liste — titre + onglets de vue, barre d’outils optionnelle, corps scrollable.
 * `#tabs` : famille d’objets (à droite du titre).
 * `#hero-extra` : rangée pleine largeur sous le titre et les actions (onglets d’une fiche).
 * `#toolbar` : recherche / filtre / ajouter (ligne sous le sous-titre).
 * `#actions` : actions du hero (inbox, enregistrer) — pas Filtre/Ajouter des listes.
 */
import { watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { setPageTitle } from '@/app/a11y/route-a11y';
import AppPageBodyScroll from '@/components/shared/page-shell/AppPageBodyScroll.vue';

const { t } = useI18n();

const props = withDefaults(
    defineProps<{
        title: string;
        subtitle?: string;
        /** Conservé pour compatibilité des pages existantes (non affiché). */
        icon?: unknown;
        /** Masquer Enregistrer / Annuler (défaut : masqués). */
        hideActions?: boolean;
        saveDisabled?: boolean;
        cancelDisabled?: boolean;
        saveLoading?: boolean;
        /**
         * Corps en perfect-scrollbar (desktop) / scroll natif (mobile).
         * Désactiver pour un contenu plein écran (ex. lecteur de fichier).
         */
        bodyScroll?: boolean;
    }>(),
    {
        subtitle: undefined,
        icon: undefined,
        hideActions: true,
        saveDisabled: true,
        cancelDisabled: true,
        saveLoading: false,
        bodyScroll: true
    }
);

const emit = defineEmits<{
    save: [];
    cancel: [];
}>();

// Titre de l'onglet = titre de la page, tenu à jour (langue, nom chargé après coup) — WCAG 2.4.2.
watch(() => props.title, setPageTitle, { immediate: true });
</script>

<template>
    <div class="su-page">
        <header class="su-hero">
            <div class="su-hero__top" :class="{ 'su-hero__top--with-tabs': $slots.tabs }">
                <div class="su-hero__heading" :class="{ 'su-hero__heading--icon': $slots['title-icon'] }">
                    <slot name="title-icon" />
                    <h1 tabindex="-1">{{ title }}</h1>
                </div>
                <div v-if="$slots.actions || !hideActions" class="su-hero__actions">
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
                <slot name="tabs" />
            </div>
            <slot name="hero-extra" />
            <p v-if="subtitle">{{ subtitle }}</p>
            <div v-if="$slots.toolbar" class="su-toolbar">
                <slot name="toolbar" />
            </div>
        </header>

        <AppPageBodyScroll v-if="bodyScroll">
            <slot />
        </AppPageBodyScroll>
        <div v-else class="su-body">
            <slot />
        </div>
    </div>
</template>
<style scoped>
/* pictogramme à gauche du titre (slot `title-icon`) : carré teinté centré sur la ligne du titre */
.su-hero__heading--icon {
    align-items: center;
    gap: 14px;
}

.su-hero__heading--icon > h1 {
    min-width: 0;
}

.su-hero {
    border-bottom-color: color-mix(in srgb, var(--ink) 22%, transparent);
}

/* le corps laisse 48 px sous le filet du titre : on resserre cet espace */
.su-page :deep(.su-body) {
    padding-top: 16px;
}

.su-hero__top--with-tabs > .su-hero__actions {
    margin-left: auto;
}

.su-hero__top--with-tabs:has(.su-hero__actions) :deep(.su-tabs) {
    margin-left: 0;
}
</style>
