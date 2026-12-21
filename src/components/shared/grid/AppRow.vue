<script lang="ts">
/**
 * Ligne de grille (`v-row`), maison (sortie de Vuetify, phase 3) : reprise de `VRow` de Vuetify 3.12.8 (licence MIT),
 * mêmes classes (`align-*`, `justify-*`, `align-content-*` par point de rupture). Usages :
 * docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VGrid/VGrid.css';
import { computed, defineComponent, h, type PropType } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { componentProps } from '@/components/shared/kit/styling';
import { capitalize, GRID_BREAKPOINTS } from './gridProps';

const ALIGNMENT = ['start', 'end', 'center'];
const SPACE = ['space-between', 'space-around', 'space-evenly'];
const ALIGN_VALUES = [...ALIGNMENT, 'baseline', 'stretch'];
const JUSTIFY_VALUES = [...ALIGNMENT, ...SPACE];
const ALIGN_CONTENT_VALUES = [...ALIGNMENT, ...SPACE, 'stretch'];

function makeRowProps(prefix: string, values: string[]) {
    return Object.fromEntries(
        GRID_BREAKPOINTS.map((bp) => [
            prefix + capitalize(bp),
            { type: String, default: null, validator: (str: string) => values.includes(str) }
        ])
    ) as Record<string, { type: StringConstructor; default: null; validator: (str: string) => boolean }>;
}

const alignProps = makeRowProps('align', ALIGN_VALUES);
const justifyProps = makeRowProps('justify', JUSTIFY_VALUES);
const alignContentProps = makeRowProps('alignContent', ALIGN_CONTENT_VALUES);

const propMap = {
    align: Object.keys(alignProps),
    justify: Object.keys(justifyProps),
    alignContent: Object.keys(alignContentProps)
};
const classMap = { align: 'align', justify: 'justify', alignContent: 'align-content' };

function breakpointClass(type: keyof typeof propMap, prop: string, val: unknown): string | undefined {
    let className = classMap[type];
    if (val == null) return undefined;
    if (prop) className += `-${prop.replace(type, '')}`;
    className += `-${val}`;
    return className.toLowerCase();
}

export default defineComponent({
    name: 'AppRow',
    props: {
        dense: Boolean,
        noGutters: Boolean,
        align: { type: String, default: null, validator: (str: string) => ALIGN_VALUES.includes(str) },
        ...alignProps,
        justify: { type: String, default: null, validator: (str: string) => JUSTIFY_VALUES.includes(str) },
        ...justifyProps,
        alignContent: { type: String, default: null, validator: (str: string) => ALIGN_CONTENT_VALUES.includes(str) },
        ...alignContentProps,
        ...componentProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VRow');
        const values = props as unknown as Record<string, unknown>;
        const classes = computed(() => {
            const classList: unknown[] = [];
            for (const type of Object.keys(propMap) as (keyof typeof propMap)[]) {
                for (const prop of propMap[type]) {
                    const className = breakpointClass(type, prop, values[prop]);
                    if (className) classList.push(className);
                }
            }
            classList.push({
                'v-row--no-gutters': props.noGutters,
                'v-row--dense': props.dense,
                [`align-${props.align}`]: props.align,
                [`justify-${props.justify}`]: props.justify,
                [`align-content-${props.alignContent}`]: props.alignContent
            });
            return classList;
        });
        provideSubDefaults();
        return () => h(props.tag as string, { class: ['v-row', classes.value, props.class], style: props.style }, slots.default?.());
    }
});
</script>
