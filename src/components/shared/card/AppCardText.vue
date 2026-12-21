<script lang="ts">
/**
 * Enveloppe de `v-card-text` (sortie de Vuetify, phase 2) : rend `VCardText` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VCardText } from 'vuetify/components/VCard';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppCardText', VCardText);
</script>
