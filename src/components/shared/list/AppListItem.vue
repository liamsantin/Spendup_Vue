<script lang="ts">
/**
 * Enveloppe de `v-list-item` (sortie de Vuetify, phase 2) : rend `VListItem` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VListItem } from 'vuetify/components/VList';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppListItem', VListItem);
</script>
