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
    isLegacyItemDirty,
    legacyItemToFields
} from '@/features/legacy/payload';
export type { LegacyItemFields, LegacyItemPlain, LegacyPayloadErrorCode } from '@/features/legacy/payload';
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
export type {
    CreateLegacyDossierPayload,
    CreateLegacyItemPayload,
    LegacyAccess,
    LegacyDossier,
    LegacyDossierEnvelope,
    LegacyItem,
    LegacySection,
    ReorderLegacyItemsPayload,
    UpdateLegacyDossierPayload,
    UpdateLegacyItemPayload
} from '@/features/legacy/types';
export { default as LegacyDisclaimer } from '@/features/legacy/components/LegacyDisclaimer.vue';
export { default as LegacyDossierView } from '@/features/legacy/components/LegacyDossierView.vue';
export { default as LegacyVaultRequired } from '@/features/legacy/components/LegacyVaultRequired.vue';
export { default as LegacySectionCard } from '@/features/legacy/components/LegacySectionCard.vue';
export { default as LegacyItemEditorModal } from '@/features/legacy/components/modals/LegacyItemEditorModal.vue';
