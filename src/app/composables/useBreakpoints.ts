import { effectScope, reactive, shallowRef, toRefs, watchEffect, type ToRefs } from 'vue';

/**
 * Points de rupture de l'application : largeur, hauteur et indicateurs (`smAndDown`, `mobile`…).
 *
 * Repris de `useDisplay` de Vuetify 3.12.8 (licence MIT) :
 * - mêmes seuils (600, 960, 1280, 1920, 2560) et même limite « mobile » (sous 1280 px) ;
 * - largeur et hauteur lues sur `window.innerWidth` / `innerHeight`, mises à jour à chaque `resize` (écouteur passif) ;
 * - un seul état pour toute l'application, recalculé dans un `watchEffect` : les indicateurs changent avant le
 *   rendu suivant, pas pendant l'événement `resize`.
 */

/** Seuils en pixels (bas de chaque palier). */
export const BREAKPOINT_THRESHOLDS = {
    xs: 0,
    sm: 600,
    md: 960,
    lg: 1280,
    xl: 1920,
    xxl: 2560
} as const;

export type BreakpointName = keyof typeof BREAKPOINT_THRESHOLDS;

/** Sous ce seuil, l'affichage est « mobile ». */
const MOBILE_BREAKPOINT: BreakpointName = 'lg';

export interface BreakpointsState {
    xs: boolean;
    sm: boolean;
    md: boolean;
    lg: boolean;
    xl: boolean;
    xxl: boolean;
    smAndUp: boolean;
    mdAndUp: boolean;
    lgAndUp: boolean;
    xlAndUp: boolean;
    smAndDown: boolean;
    mdAndDown: boolean;
    lgAndDown: boolean;
    xlAndDown: boolean;
    name: BreakpointName;
    width: number;
    height: number;
    mobile: boolean;
}

export type Breakpoints = ToRefs<BreakpointsState>;

/** Calcul pur des indicateurs pour une largeur. */
export function breakpointsFor(width: number, height: number): BreakpointsState {
    const t = BREAKPOINT_THRESHOLDS;
    const xs = width < t.sm;
    const sm = width < t.md && !xs;
    const md = width < t.lg && !(sm || xs);
    const lg = width < t.xl && !(md || sm || xs);
    const xl = width < t.xxl && !(lg || md || sm || xs);
    const xxl = width >= t.xxl;
    const name: BreakpointName = xs ? 'xs' : sm ? 'sm' : md ? 'md' : lg ? 'lg' : xl ? 'xl' : 'xxl';
    return {
        xs,
        sm,
        md,
        lg,
        xl,
        xxl,
        smAndUp: !xs,
        mdAndUp: !(xs || sm),
        lgAndUp: !(xs || sm || md),
        xlAndUp: !(xs || sm || md || lg),
        smAndDown: !(md || lg || xl || xxl),
        mdAndDown: !(lg || xl || xxl),
        lgAndDown: !(xl || xxl),
        xlAndDown: !xxl,
        name,
        width,
        height,
        mobile: width < t[MOBILE_BREAKPOINT]
    };
}

function readWidth(): number {
    return typeof window === 'undefined' ? 0 : window.innerWidth;
}

function readHeight(): number {
    return typeof window === 'undefined' ? 0 : window.innerHeight;
}

let shared: Breakpoints | null = null;

/** État commun, créé à la première utilisation ; l'écouteur reste actif pendant toute la vie de l'application. */
function createBreakpoints(): Breakpoints {
    const width = shallowRef(readWidth());
    const height = shallowRef(readHeight());
    const state = reactive(breakpointsFor(width.value, height.value));
    // Portée détachée : l'état ne s'arrête pas avec le premier composant qui l'utilise.
    effectScope(true).run(() => {
        watchEffect(() => {
            Object.assign(state, breakpointsFor(width.value, height.value));
        });
    });
    if (typeof window !== 'undefined') {
        window.addEventListener(
            'resize',
            () => {
                height.value = readHeight();
                width.value = readWidth();
            },
            { passive: true }
        );
    }
    return toRefs(state);
}

export function useBreakpoints(): Breakpoints {
    shared ??= createBreakpoints();
    return shared;
}
