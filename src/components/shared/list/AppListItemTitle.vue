<script lang="ts">
/**
 * Enveloppe de `v-list-item-title` (sortie de Vuetify, phase 2) : rend `VListItemTitle` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VListItemTitle } from 'vuetify/components/VList';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppListItemTitle', VListItemTitle);
</script>
