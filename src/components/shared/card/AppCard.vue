<script lang="ts">
/**
 * Enveloppe de `v-card` (sortie de Vuetify, phase 2) : rend `VCard` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VCard } from 'vuetify/components/VCard';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppCard', VCard);
</script>
