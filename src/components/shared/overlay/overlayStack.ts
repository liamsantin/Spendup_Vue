import {
    getCurrentInstance,
    inject,
    onScopeDispose,
    provide,
    reactive,
    readonly,
    shallowRef,
    toRaw,
    toRef,
    toValue,
    watchEffect,
    type MaybeRefOrGetter,
    type Ref
} from 'vue';
import { useToggleScope } from '@/components/shared/kit/observers';

/**
 * Pile des surcouches ouvertes (sortie de Vuetify, phase 5) : reprise de `composables/stack` de Vuetify 3.12.8 (licence
 * MIT). Chaque surcouche passe 10 au-dessus de la dernière ouverte ; seule celle du haut répond à Échap et au retour
 * arrière.
 */
const STACK_KEY = Symbol.for('vuetify:stack');

interface StackProvide {
    activeChildren: Set<number>;
}

const globalStack = reactive<[uid: number, zIndex: number][]>([]);

export function useStack(isActive: Readonly<Ref<boolean>>, zIndex: MaybeRefOrGetter<string | number>, disableGlobalStack: boolean) {
    const vm = getCurrentInstance();
    if (!vm) throw new Error('[App] useStack hors d’un setup');
    const createStackEntry = !disableGlobalStack;
    const parent = inject<StackProvide | undefined>(STACK_KEY, undefined);
    const stack: StackProvide = reactive({ activeChildren: new Set<number>() });
    provide(STACK_KEY, stack);

    const currentZIndex = shallowRef(Number(toValue(zIndex)));
    useToggleScope(isActive, () => {
        const lastZIndex = globalStack[globalStack.length - 1]?.[1];
        currentZIndex.value = lastZIndex ? lastZIndex + 10 : Number(toValue(zIndex));
        if (createStackEntry) globalStack.push([vm.uid, currentZIndex.value]);
        parent?.activeChildren.add(vm.uid);
        onScopeDispose(() => {
            if (createStackEntry) {
                const idx = toRaw(globalStack).findIndex((entry) => entry[0] === vm.uid);
                globalStack.splice(idx, 1);
            }
            parent?.activeChildren.delete(vm.uid);
        });
    });

    const globalTop = shallowRef(true);
    if (createStackEntry) {
        watchEffect(() => {
            const isTop = globalStack[globalStack.length - 1]?.[0] === vm.uid;
            setTimeout(() => (globalTop.value = isTop));
        });
    }
    const localTop = toRef(() => !stack.activeChildren.size);

    return { globalTop: readonly(globalTop), localTop, stackStyles: toRef(() => ({ zIndex: currentZIndex.value })) };
}
