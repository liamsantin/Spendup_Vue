<script setup lang="ts">
/**
 * Interrupteur « Commun au foyer » des formulaires de création (comptes, budgets, objectifs).
 * Affiché seulement au propriétaire et aux admins d'un foyer qui accepte encore des ressources communes.
 */
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { useFamilySharing } from '@/features/family/sharing';

defineProps<{ kind: 'account' | 'budget' | 'goal' | 'category' | 'tier' | 'rule' | 'recurrence' | 'asset' | 'liability' | 'contract' }>();
const model = defineModel<boolean>({ required: true });

const { t } = useI18n();
const sharing = useFamilySharing();
const id = useId();
</script>

<template>
    <div v-if="sharing.canShare.value" class="family-share-switch" data-test="family-share-switch">
        <AppSwitch :id="id" v-model="model" />
        <div>
            <label :for="id" class="family-share-switch__label">
                {{ t('familyPage.sharing.label', { family: sharing.familyName.value }) }}
            </label>
            <p class="family-share-switch__hint">{{ t(`familyPage.sharing.hint.${kind}`) }}</p>
        </div>
    </div>
</template>

<style scoped>
.family-share-switch {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 16px;
    padding: 12px;
    border: 1px solid var(--line, rgba(0, 0, 0, 0.08));
    border-radius: 8px;
}

/* l'interrupteur garde sa largeur : c'est le texte qui va à la ligne */
.family-share-switch > :first-child {
    flex: none;
}

.family-share-switch__label {
    font-weight: 600;
    font-size: 14px;
}

.family-share-switch__hint {
    margin: 2px 0 0;
    color: var(--gray);
    font-size: 13px;
}
</style>
