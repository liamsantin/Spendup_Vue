export { legacyApi } from '@/features/legacy/api';
export { useLegacyStore, LEGACY_DEMO_DK_WRAPPED, LEGACY_VAULT_LOCKED_CODE } from '@/features/legacy/stores/legacy-store';
export {
    LEGACY_DK_BYTES,
    LEGACY_PREFIX,
    dossierKeyAad,
    generateDossierKeyBytes,
    importDossierKey,
    isLegacyCipher,
    legacyAad,
    openField,
    sealField,
    unwrapDossierKey,
    wrapDossierKey
} from '@/features/legacy/crypto';
export { looksLikeSecret, secretHintsOf } from '@/features/legacy/secret-check';
export type { SecretHint } from '@/features/legacy/secret-check';
export {
    LEGACY_BODY_MAX,
    LEGACY_INTRO_MAX,
    LEGACY_ITEMS_MAX,
    LEGACY_LOCATION_MAX,
    LEGACY_TITLE_MAX,
    buildLegacyIntro,
    buildLegacyItemPlain,
    emptyLegacyItemFields,
    isLegacyEntityType,
    isLegacyItemDirty,
    legacyItemLink,
    legacyItemToFields
} from '@/features/legacy/payload';
export type { LegacyItemFields, LegacyItemLink, LegacyItemPlain, LegacyPayloadErrorCode } from '@/features/legacy/payload';
export { LEGACY_SNAPSHOT_MAX, buildLegacySnapshot, parseLegacySnapshot, serializeLegacySnapshot } from '@/features/legacy/snapshot';
export type { LegacySnapshot, LegacySnapshotInput } from '@/features/legacy/snapshot';
export { computeLegacyGaps } from '@/features/legacy/prefill/gaps';
export type { LegacyGapKind, LegacyGaps, LegacyItemGap } from '@/features/legacy/prefill/gaps';
export { loadLegacyEntities } from '@/features/legacy/prefill/loader';
export { legacyEntityKey } from '@/features/legacy/prefill/types';
export type { LegacyEntityCatalog, LegacyPrefillLabels, LegacyProposal } from '@/features/legacy/prefill/types';
export { formatLegacyAmount, formatLegacyDate, isLegacyDue } from '@/features/legacy/format';
export { LEGACY_PLAN_CODE, LEGACY_PREPARE_FEATURE, legacyPlanRequirementFrom } from '@/features/legacy/plan';
export type { LegacyPlanRequirement } from '@/features/legacy/plan';
export {
    LEGACY_SECTIONS,
    LEGACY_SECTION_ICONS,
    filledSectionCount,
    isLegacySection,
    itemsOfSection,
    movedOrder,
    sectionCompleteness,
    sortLegacyItems
} from '@/features/legacy/sections';
export { LEGACY_BASE, LEGACY_PATHS, isLegacyPath } from '@/features/legacy/paths';
export { LEGACY_ENTITY_TYPES, LEGACY_REVIEW_MONTHS } from '@/features/legacy/types';
export type {
    CreateLegacyDossierPayload,
    CreateLegacyItemPayload,
    LegacyAccess,
    LegacyDossier,
    LegacyDossierEnvelope,
    LegacyEntityType,
    LegacyItem,
    LegacyItemLinkPayload,
    LegacyReviewMonths,
    LegacySection,
    ReorderLegacyItemsPayload,
    ReviewLegacyDossierPayload,
    UpdateLegacyDossierPayload,
    UpdateLegacyItemPayload
} from '@/features/legacy/types';
export { default as LegacyDisclaimer } from '@/features/legacy/components/LegacyDisclaimer.vue';
export { default as LegacyDossierView } from '@/features/legacy/components/LegacyDossierView.vue';
export { default as LegacyVaultRequired } from '@/features/legacy/components/LegacyVaultRequired.vue';
export { default as LegacySectionCard } from '@/features/legacy/components/LegacySectionCard.vue';
export { default as LegacyItemEditorModal } from '@/features/legacy/components/modals/LegacyItemEditorModal.vue';
export { default as LegacyReviewCard } from '@/features/legacy/components/LegacyReviewCard.vue';
export { default as LegacyContactsCard } from '@/features/legacy/components/LegacyContactsCard.vue';
export { default as LegacyEntrustedCard } from '@/features/legacy/components/LegacyEntrustedCard.vue';
export { default as LegacyContactEditorModal } from '@/features/legacy/components/modals/LegacyContactEditorModal.vue';
export { useLegacyContactsStore, LEGACY_DEMO_ENVELOPE, LEGACY_KEY_MISSING_CODE } from '@/features/legacy/stores/legacy-contacts-store';
export {
    LEGACY_CONTACTS_MAX,
    LEGACY_DEFAULT_WAIT_DAYS,
    LEGACY_RELATIONS,
    LEGACY_WAIT_DAYS,
    contactEnvelopeAad,
    defaultLegacyContactSettings,
    isValidLegacyContactSettings
} from '@/features/legacy/contacts';
export type {
    InviteLegacyContactPayload,
    LegacyContact,
    LegacyContactSettings,
    LegacyContactStatus,
    LegacyEntrusted,
    LegacyRelation,
    LegacyWaitDays,
    SealLegacyContactPayload,
    UpdateLegacyContactPayload
} from '@/features/legacy/contacts';
export { default as LegacyGapsBanner } from '@/features/legacy/components/LegacyGapsBanner.vue';
