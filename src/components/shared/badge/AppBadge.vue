<script lang="ts">
/**
 * Enveloppe de `v-badge` (sortie de Vuetify, phase 2) : rend `VBadge` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VBadge } from 'vuetify/components/VBadge';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppBadge', VBadge);
</script>
