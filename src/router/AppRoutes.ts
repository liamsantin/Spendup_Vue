/**
 * Routes authentifiées — préfixe /app, layout FullLayout (sidebar + header).
 * Guard via meta.requiresAuth (session JWT / refresh).
 *
 * Les vues :
 *   dashboard / notifications → views/app/<page>/
 *   Paramètres               → views/app/parametres/
 *   Finances                 → views/app/finances/
 *   Patrimoine               → views/app/patrimoine/
 */
import type { RouteRecordRaw } from 'vue-router';
import { SETTINGS_PATHS, resolveLegacySettingsRedirect } from '@/features/user-settings/settings-paths';

const AppRoutes: RouteRecordRaw = {
    path: '/app',
    meta: {
        requiresAuth: true
    },
    redirect: '/app',
    component: () => import('@/layouts/full/FullLayout.vue'),
    children: [
        {
            name: 'AppDashboard',
            path: '',
            component: () => import('@/views/app/dashboard/AppDashboardView.vue')
        },
        {
            name: 'AppWelcome',
            path: 'bienvenue',
            component: () => import('@/views/app/bienvenue/AppWelcomePage.vue')
        },
        {
            name: 'AppHelp',
            path: 'aide',
            component: () => import('@/views/app/aide/AppHelpPage.vue')
        },
        {
            name: 'AppCalendar',
            path: 'calendrier',
            component: () => import('@/views/app/calendar/AppCalendarPage.vue')
        },
        {
            name: 'AppNotifications',
            path: 'notifications',
            component: () => import('@/views/app/notifications/AppNotificationsPage.vue')
        },
        {
            name: 'AppFriends',
            path: 'friends',
            component: () => import('@/views/app/friends/AppFriendsPage.vue')
        },
        {
            // ancienne fiche d’une personne : le fil vit désormais dans la page Échanges
            name: 'AppFriendDetail',
            path: 'friends/:publicId',
            redirect: (to) => ({ path: to.path.replace(/\/friends\/([^/]+)$/, '/echanges/$1'), query: {} })
        },
        {
            name: 'AppExchanges',
            path: 'echanges/:publicId?',
            component: () => import('@/views/app/echanges/AppExchangesPage.vue')
        },
        {
            name: 'AppShares',
            path: 'partages',
            component: () => import('@/views/app/partages/AppSharesPage.vue')
        },
        {
            name: 'AppFamily',
            path: 'foyer',
            component: () => import('@/views/app/foyer/AppFamilyPage.vue')
        },
        {
            name: 'AppFamilyJoin',
            path: 'foyer/rejoindre/:code',
            component: () => import('@/views/app/foyer/AppFamilyJoinPage.vue')
        },
        {
            name: 'AppComptes',
            path: 'finances/comptes',
            component: () => import('@/views/app/finances/comptes/AppComptesPage.vue')
        },
        {
            name: 'AppAccountDetail',
            path: 'finances/comptes/:publicId',
            component: () => import('@/views/app/finances/comptes/AppAccountDetailPage.vue')
        },
        {
            name: 'AppTransactions',
            path: 'finances/transactions',
            component: () => import('@/views/app/finances/transactions/AppTransactionsPage.vue')
        },
        {
            name: 'AppMonth',
            path: 'finances/mois',
            component: () => import('@/views/app/finances/mois/AppMonthPage.vue')
        },
        {
            name: 'AppPaymentMethods',
            path: 'finances/moyens-de-paiement',
            component: () => import('@/views/app/finances/payment-methods/AppPaymentMethodsPage.vue')
        },
        {
            name: 'AppBanks',
            path: 'finances/banques',
            component: () => import('@/views/app/finances/banks/AppBanksPage.vue')
        },
        {
            name: 'AppImports',
            path: 'finances/imports',
            component: () => import('@/views/app/finances/imports/AppImportsPage.vue')
        },
        {
            name: 'AppImportTemplates',
            path: 'finances/imports/modeles',
            component: () => import('@/views/app/finances/imports/AppImportsPage.vue')
        },
        {
            name: 'AppDataImports',
            path: 'finances/imports/donnees',
            component: () => import('@/views/app/finances/imports/AppImportsPage.vue')
        },
        {
            name: 'AppDataImport',
            path: 'finances/imports/donnees/nouveau',
            component: () => import('@/views/app/finances/imports/AppDataImportPage.vue')
        },
        {
            name: 'AppImportDetail',
            path: 'finances/imports/:publicId',
            component: () => import('@/views/app/finances/imports/AppImportDetailPage.vue')
        },
        {
            name: 'AppRecurrenceExpenseDetail',
            path: 'finances/recurrences/charges/:publicId',
            component: () => import('@/views/app/finances/recurrences/AppRecurrenceDetailPage.vue')
        },
        {
            name: 'AppRecurrenceIncomeDetail',
            path: 'finances/recurrences/revenus/:publicId',
            component: () => import('@/views/app/finances/recurrences/AppRecurrenceDetailPage.vue')
        },
        {
            name: 'AppRecurrencesCharges',
            path: 'finances/recurrences/charges',
            component: () => import('@/views/app/finances/recurrences/AppRecurrencesPage.vue')
        },
        {
            name: 'AppRecurrencesIncomes',
            path: 'finances/recurrences/revenus',
            component: () => import('@/views/app/finances/recurrences/AppRecurrencesPage.vue')
        },
        {
            name: 'AppRecurrencesUpcoming',
            path: 'finances/recurrences/echeances',
            component: () => import('@/views/app/finances/recurrences/AppRecurrencesPage.vue')
        },
        {
            name: 'AppRecurrences',
            path: 'finances/recurrences',
            component: () => import('@/views/app/finances/recurrences/AppRecurrencesPage.vue')
        },
        {
            name: 'AppFiles',
            path: 'gestion/files/:publicId?',
            component: () => import('@/views/app/gestion/files/AppFilesPage.vue')
        },
        {
            name: 'AppCategories',
            path: 'gestion/categories',
            component: () => import('@/views/app/gestion/categories/AppCategoriesPage.vue')
        },
        {
            name: 'AppTags',
            path: 'gestion/tags',
            component: () => import('@/views/app/gestion/tags/AppTagsPage.vue')
        },
        {
            name: 'AppCategorizationRules',
            path: 'gestion/regles',
            component: () => import('@/views/app/gestion/regles/AppRulesPage.vue')
        },
        {
            name: 'AppContracts',
            path: 'gestion/contrats/:publicId?',
            component: () => import('@/views/app/gestion/contrats/AppContractsPage.vue')
        },
        {
            name: 'AppTiers',
            path: 'gestion/tiers/:publicId?',
            component: () => import('@/views/app/gestion/tiers/AppTiersPage.vue')
        },
        {
            name: 'AppBudgets',
            path: 'planning/budgets/:publicId?',
            component: () => import('@/views/app/planning/budgets/AppBudgetsPage.vue')
        },
        {
            name: 'AppSavingsGoals',
            path: 'planning/objectifs/:publicId?',
            component: () => import('@/views/app/planning/objectifs/AppSavingsGoalsPage.vue')
        },
        {
            name: 'AppLegacy',
            path: 'planning/dossier-proches',
            component: () => import('@/views/app/planning/dossier-proches/AppLegacyPage.vue')
        },
        {
            name: 'AppWealthOverview',
            path: 'patrimoine',
            component: () => import('@/views/app/patrimoine/AppWealthOverviewPage.vue')
        },
        {
            name: 'AppAssets',
            path: 'patrimoine/actifs/:publicId?',
            component: () => import('@/views/app/patrimoine/actifs/AppAssetsPage.vue')
        },
        {
            name: 'AppRealEstate',
            path: 'patrimoine/immobilier/:publicId?',
            component: () => import('@/views/app/patrimoine/immobilier/AppRealEstatePage.vue')
        },
        {
            name: 'AppInvestments',
            path: 'patrimoine/placements/:accountPublicId?',
            component: () => import('@/views/app/patrimoine/placements/AppInvestmentsPage.vue')
        },
        {
            name: 'AppPersonalLoans',
            path: 'patrimoine/dettes/prets/:publicId?',
            component: () => import('@/views/app/patrimoine/dettes/AppDebtsPage.vue')
        },
        {
            name: 'AppSharedDebts',
            path: 'patrimoine/dettes/amis/:publicId?',
            component: () => import('@/views/app/patrimoine/dettes/AppDebtsPage.vue')
        },
        {
            name: 'AppLiabilities',
            path: 'patrimoine/dettes/:publicId?',
            component: () => import('@/views/app/patrimoine/dettes/AppDebtsPage.vue')
        },
        {
            name: 'AppForecasts',
            path: 'planning/previsions',
            component: () => import('@/views/app/analyses/AppForecastsPage.vue')
        },
        {
            name: 'AppTaxProvision',
            path: 'planning/provision-impots',
            component: () => import('@/views/app/analyses/AppTaxProvisionPage.vue')
        },
        {
            name: 'AppLamalComparison',
            path: 'planning/comparateur-lamal',
            component: () => import('@/views/app/analyses/AppLamalComparisonPage.vue')
        },
        {
            name: 'AppRepaymentSimulator',
            path: 'planning/simulateur-remboursement',
            component: () => import('@/views/app/analyses/AppRepaymentSimulatorPage.vue')
        },
        {
            name: 'AppAids',
            path: 'planning/aides',
            component: () => import('@/views/app/analyses/AppAidsPage.vue')
        },
        {
            name: 'AppCompoundInterest',
            path: 'planning/interets-composes',
            component: () => import('@/views/app/analyses/AppCompoundInterestPage.vue')
        },
        {
            name: 'AppProjections',
            path: 'planning/projections/:publicId?',
            component: () => import('@/views/app/analyses/AppProjectionsPage.vue')
        },
        {
            name: 'AppRetirement',
            path: 'planning/retraite',
            component: () => import('@/views/app/analyses/AppRetirementPage.vue')
        },
        {
            name: 'AppTax',
            path: 'planning/impots/:publicId?',
            component: () => import('@/views/app/analyses/AppTaxPage.vue')
        },
        {
            // ancienne adresse des liens des notifications déjà envoyées
            path: 'analyses/impots/:publicId?',
            redirect: (to) => ({ path: to.path.replace('/analyses/impots', '/planning/impots'), query: to.query })
        },
        {
            path: 'parametres',
            redirect: SETTINGS_PATHS.account
        },
        {
            name: 'AppSettingsAccount',
            path: 'parametres/compte',
            component: () => import('@/views/app/parametres/compte/AppSettingsAccountPage.vue')
        },
        {
            name: 'AppSettingsPreferences',
            path: 'parametres/preferences',
            component: () => import('@/views/app/parametres/preferences/AppSettingsPreferencesPage.vue')
        },
        {
            name: 'AppSettingsCalendar',
            path: 'parametres/calendrier',
            component: () => import('@/views/app/parametres/calendrier/AppSettingsCalendarPage.vue')
        },
        {
            name: 'AppSettingsNotifications',
            path: 'parametres/notifications',
            component: () => import('@/views/app/parametres/notifications/AppSettingsNotificationsPage.vue')
        },
        {
            name: 'AppSettingsPrivacy',
            path: 'parametres/confidentialite',
            component: () => import('@/views/app/parametres/confidentialite/AppSettingsPrivacyPage.vue')
        },
        {
            name: 'AppSettingsSecurity',
            path: 'parametres/securite',
            component: () => import('@/views/app/parametres/securite/AppSettingsSecurityPage.vue')
        },
        {
            name: 'AppSecurityAccessLog',
            path: 'parametres/securite/acces-techniques',
            component: () => import('@/views/app/parametres/securite/AppSecurityAccessLogPage.vue')
        },
        {
            name: 'AppSecurityTransparency',
            path: 'parametres/securite/transparence',
            component: () => import('@/views/app/parametres/securite/AppSecurityTransparencyPage.vue')
        },
        {
            name: 'AppSettingsSubscription',
            path: 'parametres/abonnement',
            component: () => import('@/views/app/parametres/abonnement/AppSettingsSubscriptionPage.vue')
        },
        {
            path: 'comptes',
            redirect: (to) => resolveLegacySettingsRedirect(to)
        },
        {
            path: 'applications',
            redirect: SETTINGS_PATHS.account
        },
        {
            name: 'AppNotFound',
            path: ':pathMatch(.*)*',
            component: () => import('@/views/app/AppNotFoundPage.vue')
        }
    ]
};

export default AppRoutes;
