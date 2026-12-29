/**
 * Garde-fous des pages légales (roadmap Conformité, phase 4) : l'éditeur est identifié partout, les destinataires
 * annoncés correspondent à `sous-traitants.md`, la date de mise à jour vient d'une seule constante.
 */
import { describe, expect, it } from 'vitest';
import dataProtection from '@/views/front-pages/DataProtectionPage.vue?raw';
import terms from '@/views/front-pages/TermsOfUsePage.vue?raw';
import legalNotice from '@/views/front-pages/LegalNoticePage.vue?raw';
import footer from '@/components/frontpages/layout/Footer.vue?raw';
import routes from '@/router/FrontPagesRoutes.ts?raw';
import { LEGAL_OPERATOR } from '@/components/frontpages/legal/legal-operator';

/** Le formatage replie les phrases sur plusieurs lignes : on compare le texte, espaces normalisés. */
const flat = (source: string) => source.replace(/\s+/g, ' ');
const pages = { dataProtection: flat(dataProtection), terms: flat(terms), legalNotice: flat(legalNotice) };

describe('pages légales', () => {
    it('identifie l’éditeur avec un nom, un pays et une adresse de contact, sans adresse postale (décision du 2026-12-24)', () => {
        expect(LEGAL_OPERATOR.name).not.toBe('');
        expect(LEGAL_OPERATOR.email).toBe('contact@spendup.ch');
        expect(Object.keys(LEGAL_OPERATOR)).toEqual(['name', 'country', 'email']);
        for (const source of Object.values(pages)) expect(source).not.toMatch(/operator\.(street|postalCode|city)/);
    });

    it.each(Object.entries(pages))('%s reprend l’éditeur et la date commune', (_, source) => {
        expect(source).toContain('LEGAL_OPERATOR');
        expect(source).toContain('LEGAL_LAST_UPDATE');
        expect(source).not.toMatch(/Dernière mise à jour : [a-zé]+ \d{4}/);
    });

    it('rend les mentions légales accessibles depuis le pied de page, derrière VITE_LEGAL_NOTICE_PAGE', () => {
        expect(routes).toContain("path: 'mentions-legales'");
        expect(routes).toContain('isLegalNoticePageEnabled() ? [legalNoticeRoute]');
        expect(footer).toContain("to: '/mentions-legales'");
        expect(footer).toContain('isLegalNoticePageEnabled()');
    });

    it('annonce les échanges : copie remise, rien sans accord, effacement à 30 jours (roadmap Échanges, phase 6)', () => {
        const text = pages.dataProtection.replace(/\s+/g, ' ');
        expect(text).toContain('Rien n’entre chez lui sans son accord');
        expect(text).toContain('elle reste chez lui si vous supprimez l’original ou votre compte');
        expect(text).toContain('Échanges avec un ami ou un membre de votre foyer : 30 jours après l’envoi');
        expect(text).toContain('ne contient ni la note ni le nom du fichier');
    });

    it('annonce les photos de justificatifs, réduites et lues sur l’appareil', () => {
        const text = pages.dataProtection.replace(/\s+/g, ' ');
        expect(text).toContain('photos de justificatifs');
        expect(text).toContain('position GPS comprise');
        expect(text).toContain('Ni la photo ni le document ne sont envoyés à personne pour cela');
    });

    it('annonce chaque type de document lu sur l’appareil, et le relevé PDF jamais envoyé (lot 4)', () => {
        for (const kind of [
            'facture',
            'police d’assurance',
            'certificat de salaire',
            'relevé de compte',
            'contrat de prêt',
            'avis d’exécution',
            'bail'
        ])
            expect(pages.dataProtection).toContain(kind);
        expect(pages.dataProtection).toContain('le PDF lui-même ne l’est pas');
    });

    it('annonce le texte gardé sur l’appareil pour la recherche, et quand il est effacé (lot 4, phase 7)', () => {
        const text = pages.dataProtection.replace(/\s+/g, ' ');
        expect(text).toContain('son texte est lu et gardé sur votre appareil seulement');
        expect(text).toContain('chiffré s’il vient de votre Coffre, effacé avec le document et à la déconnexion');
        expect(text).toContain('Le texte de vos documents lu pour la recherche, effacé à la déconnexion');
    });

    it('annonce la prise de vue sur l’appareil et le moteur du système dans l’app de bureau (lot 4, phase 8)', () => {
        expect(pages.dataProtection).toContain('Une page photographiée avec la caméra pour être lue est redressée sur votre appareil');
        expect(pages.dataProtection).toContain(
            'la reconnaissance de texte du système d’exploitation, qui travaille elle aussi sur l’appareil'
        );
    });

    it('dit ce que la console montre d’un compte, et que le titulaire est prévenu d’un verrouillage (registre T7)', () => {
        expect(pages.dataProtection).not.toContain('sans données individuelles');
        expect(pages.dataProtection).toContain('la liste des comptes : nom d’utilisateur, adresse e-mail, état, dernière activité');
        expect(pages.dataProtection).toContain('Elle ne montre jamais leur contenu');
        expect(pages.dataProtection).toContain('Vous en êtes prévenu par e-mail, avec la raison');
    });

    it('dit ce qui reste aux autres après la suppression d’un compte (registre T4)', () => {
        expect(pages.dataProtection).not.toContain('toutes les données associées sont effacés');
        for (const kept of [
            'ses comptes, ses charges et les fichiers de son dossier commun',
            'sa part, avec la date et le montant',
            'Les opérations que vous avez saisies sur son compte, sans votre nom',
            'la liste des pièces, sans les fichiers que vous aviez déposés'
        ])
            expect(pages.dataProtection).toContain(kept);
    });

    it('n’annonce que les destinataires réels, avec pays et garantie', () => {
        expect(pages.dataProtection).not.toContain('Render');
        expect(pages.dataProtection).toContain('Infomaniak Network SA, en Suisse');
        expect(pages.dataProtection).toContain('Google LLC, aux États-Unis');
        expect(pages.dataProtection).toContain('Data Privacy Framework');
    });

    it('décrit la connexion Infomaniak : déclenchée au clic, données transmises, pas de mot de passe', () => {
        expect(pages.dataProtection).toContain('Se connecter avec Infomaniak');
        expect(pages.dataProtection).toContain('Infomaniak nous transmet votre identifiant Infomaniak');
        expect(pages.dataProtection).toContain('Nous ne recevons pas votre mot de passe Infomaniak');
        expect(pages.terms).toContain('ou avec Google ou Infomaniak');
    });

    it('cite la BCE et dit que ses cours sont gratuits : c’est sa condition de réutilisation', () => {
        expect(pages.terms).toContain('les cours de référence de la Banque centrale européenne (BCE), qu’elle publie gratuitement');
        expect(pages.terms).toContain('https://www.ecb.europa.eu');
    });

    it('annonce ce qu’un relevé bancaire importé laisse dans les données', () => {
        expect(pages.dataProtection).toContain('la référence que votre banque donne à chaque opération');
        expect(pages.dataProtection).toContain('(jamais si vous utilisez le Coffre)');
    });

    it('dit que ce qui est commun au foyer n’est pas chiffré par le Coffre (bug n° 228)', () => {
        const [protection, terms] = [pages.dataProtection, pages.terms].map((page) => page.replace(/\s+/g, ' '));
        expect(protection).toContain('se lisent à plusieurs : leurs champs ne sont pas chiffrés par le Coffre.');
        expect(protection).toContain('le chiffrement de nos serveurs, dont nous détenons les clés');
        // les pièces jointes aussi (bug n° 229), et le retour en arrière n'existe pas
        expect(protection).toContain('nom et contenu, des fichiers joints à un élément du foyer');
        // celles d'une déclaration commune se lisent à deux, même après un départ (bug n° 231)
        expect(protection).toContain('des pièces d’une déclaration d’impôts commune');
        expect(protection).toContain('et encore s’il la refuse ou si l’un de vous quitte le foyer.');
        expect(protection).toContain('Un fichier ainsi déchiffré le reste, même si vous le détachez ensuite.');
        expect(terms).toContain('mettez en commun avec votre foyer est enregistré sans le chiffrement du Coffre');
        expect(terms).not.toContain('chiffrées par le Coffre ne sont jamais partagées.');
    });

    it('annonce la reprise de données : fichier lu sur l’appareil, de quoi l’annuler gardé 90 jours (lot 2)', () => {
        const text = pages.dataProtection.replace(/\s+/g, ' ');
        expect(text).toContain('est lu sur votre appareil : seules les lignes que vous validez sont envoyées.');
        expect(text).toContain('De quoi annuler une reprise de données');
    });

    it('chiffre les durées de conservation des journaux', () => {
        expect(pages.dataProtection).not.toContain('pour une durée limitée');
        for (const duration of ['90 jours', '13 mois', '12 mois', '24 mois', '24 heures']) {
            expect(pages.dataProtection).toContain(duration);
        }
    });

    it('annonce la durée de conservation des messages et des demandes (décision du 2026-12-03)', () => {
        expect(pages.dataProtection).toContain('2 ans après notre');
        expect(pages.dataProtection).toContain('dernière réponse');
    });

    it('décrit le cookie de session tel qu’il est', () => {
        expect(pages.dataProtection).not.toContain('effacée à la fermeture de l’onglet');
        expect(pages.dataProtection).toContain('jusqu’à');
        expect(pages.dataProtection).toContain('Un identifiant d’appareil');
    });

    it('annonce l’export en libre-service là où il existe (roadmap Conformité, phase 7)', () => {
        expect(pages.dataProtection).toContain('téléchargement direct dans Paramètres, Confidentialité');
        expect(pages.dataProtection).toContain('un export par heure');
    });

    it('annonce le chiffrement du dossier pour les proches (roadmap Transmission, phase 1)', () => {
        expect(pages.dataProtection).toContain(
            'Le contenu de votre dossier pour vos proches : il est chiffré sur votre appareil avec sa propre clé, elle-même protégée par la clé du Coffre, et nous ne pouvons pas le lire.'
        );
    });

    it('annonce que la copie datée des données reprises dans le dossier est chiffrée (roadmap Transmission, phase 2)', () => {
        expect(pages.dataProtection).toContain(
            'Cela vaut aussi pour la copie datée des données de votre compte que vous choisissez d’y reprendre.'
        );
    });

    it('annonce les proches de confiance, leur invitation et sa durée (roadmap Transmission, phase 4)', () => {
        expect(pages.dataProtection).toContain('l’adresse e-mail que vous saisissez pour les inviter (effacée dès qu’ils acceptent)');
        expect(pages.dataProtection).toContain('sa partie privée est chiffrée par la clé du Coffre');
        expect(pages.dataProtection).toContain('avec votre nom et sans rien du contenu du dossier');
        expect(pages.dataProtection).toContain('Invitation d’un proche de confiance qui n’a pas été acceptée : 30 jours');
        expect(pages.dataProtection).toContain('chaque lecture est inscrite au journal');
        expect(pages.dataProtection).toContain('après un refus, une nouvelle demande est bloquée 30 jours');
    });

    it('fixe le droit applicable, le for et la réserve de l’art. 100 CO dans les conditions', () => {
        expect(pages.terms).toContain('droit suisse');
        expect(pages.terms).toContain('Le for est');
        expect(pages.terms).toContain('art. 100 du Code des obligations');
        expect(pages.terms).toContain('30 jours avant');
    });
});
