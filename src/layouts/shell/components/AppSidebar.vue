<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseIcon from './BaseIcon.vue';
import BurgerButton from './BurgerButton.vue';
import NavRow from './NavRow.vue';
import Logo from '@/layouts/full/logo/Logo.vue';
import { OVERLAY_NAV_BREAKPOINT, useIsMobile } from '../composables/useBreakpoint';
import { useScrollLock } from '../composables/useScrollLock';
import { SIDEBAR_ID } from '../composables/useShellNav';
import { LOCKED_NAV_IDS, moveNavId, shiftNavId } from '../navOrder';
import type { NavItem, NavLeaf as NavLeafType } from '../types/navigation';

/**
 * Sidebar Swiss : logo, puis navigation en groupes (libellé 12 px gris, entrées
 * de 40 px séparées par un filet fin). En bas, filet 2 px noir puis « Paramètres ».
 * Sur desktop elle se replie en rail d'icônes (burger ou clic sur le logo) ; sur tablette
 * elle se déploie par-dessus la page, puis se referme après un choix ; sur mobile elle
 * devient un volet.
 */
const props = withDefaults(
    defineProps<{
        items?: NavItem[];
        /** Groupes épinglés en bas, après le filet 2 px (Paramètres). */
        bottomItems?: NavItem[];
        title?: string;
    }>(),
    { items: () => [], bottomItems: () => [], title: 'Menu' }
);

/** Desktop : colonne déployée (sinon rail d'icônes) ; mobile : volet ouvert. */
const open = defineModel<boolean>('open', { default: false });
/** Section dépliée (une seule à la fois) : suit la route, puis les clics. */
const openId = defineModel<string | null>('openId', { default: null });
/** Entrée terminale sélectionnée. */
const activeId = defineModel<string | null>('activeId', { default: null });

const emit = defineEmits<{
    select: [leaf: NavLeafType];
    /** Nouvel ordre des sections déplaçables (Tableau de bord, verrouillé, n'en fait pas partie). */
    reorder: [ids: string[]];
}>();

const { t } = useI18n();
const isMobile = useIsMobile();
/** Mobile et tablette : déployée, elle recouvre la page ; un choix, Échap ou un clic sur le voile la referme. */
const isOverlay = useIsMobile(OVERLAY_NAV_BREAKPOINT);
const surface = ref<HTMLElement | null>(null);

/** Sur mobile le volet est toujours déployé : seul le desktop connaît le rail replié. */
const expandedRail = computed(() => open.value || isMobile.value);

function toggle() {
    open.value = !open.value;
}

/* accordéon : un clic sur une section la déplie et replie l'autre ; un second clic la referme */
function toggleItem(item: NavItem) {
    openId.value = openId.value === item.id ? null : item.id;
}

function selectLeaf(leaf: NavLeafType) {
    if (leaf.disabled) return;
    activeId.value = leaf.id;
    emit('select', leaf);
    if (isOverlay.value) open.value = false;
}

/* rail replié : l'icône d'une section déploie la colonne sur cette section ; une entrée seule navigue */
function openTab(item: NavItem) {
    if (!item.children?.length) {
        selectLeaf(item);
        return;
    }
    open.value = true;
    openId.value = item.id;
}

/* ── réordonner les sections (desktop, colonne déployée) ───────── */
const movableIds = computed(() => props.items.filter((item) => !LOCKED_NAV_IDS.includes(item.id)).map((item) => item.id));
const canReorder = computed(() => !isMobile.value && expandedRail.value && movableIds.value.length > 1);
const draggingId = ref<string | null>(null);
const drop = ref<{ id: string; after: boolean } | null>(null);

function isMovable(id: string) {
    return canReorder.value && movableIds.value.includes(id);
}

function sameOrder(next: string[]) {
    return next.every((id, i) => id === movableIds.value[i]);
}

function onDragStart(event: DragEvent, id: string) {
    if (!isMovable(id)) return;
    draggingId.value = id;
    if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', id);
        /* l'aperçu glissé est la seule rangée, même si la section est dépliée */
        const row = (event.currentTarget as HTMLElement).querySelector<HTMLElement>(':scope > .row');
        if (row) event.dataTransfer.setDragImage(row, 20, 20);
    }
    /* une section dépliée se referme dès qu'on la saisit ; différé, car changer le DOM
       pendant `dragstart` fait avorter le geste dans certains navigateurs */
    if (openId.value === id) setTimeout(() => (openId.value = null), 0);
}

