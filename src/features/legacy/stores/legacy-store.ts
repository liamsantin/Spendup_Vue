import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { withStepUpRetry } from '@/features/auth/step-up';
import { isDemoSession } from '@/features/demo/session';
import { legacyApi } from '@/features/legacy/api';
import { generateDossierKeyBytes, importDossierKey, unwrapDossierKey, wrapDossierKey } from '@/features/legacy/crypto';
import {
    buildLegacyIntro,
    buildLegacyItemPlain,
    LEGACY_ITEMS_MAX,
    LEGACY_PAYLOAD_MESSAGES,
    legacyItemLink,
    legacyItemToFields,
    type LegacyItemFields,
    type LegacyItemPlain,
    type LegacyPayloadErrorCode
} from '@/features/legacy/payload';
import { legacyPlanRequirementFrom, type LegacyPlanRequirement } from '@/features/legacy/plan';
import {
    filledSectionCount,
    itemsOfSection,
    LEGACY_SECTIONS,
    movedOrder,
    sectionCompleteness,
    sortLegacyItems
} from '@/features/legacy/sections';
import { dossierKeyCodec, identityCodec, openDossier, openItem, type LegacyCodec } from '@/features/legacy/stores/internal/legacy-codec';
import { createLegacyPrefill } from '@/features/legacy/stores/internal/legacy-prefill';
import { legacyEntityKey, type LegacyProposal } from '@/features/legacy/prefill/types';
import { parseLegacySnapshot, serializeLegacySnapshot } from '@/features/legacy/snapshot';
import {
    LEGACY_DOSSIER_TABLE,
    LEGACY_INTRO_COLUMN,
    LEGACY_ITEM_TABLE,
    LEGACY_SNAPSHOT_COLUMN,
    type LegacyAccess,
    type LegacyDossier,
    type LegacyDossierEnvelope,
    type LegacyItem,
    type LegacyReviewMonths,
    type LegacyInactivityMonths
} from '@/features/legacy/types';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { withFreshPublicId } from '@/features/vault/public-id';
import { AppError } from '@/utils/errors/app-error';

/** Emballage factice du mode démo (codec identité : aucune clé, aucune donnée chiffrée). */
export const LEGACY_DEMO_DK_WRAPPED = 'demo';
/** Coffre fermé au moment d'emballer la clé du dossier. */
export const LEGACY_VAULT_LOCKED_CODE = 'LEGACY_VAULT_LOCKED';
const STEP_UP_CANCELLED = 'STEP_UP_CANCELLED';

function payloadError(code: LegacyPayloadErrorCode): AppError {
    return new AppError(LEGACY_PAYLOAD_MESSAGES[code], 400, code);
}

/**
 * Dossier pour les proches (phase 1) : un seul dossier par propriétaire, chiffré sur l'appareil par sa propre clé (DK),
 * elle-même emballée par la DEK du Coffre. La DK ne vit qu'en mémoire (clé AES-GCM non extractible), effacée par `reset()`.
 * Rien ne part en clair : chaque texte est chiffré avant l'appel, et une valeur illisible est renvoyée telle quelle.
 * En démo, codec identité (données d'exemple en clair, sans réseau).
 */
