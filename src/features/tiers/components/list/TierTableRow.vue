<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { PencilIcon, TrashIcon } from 'vue-tabler-icons';
import { useFamilyManagement } from '@/features/family/sharing';
import { TIER_NATURE_ICONS, tierNatureTileClass } from '@/features/tiers/natureUi';
import type { Tier } from '@/features/tiers/types';
import { isCipher } from '@/features/vault/crypto';

const props = defineProps<{
    tier: Tier;
    acting?: boolean;
}>();

const emit = defineEmits<{
    open: [tier: Tier];
    edit: [tier: Tier];
    delete: [tier: Tier];
}>();

const { t } = useI18n();
const { canManage } = useFamilyManagement();

const natureIcon = computed(() => TIER_NATURE_ICONS[props.tier.nature]);
const natureLabel = computed(() => t(`tiersPage.natures.${props.tier.nature}`));
const tileClass = computed(() => tierNatureTileClass(props.tier.nature));
const rolesLabel = computed(() => props.tier.roles.map((role) => t(`tiersPage.roles.${role}`)).join(', '));

const detailLine = computed(() => {
    const tier = props.tier;
    if (tier.nature === 'person' && tier.person) {
        const full = [tier.person.firstName, tier.person.lastName].filter(Boolean).join(' ').trim();
        return full && full.toLowerCase() !== tier.name.trim().toLowerCase() ? full : null;
    }
    if (tier.nature === 'company' && tier.company?.legalName) {
        return tier.company.legalName.trim().toLowerCase() !== tier.name.trim().toLowerCase() ? tier.company.legalName : null;
    }
    if (tier.nature === 'organization' && tier.organization) {
        const parts = [tier.organization.officialName, tier.organization.organizationType].filter(Boolean);
        return parts.length ? parts.join(' · ') : null;
    }
    return null;
});

/** Chiffrés que le Coffre n’a pas pu ouvrir : affichés « illisible », sans lien. */
const emailUnreadable = computed(() => isCipher(props.tier.email));
const phoneUnreadable = computed(() => isCipher(props.tier.phone));
const websiteUnreadable = computed(() => isCipher(props.tier.website));

const websiteLabel = computed(() => {
    const raw = props.tier.website;
    if (!raw) return null;
    try {
        return new URL(raw).hostname.replace(/^www\./, '');
    } catch {
        return raw;
    }
});

function onDoubleClick(event: MouseEvent) {
    if (props.acting) return;
    if (event.target instanceof Element && event.target.closest('button, a')) return;
    emit('open', props.tier);
}
</script>

<template>
    <tr class="app-data-table__row tier-table__row" :class="`is-${tier.nature}`" :data-tier-id="tier.publicId" @dblclick="onDoubleClick">
        <td>
            <div class="app-data-table__name">
                <span class="tier-table__tile" :class="tileClass" aria-hidden="true">
                    <component :is="natureIcon" :size="18" stroke-width="1.7" />
                </span>
                <span class="app-data-table__identity">
                    <span class="app-data-table__title">{{ tier.name }}</span>
                    <span v-if="detailLine" class="app-data-table__muted">{{ detailLine }}</span>
                </span>
            </div>
        </td>
        <td>
            <span class="app-data-table__pill" :title="natureLabel">
                <span class="app-data-table__pill-label">{{ natureLabel }}</span>
            </span>
        </td>
        <td>
            <span v-if="rolesLabel">{{ rolesLabel }}</span>
            <span v-else class="app-data-table__muted">{{ t('tiersPage.list.noRoles') }}</span>
        </td>
        <td>
            <span v-if="emailUnreadable" class="app-data-table__muted">{{ t('vault.unreadable') }}</span>
            <a v-else-if="tier.email" :href="`mailto:${tier.email}`" class="tier-table__link" @click.stop>{{ tier.email }}</a>
            <span v-else class="app-data-table__muted">—</span>
        </td>
        <td>
            <span v-if="phoneUnreadable" class="app-data-table__muted">{{ t('vault.unreadable') }}</span>
            <a v-else-if="tier.phone" :href="`tel:${tier.phone.replace(/[^\d+]/g, '')}`" class="tier-table__link" @click.stop>{{
                tier.phone
            }}</a>
            <span v-else class="app-data-table__muted">—</span>
        </td>
        <td>
            <span v-if="websiteUnreadable" class="app-data-table__muted">{{ t('vault.unreadable') }}</span>
            <a
                v-else-if="tier.website && websiteLabel"
                :href="tier.website"
                target="_blank"
                rel="noopener noreferrer"
                class="tier-table__link"
                @click.stop
            >
                {{ websiteLabel }}
            </a>
            <span v-else class="app-data-table__muted">—</span>
        </td>
        <td class="app-data-table__actions-cell" @click.stop>
            <div v-if="canManage(tier)" class="app-data-table__actions">
                <button
                    type="button"
                    class="su-orb"
                    :disabled="acting"
                    :aria-label="t('tiersPage.actions.edit')"
                    @click="emit('edit', tier)"
                >
                    <PencilIcon :size="16" stroke-width="1.6" />
                </button>
                <button
                    type="button"
                    class="su-orb su-orb--danger"
                    :disabled="acting"
                    :aria-label="t('tiersPage.actions.delete')"
                    @click="emit('delete', tier)"
                >
                    <TrashIcon :size="16" stroke-width="1.6" />
                </button>
            </div>
        </td>
    </tr>
</template>

<style scoped>
/* `--tint` colore le petit carré 7 px de la colonne Type ; le carré 36 px porte la teinte du kit (su-tile--…). */
.app-data-table__row.tier-table__row.is-person {
    --tint: var(--t-teal-ink);
}

.app-data-table__row.tier-table__row.is-company {
    --tint: var(--t-blue-ink);
}

.app-data-table__row.tier-table__row.is-organization {
    --tint: var(--t-violet-ink);
}

.app-data-table__row.tier-table__row.is-administration {
    --tint: var(--t-amber-ink);
}

.app-data-table__row.tier-table__row.is-unknown {
    --tint: var(--t-gray-ink);
}

.tier-table__tile {
    flex: none;
}

.tier-table__link {
    padding-block: 4px; /* cible de 24 px de haut, ligne inchangée */
    color: inherit;
    text-decoration: none;
}

.tier-table__link:hover {
    color: var(--blue-ink);
    text-decoration: underline;
}
</style>
