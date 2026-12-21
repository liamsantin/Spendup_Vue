<script lang="ts">
/**
 * Enveloppe de `v-bottom-sheet` (sortie de Vuetify, phase 2) : rend `VBottomSheet` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VBottomSheet } from 'vuetify/components/VBottomSheet';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppBottomSheet', VBottomSheet);
</script>