function onDragOver(event: DragEvent, id: string) {
    if (!draggingId.value || !isMovable(id)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    drop.value = { id, after: event.clientY > rect.top + rect.height / 2 };
}

function onDrop(event: DragEvent) {
    if (!draggingId.value || !drop.value) return;
    event.preventDefault();
    const next = moveNavId(movableIds.value, draggingId.value, drop.value.id, drop.value.after);
    if (!sameOrder(next)) emit('reorder', next);
    onDragEnd();
}

function onDragEnd() {
    draggingId.value = null;
    drop.value = null;
}

/** Repère visuel : le filet bleu n'apparaît que si le dépôt change quelque chose. */
function dropSide(id: string): 'before' | 'after' | null {
    const target = drop.value;
    if (!target || target.id !== id || !draggingId.value || draggingId.value === id) return null;
    if (sameOrder(moveNavId(movableIds.value, draggingId.value, id, target.after))) return null;
    return target.after ? 'after' : 'before';
}

/** Décale une section d'un cran ; renvoie `false` si rien ne bouge. */
function shift(id: string, delta: -1 | 1) {
    if (!isMovable(id)) return false;
    const next = shiftNavId(movableIds.value, id, delta);
    if (sameOrder(next)) return false;
    emit('reorder', next);
    return true;
}

/* pointeur : boutons « Monter / Descendre » de la rangée (alternative au glisser, WCAG 2.5.7) */
function onMove(item: NavItem, delta: -1 | 1) {
    shift(item.id, delta);
}

/* clavier : Alt + ↑ / ↓ sur la rangée d'une section */
async function onRowKeydown(event: KeyboardEvent, id: string) {
    if (!event.altKey || !isMovable(id)) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    if (!(event.target as HTMLElement).classList.contains('row')) return;
    event.preventDefault();
    if (!shift(id, event.key === 'ArrowUp' ? -1 : 1)) return;
    await nextTick();
    surface.value?.querySelector<HTMLElement>(`[data-nav-id="${id}"] > .row`)?.focus();
}

/* ── overlay mobile : scroll, focus, échappement ───────── */
useScrollLock(() => open.value && isMobile.value);

let lastFocused: HTMLElement | null = null;

watch(open, async (isOpen) => {
    if (!isMobile.value) return;
    if (isOpen) {
        lastFocused = document.activeElement as HTMLElement | null;
        await nextTick();
        surface.value?.focus();
    } else {
        lastFocused?.focus?.();
        lastFocused = null;
    }
});

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && open.value && isOverlay.value) open.value = false;
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));

defineExpose({ toggleItem });
void props;
</script>

<template>
    <div class="sidebar" :class="{ 'is-expanded': open }">
        <div
            :id="SIDEBAR_ID"
            ref="surface"
            class="surface"
            tabindex="-1"
            :role="isMobile ? 'dialog' : undefined"
            :aria-modal="isMobile && open ? 'true' : undefined"
            :aria-label="isMobile ? title : undefined"
        >
            <nav class="rail" :aria-label="title">
                <header class="head">
                    <span class="head__toggle">
                        <BurgerButton class="head__burger" :open="open" :label="t('nav.toggleMenu')" @click="toggle" />
                    </span>
                    <!-- desktop : le logo replie / déploie la colonne ; mobile : il reste un lien -->
                    <button
                        v-if="!isMobile"
                        type="button"
                        class="head__brand"
                        :aria-expanded="open"
                        :aria-label="`Spend.Up, ${t('nav.toggleMenu')}`"
                        @click="toggle"
                    >
                        <Logo plain />
                    </button>
                    <Logo v-else />
                    <button class="head__close" type="button" :aria-label="t('nav.closeMenu')" @click="open = false">
                        <BaseIcon name="close" :size="18" />
                    </button>
                </header>

                <div class="rail__scroll">
                    <ul class="nav">
                        <NavRow
                            v-for="(item, i) in items"
                            :key="item.id"
                            :item="item"
                            :open="openId === item.id"
                            :active-id="activeId"
                            :expanded="expandedRail"
                            :index="i"
                            :movable="isMovable(item.id)"
                            :can-move-up="movableIds.indexOf(item.id) > 0"
                            :can-move-down="movableIds.indexOf(item.id) < movableIds.length - 1"
                            :data-nav-id="item.id"
                            :draggable="isMovable(item.id) ? 'true' : undefined"
                            :class="{
                                'is-dragging': draggingId === item.id,
                                'is-drop-before': dropSide(item.id) === 'before',
                                'is-drop-after': dropSide(item.id) === 'after'
                            }"
                            @toggle="toggleItem"
                            @select="selectLeaf"
                            @tab="openTab"
                            @move="onMove"
                            @dragstart="onDragStart($event, item.id)"
                            @dragover="onDragOver($event, item.id)"
                            @drop="onDrop"
                            @dragend="onDragEnd"
                            @keydown="onRowKeydown($event, item.id)"
                        />
                    </ul>

                    <!-- dans la zone défilante : une section ouverte ne rogne plus les autres, tout défile d'un bloc -->
                    <div v-if="bottomItems.length" class="rail__bottom">
                        <ul class="nav nav--bottom">
                            <NavRow
                                v-for="(item, i) in bottomItems"
                                :key="item.id"
                                :item="item"
                                :open="openId === item.id"
                                :active-id="activeId"
                                :expanded="expandedRail"
                                :index="i + items.length"
                                @toggle="toggleItem"
                                @select="selectLeaf"
                                @tab="openTab"
                            />
                        </ul>
                    </div>
                </div>
            </nav>
        </div>

        <!-- voile de fond, sur mobile et tablette -->
        <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -- voile ; au clavier, Échap et le bouton Fermer -->
        <div class="scrim" @click="open = false" />
    </div>
