import { computed, toRef } from 'vue';
import { BREAKPOINT_THRESHOLDS, useBreakpoints, type BreakpointName } from '@/app/composables/useBreakpoints';

/**
 * Écran étroit ou large, pour les composants maison : reprise de `makeDisplayProps` et `useDisplay`
 * de Vuetify 3.12.8 (licence MIT), sur l'état commun de `useBreakpoints`, que les pages utilisent directement.
 */
export const displayProps = {
    mobile: { type: Boolean, default: null },
    mobileBreakpoint: [Number, String]
};

export function useDisplay(props: { mobile?: boolean | null; mobileBreakpoint?: number | string }, name: string) {
    const screen = useBreakpoints();
    const mobile = computed(() => {
        if (props.mobile) return true;
        if (typeof props.mobileBreakpoint === 'number') return screen.width.value < props.mobileBreakpoint;
        if (props.mobileBreakpoint) return screen.width.value < BREAKPOINT_THRESHOLDS[props.mobileBreakpoint as BreakpointName];
        return props.mobile === null ? screen.mobile.value : false;
    });
    const displayClasses = toRef(() => ({ [`${name}--mobile`]: mobile.value }));
    return { mobile, displayClasses };
}
