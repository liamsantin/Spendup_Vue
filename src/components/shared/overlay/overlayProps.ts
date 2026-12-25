import type { PropType } from 'vue';
import { forwardedKeys } from '@/components/shared/kit/inputHelpers';
import { componentProps, dimensionProps } from '@/components/shared/kit/styling';
import { themeProps } from '@/components/shared/kit/theme';
import { transitionProps } from '@/components/shared/kit/transition';
import { activatorProps } from './activator';
import { focusReturnProps } from './focusReturn';
import { focusTrapProps } from './focusTrap';
import { locationStrategyProps } from './placement';
import { scrollStrategyProps } from './scrollStrategy';

/**
 * Props communes aux surcouches : reprise de `makeVOverlayProps` de Vuetify 3.12.8 (licence
 * MIT). Menu, infobulle, dialogue et panneau du bas changent quelques valeurs par défaut (`withDefaults`).
 */
export const overlayProps = {
    absolute: Boolean,
    attach: [Boolean, String, Object] as PropType<boolean | string | Element>,
    closeOnBack: { type: Boolean, default: true },
    contained: Boolean,
    contentClass: null as unknown as PropType<unknown>,
    contentProps: null as unknown as PropType<Record<string, unknown> | undefined>,
    disabled: Boolean,
    opacity: [Number, String],
    noClickAnimation: Boolean,
    modelValue: Boolean,
    persistent: Boolean,
    scrim: { type: [Boolean, String], default: true },
    zIndex: { type: [Number, String], default: 2000 },
    ...activatorProps,
    ...componentProps,
    ...dimensionProps,
    eager: Boolean,
    ...locationStrategyProps,
    ...scrollStrategyProps,
    ...focusTrapProps,
    ...focusReturnProps,
    ...themeProps,
    ...transitionProps()
};

/** Noms des props que menus, infobulles et dialogues passent à leur surcouche. */
export const OVERLAY_KEYS = forwardedKeys(overlayProps);

/** Mêmes props, autres valeurs par défaut. */
export function withDefaults<T extends object>(props: T, defaults: { [K in keyof T]?: unknown }): T {
    const out = { ...props } as Record<string, unknown>;
    for (const [key, value] of Object.entries(defaults)) {
        const definition = out[key];
        const isOptions = definition !== null && typeof definition === 'object' && !Array.isArray(definition);
        out[key] = { ...(isOptions ? definition : { type: definition }), default: value };
    }
    return out as T;
}
