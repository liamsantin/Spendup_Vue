import { nextTick, shallowRef, toRef, useId, type Ref } from 'vue';

/**
 * Comportements communs du champ texte et de la zone de texte maison (sortie de Vuetify, phase 4) : reprise des
 * composables `autocomplete` et `autofocus`, et de la saisie de `VTextField` et `VTextarea` de Vuetify 3.12.8
 * (licence MIT).
 */

/** `autocomplete="suppress"` : nom changé à chaque focus, pour que le navigateur ne propose rien. */
export function useAutocomplete(props: { autocomplete?: string; name?: string }) {
    const uniqueId = useId();
    const reloadTrigger = shallowRef(0);
    const isSuppressing = toRef(() => props.autocomplete === 'suppress');
    const fieldName = toRef(() => {
        if (!props.name) return undefined;
        return isSuppressing.value ? `${props.name}-${uniqueId}-${reloadTrigger.value}` : props.name;
    });
    const fieldAutocomplete = toRef(() => (isSuppressing.value ? 'off' : props.autocomplete));
    return {
        isSuppressing,
        fieldAutocomplete,
        fieldName,
        update: () => {
            reloadTrigger.value = new Date().getTime();
        }
    };
}

/** `autofocus` : le focus est donné quand le champ devient visible. */
export function useAutofocus(props: { autofocus?: boolean }) {
    function onIntersect(isIntersecting: boolean, entries: IntersectionObserverEntry[]) {
        if (!props.autofocus || !isIntersecting) return;
        const el = entries[0]!.target;
        const target = el.matches('input,textarea') ? el : el.querySelector('input,textarea');
        (target as HTMLElement | null)?.focus();
    }
    return { onIntersect };
}

/** Saisie : écrit la valeur ; avec `v-model.trim`, garde le curseur en place si des espaces ont été retirés au début. */
export function writeInput(e: Event, model: Ref<unknown>, trims: boolean): void {
    const el = e.target as HTMLInputElement | HTMLTextAreaElement;
    if (!trims) {
        model.value = el.value;
        return;
    }
    const value = el.value;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    model.value = value;
    nextTick(() => {
        let offset = 0;
        if (value.trimStart().length === el.value.length) offset = value.length - el.value.length;
        if (start != null) el.selectionStart = start - offset;
        if (end != null) el.selectionEnd = end - offset;
    });
}

/** Limite affichée par le compteur : `maxlength`, sinon `counter` quand c'est un nombre. */
export function counterMax(attrs: Record<string, unknown>, counter: boolean | number | string | undefined) {
    if (attrs.maxlength) return attrs.maxlength as number | string;
    if (!counter || (typeof counter !== 'number' && typeof counter !== 'string')) return undefined;
    return counter;
}
