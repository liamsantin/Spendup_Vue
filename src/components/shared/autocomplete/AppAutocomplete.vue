<script lang="ts">
/**
 * Enveloppe de `v-autocomplete` (sortie de Vuetify, phase 2) : rend `VAutocomplete` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VAutocomplete } from 'vuetify/components/VAutocomplete';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppAutocomplete', VAutocomplete);
</script>
