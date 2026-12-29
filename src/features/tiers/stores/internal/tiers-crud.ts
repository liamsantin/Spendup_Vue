import { AppError } from '@/utils/errors/app-error';
import { nextPageFromLoaded } from '@/utils/helpers/paging';
import { tiersApi } from '@/features/tiers/api';
import { buildCreateTierPayload, buildUpdateTierPayload, type TierFormFields } from '@/features/tiers/payload';
import { matchesTierSearch } from '@/features/tiers/format';
import { TIER_PAGE_SIZE_DEFAULT, TIER_PAGE_SIZE_MAX, type ListTiersQuery, type Tier } from '@/features/tiers/types';
import {
    TIERS_PICKER_MAX_AGE_MS,
    listCacheKey,
    normalizeListQuery,
    parseListCacheKey,
    type TiersState
} from '@/features/tiers/stores/internal/tiers-state';
import { decryptTierFields, encryptTierPayload, needsTierVaultWrite } from '@/features/tiers/vault-fields';
import { withFreshPublicId } from '@/features/vault/public-id';
import { undoable } from '@/features/undo/undo';

export const TIER_NOT_FOUND_CODE = 'tier_not_found';
export const TIER_NOT_FOUND_MESSAGE = 'Ce tiers n’est plus disponible.';

function payloadErrorMessage(code: string): string {
    switch (code) {
        case 'nameRequired':
            return 'Le nom du tiers est obligatoire.';
        case 'nameTooLong':
            return 'Le nom du tiers dépasse 200 caractères.';
        case 'nameDuplicate':
            return 'Un tiers porte déjà ce nom.';
        case 'natureInvalid':
            return 'Nature de tiers invalide.';
        case 'emailInvalid':
            return 'L’adresse e-mail est invalide.';
        case 'emailTooLong':
            return 'L’adresse e-mail dépasse 180 caractères.';
        case 'phoneInvalid':
            return 'Le numéro de téléphone est invalide.';
        case 'phoneTooLong':
            return 'Le numéro de téléphone dépasse 50 caractères.';
        case 'websiteInvalid':
            return 'Le site web doit être une URL http(s) valide.';
        case 'ibanInvalid':
            return 'L’IBAN est invalide (clé de contrôle fausse).';
        case 'notesTooLong':
            return 'Les notes dépassent 4000 caractères.';
        case 'rolesInvalid':
            return 'Un rôle est inconnu.';
        case 'rolesDuplicate':
            return 'Un rôle est présent en double.';
        case 'personFirstNameTooLong':
        case 'personLastNameTooLong':
            return 'Le prénom et le nom dépassent 100 caractères.';
        case 'personBirthDateInvalid':
            return 'La date de naissance est invalide.';
        case 'personBirthDateFuture':
            return 'La date de naissance ne peut pas être dans le futur.';
        case 'companyLegalNameTooLong':
            return 'La raison sociale dépasse 200 caractères.';
        case 'companyVatNumberTooLong':
        case 'companyRegistrationNumberTooLong':
            return 'Les identifiants d’entreprise dépassent 100 caractères.';
        case 'organizationOfficialNameTooLong':
            return 'Le nom officiel dépasse 200 caractères.';
        case 'organizationTypeTooLong':
            return 'Le type d’organisation dépasse 100 caractères.';
        case 'bankRequired':
            return 'Choisissez une banque du référentiel, ou saisissez son BIC ou son IID.';
        case 'bankBicInvalid':
            return 'BIC invalide (8 ou 11 caractères, ex. UBSWCHZH80A).';
        case 'bankIidInvalid':
            return 'IID invalide (1 à 5 chiffres).';
        default:
            return 'Données invalides.';
    }
}

/** Déchiffre les champs du périmètre étendu (Coffre ouvert) d’une liste de tiers. */
function prepareTiers(tiers: Tier[]): Promise<Tier[]> {
    return Promise.all(tiers.map(decryptTierFields));
}

/**
 * CRUD listes paginées + mutations.
 */
