import { computed, shallowReactive, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { GLOSSARY } from '@/features/glossary/data/catalogue';
import {
    GLOSSARY_TOPICS,
    type GlossaryEntry,
    type GlossaryLanguage,
    type GlossaryTexts,
    type GlossaryTopic
} from '@/features/glossary/types';
import { foldSearchText, matchesSearchTokens } from '@/utils/helpers/text-search';

/** Une langue par fichier, chargée à la première infobulle ou à l'ouverture de l'aide. */
const LOADERS: Record<GlossaryLanguage, () => Promise<{ default: GlossaryTexts }>> = {
    fr: () => import('@/features/glossary/data/fr'),
    en: () => import('@/features/glossary/data/en'),
    de: () => import('@/features/glossary/data/de'),
    it: () => import('@/features/glossary/data/it')
};

const loaded = shallowReactive<Partial<Record<GlossaryLanguage, GlossaryTexts>>>({});
const pending = new Map<GlossaryLanguage, Promise<void>>();

/** Langue des fiches pour une locale de l'interface (`de-CH` → `de`) ; inconnue : le français. */
export function glossaryLanguage(locale: string): GlossaryLanguage {
    const base = locale.toLowerCase().split('-')[0];
    return base in LOADERS ? (base as GlossaryLanguage) : 'fr';
}

export function loadGlossary(language: GlossaryLanguage): Promise<void> {
    if (loaded[language]) return Promise.resolve();
    let request = pending.get(language);
    if (!request) {
        request = LOADERS[language]()
            .then((module) => {
                loaded[language] = module.default;
            })
            .finally(() => pending.delete(language));
        pending.set(language, request);
    }
    return request;
}

export function glossaryEntry(id: string): GlossaryEntry | null {
    return GLOSSARY.find((entry) => entry.id === id) ?? null;
}

/** Page officielle dans la langue demandée, sinon en français. */
export function glossarySourceUrl(entry: GlossaryEntry, language: GlossaryLanguage): { url: string; inFrench: boolean } {
    const own = entry.source.urls[language];
    return { url: own ?? entry.source.urls.fr, inFrench: !own };
}

/** Termes où chaque mot cherché apparaît : d'abord le nom ou le sigle exact, puis ceux qui commencent par la recherche. */
export function searchGlossary(texts: GlossaryTexts, query: string): GlossaryEntry[] {
    const needle = foldSearchText(query.trim());
    if (!needle) return [...GLOSSARY];
    const rank = ({ id }: GlossaryEntry) => {
        const names = [texts[id].name, ...texts[id].aliases].map(foldSearchText);
        if (names.includes(needle)) return 0;
        return names.some((name) => name.startsWith(needle)) ? 1 : 2;
    };
    return GLOSSARY.filter(({ id }) => {
        const text = texts[id];
        return !!text && matchesSearchTokens([text.name, ...text.aliases, text.short, text.long].join(' '), query);
    }).sort((a, b) => rank(a) - rank(b));
}

/** Termes dont le nom ou un sigle correspond : la recherche globale n'ouvre pas le texte des fiches. */
export async function findGlossaryTerms(
    query: string,
    locale: string,
    max: number
): Promise<{ id: string; name: string; short: string }[]> {
    const language = glossaryLanguage(locale);
    await loadGlossary(language);
    const texts = loaded[language];
    if (!texts) return [];
    return searchGlossary(texts, query)
        .filter(({ id }) => matchesSearchTokens([texts[id].name, ...texts[id].aliases].join(' '), query))
        .slice(0, max)
        .map(({ id }) => ({ id, name: texts[id].name, short: texts[id].short }));
}

export function groupGlossary(entries: readonly GlossaryEntry[]): { topic: GlossaryTopic; entries: GlossaryEntry[] }[] {
    return GLOSSARY_TOPICS.map((topic) => ({ topic, entries: entries.filter((entry) => entry.topic === topic) })).filter(
        (group) => group.entries.length
    );
}

/** Textes du glossaire dans la langue de l'interface ; `null` tant qu'ils ne sont pas chargés. */
export function useGlossary() {
    const { locale } = useI18n();
    const language = computed(() => glossaryLanguage(locale.value));
    watch(language, (value) => void loadGlossary(value).catch(() => undefined), { immediate: true });
    const texts = computed(() => loaded[language.value] ?? null);
    return { language, texts };
}
