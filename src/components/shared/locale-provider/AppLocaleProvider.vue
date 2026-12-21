<script lang="ts">
/**
 * Enveloppe de `v-locale-provider` (sortie de Vuetify, phase 2) : rend `VLocaleProvider` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VLocaleProvider } from 'vuetify/components/VLocaleProvider';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppLocaleProvider', VLocaleProvider);
</script>
