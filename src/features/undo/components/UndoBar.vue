<script setup lang="ts">
/** Bandeau « Annuler » de l'application : quelques secondes après une action, en bas de l'écran, au-dessus des fenêtres. */
import { onBeforeUnmount, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { XIcon } from 'vue-tabler-icons';
import { vAnnounce } from '@/app/a11y/announcer';
import { useTheme } from '@/components/shared/kit/theme';
import { closeUndo, useUndoBar } from '@/features/undo/undo';
import { shortcutLabel } from '@/utils/helpers/keyboard';

const { t } = useI18n();
const { bar, undoing, runUndo, hold, release } = useUndoBar();
/** Rendu dans `body`, hors de l'élément qui porte le thème. */
const { themeClasses } = useTheme();

/** Ctrl+Z ou Cmd+Z tant que le bandeau est là ; un champ de saisie garde le sien. */
function onKeydown(event: KeyboardEvent) {
    if (!bar.value?.undo || event.defaultPrevented || event.shiftKey || event.altKey) return;
    if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey)) return;
    if ((event.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    void runUndo();
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeydown);
    closeUndo();
});
</script>

<template>
    <Teleport to="body">
        <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -- survol et focus : le bandeau attend, rien à activer -->
        <div
            v-if="bar"
            class="undo-bar"
            :class="[themeClasses, { 'is-failed': bar.failed }]"
            @mouseenter="hold"
            @mouseleave="release"
            @focusin="hold"
            @focusout="release"
        >
            <p v-announce class="undo-bar__text">{{ bar.text }}</p>
            <button
                v-if="bar.undo"
                type="button"
                class="su-btn su-btn--sm undo-bar__action"
                aria-keyshortcuts="Control+Z Meta+Z"
                :title="t('undo.shortcut', { keys: shortcutLabel('Z') })"
                :disabled="undoing"
                @click="runUndo"
            >
                {{ t('undo.action') }}
            </button>
            <button type="button" class="su-orb undo-bar__close" :aria-label="t('undo.close')" @click="closeUndo">
                <XIcon :size="16" stroke-width="1.75" aria-hidden="true" />
            </button>
        </div>
    </Teleport>
</template>

<style scoped>
/* carré, bordure noire, ombre décalée ; au-dessus des fenêtres (surcouches à partir de 2000) */
.undo-bar {
    position: fixed;
    right: 0;
    bottom: 24px;
    left: 0;
    z-index: 5000;
    display: flex;
    width: fit-content;
    align-items: center;
    gap: 8px;
    max-width: min(440px, calc(100vw - 24px));
    margin-inline: auto;
    padding: 8px 8px 8px 16px;
    border: 1px solid var(--ink);
    border-radius: 0;
    background: var(--raise);
    box-shadow: var(--shadow-offset);
    color: var(--ink);
    font-family: var(--font-ui);
    animation: su-in 0.25s var(--ease) both;
}

.undo-bar.is-failed {
    border-color: var(--danger);
}

.undo-bar__text {
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
    font-size: 13px;
    line-height: 1.35;
    overflow-wrap: anywhere;
}

.undo-bar__action,
.undo-bar__close {
    flex: none;
}

/* téléphone : au-dessus de la barre de navigation */
@media (max-width: 767px) {
    .undo-bar {
        bottom: calc(var(--tabbar-h, 60px) + env(safe-area-inset-bottom, 0px) + 12px);
    }
}
</style>
