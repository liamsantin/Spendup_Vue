<script lang="ts">
/**
 * Colonne de grille (`v-col`), maison (sortie de Vuetify, phase 3) : reprise de `VCol` de Vuetify 3.12.8
 * (licence MIT), mêmes classes (`v-col-*`, `offset-*`, `order-*` par point de rupture). Usages :
 * docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VGrid/VGrid.css';
import { computed, defineComponent, h, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps } from '@/components/shared/kit/styling';
import { capitalize, GRID_BREAKPOINTS } from './gridProps';

const breakpointProps = Object.fromEntries(
    GRID_BREAKPOINTS.map((bp) => [bp, { type: [Boolean, String, Number] as PropType<boolean | string | number>, default: false }])
) as Record<(typeof GRID_BREAKPOINTS)[number], { type: PropType<boolean | string | number>; default: false }>;
const offsetProps = Object.fromEntries(
    GRID_BREAKPOINTS.map((bp) => ['offset' + capitalize(bp), { type: [String, Number], default: null }])
) as Record<string, { type: (StringConstructor | NumberConstructor)[]; default: null }>;
const orderProps = Object.fromEntries(
    GRID_BREAKPOINTS.map((bp) => ['order' + capitalize(bp), { type: [String, Number], default: null }])
) as Record<string, { type: (StringConstructor | NumberConstructor)[]; default: null }>;

const propMap = {
    col: Object.keys(breakpointProps),
    offset: Object.keys(offsetProps),
    order: Object.keys(orderProps)
};

function breakpointClass(type: keyof typeof propMap, prop: string, val: unknown): string | undefined {
    let className: string = type;
    if (val == null || val === false) return undefined;
    if (prop) className += `-${prop.replace(type, '')}`;
    if (type === 'col') className = 'v-' + className;
    if (type === 'col' && (val === '' || val === true)) return className.toLowerCase();
    className += `-${val}`;
    return className.toLowerCase();
}

const ALIGN_SELF_VALUES = ['auto', 'start', 'end', 'center', 'baseline', 'stretch'];

export default defineComponent({
    name: 'AppCol',
    props: {
        cols: { type: [Boolean, String, Number] as PropType<boolean | string | number>, default: false },
        ...breakpointProps,
        offset: { type: [String, Number], default: null },
        ...offsetProps,
        order: { type: [String, Number], default: null },
        ...orderProps,
        alignSelf: { type: String, default: null, validator: (str: string) => ALIGN_SELF_VALUES.includes(str) },
        ...componentProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VCol');
        const values = props as unknown as Record<string, unknown>;
        const classes = computed(() => {
            const classList: unknown[] = [];
            for (const type of Object.keys(propMap) as (keyof typeof propMap)[]) {
                for (const prop of propMap[type]) {
                    const className = breakpointClass(type, prop, values[prop]);
                    if (className) classList.push(className);
                }
            }
            const hasColClasses = classList.some((className) => (className as string).startsWith('v-col-'));
            classList.push({
                'v-col': !hasColClasses || !props.cols,
                [`v-col-${props.cols}`]: props.cols,
                [`offset-${props.offset}`]: props.offset,
                [`order-${props.order}`]: props.order,
                [`align-self-${props.alignSelf}`]: props.alignSelf
            });
            return classList;
        });
        provideSubDefaults();
        return () => h(props.tag as string, { class: [classes.value, props.class], style: props.style }, slots.default?.());
    }
});
</script>
