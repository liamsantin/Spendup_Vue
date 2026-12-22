import { onMounted, readonly, shallowRef, toRef } from 'vue';

/** `useSsrBoot` de Vuetify 3.12.8 (licence MIT) : pas de transition avant la première image affichée. */
export function useSsrBoot() {
    const isBooted = shallowRef(false);
    onMounted(() => {
        window.requestAnimationFrame(() => {
            isBooted.value = true;
        });
    });
    const ssrBootStyles = toRef(() => (isBooted.value ? undefined : { transition: 'none !important' }));
    return { ssrBootStyles, isBooted: readonly(isBooted) };
}
