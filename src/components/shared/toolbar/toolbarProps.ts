import type { PropType } from 'vue';
import { borderProps, componentProps, elevationProps, locationProps, roundedProps, tagProps } from '@/components/shared/kit/styling';
import { themeProps } from '@/components/shared/kit/theme';

export type ToolbarDensity = null | 'prominent' | 'default' | 'comfortable' | 'compact';
const ALLOWED_DENSITIES = [null, 'prominent', 'default', 'comfortable', 'compact'];

/** Props de la barre d'outils, acceptées aussi par la barre du haut (`AppTopBar`) qui les lui transmet. */
export const toolbarProps = {
    absolute: Boolean,
    collapse: Boolean,
    collapsePosition: { type: String, default: 'start' },
    color: String,
    density: {
        type: String as PropType<ToolbarDensity>,
        default: 'default',
        validator: (v: unknown) => ALLOWED_DENSITIES.includes(v as string)
    },
    extended: { type: Boolean, default: null },
    extensionHeight: { type: [Number, String], default: 48 },
    flat: Boolean,
    floating: Boolean,
    height: { type: [Number, String], default: 64 },
    image: String,
    title: String,
    ...borderProps,
    ...componentProps,
    ...elevationProps,
    ...locationProps(),
    ...roundedProps,
    ...tagProps('header'),
    ...themeProps
};
