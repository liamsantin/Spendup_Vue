<script lang="ts">
/**
 * Texte de carte (`v-card-text`), maison (sortie de Vuetify, phase 3) : reprise de `VCardText` de Vuetify 3.12.8
 * (licence MIT). Pas de styles propres : ceux de la carte (`VCard.css`, chargé par `AppCard`), comme Vuetify.
 * Usages : docs/components/vuetify-wrappers.md.
 */
import { defineCardText } from './cardParts';

export default defineCardText('AppCardText');
</script>