export function createTiersCrud(state: TiersState) {
    const {
        items,
        itemsByListKey,
        activeListKey,
        pageSize,
        totalCount,
        loading,
        loadingMore,
        error,
        cache,
        initialized,
        clearError,
        beginActing,
        endActing,
        setList,
        activateList,
        upsertItem,
        removeItemLocal,
        invalidateAllLists,
        rememberLocalMutation,
        notifyDeleted
    } = state;

    let listRequestSeq = 0;

    function rememberNotFound() {
        error.value = TIER_NOT_FOUND_MESSAGE;
    }

    function touchHydratedListCaches() {
        for (const key of itemsByListKey.keys()) {
            cache.touch(key);
        }
    }

    async function loadList(query: ListTiersQuery & { force?: boolean } = {}) {
        const normalized = normalizeListQuery(query);
        const key = listCacheKey(normalized);
        const requestId = ++listRequestSeq;
        const force = !!query.force;
        activateList(key);
        // Le compteur est partagé avec `loadMore` : un `loadMore` en vol est désormais obsolète
        // et son `finally` ne remettra jamais `loadingMore` à false.
        loadingMore.value = false;
        loading.value = true;
        clearError();

        async function fetchPage(ensureForce: boolean): Promise<boolean> {
            let applied = false;
            await cache.ensure(
                key,
                async () => {
                    try {
                        const result = await tiersApi.list({
                            nature: normalized.nature ?? undefined,
                            role: normalized.role ?? undefined,
                            isBank: normalized.isBank ?? undefined,
                            search: normalized.search ?? undefined,
                            page: 1,
                            pageSize: query.pageSize ?? TIER_PAGE_SIZE_DEFAULT
                        });
                        if (requestId !== listRequestSeq) return;
                        const nextItems = await prepareTiers(Array.isArray(result?.items) ? result.items : []);
                        if (requestId !== listRequestSeq) return;
                        setList(key, nextItems, {
                            page: result?.page ?? 1,
                            pageSize: result?.pageSize ?? TIER_PAGE_SIZE_DEFAULT,
                            totalCount: result?.totalCount ?? nextItems.length
                        });
                        applied = true;
                    } catch (e: unknown) {
                        if (requestId === listRequestSeq) {
                            error.value = AppError.fromUnknown(e).message;
                        }
                        throw e;
                    }
                },
                { force: ensureForce }
            );
            return applied;
        }

        try {
            const applied = await fetchPage(force);
            if (requestId === listRequestSeq && (force || !cache.isFresh(key)) && !applied) {
                await fetchPage(true);
            }
        } finally {
            if (requestId === listRequestSeq) {
                loading.value = false;
                initialized.value = true;
            }
        }
        if (requestId !== listRequestSeq) {
            cache.invalidate(key);
            return;
        }
        activateList(key);
    }

    function cancelPendingLoads() {
        listRequestSeq += 1;
        loading.value = false;
        loadingMore.value = false;
    }

    async function loadMore() {
        if (loading.value || loadingMore.value) return;
        if (items.value.length >= totalCount.value) return;
        const key = activeListKey.value;
        const query = parseListCacheKey(key);
        const requestId = ++listRequestSeq;
        loadingMore.value = true;
        clearError();
        try {
            const size = pageSize.value || TIER_PAGE_SIZE_DEFAULT;
            // Page déduite du nombre de tiers chargés : après une suppression locale, `page + 1` en sauterait un.
            const loaded = itemsByListKey.get(key)?.items.length ?? items.value.length;
            const nextPage = nextPageFromLoaded(loaded, size, TIER_PAGE_SIZE_DEFAULT);
            const result = await tiersApi.list({
                nature: query.nature ?? undefined,
                role: query.role ?? undefined,
                isBank: query.isBank ?? undefined,
                search: query.search ?? undefined,
                page: nextPage,
                pageSize: size
            });
            if (requestId !== listRequestSeq) return;
            const incoming = await prepareTiers(Array.isArray(result?.items) ? result.items : []);
            if (requestId !== listRequestSeq) return;
            const prev = itemsByListKey.get(key)?.items ?? [];
            const byId = new Map<string, Tier>();
            for (const item of prev) byId.set(item.publicId, item);
            for (const item of incoming) byId.set(item.publicId, item);
            const merged = [...byId.values()];
            setList(key, merged, {
                page: result?.page ?? nextPage,
                pageSize: result?.pageSize ?? size,
                // Page vide : plus rien côté serveur, on arrête hasMore.
                totalCount: incoming.length ? (result?.totalCount ?? totalCount.value) : merged.length
            });
            cache.touch(key);
        } catch (e: unknown) {
            if (requestId === listRequestSeq) {
                error.value = AppError.fromUnknown(e).message;
            }
            throw e;
        } finally {
            if (requestId === listRequestSeq) {
                loadingMore.value = false;
            }
        }
    }

    function fetchPickerTiers(term: string, options: { role?: ListTiersQuery['role']; isBank?: boolean }): Promise<Tier[]> {
        const key = `${options.role ?? ''}|${options.isBank ?? ''}|${term.toLowerCase()}`;
        const now = Date.now();
        const hit = state.pickerCache.get(key);
        if (hit && now - hit.at < TIERS_PICKER_MAX_AGE_MS) return hit.promise;

        // Filtre côté serveur : sans `search`, les tiers au-delà des 200 premiers restent introuvables.
        const promise = tiersApi
            .list({ role: options.role, isBank: options.isBank, search: term || undefined, page: 1, pageSize: TIER_PAGE_SIZE_MAX })
            .then((result) => prepareTiers(Array.isArray(result?.items) ? result.items : []));
        const entry = { at: now, promise };
        state.pickerCache.set(key, entry);
        promise.catch(() => {
            if (state.pickerCache.get(key) === entry) state.pickerCache.delete(key);
        });
        return promise;
    }

    /**
     * Recherche pour un sélecteur (pas d’impact sur la liste active) : `pageSize` max, résultats mémorisés dans l’index.
     * Réponse serveur mise en cache (`TIERS_PICKER_MAX_AGE_MS`), vidée à chaque mutation de tier ou `tierChanged` :
     * rouvrir un sélecteur ne refait pas d’appel.
     */
    async function searchForPicker(search: string, options: { role?: ListTiersQuery['role']; isBank?: boolean } = {}): Promise<Tier[]> {
        const term = search.trim();
        const found = await fetchPickerTiers(term, options);
        for (const tier of found) state.knownById.set(tier.publicId, tier);
        if (!term) return found;
        // Résultats serveur conservés tels quels (déjà filtrés), complétés par les tiers connus localement.
        const byId = new Map<string, Tier>();
        for (const tier of found) byId.set(tier.publicId, tier);
        for (const tier of state.allKnownItems()) {
            if (byId.has(tier.publicId)) continue;
            if (options.role && !tier.roles.includes(options.role)) continue;
            if (options.isBank != null && !!tier.bank !== options.isBank) continue;
            if (matchesTierSearch(tier, term)) byId.set(tier.publicId, tier);
        }
        return [...byId.values()];
    }

    /** Charge un tier (détail) et l’indexe ; `null` si 404. */
    async function fetchTier(publicId: string): Promise<Tier | null> {
        try {
            const tier = await decryptTierFields(await tiersApi.get(publicId));
            upsertItem(tier);
            return tier;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404) {
                removeItemLocal(publicId);
                return null;
            }
            throw err;
        }
    }

    /**
     * Coffre ouvert et champ du périmètre étendu saisi : le client choisit le `publicId`, chiffre avec cet
     * AAD et envoie tout en un seul `POST` (409 `CONFLICT` sur l’identifiant → nouvel identifiant). Un tiers du foyer part en
     * clair : les autres membres n’ont pas la clé.
     */
    async function createTierWithVault(payload: Parameters<typeof tiersApi.create>[0]): Promise<Tier> {
        if (payload.family || !(await needsTierVaultWrite(payload))) {
            return decryptTierFields(await tiersApi.create(payload));
        }
        const created = await withFreshPublicId(async (publicId) =>
            tiersApi.create(await encryptTierPayload(publicId, { ...payload, publicId }))
        );
        return decryptTierFields(created);
    }

    async function createTier(fields: TierFormFields) {
        beginActing();
        clearError();
        try {
            const built = buildCreateTierPayload(fields, { knownTiers: state.allKnownItems() });
            if (!built.ok) {
                throw new AppError(payloadErrorMessage(built.code), 400, built.code);
            }
            const created = await createTierWithVault(built.payload);
            upsertItem(created);
            touchHydratedListCaches();
            rememberLocalMutation(created.publicId);
            return created;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            error.value = err.message;
            throw err;
        } finally {
            endActing();
        }
    }

    async function updateTier(publicId: string, fields: TierFormFields) {
        beginActing();
        clearError();
        try {
            const built = buildUpdateTierPayload(fields, { knownTiers: state.allKnownItems(), excludePublicId: publicId });
            if (!built.ok) {
                throw new AppError(payloadErrorMessage(built.code), 400, built.code);
            }
            const shared = state.findByPublicId(publicId)?.isFamily === true;
            const body = shared ? built.payload : await encryptTierPayload(publicId, built.payload);
            const updated = await decryptTierFields(await tiersApi.update(publicId, body));
            upsertItem(updated);
            touchHydratedListCaches();
            rememberLocalMutation(updated.publicId);
            return updated;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404) {
                rememberNotFound();
                removeItemLocal(publicId);
                invalidateAllLists();
            } else {
                error.value = err.message;
            }
            throw err;
        } finally {
            endActing();
        }
    }

    /**
     * Soft-delete. Un `400` (transactions vivantes liées) remonte avec le message serveur à afficher tel quel.
     */
    async function deleteTier(publicId: string) {
        beginActing();
        clearError();
        try {
            await undoable(
                'tierDeleted',
                (undoId) => tiersApi.remove(publicId, undoId),
                () => refetchActive()
            );
            removeItemLocal(publicId);
            touchHydratedListCaches();
            rememberLocalMutation(publicId);
            notifyDeleted(publicId);
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404) {
                rememberNotFound();
                removeItemLocal(publicId);
                invalidateAllLists();
                notifyDeleted(publicId);
            } else {
                error.value = err.message;
            }
            throw err;
        } finally {
            endActing();
        }
    }

    async function refetchActive(force = true) {
        const current = parseListCacheKey(activeListKey.value);
        await loadList({
            nature: current.nature ?? undefined,
            role: current.role ?? undefined,
            isBank: current.isBank ?? undefined,
            search: current.search ?? undefined,
            force
        }).catch(() => undefined);
    }

    return {
        loadList,
        loadMore,
        cancelPendingLoads,
        searchForPicker,
        fetchTier,
        createTier,
        updateTier,
        deleteTier,
        refetchActive
    };
}

export type TiersCrud = ReturnType<typeof createTiersCrud>;
