<script setup lang="ts">
/**
 * Cadre d'une vue d'impression (D8 : `@media print`, « Imprimer / Enregistrer en PDF » du navigateur, sans bibliothèque).
 * Le document est rendu hors de l'application (`Teleport` vers `body`) ; pendant qu'il est ouvert, `body` porte la classe
 * `legacy-printing` et l'impression ne montre que lui, en A4. Le texte déchiffré ne quitte jamais la page : rien n'est
 * envoyé ni écrit sur l'appareil.
 */
defineOptions({ name: 'LegacyPrintFrame' });

import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { PrinterIcon, XIcon } from 'vue-tabler-icons';

const props = defineProps<{ label: string; testId: string }>();
const open = defineModel<boolean>({ required: true });

const { t } = useI18n();
const toolbar = ref<HTMLElement | null>(null);
const BODY_CLASS = 'legacy-printing';

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') close();
}

/** Classe d'impression sur `body` et fermeture par Échap, tant que le document est ouvert. */
function setBodyClass(active: boolean) {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle(BODY_CLASS, active);
    if (active) document.addEventListener('keydown', onKeydown);
    else document.removeEventListener('keydown', onKeydown);
}

watch(
    open,
    async (value) => {
        setBodyClass(value);
        if (value) {
            await nextTick();
            toolbar.value?.querySelector<HTMLButtonElement>('button')?.focus();
        }
    },
    { immediate: true }
);

onBeforeUnmount(() => setBodyClass(false));

function print() {
    if (typeof window !== 'undefined' && typeof window.print === 'function') window.print();
}

function close() {
    open.value = false;
}
</script>

<template>
    <Teleport to="body">
        <div v-if="open" class="legacy-print" role="dialog" aria-modal="true" :aria-label="props.label" :data-test="props.testId">
            <div ref="toolbar" class="legacy-print__toolbar">
                <span class="legacy-print__label">{{ props.label }}</span>
                <button type="button" class="su-btn su-btn--ink" :data-test="`${props.testId}-print`" @click="print">
                    <PrinterIcon size="16" aria-hidden="true" />
                    {{ t('legacyPage.print.print') }}
                </button>
                <button type="button" class="su-btn" :data-test="`${props.testId}-close`" @click="close">
                    <XIcon size="16" aria-hidden="true" />
                    {{ t('legacyPage.print.close') }}
                </button>
            </div>
            <article class="legacy-print__paper">
                <slot />
            </article>
        </div>
    </Teleport>
</template>

<style>
/* Non limité : la règle d'impression doit masquer tout ce qui n'est pas le document. */
.legacy-print {
    position: fixed;
    inset: 0;
    z-index: 3000;
    overflow: auto;
    background: #e9e9e6;
    color: #111;
}

.legacy-print__toolbar {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 12px 20px;
    background: #fff;
    border-bottom: 1px solid #d6d6d0;
}

.legacy-print__label {
    flex: 1 1 auto;
    font-weight: 600;
}

.legacy-print__paper {
    box-sizing: border-box;
    width: 210mm;
    max-width: calc(100% - 32px);
    min-height: 297mm;
    margin: 24px auto;
    padding: 18mm 16mm;
    background: #fff;
    color: #111;
    font-size: 11pt;
    line-height: 1.45;
    box-shadow: 0 2px 12px rgb(0 0 0 / 12%);
}

.legacy-print__paper h1 {
    margin: 0 0 4px;
    font-size: 18pt;
}

.legacy-print__paper h2 {
    margin: 18px 0 8px;
    padding-bottom: 3px;
    border-bottom: 1px solid #999;
    font-size: 13pt;
    break-after: avoid;
}

.legacy-print__paper h3 {
    margin: 0 0 2px;
    font-size: 11pt;
}

.legacy-print__paper p {
    margin: 0 0 6px;
}

.legacy-print__muted {
    color: #555;
    font-size: 9.5pt;
}

.legacy-print__notice {
    margin: 12px 0;
    padding: 8px 10px;
    border: 1px solid #111;
    font-size: 10pt;
}

.legacy-print__block {
    margin: 0 0 10px;
    break-inside: avoid;
}

/* `@page` ne vaut qu'à l'impression ; hors de `@media`, le parseur CSS des tests le lit aussi. */
@page {
    size: A4;
    margin: 15mm;
}

@media print {
    body.legacy-printing > *:not(.legacy-print) {
        display: none !important;
    }

    body.legacy-printing .legacy-print {
        position: static;
        overflow: visible;
        background: #fff;
    }

    body.legacy-printing .legacy-print__toolbar {
        display: none;
    }

    body.legacy-printing .legacy-print__paper {
        width: auto;
        max-width: none;
        min-height: 0;
        margin: 0;
        padding: 0;
        box-shadow: none;
    }
}
</style>
