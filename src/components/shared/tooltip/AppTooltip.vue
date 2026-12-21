<script lang="ts">
/**
 * Enveloppe de `v-tooltip` (sortie de Vuetify, phase 2) : rend `VTooltip` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VTooltip } from 'vuetify/components/VTooltip';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppTooltip', VTooltip);
</script>
