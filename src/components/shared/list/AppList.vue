<script lang="ts">
/**
 * Enveloppe de `v-list` (sortie de Vuetify, phase 2) : rend `VList` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VList } from 'vuetify/components/VList';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppList', VList);
</script>