</template>

<style scoped>
.sidebar {
    position: relative;
    display: flex;
    align-items: stretch;
    height: 100%;
    font-family: var(--font-ui);
    color: var(--ink);
    -webkit-font-smoothing: antialiased;
}

.surface {
    display: flex;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: var(--side-bg);
}

.surface:focus {
    outline: none;
}

.rail {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 24px var(--gutter) 24px;
    overflow: hidden;
    transition: padding var(--dur-expand) var(--ease);
}

.head {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 40px;
    margin-bottom: 20px;
}

/* les barres du burger s'alignent sur la gouttière, comme les icônes des entrées */
.head__toggle {
    flex: none;
    display: flex;
    margin-left: -11px;
    transition: margin-left var(--dur-expand) var(--ease);
}

.head__burger {
    --burger-size: 40px;
}

.head__brand {
    appearance: none;
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition:
        opacity 0.2s var(--ease) 0.1s,
        visibility 0s linear 0s;
}

.head__brand:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
}

.head__close {
    display: none;
}

/* ── rail replié (desktop) : gouttière réduite, burger seul en tête, logo effacé ── */
.sidebar:not(.is-expanded) .rail {
    padding-inline: 20px;
}

.sidebar:not(.is-expanded) .head__toggle {
    margin-left: 0;
}

.sidebar:not(.is-expanded) .head__brand {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition:
        opacity 0.15s var(--ease),
        visibility 0s linear 0.15s;
}

.rail__scroll {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    scrollbar-width: none;
}

.rail__scroll::-webkit-scrollbar {
    display: none;
}

.nav {
    list-style: none;
    margin: 0;
    padding: 0;
}

.rail__bottom {
    flex: none;
    margin-top: auto;
    /* garde un espace entre la dernière section et le filet quand tout défile */
    padding-top: 20px;
    border-top: 1px solid var(--line);
}

/* ── voile : mobile et tablette ────────────────────────── */
.scrim {
    display: none;
}

@media (max-width: 959px) {
    .scrim {
        display: block;
        position: fixed;
        inset: 0;
        z-index: 4;
        background: var(--scrim);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.25s var(--ease);
    }
    .is-expanded .scrim {
        opacity: 1;
        pointer-events: auto;
    }

    .surface {
        position: relative;
        z-index: 5;
    }
}

/* ── éléments réservés au mobile ───────────────────────── */
@media (max-width: 767px) {
    .surface {
        position: fixed;
        top: 0;
        bottom: 0;
        left: 0;
        z-index: 5;
        width: min(calc(100vw - 48px), 320px);
        border-right: 1px solid var(--ink);
        transform: translateX(-100%);
        /* fermé, le volet sort aussi du clavier et des lecteurs d'écran, une fois le glissement fini */
        visibility: hidden;
        pointer-events: none;
        transition:
            transform 0.28s var(--ease),
            visibility 0s linear 0.28s;
    }
    .is-expanded .surface {
        transform: none;
        visibility: visible;
        pointer-events: auto;
        transition: transform 0.28s var(--ease);
    }

    .rail,
    .sidebar:not(.is-expanded) .rail {
        padding: 16px 20px 20px;
    }

    .head {
        justify-content: space-between;
        height: 40px;
        margin-bottom: 20px;
    }

    /* le burger vit dans le header sur mobile : ici une croix suffit */
    .head__toggle {
        display: none;
    }

    .head__close {
        display: grid;
        place-items: center;
        flex: none;
        width: 40px;
        height: 40px;
        padding: 0;
        border: 1px solid var(--ink);
        background: transparent;
        color: var(--ink);
        cursor: pointer;
    }
}
</style>
