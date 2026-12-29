<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRoute } from 'vue-router';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import GlossaryList from '@/features/glossary/components/GlossaryList.vue';
import { ONBOARDING_PATH, ONBOARDING_STEPS } from '@/features/onboarding';
import { useOnboarding } from '@/features/onboarding/composables/useOnboarding';
import { shortcutLabel } from '@/utils/helpers/keyboard';

const { t } = useI18n();
const route = useRoute();
const { ready, doneCount, load } = useOnboarding();

const term = computed(() => (typeof route.query.terme === 'string' ? route.query.terme : null));

/** Raccourcis de l'application, dans l'ordre où ils servent. */
const shortcuts = computed(() => [
    { id: 'search', keys: [shortcutLabel('K')] },
    { id: 'move', keys: ['↑', '↓'] },
    { id: 'open', keys: [t('help.shortcuts.keys.enter')] },
    { id: 'close', keys: [t('help.shortcuts.keys.escape')] },
    { id: 'undo', keys: [shortcutLabel('Z')] }
]);

onMounted(() => void load());
</script>

<template>
    <AppPageShell :title="t('help.title')" :subtitle="t('help.subtitle')">
        <div class="help">
            <section class="su-section">
                <header class="su-section__head">
                    <h2>{{ t('help.onboarding.title') }}</h2>
                    <p v-if="ready">{{ t('onboarding.progress', { done: doneCount, total: ONBOARDING_STEPS.length }, doneCount) }}</p>
                </header>
                <p class="help__text">{{ t('help.onboarding.text') }}</p>
                <RouterLink :to="ONBOARDING_PATH" class="su-btn">{{ t('help.onboarding.open') }}</RouterLink>
            </section>

            <section class="su-section help__shortcuts">
                <header class="su-section__head">
                    <h2>{{ t('help.shortcuts.title') }}</h2>
                </header>
                <dl>
                    <div v-for="shortcut in shortcuts" :key="shortcut.id" class="su-kv">
                        <dt>{{ t(`help.shortcuts.${shortcut.id}`) }}</dt>
                        <dd>
                            <kbd v-for="key in shortcut.keys" :key="key">{{ key }}</kbd>
                        </dd>
                    </div>
                </dl>
            </section>

            <section class="su-section">
                <header class="su-section__head">
                    <h2>{{ t('glossary.title') }}</h2>
                </header>
                <p class="help__text">{{ t('glossary.intro') }}</p>
                <GlossaryList :term="term" />
            </section>
        </div>
    </AppPageShell>
</template>

<style scoped>
.help {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--section-gap);
}

.help__shortcuts dl {
    max-width: 560px;
    margin: 0;
}

.help__shortcuts dd {
    display: flex;
    flex: none;
    gap: 6px;
    margin: 0;
}

.help__shortcuts kbd {
    padding: 2px 8px;
    border: 1px solid var(--line);
    font-family: inherit;
    font-size: 12px;
}

/* écran tactile : pas de clavier à annoncer */
@media (hover: none) {
    .help__shortcuts {
        display: none;
    }
}

.help__text {
    margin: 0 0 16px;
    max-width: 68ch;
    font-size: 14px;
    line-height: 1.5;
}
</style>
