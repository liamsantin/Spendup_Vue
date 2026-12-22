import { h, mergeProps, type FunctionalComponent } from 'vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { callEvent } from '@/components/shared/kit/inputHelpers';
import { useLocale } from '@/components/shared/kit/theme';

type IconName = 'prepend' | 'prependInner' | 'append' | 'appendInner' | 'clear';

const LOCALE_KEYS: Record<IconName, string> = {
    prepend: 'prependAction',
    prependInner: 'prependAction',
    append: 'appendAction',
    appendInner: 'appendAction',
    clear: 'clear'
};

/**
 * Icônes d'un champ (avant, après, effacer) : reprise de `useInputIcon` de Vuetify 3.12.8 (licence MIT). Une icône qui a
 * un écouteur (`onClick:<nom>`) devient un bouton nommé, utilisable au clavier.
 */
export function useInputIcon(props: Record<string, unknown>) {
    const { t } = useLocale();
    const InputIcon: FunctionalComponent<{ name: IconName; color?: string; [key: string]: unknown }> = ({ name, color, ...attrs }) => {
        const listener = props[`onClick:${name}`];
        function onKeydown(e: KeyboardEvent) {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            e.stopPropagation();
            callEvent(listener, new PointerEvent('click', e as unknown as PointerEventInit));
        }
        const label = listener ? t(`$vuetify.input.${LOCALE_KEYS[name]}`, props.label ?? '') : undefined;
        return h(
            AppIcon,
            mergeProps(
                { icon: props[`${name}Icon`], 'aria-label': label, onClick: listener, onKeydown, color } as Record<string, unknown>,
                attrs
            )
        );
    };
    return { InputIcon };
}