export const useLegacyStore = defineStore('legacy', () => {
    const access = ref<LegacyAccess>('unknown');
    const dossier = ref<LegacyDossier | null>(null);
    const loaded = ref(false);
    const loading = ref(false);
    const acting = ref(false);
    const error = ref<string | null>(null);
    /** Dernière action refusée faute d'offre (403 `PLAN_REQUIRED`) : l'écran propose l'offre requise. */
    const planRequired = ref<LegacyPlanRequirement | null>(null);
    /** Le dossier existe mais sa clé ne s'ouvre pas avec la DEK de cet appareil : contenu illisible, écriture impossible. */
    const keyUnreadable = ref(false);

    let dossierKey: CryptoKey | null = null;
    let loadSeq = 0;
    /**
     * Copie telle que le serveur la garde (`enc:d1:`), par élément : renvoyée telle quelle quand la copie n'a pas changé,
     * pour que le serveur ne la date pas à nouveau (il compare les valeurs stockées).
     */
    const storedSnapshots = new Map<string, string>();

    const hasDossier = computed(() => dossier.value != null);
    const items = computed<LegacyItem[]>(() => dossier.value?.items ?? []);
    const completeness = computed(() => sectionCompleteness(items.value));
    const filledCount = computed(() => filledSectionCount(items.value));
    const sectionTotal = LEGACY_SECTIONS.length;
    const canWrite = computed(() => access.value === 'ready' && hasDossier.value && !keyUnreadable.value);
    const prefill = createLegacyPrefill(items);

    function codec(): LegacyCodec {
        return isDemoSession() ? identityCodec : dossierKeyCodec(dossierKey);
    }

    function forgetDossier(): void {
        dossier.value = null;
        dossierKey = null;
        keyUnreadable.value = false;
        storedSnapshots.clear();
    }

    /** Retient la copie chiffrée des éléments renvoyés par le serveur. */
    function rememberStored(raw: readonly LegacyItem[]): void {
        for (const item of raw) {
            if (item.snapshot) storedSnapshots.set(item.publicId, item.snapshot);
            else storedSnapshots.delete(item.publicId);
        }
    }

    function requireDossier(): LegacyDossier {
        if (!dossier.value) throw new AppError('Dossier introuvable.', 404);
        return dossier.value;
    }

    function setItems(next: LegacyItem[]): void {
        const current = requireDossier();
        dossier.value = { ...current, items: sortLegacyItems(next) };
    }

    /** Coffre et clés de l'appareil : démo toujours prête ; sinon Coffre absent, fermé, ou ouvert. */
    async function resolveAccess(): Promise<LegacyAccess> {
        if (isDemoSession()) return 'ready';
        const vault = useVaultStore();
        const status = await vault.bootstrap();
        if (await vault.ensureReady()) return 'ready';
        return status?.exists ? 'locked' : 'noVault';
    }

    async function applyEnvelope(envelope: LegacyDossierEnvelope | null | undefined): Promise<void> {
        const raw = envelope?.exists ? envelope.dossier : null;
        if (!raw) {
            forgetDossier();
            return;
        }
        storedSnapshots.clear();
        rememberStored(raw.items ?? []);
        if (isDemoSession()) {
            dossierKey = null;
            keyUnreadable.value = false;
            dossier.value = await openDossier(identityCodec, raw);
            return;
        }
        const dk = await unwrapDossierKey(raw.dkWrappedOwner, raw.publicId);
        dossierKey = dk;
        keyUnreadable.value = dk == null;
        dossier.value = await openDossier(dossierKeyCodec(dk), raw);
    }

    /** Charge l'accès puis le dossier (déchiffré). L'erreur est exposée dans `error`, jamais relancée. */
    async function load(): Promise<void> {
        const seq = ++loadSeq;
        loading.value = true;
        error.value = null;
        try {
            const next = await resolveAccess();
            if (seq !== loadSeq) return;
            if (next !== 'ready') {
                access.value = next;
                forgetDossier();
                loaded.value = true;
                return;
            }
            const envelope = await legacyApi.getDossier();
            if (seq !== loadSeq) return;
            await applyEnvelope(envelope);
            if (seq !== loadSeq) return;
            access.value = 'ready';
            loaded.value = true;
        } catch (e: unknown) {
            if (seq === loadSeq) error.value = AppError.fromUnknown(e).message;
        } finally {
            if (seq === loadSeq) loading.value = false;
        }
    }

    async function run<T>(action: () => Promise<T>): Promise<T> {
        acting.value = true;
        error.value = null;
        planRequired.value = null;
        try {
            return await action();
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.code !== STEP_UP_CANCELLED) error.value = err.message;
            planRequired.value = legacyPlanRequirementFrom(e);
            throw e;
        } finally {
            acting.value = false;
        }
    }

    function validIntro(text: string | null | undefined): string | null {
        const built = buildLegacyIntro(text);
        if (!built.ok) throw payloadError(built.code);
        return built.value;
    }

    function validItem(fields: LegacyItemFields): LegacyItemPlain {
        const built = buildLegacyItemPlain(fields);
        if (!built.ok) throw payloadError(built.code);
        return built.value;
    }

    /** Copie à envoyer : la valeur stockée si la copie en clair n'a pas changé, sinon la nouvelle (chiffrée ensuite). */
    function snapshotToSend(publicId: string, plain: LegacyItemPlain): string | null {
        const snapshot = plain.link?.snapshot ?? null;
        if (!snapshot) return null;
        const previous = dossier.value?.items.find((entry) => entry.publicId === publicId);
        const stored = storedSnapshots.get(publicId);
        return stored && previous?.snapshot === snapshot ? stored : snapshot;
    }

    async function sealItem(current: LegacyCodec, publicId: string, plain: LegacyItemPlain) {
        const [title, body, location, snapshot] = await Promise.all([
            current.seal(LEGACY_ITEM_TABLE, 'title', publicId, plain.title),
            current.seal(LEGACY_ITEM_TABLE, 'body', publicId, plain.body),
            current.seal(LEGACY_ITEM_TABLE, 'location', publicId, plain.location),
            current.seal(LEGACY_ITEM_TABLE, LEGACY_SNAPSHOT_COLUMN, publicId, snapshotToSend(publicId, plain))
        ]);
        return {
            section: plain.section,
            title: title ?? '',
            body,
            location,
            entityType: plain.link?.entityType ?? null,
            entityPublicId: plain.link?.entityPublicId ?? null,
            snapshot: plain.link ? snapshot : null
        };
    }

    /** Refuse localement un second élément lié à la même entité (le serveur répond 409). */
    function assertLinkFree(plain: LegacyItemPlain, exceptPublicId?: string): void {
        const link = plain.link;
        if (!link) return;
        const key = legacyEntityKey(link.entityType, link.entityPublicId);
        const taken = requireDossier().items.some(
            (entry) =>
                entry.publicId !== exceptPublicId &&
                entry.entityType != null &&
                entry.entityPublicId != null &&
                legacyEntityKey(entry.entityType, entry.entityPublicId) === key
        );
        if (taken) throw new AppError('Cette entité est déjà liée à un autre élément du dossier.', 409, 'CONFLICT');
    }

    /**
     * Crée le dossier : clé tirée sur l'appareil, emballée par la DEK, introduction chiffrée. `publicId` tiré
     * localement (il entre dans l'AAD), nouveau tirage sur 409.
     * @param introText Introduction facultative, en clair.
     */
    function createDossier(introText?: string | null): Promise<LegacyDossier> {
        return run(async () => {
            if (dossier.value) throw new AppError('Un dossier existe déjà.', 409, 'CONFLICT');
            const intro = validIntro(introText);
            if (isDemoSession()) {
                const created = await withFreshPublicId((publicId) =>
                    legacyApi.createDossier({ publicId, dkWrappedOwner: LEGACY_DEMO_DK_WRAPPED, ...(intro ? { intro } : {}) })
                );
                dossier.value = await openDossier(identityCodec, created);
                access.value = 'ready';
                loaded.value = true;
                return dossier.value;
            }
            const bytes = generateDossierKeyBytes();
            try {
                const dk = await importDossierKey(bytes.slice());
                const keyCodec = dossierKeyCodec(dk);
                const created = await withFreshPublicId(async (publicId) => {
                    const dkWrappedOwner = await wrapDossierKey(bytes, publicId);
                    if (!dkWrappedOwner) {
                        access.value = 'locked';
                        throw new AppError('Ouvrez votre Coffre sur cet appareil pour créer le dossier.', 0, LEGACY_VAULT_LOCKED_CODE);
                    }
                    const sealedIntro = await keyCodec.seal(LEGACY_DOSSIER_TABLE, LEGACY_INTRO_COLUMN, publicId, intro);
                    return legacyApi.createDossier({ publicId, dkWrappedOwner, ...(sealedIntro ? { intro: sealedIntro } : {}) });
                });
                dossierKey = dk;
                keyUnreadable.value = false;
                dossier.value = await openDossier(keyCodec, created);
                access.value = 'ready';
                loaded.value = true;
                return dossier.value;
            } finally {
                bytes.fill(0);
            }
        });
    }

    /** Remplace l'introduction (vide : effacée). */
    function updateIntro(text: string | null): Promise<void> {
        return run(async () => {
            const current = requireDossier();
            const intro = validIntro(text);
            const active = codec();
            const sealed = await active.seal(LEGACY_DOSSIER_TABLE, LEGACY_INTRO_COLUMN, current.publicId, intro);
            const updated = await legacyApi.updateDossier({ intro: sealed });
            const opened = await active.open(LEGACY_DOSSIER_TABLE, LEGACY_INTRO_COLUMN, current.publicId, updated.intro ?? null);
            dossier.value = { ...requireDossier(), intro: opened, updatedAt: updated.updatedAt ?? null };
        });
    }

    /** Ajoute un élément à la fin de sa partie. */
    function createItem(fields: LegacyItemFields): Promise<LegacyItem> {
        return run(async () => {
            const current = requireDossier();
            if (current.items.length >= LEGACY_ITEMS_MAX) throw payloadError('itemsLimit');
            const plain = validItem(fields);
            assertLinkFree(plain);
            const active = codec();
            const created = await withFreshPublicId(async (publicId) =>
                legacyApi.createItem({ publicId, ...(await sealItem(active, publicId, plain)) })
            );
            rememberStored([created]);
            const item = await openItem(active, created);
            setItems([...requireDossier().items, item]);
            return item;
        });
    }

    /** Remplace un élément (un changement de partie le place à la fin de la nouvelle). */
    function updateItem(publicId: string, fields: LegacyItemFields): Promise<LegacyItem> {
        return run(async () => {
            requireDossier();
            const plain = validItem(fields);
            assertLinkFree(plain, publicId);
            const active = codec();
            try {
                const updated = await legacyApi.updateItem(publicId, await sealItem(active, publicId, plain));
                rememberStored([updated]);
                const item = await openItem(active, updated);
                setItems(requireDossier().items.map((entry) => (entry.publicId === publicId ? item : entry)));
                return item;
            } catch (e: unknown) {
                if (AppError.fromUnknown(e).status === 404) setItems(requireDossier().items.filter((entry) => entry.publicId !== publicId));
                throw e;
            }
        });
    }

    /** Retire un élément (jamais soumis à l'offre). */
    function deleteItem(publicId: string): Promise<void> {
        return run(async () => {
            requireDossier();
            try {
                await legacyApi.deleteItem(publicId);
            } catch (e: unknown) {
                if (AppError.fromUnknown(e).status !== 404) throw e;
            }
            setItems(requireDossier().items.filter((entry) => entry.publicId !== publicId));
        });
    }

    /**
     * Monte (`-1`) ou descend (`1`) un élément dans sa partie : l'ordre complet de la partie part au serveur.
     * @returns Vrai si l'ordre a changé.
     */
    function moveItem(publicId: string, direction: -1 | 1): Promise<boolean> {
        return run(async () => {
            const current = requireDossier();
            const item = current.items.find((entry) => entry.publicId === publicId);
            if (!item) return false;
            const order = movedOrder(itemsOfSection(current.items, item.section), publicId, direction);
            if (!order) return false;
            const result = await legacyApi.reorderItems({ section: item.section, publicIds: order });
            const sortOrders = new Map((result ?? []).map((entry) => [entry.publicId, entry.sortOrder]));
            setItems(
                requireDossier().items.map((entry) =>
                    sortOrders.has(entry.publicId) ? { ...entry, sortOrder: sortOrders.get(entry.publicId)! } : entry
                )
            );
            return true;
        });
    }

    /**
     * Ajoute un élément depuis une proposition (validée une par une, principe 6) : titre = nom de l'entité, lien et
     * copie chiffrée.
     */
    function addProposal(proposal: LegacyProposal): Promise<LegacyItem> {
        return createItem({
            section: proposal.section,
            title: proposal.title,
            body: '',
            location: '',
            link: {
                entityType: proposal.entityType,
                entityPublicId: proposal.entityPublicId,
                snapshot: serializeLegacySnapshot(proposal.snapshot)
            }
        });
    }

    /**
     * Met à jour la copie d'un élément lié depuis l'entité actuelle ; le titre n'est remplacé que s'il vaut encore le nom
     * de l'ancienne copie (un titre retouché par l'utilisateur reste).
     */
    function refreshItemSnapshot(publicId: string, proposal: LegacyProposal): Promise<LegacyItem> {
        const item = dossier.value?.items.find((entry) => entry.publicId === publicId);
        if (!item) return Promise.reject(new AppError('Élément introuvable.', 404));
        const fields = legacyItemToFields(item);
        const previous = parseLegacySnapshot(item.snapshot);
        const link = legacyItemLink(item);
        return updateItem(publicId, {
            ...fields,
            title: previous && item.title === previous.name ? proposal.title : fields.title,
            link: {
                entityType: link?.entityType ?? proposal.entityType,
                entityPublicId: link?.entityPublicId ?? proposal.entityPublicId,
                snapshot: serializeLegacySnapshot(proposal.snapshot)
            }
        });
    }

    /**
     * Marque le dossier revu maintenant et fixe la période du rappel. Jamais soumis à l'offre.
     * @param reviewMonths 6, 12, 24 ou `null` (pas de rappel).
     */
    function reviewDossier(reviewMonths: LegacyReviewMonths | null): Promise<void> {
        return run(async () => {
            requireDossier();
            const reviewed = await legacyApi.reviewDossier({ reviewMonths });
            dossier.value = {
                ...requireDossier(),
                reviewedAt: reviewed.reviewedAt ?? null,
                reviewMonths: reviewed.reviewMonths ?? null,
                reviewDueAt: reviewed.reviewDueAt ?? null
            };
        });
    }

    /**
     * Active ou coupe l'inactivité (D6). L'activer demande l'offre, la couper jamais.
     * @param months 6, 12 ou `null` (désactivée).
     */
    function setInactivity(months: LegacyInactivityMonths | null): Promise<void> {
        return run(async () => {
            requireDossier();
            const updated = await legacyApi.setInactivity({ months });
            dossier.value = { ...requireDossier(), inactivityMonths: updated.inactivityMonths ?? null };
        });
    }

    /** Supprime le dossier et ses éléments (step-up : le dialogue s'ouvre si l'API l'exige). Jamais soumis à l'offre. */
    function deleteDossier(): Promise<void> {
        return run(async () => {
            await withStepUpRetry((stepUp) => legacyApi.deleteDossier(stepUp));
            forgetDossier();
        });
    }

    /**
     * Clé du dossier pour l'export de compte : celle en mémoire, sinon relue (`GET /api/legacy/dossier`) et déballée.
     * @returns La clé, ou `null` (démo, pas de dossier, Coffre fermé, emballage illisible, erreur réseau).
     */
    async function exportKey(): Promise<CryptoKey | null> {
        if (isDemoSession()) return null;
        if (dossierKey) return dossierKey;
        try {
            const envelope = await legacyApi.getDossier();
            const raw = envelope?.exists ? envelope.dossier : null;
            return raw ? await unwrapDossierKey(raw.dkWrappedOwner, raw.publicId) : null;
        } catch {
            return null;
        }
    }

    function clearError(): void {
        error.value = null;
    }

    /** Déconnexion : oublie le dossier et sa clé. */
    function reset(): void {
        loadSeq += 1;
        forgetDossier();
        access.value = 'unknown';
        loaded.value = false;
        loading.value = false;
        acting.value = false;
        error.value = null;
        planRequired.value = null;
        prefill.resetPrefill();
    }

    return {
        access,
        dossier,
        loaded,
        loading,
        acting,
        error,
        planRequired,
        keyUnreadable,
        hasDossier,
        items,
        completeness,
        filledCount,
        sectionTotal,
        canWrite,
        entitiesLoading: prefill.entitiesLoading,
        gaps: prefill.gaps,
        proposals: prefill.proposals,
        proposalsBySection: prefill.proposalsBySection,
        fileEntities: prefill.fileEntities,
        load,
        loadEntities: prefill.loadEntities,
        dismissProposal: prefill.dismissProposal,
        addProposal,
        refreshItemSnapshot,
        reviewDossier,
        setInactivity,
        createDossier,
        updateIntro,
        createItem,
        updateItem,
        deleteItem,
        moveItem,
        deleteDossier,
        exportKey,
        clearError,
        reset
    };
});
