<script setup lang="ts">
/**
 * Modules visibles : une ligne par section du menu principal, avec un interrupteur. Masquer une section la retire
 * du menu seulement (ses pages restent accessibles). Le tableau de bord est toujours visible.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { demoActive } from '@/features/demo/session';
import { ALWAYS_VISIBLE_MODULE, type UserSettings } from '@/features/user-settings/types';
import { PRIMARY_NAV_SECTIONS } from '@/layouts/shell/navOrder';

const draft = defineModel<UserSettings>({ required: true });
const { t } = useI18n();

/** Sections proposées ; les Outils n'existent pas dans le menu du mode démo. */
const sections = computed(() =>
    PRIMARY_NAV_SECTIONS.filter((section) => !(demoActive.value && section.id === 'tools')).map((section) => ({
        ...section,
        locked: section.id === ALWAYS_VISIBLE_MODULE,
        visible: section.id === ALWAYS_VISIBLE_MODULE || !draft.value.hiddenModules.includes(section.id)
    }))
);

function setVisible(id: string, visible: boolean | null) {
    if (id === ALWAYS_VISIBLE_MODULE) return;
    const others = draft.value.hiddenModules.filter((hidden) => hidden !== id);
    draft.value.hiddenModules = visible ? others : [...others, id];
}
</script>

<template>
    <section class="su-settings">
        <div class="su-settings__lead">
            <h2>{{ t('userSettings.modules.title') }}</h2>
            <p>{{ t('userSettings.modules.subtitle') }}</p>
        </div>
        <div class="su-settings__fields">
            <div class="is-full">
                <div v-for="section in sections" :key="section.id" class="su-switch-row">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" :for="`pref-module-${section.id}`">{{ t(section.labelKey) }}</label>
                        <p v-if="section.locked" class="su-switch-row__hint">{{ t('userSettings.modules.alwaysVisible') }}</p>
                    </div>
                    <AppSwitch
                        :id="`pref-module-${section.id}`"
                        :model-value="section.visible"
                        :disabled="section.locked"
                        @update:model-value="(value: boolean | null) => setVisible(section.id, value)"
                    />
                </div>
            </div>
        </div>
    </section>
</template>
