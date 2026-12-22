import type { PropType } from 'vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { forwardedKeys } from '@/components/shared/kit/inputHelpers';
import { componentProps, dimensionProps } from '@/components/shared/kit/styling';

/** Réglages du titre et du contenu, acceptés aussi par le panneau qui les leur transmet (comme Vuetify). */
export const panelTitleProps = {
    color: String,
    expandIcon: { type: IconValueProp, default: '$expand' },
    collapseIcon: { type: IconValueProp, default: '$collapse' },
    hideActions: Boolean,
    focusable: Boolean,
    static: Boolean,
    ripple: { type: [Boolean, Object] as PropType<boolean | { class?: string }>, default: false },
    readonly: Boolean,
    ...componentProps,
    ...dimensionProps
};
export const panelTextProps = { ...componentProps, eager: Boolean };

export const PANEL_TITLE_KEYS = forwardedKeys(panelTitleProps);
export const PANEL_TEXT_KEYS = forwardedKeys(panelTextProps);
