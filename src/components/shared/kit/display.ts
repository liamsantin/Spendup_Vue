import { computed, inject, toRef, type Ref } from 'vue';

/**
 * Écran étroit ou large, pour les composants maison (sortie de Vuetify, phase 6) : reprise de `makeDisplayProps` et
 * `useDisplay` de Vuetify 3.12.8 (licence MIT), sur la même clé d'injection. Les pages utilisent `useBreakpoints`.
 */
export const DISPLAY_KEY = Symbol.for('vuetify:display');

export const displayProps = {
    mobile: { type: Boolean, default: null },
    mobileBreakpoint: [Number, String]
};

interface DisplayInstance {
    width: Ref<number>;
    height: Ref<number>;
    mobile: Ref<boolean>;
    thresholds: Ref<Record<string, number>>;
}

export function useDisplay(props: { mobile?: boolean | null; mobileBreakpoint?: number | string }, name: string) {
    const display = inject<DisplayInstance | null>(DISPLAY_KEY, null);
    if (!display) throw new Error('[App] Dimensions de l’écran introuvables (Vuetify non installé)');
    const mobile = computed(() => {
        if (props.mobile) return true;
        if (typeof props.mobileBreakpoint === 'number') return display.width.value < props.mobileBreakpoint;
        if (props.mobileBreakpoint) return display.width.value < display.thresholds.value[props.mobileBreakpoint]!;
        return props.mobile === null ? display.mobile.value : false;
    });
    const displayClasses = toRef(() => ({ [`${name}--mobile`]: mobile.value }));
    return { mobile, displayClasses };
}
