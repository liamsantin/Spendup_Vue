import { computed, onScopeDispose, ref, shallowRef, watch, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { announce } from '@/app/a11y/announcer';
import { formatAccountBalance, withAmountSign } from '@/features/accounts/format';
import type { Currency } from '@/features/accounts/types';
import { friendsApi, getFriendDisplayName, useFriendsStore } from '@/features/friends';
import type { FriendSearchItem } from '@/features/friends';
import { glossaryEntryPath, HELP_PATH } from '@/features/glossary/paths';
import { ONBOARDING_PATH } from '@/features/onboarding/paths';
import { searchApi } from '@/features/search/api';
import { searchItemPath, searchTransactionsPath } from '@/features/search/destinations';
import type { DeviceSearchEntry, DeviceSearchHit } from '@/features/search/device-search';
import { SEARCH_LIMIT, SEARCH_LIMIT_MAX, SEARCH_MIN, SEARCH_TYPES, type SearchItem, type SearchType } from '@/features/search/types';
import { formatOperationDate } from '@/features/transactions/format';
import { getErrorMessage } from '@/utils/errors/app-error';
import { foldSearchText, matchesSearchTokens } from '@/utils/helpers/text-search';
import { SEARCH_ACTIONS } from '../searchActions';
import {
    AccountsNavIcon,
    BudgetsNavIcon,
    CalendarNavIcon,
    CategoriesNavIcon,
    ContractsNavIcon,
    DashboardNavIcon,
    FilesNavIcon,
    GoalsNavIcon,
    NotificationsNavIcon,
    RecurrencesNavIcon,
    TagsNavIcon,
    TiersNavIcon,
    TransactionsNavIcon
} from '../solarNavIcons';
import type { NavIcon } from '../types/navigation';
import { useNavCatalog } from './useShellNav';

const DEBOUNCE_MS = 250;
/** Actions proposées avant toute saisie. */
const DEFAULT_ACTIONS = 5;
/** Pages, actions et termes du glossaire affichés au plus par recherche. */
const LOCAL_MAX = 5;
const PEOPLE_MAX = 5;

const TYPE_ICONS: Record<SearchType, Component> = {
    accounts: AccountsNavIcon,
    transactions: TransactionsNavIcon,
    tiers: TiersNavIcon,
    categories: CategoriesNavIcon,
    tags: TagsNavIcon,
    budgets: BudgetsNavIcon,
    goals: GoalsNavIcon,
    recurring: RecurrencesNavIcon,
    contracts: ContractsNavIcon,
    events: CalendarNavIcon,
    files: FilesNavIcon
};

const TYPE_LABELS: Record<SearchType, string> = {
    accounts: 'nav.items.accounts',
    transactions: 'nav.items.transactions',
    tiers: 'nav.items.tiers',
    categories: 'nav.items.categories',
    tags: 'nav.items.tags',
    budgets: 'nav.items.budgets',
    goals: 'nav.items.goals',
    recurring: 'nav.headers.recurrences',
    contracts: 'nav.items.contracts',
    events: 'header.search.sectionEvents',
    files: 'nav.items.files'
};

const SITE_PAGES = [
    { id: 'home', path: '/' },
    { id: 'features', path: '/fonctionnalites' },
    { id: 'about', path: '/a-propos' }
] as const;

export interface HeaderSearchOption {
    key: string;
    title: string;
    subtitle?: string;
    /** Montant à droite de la ligne. */
    amount?: string;
    icon?: NavIcon;
    photo?: { url: string | null; label: string };
    /** Le panneau reste ouvert (« Afficher plus »). */
    keepOpen?: boolean;
    run: () => void | Promise<void>;
}

export interface HeaderSearchSection {
    id: string;
    title: string;
    options: HeaderSearchOption[];
}

type LoadedGroup = { items: SearchItem[]; hasMore: boolean; page: number };

interface LocalPage {
    key: string;
    title: string;
    section: string;
    icon: NavIcon;
    path: string;
}

/** Contenu de la recherche du header : actions, pages, données (serveur et appareil), personnes et glossaire. */
export function useHeaderSearch() {
    const { t, locale } = useI18n();
    const router = useRouter();
    const friendsStore = useFriendsStore();
    const { defaultPrimaryNav, secondaryNav } = useNavCatalog();

    const query = ref('');
    const trimmed = computed(() => query.value.trim());

    const groups = shallowRef<Partial<Record<SearchType, LoadedGroup>>>({});
    const people = shallowRef<FriendSearchItem[]>([]);
    const deviceHits = shallowRef<DeviceSearchHit[]>([]);
    const terms = shallowRef<{ id: string; name: string; short: string }[]>([]);
    const loading = ref(false);
    const error = ref<string | null>(null);

    let requestId = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** Lu une fois par ouverture : ni gardé, ni envoyé. */
    let deviceEntries: Promise<DeviceSearchEntry[]> | null = null;

    function clearResults() {
        groups.value = {};
        people.value = [];
        deviceHits.value = [];
        terms.value = [];
        error.value = null;
    }

    /** Module chargé à la première recherche : il amène les fichiers, les tiers et le Coffre. */
    async function searchDevice(q: string): Promise<DeviceSearchHit[]> {
        const device = await import('@/features/search/device-search');
        deviceEntries ??= device.loadDeviceEntries();
        return device.searchDeviceEntries(await deviceEntries, q);
    }

    async function searchTerms(q: string) {
        return (await import('@/features/glossary/glossary')).findGlossaryTerms(q, locale.value, LOCAL_MAX);
    }

    /** Chaque source s'affiche dès qu'elle répond ; seule la panne de l'API est montrée. */
    async function run(q: string) {
        const id = ++requestId;
        const show = <T>(source: Promise<T>, apply: (value: T) => void, fail: (e: unknown) => void = () => undefined) =>
            source.then(
                (value) => {
                    if (id === requestId) apply(value);
                },
                (e: unknown) => {
                    if (id === requestId) fail(e);
                }
            );
        await Promise.all([
            show(
                searchApi.search({ q }),
                (found) => {
                    error.value = null;
                    groups.value = Object.fromEntries(found.groups.map(({ type, items, hasMore }) => [type, { items, hasMore, page: 0 }]));
                },
                (e) => {
                    groups.value = {};
                    error.value = getErrorMessage(e);
                }
            ),
            show(friendsApi.search({ q, page: 1, pageSize: PEOPLE_MAX }), (found) => (people.value = found.items)),
            show(searchDevice(q), (hits) => (deviceHits.value = hits)),
            show(searchTerms(q), (found) => (terms.value = found))
        ]);
        if (id !== requestId) return;
        loading.value = false;
        const count = sections.value.reduce((sum, section) => sum + section.options.length, 0);
        announce(error.value ?? (count ? t('header.search.count', { count }, count) : t('header.search.empty')));
    }

    watch(trimmed, (q) => {
        clearTimeout(timer);
        requestId += 1;
        loading.value = q.length >= SEARCH_MIN;
        if (!loading.value) {
            clearResults();
            return;
        }
        timer = setTimeout(() => void run(q), DEBOUNCE_MS);
    });

    /** Page suivante d'un type : la première remplace les quelques lignes déjà affichées. */
    async function showMore(type: SearchType) {
        const group = groups.value[type];
        if (!group || loading.value) return;
        const id = ++requestId;
        loading.value = true;
        try {
            const page = group.page + 1;
            const { groups: found } = await searchApi.search({ q: trimmed.value, type, limit: SEARCH_LIMIT_MAX, page });
            if (id !== requestId) return;
            const next = found.find((item) => item.type === type);
            const items = [...(page === 1 ? [] : group.items), ...(next?.items ?? [])];
            groups.value = { ...groups.value, [type]: { items, hasMore: next?.hasMore ?? false, page } };
        } catch (e: unknown) {
            if (id === requestId) error.value = getErrorMessage(e);
        } finally {
            if (id === requestId) loading.value = false;
        }
    }

    async function openFriend(user: FriendSearchItem) {
        await router.push({ path: '/app/friends', query: { tab: 'Discover' } });
        // en échec, l'erreur est dans le store de la page
        await friendsStore.searchUsers(user.username?.trim() || user.publicId).catch(() => undefined);
    }

    const goTo = (path: string) => async () => {
        await router.push(path);
    };

    const pages = computed<LocalPage[]>(() => [
        ...[...defaultPrimaryNav.value, ...secondaryNav.value].flatMap((item) =>
            (item.children ?? [item]).flatMap((leaf) =>
                typeof leaf.to === 'string' && !leaf.disabled
                    ? [{ key: leaf.id, title: leaf.label, section: item.children ? item.label : '', icon: leaf.icon, path: leaf.to }]
                    : []
            )
        ),
        { key: 'calendar', title: t('nav.items.calendar'), section: '', icon: CalendarNavIcon, path: '/app/calendrier' },
        { key: 'notifications', title: t('nav.items.notifications'), section: '', icon: NotificationsNavIcon, path: '/app/notifications' },
        { key: 'help', title: t('help.title'), section: t('help.subtitle'), icon: 'sparkle', path: HELP_PATH },
        { key: 'welcome', title: t('help.onboarding.title'), section: t('help.title'), icon: 'sparkle', path: ONBOARDING_PATH }
    ]);

    /** Correspondances sur le titre d'abord, puis sur le reste. */
    function ranked<T>(items: readonly T[], title: (item: T) => string, rest: (item: T) => string): T[] {
        const needle = foldSearchText(trimmed.value);
        const found = items.filter((item) => matchesSearchTokens(`${title(item)} ${rest(item)}`, trimmed.value));
        const first = found.filter((item) => foldSearchText(title(item)).startsWith(needle));
        return [...first, ...found.filter((item) => !first.includes(item))].slice(0, LOCAL_MAX);
    }

    const actionOptions = computed<HeaderSearchOption[]>(() => {
        const all = SEARCH_ACTIONS.map((action) => ({
            ...action,
            title: t(`header.search.actions.${action.id}.title`),
            keywords: t(`header.search.actions.${action.id}.keywords`)
        }));
        const shown = trimmed.value
            ? ranked(
                  all,
                  (action) => action.title,
                  (action) => action.keywords
              )
            : all.slice(0, DEFAULT_ACTIONS);
        return shown.map((action) => ({ key: `action-${action.id}`, title: action.title, icon: 'plus' as const, run: goTo(action.path) }));
    });

    const pageOptions = computed<HeaderSearchOption[]>(() => {
        const shown = trimmed.value
            ? ranked(
                  pages.value,
                  (page) => page.title,
                  (page) => page.section
              )
            : pages.value.filter((page) => ['dashboard', 'month', 'transactions', 'calendar', 'help'].includes(page.key));
        return shown.map((page) => ({
            key: `page-${page.key}`,
            title: page.title,
            subtitle: page.section || undefined,
            icon: page.key === 'dashboard' ? DashboardNavIcon : page.icon,
            run: goTo(page.path)
        }));
    });

    function amountOf(type: SearchType, item: SearchItem): string | undefined {
        if (item.amount == null || !item.currency) return undefined;
        const text = formatAccountBalance(item.amount, item.currency as Currency);
        if (type !== 'transactions' && type !== 'recurring') return text;
        if (item.kind === 'depense' || item.kind === 'expense') return withAmountSign('−', text);
        return item.kind === 'transfert' ? text : withAmountSign('+', text);
    }

    function itemOption(type: SearchType, item: SearchItem, inContent = false): HeaderSearchOption {
        const details = [
            item.date ? formatOperationDate(item.date, locale.value) : null,
            item.subtitle,
            inContent ? t('header.search.inContent') : null
        ];
        return {
            key: `${type}-${item.publicId}`,
            title: item.title,
            subtitle: details.filter(Boolean).join(' · ') || undefined,
            amount: amountOf(type, item),
            icon: TYPE_ICONS[type],
            run: goTo(searchItemPath(type, item))
        };
    }

    const dataSections = computed<HeaderSearchSection[]>(() =>
        SEARCH_TYPES.flatMap((type) => {
            const group = groups.value[type];
            const known = new Set(group?.items.map((item) => item.publicId));
            const options = [
                ...(group?.items ?? []).map((item) => itemOption(type, item)),
                ...deviceHits.value
                    .filter((hit) => hit.type === type && !known.has(hit.item.publicId))
                    .slice(0, SEARCH_LIMIT)
                    .map((hit) => itemOption(type, hit.item, hit.inContent))
            ];
            if (group?.hasMore) {
                options.push(
                    type === 'transactions'
                        ? {
                              key: `${type}-more`,
                              title: t('header.search.allTransactions'),
                              icon: 'chevron-right',
                              run: goTo(searchTransactionsPath(trimmed.value))
                          }
                        : {
                              key: `${type}-more-${group.page}`,
                              title: t('header.search.more'),
                              icon: 'dots',
                              keepOpen: true,
                              run: () => showMore(type)
                          }
                );
            }
            return options.length ? [{ id: type, title: t(TYPE_LABELS[type]), options }] : [];
        })
    );

    const peopleOptions = computed<HeaderSearchOption[]>(() =>
        people.value.map((user) => ({
            key: `person-${user.publicId}`,
            title: getFriendDisplayName(user),
            subtitle: [
                user.username ? `@${user.username}` : user.publicId,
                user.friendshipStatus ? t(`friendsPage.status.${user.friendshipStatus}`) : null
            ]
                .filter(Boolean)
                .join(' · '),
            photo: { url: user.profilePicture, label: getFriendDisplayName(user) },
            run: () => openFriend(user)
        }))
    );

    const glossaryOptions = computed<HeaderSearchOption[]>(() =>
        terms.value.map((term) => ({
            key: `term-${term.id}`,
            title: term.name,
            subtitle: term.short,
            icon: 'explore',
            run: goTo(glossaryEntryPath(term.id))
        }))
    );

    const siteOptions = computed<HeaderSearchOption[]>(() => {
        if (!trimmed.value) return [];
        return ranked(
            SITE_PAGES.map((page) => ({
                ...page,
                title: t(`header.search.suggestions.${page.id}.title`),
                subtitle: t(`header.search.suggestions.${page.id}.subtitle`)
            })),
            (page) => page.title,
            (page) => page.subtitle
        ).map((page) => ({
            key: `site-${page.id}`,
            title: page.title,
            subtitle: page.subtitle,
            icon: 'home' as const,
            run: goTo(page.path)
        }));
    });

    const sections = computed<HeaderSearchSection[]>(() =>
        [
            { id: 'actions', title: t('header.search.sectionActions'), options: actionOptions.value },
            { id: 'pages', title: t('header.search.sectionApp'), options: pageOptions.value },
            ...dataSections.value,
            { id: 'people', title: t('header.search.sectionFriends'), options: peopleOptions.value },
            { id: 'glossary', title: t('glossary.title'), options: glossaryOptions.value },
            { id: 'site', title: t('header.search.sectionSite'), options: siteOptions.value }
        ].filter((section) => section.options.length)
    );

    /** À la fermeture : la recherche et ce qui a été lu sur l'appareil sont oubliés. */
    function reset() {
        clearTimeout(timer);
        requestId += 1;
        query.value = '';
        loading.value = false;
        deviceEntries = null;
        clearResults();
    }

    onScopeDispose(reset);

    return { query, trimmed, sections, loading, error, reset };
}
