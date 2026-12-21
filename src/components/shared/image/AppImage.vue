<script lang="ts">
/**
 * Enveloppe de `v-img` (sortie de Vuetify, phase 2) : rend `VImg` tel quel (voir `wrapVuetify`).
 * Usages relevés : docs/components/catalog.md.
 */
import { VImg } from 'vuetify/components/VImg';
import { wrapVuetify } from '@/components/shared/vuetify-wrapper/wrapVuetify';

export default wrapVuetify('AppImage', VImg);
</script>
