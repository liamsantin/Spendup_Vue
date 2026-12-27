<script setup lang="ts">
/**
 * Recherche et actions du header (Ctrl+K) : champ sans bordure dans la barre, résultats groupés dans un panneau carré
 * à bordure noire. Motif « combobox » : le clavier reste dans le champ, les flèches parcourent la liste.
 */
defineOptions({ name: 'HeaderSearch' });

import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { SearchIcon, XIcon } from 'vue-tabler-icons';
import { UserPhotoAvatar } from '@/features/friends';
import { SEARCH_MAX, SEARCH_MIN } from '@/features/search/types';
import { useHeaderSearch, type HeaderSearchOption } from '../composables/useHeaderSearch';
import ShellNavIcon from './ShellNavIcon.vue';
import { isAppleKeyboard, shortcutLabel } from '@/utils/helpers/keyboard';

const { t } = useI18n();
const { query, trimmed, sections, loading, error, reset } = useHeaderSearch();

const uid = useId();
const listId = `${uid}-list`;
const root = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const open = ref(false);
const activeKey = ref<string | null>(null);
/** Élément quitté par le raccourci : Échap y revient. */
let returnTo: HTMLElement | null = null;

const options = computed(() => sections.value.flatMap((section) => section.options));
const activeIndex = computed(() => options.value.findIndex((option) => option.key === activeKey.value));
const optionId = (key: string) => `${uid}-${key}`;
const tooShort = computed(() => trimmed.value.length > 0 && trimmed.value.length < SEARCH_MIN);

// La première ligne est prête pour Entrée dès qu'on tape ; elle suit les résultats qui arrivent.
watch([trimmed, options], ([q], [before]) => {
    if (q !== before || activeIndex.value < 0) activeKey.value = q ? (options.value[0]?.key ?? null) : null;
});

function close() {
    if (!open.value) return;
    open.value = false;
    activeKey.value = null;
    reset();
}

function clear() {
    query.value = '';
    input.value?.focus();
}

async function choose(option: HeaderSearchOption) {
    if (option.keepOpen) {
        const index = activeIndex.value;
        await option.run();
        // « Afficher plus » laisse sa place à la première ligne ajoutée
        activeKey.value = options.value[index]?.key ?? options.value.at(-1)?.key ?? null;
        return;
    }
    returnTo = null;
    close();
    input.value?.blur();
    await option.run();
}

async function move(step: 1 | -1) {
    const count = options.value.length;
    if (!count) return;
    const from = activeIndex.value < 0 && step === -1 ? 0 : activeIndex.value;
    activeKey.value = options.value[(from + step + count) % count].key;
    await nextTick();
    document.getElementById(optionId(activeKey.value))?.scrollIntoView({ block: 'nearest' });
}

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        void move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        const option = options.value[activeIndex.value];
        if (option) void choose(option);
    } else if (event.key === 'Escape') {
        event.preventDefault();
        close();
        if (returnTo?.isConnected) returnTo.focus();
        else input.value?.blur();
        returnTo = null;
    }
}

function onFocusOut(event: FocusEvent) {
    if (!root.value?.contains(event.relatedTarget as Node | null)) close();
}

/** Ctrl+K, Cmd+K sur Mac : depuis toute l'app, sauf une fenêtre ouverte (elle garde le clavier). */
function onShortcut(event: KeyboardEvent) {
    if (event.key.toLowerCase() !== 'k' || event.altKey || event.shiftKey || !(isAppleKeyboard ? event.metaKey : event.ctrlKey)) return;
    if (document.querySelector('.app-overlay--active[aria-modal="true"]')) return;
    event.preventDefault();
    const active = document.activeElement;
    if (active !== input.value) returnTo = active instanceof HTMLElement && active !== document.body ? active : null;
    input.value?.focus();
    input.value?.select();
}

