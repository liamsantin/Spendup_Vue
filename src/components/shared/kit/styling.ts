import {
    computed,
    Fragment,
    h,
    isRef,
    toRef,
    toValue,
    type CSSProperties,
    type MaybeRefOrGetter,
    type PropType,
    type Ref,
    type VNode
} from 'vue';
import { getForeground, parseColor } from '@/theme/engine/colors';
import { useRtl } from './theme';

/**
 * Props et classes de style communes aux composants maison (sortie de Vuetify, phase 3) : reprise des composables
 * de Vuetify 3.12.8 (licence MIT) `component`, `color`, `variant`, `density`, `size`, `rounded`, `elevation`, `border`,
 * `dimensions`, `position`, `location` et `tag`, même calcul des classes `v-*` et des styles. Le préfixe des classes
 * (`v-btn`, `v-sheet`…) est donné par chaque composant.
 */

export type ClassValue = unknown;
export type StyleValue = string | CSSProperties | StyleValue[] | null | undefined | false;

// --- Unités ---------------------------------------------------------------------------------------------------------

/** `convertToUnit` de Vuetify : nombre → `<n>px`, texte gardé, vide → `undefined`. */
export function convertToUnit(str: number | string | null | undefined, unit = 'px'): string | undefined {
    if (str == null || str === '') return undefined;
    const num = Number(str);
    if (isNaN(num)) return String(str);
    if (!isFinite(num)) return undefined;
    return `${num}${unit}`;
}

// --- class / style --------------------------------------------------------------------------------------------------

export const componentProps = {
    class: [String, Array, Object] as PropType<ClassValue>,
    style: { type: [String, Array, Object] as PropType<StyleValue>, default: null }
};

export const tagProps = (tag = 'div') => ({
    tag: { type: [String, Object, Function] as PropType<string | object>, default: tag }
});

// --- Couleurs -------------------------------------------------------------------------------------------------------

