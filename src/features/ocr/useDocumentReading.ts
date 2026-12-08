import { ref, shallowRef } from 'vue';

/**
 * État commun d'une lecture de document : en cours, résultat, échec, annulation. Une nouvelle lecture remplace la
 * précédente ; le résultat n'est qu'une proposition, que la personne applique ou non.
 * @param run Lecture : rend le résultat, ou `null` si rien d'utile n'a été trouvé.
 */
export function useDocumentReading<Input, Result>(run: (input: Input, signal: AbortSignal) => Promise<Result | null>) {
    const reading = ref(false);
    const result = shallowRef<Result | null>(null);
    /** Lecture faite sans rien d'utile, ou moteur indisponible. */
    const failed = ref(false);
    let controller: AbortController | null = null;

    async function read(input: Input): Promise<void> {
        controller?.abort();
        const current = (controller = new AbortController());
        reading.value = true;
        result.value = null;
        failed.value = false;
        try {
            const found = await run(input, current.signal);
            if (current.signal.aborted) return;
            if (found === null) failed.value = true;
            else result.value = found;
        } catch {
            if (!current.signal.aborted) failed.value = true;
        } finally {
            if (controller === current) {
                reading.value = false;
                controller = null;
            }
        }
    }

    /** Annule la lecture en cours et efface le résultat. */
    function clear() {
        controller?.abort();
        controller = null;
        reading.value = false;
        result.value = null;
        failed.value = false;
    }

    return { reading, result, failed, read, clear };
}
