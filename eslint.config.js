import { defineConfig } from 'eslint/config';
import pluginVue from 'eslint-plugin-vue';
import vueParser from 'vue-eslint-parser';
import tseslint from 'typescript-eslint';
import prettierConfig from '@vue/eslint-config-prettier';
import pluginVueA11y from 'eslint-plugin-vuejs-accessibility';

// Les configs typescript-eslint ciblent `**/*.ts` : on les étend aux SFC `.vue`.
const withVueFiles = (config) => (config.files?.includes('**/*.ts') ? { ...config, files: [...config.files, '**/*.vue'] } : config);

export default defineConfig(
    {
        name: 'app/files-to-lint',
        files: ['**/*.{ts,mjs,js,vue}']
    },
    {
        name: 'app/files-to-ignore',
        ignores: [
            '**/dist/**',
            '**/node_modules/**',
            '**/coverage/**',
            '**/test-results/**',
            '**/playwright-report/**',
            '**/_template/**',
            // Artefacts Cargo / Tauri (générés) — ne jamais lint
            '**/src-tauri/target/**',
            '**/src-tauri/gen/**'
        ]
    },
    pluginVue.configs['flat/essential'],
    tseslint.configs.recommended.map(withVueFiles),
    // Remet le parser Vue après typescript-eslint (qui l'écrase sinon)
    pluginVue.configs['flat/base'],
    // Accessibilité WCAG 2.2 AA (conception/WACG) : les régressions sont bloquées au lint.
    pluginVueA11y.configs['flat/recommended'],
    {
        name: 'app/vue-typescript',
        files: ['**/*.vue'],
        languageOptions: {
            parser: vueParser,
            parserOptions: {
                // <script lang="ts"> → parser TS, <script> / <script lang="js"> → espree
                parser: { js: 'espree', jsx: 'espree', ts: tseslint.parser, tsx: tseslint.parser },
                ecmaVersion: 2024,
                ecmaFeatures: { jsx: false },
                extraFileExtensions: ['.vue']
            }
        },
        rules: {
            'vue/block-lang': ['error', { script: { lang: ['ts', 'js'], allowNoLang: true } }]
        }
    },
    // Sortie de Vuetify (phase 2.3) : Vuetify ne s'utilise plus qu'à l'intérieur des enveloppes `App<Nom>`
    // (`src/components/shared`) et de son plugin ; les tests qui le montent restent libres.
    {
        name: 'app/vuetify-dans-les-enveloppes',
        files: ['src/**/*.{ts,vue}'],
        ignores: ['src/components/shared/**', 'src/plugins/vuetify.ts', '**/__tests__/**', '**/*.test.ts'],
        rules: {
            'vue/no-restricted-syntax': [
                'error',
                {
                    selector: 'VElement[rawName=/^(v-[a-z]|V[A-Z])/]',
                    message: 'Composant Vuetify direct : passer par son enveloppe App<Nom> (src/components/shared).'
                }
            ],
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            regex: '^vuetify(/|$)',
                            message: "Vuetify ne s'importe que dans src/components/shared (enveloppes) et src/plugins/vuetify.ts."
                        }
                    ]
                }
            ]
        }
    },
    prettierConfig,
    {
        rules: {
            'comma-dangle': 'off',
            '@typescript-eslint/comma-dangle': 'off',
            // Pages / chrome front (Error, Header, Footer…) — noms intentionnels
            'vue/multi-word-component-names': 'off',
            // Un champ dans le label OU relié par `for`/`id` suffit (WCAG 1.3.1). `AppSwitch` rend un vrai input.
            'vuejs-accessibility/label-has-for': ['error', { required: { some: ['nesting', 'id'] }, controlComponents: ['AppSwitch'] }],
            // click-events-have-key-events / no-static-element-interactions restent en erreur : une zone cliquable
            // à la souris seule (carte, dépôt, voile) se justifie au cas par cas par un eslint-disable-next-line
            // qui nomme son équivalent clavier.
            // Focus sur le premier champ à l'ouverture d'une modale : comportement attendu (APG Dialog).
            'vuejs-accessibility/no-autofocus': 'off'
        }
    }
);