export function isCssColor(color?: string | null | false): boolean {
    return !!color && /^(#|var\(--|(rgb|hsl)a?\()/.test(color);
}

export function isParsableColor(color: string): boolean {
    return isCssColor(color) && !/^((rgb|hsl)a?\()?var\(--/.test(color);
}

interface ColorValue {
    background?: string | false | null;
    text?: string | false | null;
}

/** `computeColor` de Vuetify : nom de couleur du thème → classe `bg-*` / `text-*`, couleur CSS → style. */
export function computeColor(colors: ColorValue): { class: string[]; style: CSSProperties } {
    const background = typeof colors.background === 'string' ? colors.background.replace(/^bg-/, '') : colors.background;
    const text = typeof colors.text === 'string' ? colors.text.replace(/^text-/, '') : colors.text;
    const classes: string[] = [];
    const styles: CSSProperties = {};
    if (background) {
        if (isCssColor(background)) {
            styles.backgroundColor = background;
            if (!text && isParsableColor(background)) {
                // Couleur de texte lisible sur un fond opaque. Seules les couleurs hexadécimales sont lues (moteur de
                // thèmes) ; `rgb()` et `hsl()` ne sont utilisés nulle part.
                const opaqueHex = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{3}f|[0-9a-f]{6}ff)$/i.test(background);
                if (opaqueHex) {
                    const withoutAlpha =
                        background.length === 5 ? background.slice(0, 4) : background.length === 9 ? background.slice(0, 7) : background;
                    const textColor = getForeground(parseColor(withoutAlpha));
                    styles.color = textColor;
                    styles.caretColor = textColor;
                } else if (!/^#/.test(background) && import.meta.env.DEV) {
                    console.warn(`[App] Couleur de fond non lue pour le texte : ${background}`);
                }
            }
        } else {
            classes.push(`bg-${background}`);
        }
    }
    if (text) {
        if (isCssColor(text)) {
            styles.color = text;
            styles.caretColor = text;
        } else {
            classes.push(`text-${text}`);
        }
    }
    return { class: classes, style: styles };
}

export function useColor(colors: MaybeRefOrGetter<ColorValue>) {
    const computedColor = computed(() => computeColor(toValue(colors)));
    return {
        colorClasses: computed(() => computedColor.value.class),
        colorStyles: computed(() => computedColor.value.style)
    };
}

export function useTextColor(color: MaybeRefOrGetter<string | false | null | undefined>) {
    const { colorClasses, colorStyles } = useColor(() => ({ text: toValue(color) }));
    return { textColorClasses: colorClasses, textColorStyles: colorStyles };
}

export function useBackgroundColor(color: MaybeRefOrGetter<string | false | null | undefined>) {
    const { colorClasses, colorStyles } = useColor(() => ({ background: toValue(color) }));
    return { backgroundColorClasses: colorClasses, backgroundColorStyles: colorStyles };
}

// --- Variantes ------------------------------------------------------------------------------------------------------

export const allowedVariants = ['elevated', 'flat', 'tonal', 'outlined', 'text', 'plain'] as const;
export type Variant = (typeof allowedVariants)[number];

export const variantProps = (variant: Variant = 'elevated') => ({
    color: String,
    variant: {
        type: String as PropType<Variant>,
        default: variant,
        validator: (v: unknown) => allowedVariants.includes(v as Variant)
    }
});

export function useVariant(props: MaybeRefOrGetter<{ color?: string; variant: Variant }>, name: string) {
    const variantClasses = toRef(() => `${name}--variant-${toValue(props).variant}`);
    const { colorClasses, colorStyles } = useColor(() => {
        const { variant, color } = toValue(props);
        return { [['elevated', 'flat'].includes(variant) ? 'background' : 'text']: color };
    });
    return { colorClasses, colorStyles, variantClasses };
}

// --- Densité ----------------------------------------------------------------------------------------------------------

export type Density = null | 'default' | 'comfortable' | 'compact';

export const densityProps = (density: Density = 'default') => ({
    density: {
        type: String as PropType<Density>,
        default: density,
        validator: (v: unknown) => [null, 'default', 'comfortable', 'compact'].includes(v as Density)
    }
});

export function useDensity(props: { density: Density }, name: string) {
    return { densityClasses: toRef(() => `${name}--density-${props.density}`) };
}

// --- Taille -----------------------------------------------------------------------------------------------------------

const predefinedSizes = ['x-small', 'small', 'default', 'large', 'x-large'];

export const sizeProps = (size: string | number = 'default') => ({
    size: { type: [String, Number], default: size }
});

export function useSize(props: { size?: string | number }, name: string) {
    const result = computed(() => {
        const size = props.size;
        let sizeClasses: string | undefined;
        let sizeStyles: CSSProperties | undefined;
        if (predefinedSizes.includes(size as string)) {
            sizeClasses = `${name}--size-${size}`;
        } else if (size) {
            sizeStyles = { width: convertToUnit(size), height: convertToUnit(size) };
        }
        return { sizeClasses, sizeStyles };
    });
    return { sizeClasses: computed(() => result.value.sizeClasses), sizeStyles: computed(() => result.value.sizeStyles) };
}

// --- Arrondis ---------------------------------------------------------------------------------------------------------

export const roundedProps = {
    rounded: { type: [Boolean, Number, String], default: undefined },
    tile: Boolean
};

export function useRounded(
    props: { rounded?: boolean | number | string; tile?: boolean } | Ref<boolean | number | string | undefined>,
    name: string
) {
    const roundedClasses = computed(() => {
        const rounded = isRef(props) ? props.value : props.rounded;
        const tile = isRef(props) ? false : props.tile;
        const classes: string[] = [];
        if (tile || rounded === false) {
            classes.push('rounded-0');
        } else if (rounded === true || rounded === '') {
            classes.push(`${name}--rounded`);
        } else if (typeof rounded === 'string' || rounded === 0) {
            for (const value of String(rounded).split(' ')) classes.push(`rounded-${value}`);
        }
        return classes;
    });
    return { roundedClasses };
}

// --- Élévation --------------------------------------------------------------------------------------------------------

export const elevationProps = {
    elevation: {
        type: [Number, String],
        validator(v: unknown) {
            const value = parseInt(v as string);
            return !isNaN(value) && value >= 0 && value <= 24;
        }
    }
};

export function useElevation(props: { elevation?: number | string } | Ref<number | string | undefined>) {
    const elevationClasses = toRef(() => {
        const elevation = isRef(props) ? props.value : props.elevation;
        if (elevation == null) return [];
        return [`elevation-${elevation}`];
    });
    return { elevationClasses };
}

// --- Bordure ----------------------------------------------------------------------------------------------------------

export const borderProps = { border: [Boolean, Number, String] };

export function useBorder(props: { border?: boolean | number | string }, name: string) {
    const borderClasses = computed(() => {
        const border = props.border;
        if (border === true || border === '') return `${name}--border`;
        if (typeof border === 'string' || border === 0)
            return String(border)
                .split(' ')
                .map((v) => `border-${v}`);
        return [];
    });
    return { borderClasses };
}

// --- Dimensions -------------------------------------------------------------------------------------------------------

export const dimensionProps = {
    height: [Number, String],
    maxHeight: [Number, String],
    maxWidth: [Number, String],
    minHeight: [Number, String],
    minWidth: [Number, String],
    width: [Number, String]
};

type Dimensions = { [K in keyof typeof dimensionProps]?: number | string };

export function useDimension(props: Dimensions) {
    const dimensionStyles = computed(() => {
        const styles: CSSProperties = {};
        const height = convertToUnit(props.height);
        const maxHeight = convertToUnit(props.maxHeight);
        const maxWidth = convertToUnit(props.maxWidth);
        const minHeight = convertToUnit(props.minHeight);
        const minWidth = convertToUnit(props.minWidth);
        const width = convertToUnit(props.width);
        if (height != null) styles.height = height;
        if (maxHeight != null) styles.maxHeight = maxHeight;
        if (maxWidth != null) styles.maxWidth = maxWidth;
        if (minHeight != null) styles.minHeight = minHeight;
        if (minWidth != null) styles.minWidth = minWidth;
        if (width != null) styles.width = width;
        return styles;
    });
    return { dimensionStyles };
}

// --- Position ---------------------------------------------------------------------------------------------------------

const positionValues = ['static', 'relative', 'fixed', 'absolute', 'sticky'];

export const positionProps = {
    position: {
        type: String as PropType<'static' | 'relative' | 'fixed' | 'absolute' | 'sticky'>,
        validator: (v: unknown) => positionValues.includes(v as string)
    }
};

export function usePosition(props: { position?: string }, name: string) {
    return { positionClasses: toRef(() => (props.position ? `${name}--${props.position}` : undefined)) };
}

// --- Emplacement (prop `location`) -------------------------------------------------------------------------------------

export const locationProps = (location?: string) => ({ location: { type: String, default: location } });

const blockSides = ['top', 'bottom'];
const inlineSides = ['start', 'end', 'left', 'right'];

function toPhysical(str: string, isRtl: boolean): string {
    if (str === 'start') return isRtl ? 'right' : 'left';
    if (str === 'end') return isRtl ? 'left' : 'right';
    return str;
}

/** `parseAnchor` de Vuetify. */
export function parseAnchor(anchor: string, isRtl: boolean): { side: string; align: string } {
    const [side, parsedAlign] = anchor.split(' ') as [string, string | undefined];
    const align = parsedAlign || (blockSides.includes(side) ? 'start' : inlineSides.includes(side) ? 'top' : 'center');
    return { side: toPhysical(side, isRtl), align: toPhysical(align, isRtl) };
}

const oppositeMap: Record<string, string> = { center: 'center', top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

export function useLocation(props: { location?: string }, opposite = false, offset?: (side: string) => number) {
    const { isRtl } = useRtl();
    const locationStyles = computed(() => {
        if (!props.location) return {};
        const { side, align } = parseAnchor(
            props.location.split(' ').length > 1 ? props.location : `${props.location} center`,
            isRtl.value
        );
        const getOffset = (s: string) => (offset ? offset(s) : 0);
        const styles: Record<string, string | number> = {};
        if (side !== 'center') {
            if (opposite) styles[oppositeMap[side]!] = `calc(100% - ${getOffset(side)}px)`;
            else styles[side] = 0;
        }
        if (align !== 'center') {
            if (opposite) styles[oppositeMap[align]!] = `calc(100% - ${getOffset(align)}px)`;
            else styles[align] = 0;
        } else {
            if (side === 'center') styles.top = styles.left = '50%';
            else styles[({ top: 'left', bottom: 'left', left: 'top', right: 'top' } as Record<string, string>)[side]!] = '50%';
            styles.transform = (
                {
                    top: 'translateX(-50%)',
                    bottom: 'translateX(-50%)',
                    left: 'translateY(-50%)',
                    right: 'translateY(-50%)',
                    center: 'translate(-50%, -50%)'
                } as Record<string, string>
            )[side]!;
        }
        return styles as CSSProperties;
    });
    return { locationStyles };
}

/** `genOverlays` de Vuetify : voiles de survol (`__overlay`, si cliquable) et de fond (`__underlay`). */
export function genOverlays(isClickable: boolean, name: string): VNode {
    return h(Fragment, null, [
        isClickable && h('span', { key: 'overlay', class: `${name}__overlay` }),
        h('span', { key: 'underlay', class: `${name}__underlay` })
    ]);
}