onMounted(() => window.addEventListener('keydown', onShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', onShortcut));
</script>

<template>
    <div ref="root" class="hsearch" :class="{ 'is-open': open }" @focusout="onFocusOut">
        <label class="hsearch__field">
            <SearchIcon class="hsearch__icon" :size="18" stroke-width="1.7" aria-hidden="true" />
            <input
                ref="input"
                v-model="query"
                class="hsearch__input"
                type="text"
                inputmode="search"
                enterkeyhint="go"
                role="combobox"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                :maxlength="SEARCH_MAX"
                :placeholder="t('header.search.placeholder')"
                :aria-label="t('header.search.label')"
                aria-autocomplete="list"
                :aria-expanded="open"
                :aria-controls="listId"
                :aria-activedescendant="open && activeKey ? optionId(activeKey) : undefined"
                :aria-keyshortcuts="isAppleKeyboard ? 'Meta+K' : 'Control+K'"
                @focus="open = true"
                @keydown="onKeydown"
            />
            <kbd v-if="!open" class="hsearch__kbd" aria-hidden="true">{{ shortcutLabel('K') }}</kbd>
            <button v-if="query" type="button" class="su-orb hsearch__clear" :aria-label="t('header.search.clear')" @click="clear">
                <XIcon :size="16" stroke-width="1.8" />
            </button>
        </label>

        <!-- le clic garde le clavier dans le champ -->
        <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -- aucune action, le focus reste au champ -->
        <div v-show="open" class="hsearch__panel" @mousedown.prevent>
            <div v-show="options.length" :id="listId" class="hsearch__scroll" role="listbox" :aria-label="t('header.search.results')">
                <div
                    v-for="section in sections"
                    :key="section.id"
                    class="hsearch__group"
                    role="group"
                    :aria-labelledby="`${uid}-${section.id}`"
                >
                    <p :id="`${uid}-${section.id}`" class="hsearch__title" role="presentation">{{ section.title }}</p>
                    <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events -- clavier dans le champ (Entrée) -->
                    <div
                        v-for="option in section.options"
                        :id="optionId(option.key)"
                        :key="option.key"
                        class="su-menu-item hsearch__option"
                        :class="{ 'is-active': option.key === activeKey }"
                        role="option"
                        tabindex="-1"
                        :aria-selected="option.key === activeKey"
                        @click="choose(option)"
                        @pointermove="activeKey = option.key"
                    >
                        <UserPhotoAvatar
                            v-if="option.photo"
                            :photo-url="option.photo.url"
                            :fallback-label="option.photo.label"
                            :size="36"
                        />
                        <span v-else-if="option.icon" class="su-menu-item__icon">
                            <ShellNavIcon :icon="option.icon" :size="18" />
                        </span>
                        <span class="hsearch__text">
                            <span class="su-menu-item__title">{{ option.title }}</span>
                            <span v-if="option.subtitle" class="su-menu-item__desc">{{ option.subtitle }}</span>
                        </span>
                        <span v-if="option.amount" class="hsearch__amount">{{ option.amount }}</span>
                    </div>
                </div>
            </div>

            <p v-if="error" class="hsearch__note hsearch__note--error">{{ error }}</p>
            <p v-else-if="loading" class="hsearch__note">{{ t('header.search.loading') }}</p>
            <p v-else-if="!trimmed || tooShort" class="hsearch__note">{{ t('header.search.hint') }}</p>
            <p v-else-if="!options.length" class="hsearch__note">{{ t('header.search.empty') }}</p>
        </div>
    </div>
</template>

<style scoped>
.hsearch {
    position: relative;
    /* champ sans bordure : sa largeur se voit à l'écart avec « + Nouveau », on la garde
       proche du texte pour que le bouton paraisse collé à la recherche */
    flex: 0 1 280px;
    min-width: 0;
    max-width: 280px;
}

.hsearch__field {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 40px;
    cursor: text;
}

.hsearch__icon {
    flex: none;
    color: var(--ink);
}

.hsearch__input {
    flex: 1;
    min-width: 0;
    height: 40px;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 14px;
}

.hsearch__input:focus,
.hsearch__input:focus-visible {
    outline: none;
    box-shadow: none;
}

.hsearch__input::placeholder {
    color: var(--gray);
}

.hsearch__kbd {
    flex: none;
    color: var(--gray);
    font-family: inherit;
    font-size: 12px;
}

/* écran tactile : pas de clavier à annoncer */
@media (hover: none) {
    .hsearch__kbd {
        display: none;
    }
}

/* menu latéral ouvert sur un petit écran : le texte du champ passe avant le raccourci */
@media (min-width: 768px) {
    .hsearch__field {
        container: hsearch / inline-size;
    }
}

@container hsearch (max-width: 169.98px) {
    .hsearch__kbd {
        display: none;
    }
}

.hsearch__clear {
    width: 32px;
    height: 32px;
}

.hsearch__panel {
    position: absolute;
    top: calc(100% + 16px);
    left: -12px;
    z-index: 20;
    width: min(520px, calc(100vw - 32px));
    max-height: min(560px, 75vh);
    overflow: hidden;
    display: flex;
    flex-direction: column;
    background: var(--raise);
    border: 1px solid var(--ink);
    box-shadow: var(--shadow-offset);
}

.hsearch__scroll {
    overflow-y: auto;
    padding: 8px;
}

.hsearch__group + .hsearch__group {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--line);
}

.hsearch__title {
    margin: 4px 10px 4px;
    color: var(--gray);
    font-size: 12px;
}

.hsearch__option.is-active {
    background: var(--soft);
    box-shadow: inset 3px 0 0 var(--blue);
}

.hsearch__text {
    display: grid;
    flex: 1;
    min-width: 0;
}

.hsearch__text > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.hsearch__amount {
    flex: none;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.hsearch__note {
    margin: 0;
    padding: 12px 18px;
    color: var(--gray);
    font-size: 13px;
    line-height: 1.45;
}

.hsearch__scroll + .hsearch__note {
    border-top: 1px solid var(--line);
}

.hsearch__note--error {
    color: var(--danger);
}

@media (max-width: 767px) {
    /* le panneau se cale sur la barre, aux marges de la page */
    .hsearch {
        position: static;
        flex: 1 1 auto;
        max-width: none;
    }
    .hsearch__kbd {
        display: none;
    }
    .hsearch__panel {
        top: calc(100% + 8px);
        right: 16px;
        left: 16px;
        width: auto;
    }
}

/* très petit écran, champ réduit à l'icône (voir AppHeader) : le champ, transparent, couvre toute l'icône
   et reçoit le toucher ; au focus il reprend sa place et la recherche recouvre la barre */
@media (max-width: 479px) {
    /* la recherche ouverte est elle-même à 8 px des bords */
    .hsearch__panel {
        right: 8px;
        left: 8px;
    }

    /* repère du champ transparent : il ne doit couvrir que l'icône */
    .hsearch:not(:focus-within) {
        position: relative;
    }

    .hsearch:not(:focus-within) .hsearch__field {
        justify-content: center;
    }

    .hsearch:not(:focus-within) .hsearch__input {
        position: absolute;
        inset: 0;
        width: 100%;
        opacity: 0;
    }

    .hsearch:not(:focus-within) .hsearch__clear {
        display: none;
    }
}
</style>
