import type { GlossaryTexts } from '@/features/glossary/types';

/** Textes anglais du glossaire : mêmes clés et même ordre que `catalogue.ts`. */
const texts: GlossaryTexts = {
    /* ── Santé ── */
    supplementaryInsurance: {
        name: 'Supplementary insurance (VVG/LCA)',
        aliases: ['VVG', 'LCA', 'private insurance', 'semi-private ward', 'top-up insurance', 'complementary insurance'],
        short: 'Optional insurance that pays for services not covered by compulsory health insurance.',
        long: 'It can cover, for example, a private or semi-private hospital room, dental treatment, glasses or alternative treatments. It is governed by the Insurance Policy Act (VVG/LCA): the insurer can ask about your health and refuse to insure you. Benefits and prices differ from one insurer to another. You can take it out with a different insurer from the one that provides your basic insurance.'
    },
    basicInsurance: {
        name: 'Compulsory health insurance (KVG/LAMal)',
        aliases: ['LAMal', 'KVG', 'OKP', 'basic insurance', 'mandatory health insurance', 'health insurance', 'Health Insurance Act'],
        short: 'Basic health insurance that everyone resident in Switzerland must have, with the same benefits from every insurer.',
        long: 'It covers care in the event of illness and maternity, and accidents if no accident insurance pays for them. You are free to choose your insurer, which must accept you whatever your age and state of health. When you move to Switzerland, you have three months to take out insurance; cover and premiums then run from the day you took up residence. You pay a premium, plus part of the cost of care: deductible, retention fee and contribution to hospital stays.'
    },
    franchise: {
        name: 'Deductible (franchise)',
        aliases: ['franchise', 'annual deductible', 'standard deductible', 'optional deductible', 'excess', 'cost sharing', 'co-payment'],
        short: 'Amount you pay yourself each year for care before your health insurance starts to reimburse the costs.',
        long: 'It is counted per calendar year, according to the date of treatment. The Federal Council sets the standard deductible for adults; you can choose a higher one in return for a lower premium, and children have no standard deductible. Example: with a deductible of 1000 francs and 1400 francs of care in the year, you first pay 1000 francs, then the 10% retention fee on the remaining 400 francs, or 1040 francs in all.'
    },
    alternativeModels: {
        name: 'Alternative insurance models',
        aliases: [
            'GP model',
            'family doctor model',
            'HMO',
            'telemedicine',
            'Telmed',
            'restricted choice of providers',
            'PRAXIS',
            'TEL_DIG',
            'PHARM',
            'FLEX'
        ],
        short: 'Forms of basic insurance where you first contact a designated point of contact, for a premium that may be lower.',
        long: 'Depending on the model, this first point of contact is a medical practice or centre (GP, HMO), a telephone or online service (telemedicine) or a partner pharmacy. From the 2027 premiums, the official Priminfo calculator groups them as PRAXIS, TEL_DIG and PHARM, plus FLEX for models that let you choose between several points of contact. The rules to follow and the premium reduction depend on the insurer.'
    },
    premium: {
        name: 'Health insurance premium',
        aliases: ['premium', 'premiums', 'monthly premium', 'LAMal premium', 'KVG premium', 'Priminfo'],
        short: 'Amount you pay to your health insurer, generally every month, whether or not you need care.',
        long: 'Each insurer sets its premiums and the Federal Office of Public Health (FOPH) approves them. They do not depend on your income, but on your place of residence, your age group, the insurance model and the deductible you choose. Children and young adults pay less, and a higher deductible lowers the premium. The official Priminfo calculator shows the premiums of all insurers for the year.'
    },
    quotePart: {
        name: 'Retention fee (co-payment)',
        aliases: ['co-payment', 'copay', 'coinsurance', 'quote-part', 'cost sharing', '10%'],
        short: '10% share of the cost of care that you pay once the deductible is used up, up to a yearly maximum.',
        long: 'Above the deductible, the insurance pays 90% of the costs and you pay 10%, up to a yearly maximum set by the Federal Council and halved for children. Example: on 400 francs of costs above the deductible, you pay 40 francs. The share is higher for certain medicines, unless the doctor requires the original product for medical reasons. Specific maternity services are exempt.'
    },
    premiumReduction: {
        name: 'Premium reduction (subsidy)',
        aliases: ['premium subsidy', 'health insurance subsidy', 'subsidy', 'IPV', 'subside'],
        short: 'Public support that lowers the health insurance premiums of people in modest economic circumstances.',
        long: 'Your canton of residence decides who is entitled to it, how much and by what procedure. Some cantons grant it automatically; in others you have to apply. The canton pays it directly to the insurer, which deducts it from your premium. It is financed jointly by the Confederation and the cantons.'
    },
    /* ── Prévoyance ── */
    avs13: {
        name: '13th AHV/AVS pension',
        aliases: ['13th pension', 'thirteenth pension', '13th AVS pension', '13th OASI pension', 'December pension'],
        short: 'Supplement paid once a year, with the December pension, to people who receive an AHV/AVS old-age pension.',
        long: 'The compensation offices of the old-age and survivors’ insurance (AHV/AVS) paid it for the first time in December 2026. It equals one twelfth of the monthly old-age pensions received during the year: after six monthly pensions, you therefore receive half a pension. You must be entitled to an old-age pension in December. Survivors’ and invalidity pensions are still paid twelve times a year, and the 13th pension does not reduce supplementary benefits.'
    },
    lpp: {
        name: '2nd pillar (BVG/LPP)',
        aliases: ['BVG', 'LPP', 'second pillar', 'pillar 2', 'occupational pension', 'occupational benefits', 'pension fund'],
        short: 'Occupational pension: retirement savings built up with your employer in a pension fund, on top of the AHV/AVS.',
        long: 'The Occupational Pensions Act (BVG/LPP) makes it compulsory for employees whose annual salary reaches a threshold, which is adjusted regularly; self-employed people can join voluntarily. Contributions are deducted from your salary, and the employer pays at least as much as all its employees together. With the old-age and survivors’ insurance (AHV/AVS), it should let people largely keep their standard of living in retirement. It also covers disability and death.'
    },
    pillar3a: {
        name: 'Pillar 3a',
        aliases: ['3a', 'third pillar', '3rd pillar', 'tied pension provision', 'restricted private pension plan', '3a buy-in'],
        short: 'Voluntary private retirement savings, deductible from taxable income up to a yearly maximum, but in principle locked in.',
        long: 'You pay into it with a bank or an insurer if you have earned income subject to AHV/AVS (old-age and survivors’ insurance). The yearly maximum is adjusted regularly; without a 2nd pillar, it depends on your income. The money can be withdrawn at the earliest five years before the reference age, with exceptions, for example to buy your own home, become self-employed or leave Switzerland for good. Since 2026, once you have paid this year’s maximum, you can also make up missing contributions for 2025 and later years, within ten years.'
    },
    pillar3b: {
        name: 'Pillar 3b',
        aliases: ['3b', 'unrestricted pension plan', 'flexible pension provision', 'free savings', 'life insurance'],
        short: 'Private savings with no special rules: an account, investments or life insurance that you can use whenever you like.',
        long: 'You pay in as much as you like and can withdraw the money at any time. In return, payments are generally not tax-deductible, unlike with pillar 3a. The capital must be declared every year in your tax return and is generally subject to wealth tax. Example: a savings account or a life insurance policy intended for retirement.'
    },
    referenceAge: {
        name: 'AHV/AVS reference age',
        aliases: ['AVS reference age', 'retirement age', 'pension age', 'early retirement', 'flexible retirement', 'OASI 21'],
        short: 'Age at which the AHV/AVS old-age pension is paid with neither a reduction nor a supplement: in principle 65.',
        long: 'This term replaces “retirement age” in the old-age and survivors’ insurance (AHV/AVS). For women it rises in stages: 64 years and 3 months if born in 1961, 64 years and 6 months in 1962, 64 years and 9 months in 1963, 65 from 1964. You can draw your pension, in full or in part, from 63 (62 for women born from 1961 to 1969) and at the latest at 70. A pension drawn early is reduced; a deferred pension is increased.'
    },
    ai: {
        name: 'Invalidity insurance (IV/AI)',
        aliases: ['IV', 'AI', 'disability insurance', 'invalidity pension', 'disability pension', 'IV office'],
        short: 'Compulsory insurance that helps people with lasting health problems to work, or pays them a pension.',
        long: 'It covers the whole population, whether or not they work. The invalidity insurance (IV/AI) first tries to help you keep a job or find a new one, through rehabilitation measures. It considers a pension only if these measures are not enough; the amount then depends on the degree of invalidity. You apply to the IV office of your canton, and the pension starts at the earliest six months after the application.'
    },
    avs: {
        name: 'Old-age and survivors’ insurance (AHV/AVS)',
        aliases: [
            'AHV',
            'AVS',
            'OASI',
            'old-age pension',
            'state pension',
            'survivors’ pension',
            'contribution gap',
            'compensation office'
        ],
        short: 'Compulsory state insurance that pays a pension in old age, or to surviving relatives after a death.',
        long: 'In principle, everyone who lives or works in Switzerland is insured. The pension covers basic needs; its amount depends on your income and your years of contributions. A full pension requires 44 years: if you move to Switzerland after the age of 20, you have missing years and the pension is reduced. The contributions of working people finance today’s pensions.'
    },
    retirementAssets: {
        name: 'Retirement assets (2nd pillar)',
        aliases: [
            'old-age assets',
            'BVG assets',
            'LPP assets',
            'pension fund capital',
            'retirement savings',
            'old-age credits',
            'minimum interest rate'
        ],
        short: 'Capital saved in your name in your pension fund (2nd pillar), including interest.',
        long: 'Every year the fund adds old-age credits, a percentage of your insured salary that depends on your age, plus interest. The Federal Council sets the minimum interest rate for the compulsory part. Saving for retirement starts on 1 January after you turn 24. When you retire, this capital is used to calculate your pension; you can ask for at least a quarter of it as a lump sum, within the deadline set by the fund.'
    },
    pensionCertificate: {
        name: 'Pension fund certificate',
        aliases: ['BVG certificate', 'LPP certificate', 'pension certificate', 'insurance certificate', 'Vorsorgeausweis'],
        short: 'Document your pension fund gives you every year to summarise your situation in the 2nd pillar.',
        long: 'It shows your benefit entitlements, your insured salary, the contribution rate and your retirement assets, meaning the capital already saved. The fund must also inform you every year about its organisation and financing. Example: to estimate your retirement income, you can read the expected pension and the accumulated capital on it.'
    },
    coordinationDeduction: {
        name: 'Coordination deduction',
        aliases: ['coordinated salary', 'insured salary', 'BVG coordination deduction', 'entry threshold'],
        short: 'Amount taken off your gross annual salary to obtain the salary insured in the compulsory 2nd pillar.',
        long: 'It coordinates the 2nd pillar with the 1st, which already covers part of the salary. Example: for a salary of 80,000 francs, a deduction of 25,000 francs would give a “coordinated” salary of 55,000 francs, on which contributions are calculated. The amount is adjusted regularly in line with prices and wages. Pension funds may insure a larger share of the salary than this legal minimum.'
    },
    homeOwnershipPromotion: {
        name: 'Promotion of home ownership (WEF/EPL)',
        aliases: ['WEF', 'EPL', 'early withdrawal', 'pledging', '2nd pillar withdrawal for a home', 'pension fund withdrawal'],
        short: 'Option of using your 2nd pillar money, by withdrawing or pledging it, to finance your main home.',
        long: 'It can be used to buy, build or renovate this home, or to repay the mortgage. A withdrawal reduces your future benefits; it is possible every five years, limited after the age of 50 and must in principle be requested at least three years before retirement. With a pledge, the money stays in the pension fund and secures the loan. Your spouse or registered partner must agree in writing; if you sell the home, the withdrawal must be repaid.'
    },
    vestedBenefits: {
        name: 'Vested benefits',
        aliases: [
            'vested benefits account',
            'vested benefits policy',
            'Freizügigkeit',
            'libre passage',
            'Substitute Occupational Benefit Institution'
        ],
        short: 'Transfer of your 2nd pillar capital to a blocked account when you leave a pension fund without joining another.',
        long: 'This happens if you no longer have a job, go abroad, take a break to study or earn less than the entry threshold. You open a vested benefits account with the bank or financial institution of your choice, but cannot use the money freely. As soon as you contribute again, it goes to the pension fund of your new employer. If you open no account, it is paid to the Substitute Occupational Benefit Institution.'
    },
    supplementaryBenefits: {
        name: 'Supplementary benefits (EL/PC)',
        aliases: ['EL', 'PC', 'supplementary pension benefits', 'top-up benefits', 'minimum living costs'],
        short: 'Support paid when the AHV/AVS or IV/AI pension and other income do not cover minimum living costs.',
        long: 'It is a right laid down in law, not social assistance. It is for people living in Switzerland who receive a pension from the old-age and survivors’ insurance (AHV/AVS) or the invalidity insurance (IV/AI) and whose assets do not exceed a threshold set by law. The amount is the difference between the expenses recognised by law and the income taken into account. You apply to the body designated by your canton.'
    },
    lppBuyback: {
        name: 'Pillar 2 buy-in',
        aliases: [
            'buy-in',
            'BVG buy-in',
            'LPP buy-in',
            'pension fund buy-in',
            'additional voluntary contributions',
            'contribution gap',
            'purchase of benefits'
        ],
        short: 'Voluntary payment to your pension fund to make up for missing contributions in the 2nd pillar.',
        long: 'A gap arises, for example, if you have not always contributed, if your salary rises or if your new fund offers better benefits. The fund’s rules set the possible amount, and the payment is deductible from taxable income. Benefits resulting from a buy-in cannot be paid out as a lump sum for three years. If you have withdrawn money for your home, it must in principle be repaid before any voluntary buy-in.'
    },
    threePillars: {
        name: 'Three-pillar system',
        aliases: ['1st pillar', 'first pillar', 'three pillars', '3 pillars', 'old-age provision', 'Swiss pension system'],
        short: 'How retirement works in Switzerland: a state pension, a work-related pension fund and private savings.',
        long: 'The 1st pillar, which is compulsory, covers basic needs: it is mainly the AHV/AVS (old-age and survivors’ insurance), topped up if necessary by supplementary benefits. The 2nd pillar is the occupational pension, compulsory for most employees; with the 1st, it amounts to about 60% of income before retirement. The 3rd pillar is voluntary private saving, either restricted (3a) or unrestricted (3b).'
    },
    conversionRate: {
        name: 'Conversion rate',
        aliases: ['BVG conversion rate', 'LPP conversion rate', 'pension conversion rate', '6.8%'],
        short: 'Percentage that turns the capital saved in your pension fund into a yearly pension when you retire.',
        long: 'For the compulsory part of the 2nd pillar, the law sets it at a minimum of 6.8% at the reference age: 100,000 francs of capital then give a pension of 6800 francs a year. If you retire earlier, a lower rate applies. For the part above the legal minimum, each fund sets its own rate in its rules. The legal rate has not changed: on 22 September 2024, voters rejected a reform that would have lowered it.'
    },
    /* ── Impôts ── */
    taxInstalments: {
        name: 'Tax instalments',
        aliases: ['instalments', 'provisional instalments', 'provisional tax bill', 'advance tax payments', 'tax balance'],
        short: 'Provisional payments made during the tax year, before the final amount of tax is known.',
        long: 'In most cantons, cantonal and communal taxes are paid this way, in several parts; the number of instalments and the dates differ from canton to canton. Once the assessment is final, you pay the difference or it is refunded to you. Example: with 6000 francs of instalments paid and a final tax of 6500 francs, 500 francs remain to be paid. Direct federal tax is generally due in one payment, the following year.'
    },
    taxAssessment: {
        name: 'Tax assessment',
        aliases: ['assessment decision', 'assessment notice', 'final assessment', 'tax ruling', 'objection'],
        short: 'Letter from the tax administration that sets your taxable income and wealth and the amount of tax to pay for a year.',
        long: 'It is based on your tax return, which the administration can correct. If you disagree, you can file an objection in writing, generally within 30 days; the decision states the deadline and the address. Without an objection, it becomes final. If information is missing, the administration estimates your income and wealth itself.'
    },
    medicalExpenses: {
        name: 'Deduction for medical expenses',
        aliases: ['medical expenses', 'medical costs', 'dental costs', 'illness and accident costs', 'health costs', 'disability costs'],
        short: 'Part of your unreimbursed illness and accident costs that you can deduct from your taxable income.',
        long: 'For direct federal tax, only the part above 5% of income counts, once the other deductions have been made; the cantons set their own threshold. Example: with an income of 60,000 francs and costs of 4000 francs, 1000 francs are deductible. Dental care, medicines and glasses count, but not health insurance premiums or prevention, such as a gym membership. Disability-related costs are deductible without this threshold; you must be able to prove all of these costs.'
    },
    professionalExpenses: {
        name: 'Job expenses',
        aliases: [
            'professional expenses',
            'work-related expenses',
            'commuting costs',
            'travel expenses',
            'meal expenses',
            'flat-rate deduction'
        ],
        short: 'Costs needed for your work that you can deduct from your income in the tax return.',
        long: 'For an employee, these are mainly travel between home and work and meals eaten away from home. For a self-employed person, they include, for example, office rent or the depreciation of a vehicle. The accepted amounts, flat rates and ceilings change depending on the canton and the year; they are given in the instructions that come with the tax return.'
    },
    taxAtSource: {
        name: 'Tax at source',
        aliases: [
            'withholding tax on salary',
            'Quellensteuer',
            'source tax',
            'B permit',
            'subsequent ordinary assessment',
            'cross-border commuter'
        ],
        short: 'Tax deducted from your salary every month by the employer, mainly for foreign nationals without a C permit.',
        long: 'It applies to foreign nationals living in Switzerland, unless they or their spouse hold a C permit or their spouse is Swiss, and to people who live abroad but work in Switzerland. It generally replaces federal, cantonal and communal income taxes. To deduct pillar 3a payments, for example, you must request an ordinary assessment by 31 March of the following year. If you live in Switzerland, this assessment becomes compulsory from a certain salary.'
    },
    anticipatoryTax: {
        name: 'Anticipatory tax (withholding tax)',
        aliases: ['withholding tax', 'Swiss withholding tax', '35%', 'tax on interest', 'tax on dividends', 'Verrechnungssteuer'],
        short: 'A 35% tax withheld on interest and dividends, then refunded if you declare them.',
        long: 'The bank pays you 65% of the amount and sends 35% to the Confederation, which wants to prevent income from being hidden. Example: on 300 francs of interest, you receive 195 francs and 105 francs are withheld. To get them back, enter the interest and securities in the list of investments in your tax return. As a rule, the canton then deducts the sum from your cantonal tax bill.'
    },
    federalTax: {
        name: 'Direct federal tax',
        aliases: ['federal tax', 'federal income tax', 'DFT', 'income tax', 'progressive tax'],
        short: 'The Confederation’s income tax: the same throughout Switzerland, with a rate that rises with income.',
        long: 'It comes on top of the taxes of the canton and the commune, and applies to the income of individuals and the profit of companies. Your canton calculates and collects it for the Confederation, on the basis of your tax return. It is progressive: the higher the income, the higher the rate. The Confederation does not levy a wealth tax.'
    },
    wealthTax: {
        name: 'Wealth tax',
        aliases: ['wealth', 'net assets', 'taxable wealth', 'net worth tax', 'deductible debts'],
        short: 'Yearly cantonal and communal tax on what you own, after deducting your debts.',
        long: 'Wealth includes, for example, accounts, securities, your car, property and life insurance policies with a surrender value; household goods and personal effects are not included. Example: assets of 200,000 francs and debts of 150,000 francs give net assets of 50,000 francs. The deductions and the amount from which the tax is due differ from canton to canton.'
    },
    lumpSumTax: {
        name: 'Tax on pension lump sums',
        aliases: ['lump-sum tax', 'capital benefits tax', 'tax on withdrawal', 'pillar 3a withdrawal', '2nd pillar withdrawal'],
        short: 'One-off tax due when you withdraw your 2nd pillar or pillar 3a money as a lump sum.',
        long: 'This capital is taxed separately, without being added to your other income, for the year in which you receive it. Federal tax is charged at one fifth of the ordinary rates; the cantons have their own rules and rates. A withdrawal to buy your home is taxed too. However, if your 2nd pillar capital goes to another pension fund when you change jobs, nothing is due.'
    },
    cantonalTax: {
        name: 'Cantonal and communal taxes',
        aliases: ['cantonal tax', 'communal tax', 'municipal tax', 'tax coefficient', 'tax multiplier', 'state tax'],
        short: 'Taxes of the canton and the commune where you live, on income and on wealth.',
        long: 'Each canton has its own laws, so the same income is not taxed in the same way from one canton to another. The tax depends on two elements: a rate set by law and a coefficient, reviewed periodically by the canton and the commune. Two people with the same income may therefore pay a different amount in two communes of the same canton.'
    },
    taxableIncome: {
        name: 'Taxable income',
        aliases: ['net income', 'income subject to tax', 'tax deductions', 'tax return', 'social deductions'],
        short: 'Amount on which income tax is calculated: your income minus the permitted deductions.',
        long: 'Example: 80,000 francs of income and 15,000 francs of deductions give a taxable income of 65,000 francs. There are job expenses, general deductions (debt interest, 3rd pillar, medical costs, donations) and social deductions (children, childcare, old-age or invalidity pensions). What is allowed differs from canton to canton. It may therefore not be the same for federal tax and for cantonal tax.'
    },
    marginalRate: {
        name: 'Marginal tax rate',
        aliases: ['marginal rate', 'tax bracket', 'tax progression', 'tax scale', 'last franc earned'],
        short: 'Share of tax taken from each additional franc of taxable income.',
        long: 'It applies only to the last part of your income, not to all of it; because income tax is progressive, it is usually higher than your average rate. Example: with a marginal rate of 25%, earning 1000 more taxable francs costs 250 francs in tax, and a deduction of 1000 francs reduces the tax by about 250 francs. It depends on your income, your family situation, the canton and the commune.'
    },
    propertyTaxValue: {
        name: 'Tax value of a property',
        aliases: ['property tax value', 'official valuation', 'cadastral value', 'assessed value', 'Steuerwert'],
        short: 'Value of a home or plot of land used by the canton to calculate wealth tax.',
        long: 'It is set by the canton, which usually relies on market value, on capitalised earnings value (derived from the rent) or on a mix of the two. It may therefore differ from the purchase or sale price. It is not recalculated every year but reviewed periodically. Its name varies from canton to canton, for example “cadastral value” or “official tax value”.'
    },
    imputedRentalValue: {
        name: 'Imputed rental value',
        aliases: ['notional rent', 'owner-occupier tax', 'Eigenmietwert', 'abolition of the imputed rental value', '2029 reform'],
        short: 'Notional income that owners declare for a home they use themselves; it will no longer be taxed from 2029.',
        long: 'It corresponds to the rent the home could bring in; until the end of 2028 it is added to taxable income, and mortgage interest and maintenance costs are deductible. Following the vote of 28 September 2025, the Federal Council set the end of this taxation at 1 January 2029. From that date, maintenance costs for a home you use yourself will no longer be deductible from direct federal tax, and the deduction of interest will be limited.'
    },
    /* ── Travail ── */
    thirteenthSalary: {
        name: '13th salary',
        aliases: ['13th month salary', 'thirteenth salary', '13th month', 'year-end salary', 'bonus'],
        short: 'Extra monthly salary paid on top of the twelve salaries of the year, if your contract provides for it.',
        long: 'The law does not require it: it is due when the employment contract or a collective agreement provides for it. It is part of your salary and therefore appears on your salary certificate. Example: with 6000 francs gross a month and a full 13th salary, the gross annual salary is 78,000 francs.'
    },
    familyAllowances: {
        name: 'Family allowances',
        aliases: ['child allowance', 'child benefit', 'education allowance', 'training allowance', 'birth allowance', 'adoption allowance'],
        short: 'Money paid to parents every month to cover part of the costs of a child.',
        long: 'The child allowance is paid until the end of the month of the 16th birthday. The education allowance replaces it as soon as the child starts education or training after compulsory school, at the earliest at 15, and lasts until that ends, at the latest at 25. The Confederation sets a minimum amount; each canton may pay more and add a birth or adoption allowance. You apply through your employer or, if you are self-employed or not working, through the family allowance fund.'
    },
    apg: {
        name: 'Loss of earnings compensation (EO/APG)',
        aliases: [
            'EO',
            'APG',
            'earnings compensation',
            'maternity leave',
            'maternity allowance',
            'paternity leave',
            'military service pay'
        ],
        short: 'Insurance that replaces part of your income during military or civilian service, or when a child arrives.',
        long: 'It covers days of service in the army, civilian service and civil protection, as well as the 14 weeks after giving birth. It also covers two weeks for the other parent, two weeks when a child under four is adopted, and up to 14 weeks to care for a child with a serious health problem. In principle, you must be in paid work. A contribution is deducted from every salary to finance it.'
    },
    accidentInsurance: {
        name: 'Accident insurance (UVG/LAA)',
        aliases: ['UVG', 'LAA', 'Suva', 'occupational accident', 'non-occupational accident', 'work accident'],
        short: 'Compulsory insurance for employees that pays for treatment and part of the salary after an accident.',
        long: 'Your employer must insure you under the Accident Insurance Act (UVG/LAA). From eight hours of work a week for that employer, leisure accidents are covered too; below that, only occupational accidents, including the commute. Treatment is reimbursed with no deductible or co-payment, and you receive 80% of your salary from the 3rd day after the accident. If you are neither employed nor registered as unemployed, your compulsory health insurance generally covers accidents.'
    },
    unemploymentInsurance: {
        name: 'Unemployment insurance (ALV/AC)',
        aliases: ['ALV', 'AC', 'unemployment', 'unemployment benefit', 'insured salary', 'RAV', 'ORP', 'unemployment fund'],
        short: 'Insurance that pays employees who lose their job part of their former salary.',
        long: 'In principle, you must have been employed for at least 12 months in the last two years and register with the regional employment centre (RAV/ORP), at the latest on the first day for which you claim benefit. It generally equals 70% of the insured salary, or 80% in some cases, for example with dependent children. How long it is paid depends mainly on your age and the number of months of contributions. The contribution is deducted from your salary.'
    },
    salaryCertificate: {
        name: 'Salary certificate',
        aliases: ['wage certificate', 'annual salary statement', 'Lohnausweis', 'certificat de salaire', 'salary statement'],
        short: 'Yearly form certifying everything your employer paid you, to be used for your tax return.',
        long: 'It shows your salary, but also the other benefits and allowances you received. The employer must give you one each year, usually before the end of January; with two jobs during the year, you receive two. In several cantons, the employer sends it directly to the tax authorities. If it is missing or contains a mistake, ask the employer for a new one.'
    },
    sickPay: {
        name: 'Daily sickness allowance',
        aliases: ['sick pay', 'daily allowance insurance', 'daily sickness benefits', 'loss of earnings insurance', 'sick leave'],
        short: 'Optional insurance that replaces part of your salary when illness prevents you from working.',
        long: 'Employers very often take it out for their staff, although the law does not require it; the amount and duration depend on the contract. Without it, the employer must still pay the salary for a limited time: in principle three weeks in the first year of service, then longer depending on length of service. Your contract or the company rules state what applies.'
    },
    grossNetSalary: {
        name: 'Gross and net salary',
        aliases: ['gross salary', 'net salary', 'gross pay', 'net pay', 'take-home pay', 'social security contributions', 'payslip'],
        short: 'Gross is your salary before deductions; net is what remains once social contributions have been deducted.',
        long: 'Your share of the state social insurances (old age, invalidity, loss of earnings, unemployment), of non-occupational accident insurance and of the 2nd pillar is deducted. Example: 6000 francs gross minus 800 francs of contributions gives 5200 francs net. The net salary on the salary certificate is entered in the tax return. The amount paid into your account may be lower, for example if tax at source is deducted as well.'
    },
    /* ── Logement ── */
    amortization: {
        name: 'Direct and indirect amortisation',
        aliases: ['amortisation', 'amortization', 'mortgage repayment', 'indirect amortisation', 'paying off a mortgage', 'pledging'],
        short: 'Repayment of part of the mortgage: directly to the bank, or through savings that are pledged.',
        long: 'With direct amortisation, the debt falls with each payment. With indirect amortisation, you pay the money into a pledged pillar 3a account, for example, and the debt stays the same in the meantime. Under the banks’ rules recognised by the supervisory authority (FINMA), the debt must fall to two thirds of the property value used by the bank within 15 years at most. Example: for a value of 900,000 francs, it must come down to 600,000 francs.'
    },
    chargesStatement: {
        name: 'Service charges statement',
        aliases: ['service charges', 'additional costs', 'utilities', 'heating bill', 'Nebenkosten', 'ancillary costs', 'charges'],
        short: 'Statement comparing the charges you paid in advance with the real costs of heating, hot water and other services.',
        long: 'Service charges come on top of the rent. If you pay them “on account”, meaning in advance, the landlord must provide a detailed statement at least once a year. Example: with 1800 francs paid in advance and real costs of 1950 francs, 150 francs remain to be paid; in the opposite case, you get money back. You only owe the costs set out in the lease, and you may ask to see the bills.'
    },
    rentDeposit: {
        name: 'Rental deposit',
        aliases: ['security deposit', 'deposit', 'rental deposit account', 'rent guarantee', 'Mietkaution'],
        short: 'Money paid at the start of a lease into a special bank account in your name, as security for the landlord.',
        long: 'Also called a security deposit, it cannot exceed three months’ rent for a home: at most 4500 francs for a rent of 1500 francs. When you leave the home, you get it back with interest. The bank releases it with the agreement of both parties; if the landlord has started no legal or debt enforcement proceedings within one year of the end of the lease, you can have it returned without the landlord’s agreement.'
    },
    mortgageRanks: {
        name: 'First and second mortgage',
        aliases: ['mortgage', '1st mortgage', '2nd mortgage', 'home loan', 'own capital', 'down payment', 'equity'],
        short: 'The two parts of a home loan: the first covers up to about 65% of the property’s value, the second up to 80%.',
        long: 'The bank lends the money in return for interest and takes the property as security. The second part is riskier for the bank, so most banks charge a higher rate. The rest comes from your own capital, generally at least 20% of the price, part of which must come from sources other than your pension fund. Example for a property of 800,000 francs: 520,000 francs as a first mortgage, 120,000 francs as a second mortgage and 160,000 francs of your own capital.'
    },
    saron: {
        name: 'SARON',
        aliases: ['Swiss Average Rate Overnight', 'money market rate', 'SARON mortgage', 'variable-rate mortgage', 'policy rate'],
        short: 'Very short-term interest rate in Swiss francs, used as a reference for some variable-rate mortgages.',
        long: 'The name stands for “Swiss Average Rate Overnight”: it is based on secured loans that banks make to each other for one night. The Swiss National Bank (SNB) keeps it close to its policy rate. When the SNB changes that rate, the interest on a SARON mortgage therefore changes too, up or down. A fixed-rate mortgage, by contrast, keeps the same rate for its whole term.'
    },
    referenceRate: {
        name: 'Mortgage reference rate',
        aliases: ['reference interest rate', 'reference rate', 'rent reduction', 'rent increase', 'rent adjustment'],
        short: 'Official rate, derived from the average mortgage rate in Switzerland, used to adjust rents.',
        long: 'It is published every three months, rounded to the nearest quarter of a per cent, and applies throughout Switzerland. If it falls, you can in principle ask for a rent reduction; if it rises, the landlord may increase the rent. The effect depends on each lease, because other factors such as inflation also count, and it concerns only the rent without service charges. It is not the policy rate of the Swiss National Bank.'
    },
    /* ── Banque et paiements ── */
    ebill: {
        name: 'eBill',
        aliases: ['e-bill', 'electronic bill', 'online invoice', 'standing approval', 'e-banking bill', 'digital invoice'],
        short: 'Service that sends your bills straight to your online banking, where you check them and approve payment.',
        long: 'You find the amount, the due date and the bill as a PDF there, without going through e-mail. Nothing is paid without your approval, unless you have set up a standing approval. This is the difference from a direct debit, where the company debits your account itself. Receiving bills is free; you need online banking with a bank that offers eBill, and you must activate the service.'
    },
    debtRegister: {
        name: 'Debt enforcement register extract',
        aliases: [
            'debt collection extract',
            'debt register',
            'Betreibungsauszug',
            'debt enforcement office',
            'debt enforcement',
            'credit check'
        ],
        short: 'Official document stating whether debt enforcement proceedings have been opened against you in the last five years.',
        long: 'Debt enforcement is the official procedure by which a person or company claims money you owe. The extract is often requested to rent a home, obtain a loan or a leasing contract, or apply for Swiss citizenship. You order it from the debt enforcement office, with a copy of your ID. An entry is deleted five years after the proceedings end; before that, the creditor can withdraw it and the office corrects mistakes.'
    },
    iban: {
        name: 'IBAN',
        aliases: ['account number', 'bank details', 'QR-IBAN', 'International Bank Account Number', 'IID'],
        short: 'International number of a bank account, given to receive a payment and entered to make one.',
        long: 'In Switzerland it has 21 characters: CH, two check digits, five digits for the bank and twelve characters for the account. It is used for transfers within Switzerland and abroad. The check digits help to spot a typing mistake but do not prove that the account exists. The QR-IBAN, of the same length, is a variant reserved for QR-bills that carry a reference.'
    },
    qrBill: {
        name: 'QR-bill',
        aliases: ['QR invoice', 'QR code', 'Swiss QR Code', 'payment slip', 'inpayment slip', 'payment part', 'receipt'],
        short: 'Swiss bill with a QR code that contains all the information needed for payment.',
        long: 'It consists of a receipt and a payment part. To pay, you scan the code with your bank’s app or in online banking; you can also pay at a post office counter or send a payment order to the bank by post. Introduced on 30 June 2020, it replaced the red and orange payment slips, which were withdrawn on 30 September 2022.'
    },
    camt053: {
        name: 'camt.053 statement',
        aliases: ['camt.053', 'camt053', 'camt file', 'electronic account statement', 'XML statement', 'ISO 20022', 'bank import'],
        short: 'Electronic account statement supplied by your bank, in a format that applications can read.',
        long: 'The name comes from the international standard ISO 20022, which sets the form of bank messages. The camt.053 gives the entries of an account; the camt.052 shows movements during the day and the camt.054 announces debits and credits, but not all banks offer these last two. Example: you download it from your online banking, then import it into a budgeting application.'
    }
};

export default texts;
