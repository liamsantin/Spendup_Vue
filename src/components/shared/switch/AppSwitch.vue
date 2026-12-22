<script setup lang="ts">
/**
 * Interrupteur Spend.Up (pièce interne maison `KitSwitch`).
 * Piste verre, curseur blanc, couleur active = primaire du thème.
 * Autres props / attrs / slots passent tels quels.
 */
import KitSwitch from './KitSwitch';

defineOptions({ name: 'AppSwitch', inheritAttrs: false });

withDefaults(
    defineProps<{
        /** Piste arrondie enveloppant le curseur. */
        inset?: boolean;
        /** Couleur Vuetify appliquée à l’état actif. */
        color?: string;
        /** Visibilité de la zone de détails / validation. */
        hideDetails?: boolean | 'auto';
        /** Densité Vuetify — `default` requis pour le style du thème. */
        density?: 'default' | 'comfortable' | 'compact';
    }>(),
    {
        inset: true,
        color: 'primary',
        hideDetails: true,
        density: 'default'
    }
);

const model = defineModel<boolean>({ default: false });
</script>

<template>
    <KitSwitch
        class="app-switch"
        v-model="model"
        :inset="inset"
        :color="color"
        :hide-details="hideDetails"
        :density="density"
        v-bind="$attrs"
    >
        <template v-for="(_, name) in $slots" #[name]="slotData">
            <slot :name="name" v-bind="slotData || {}" />
        </template>
    </KitSwitch>
</template>

<style scoped>
.app-switch {
    --v-input-control-height: 32px;
}

.app-switch :deep(.v-selection-control) {
    min-height: 32px;
    align-items: center;
    /* Laisse peindre le state-layer / ripple Vuetify hors de la piste. */
    overflow: visible;
}

.app-switch :deep(.v-selection-control__wrapper),
.app-switch :deep(.v-selection-control__input) {
    overflow: visible;
}

.app-switch :deep(.v-selection-control .v-label) {
    height: auto;
    margin: 0 !important;
    align-self: center;
    line-height: 1.25;
    padding-inline-start: 14px;
}

.app-switch.v-switch--inset :deep(.v-switch__track) {
    height: 26px;
    min-width: 44px;
    opacity: 1;
    background: var(--line) !important;
}

.app-switch.v-switch--inset :deep(.v-selection-control--dirty .v-switch__track) {
    background: var(--blue) !important;
}

.app-switch.v-switch--inset :deep(.v-switch__thumb) {
    height: 20px;
    width: 20px;
    background: #fff !important;
    box-shadow: 0 1px 2px rgba(11, 12, 16, 0.25);
}

.app-switch.v-switch--inset :deep(.v-selection-control--dirty .v-switch__thumb) {
    transform: scale(0.9);
}
</style>
