// Configuration centrale de l'application Plan-guide CCMVR 2026-2032 (v5.0)
window.CCMVR_CONFIG = (function () {
    const SUPABASE_URL = 'https://bnloivgpihtsxydjkgyc.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_fbKnhaRTGyEX-5efiKHpuQ_PngXFvvt';

    const COMMUNES = [
        'Bas-en-Basset',
        'Beauzac',
        'Boisset',
        "La Chapelle-d'Aurec",
        'Les Villettes',
        'Malvalette',
        'Monistrol-sur-Loire',
        'Saint-André-de-Chalencon',
        'Saint-Pal-de-Chalencon',
        'Saint-Pal-de-Mons',
        'Sainte-Sigolène',
        'Solignac-sous-Roche',
        'Tiranges',
        'Valprivas'
    ];

    const THEMATIQUES = [
        { id: 'eau_assainissement', label: 'Eau Assainissement', shortLabel: 'Eau & Ass.', icon: '💧', color: '#0284c7' },
        { id: 'environnement_energie', label: 'Environnement-Énergie', shortLabel: 'Env. & Énergie', icon: '🌿', color: '#65a30d' },
        { id: 'enfance_jeunesse_solidarite', label: 'Enfance jeunesse et solidarité', shortLabel: 'Enfance & Solid.', icon: '🤝', color: '#ea8e00' },
        { id: 'sport_culture', label: 'Sport et culture', shortLabel: 'Sport & Culture', icon: '🎭', color: '#e4093b' },
        { id: 'mobilite', label: 'Mobilité', shortLabel: 'Mobilité', icon: '🚲', color: '#0d9488' },
        { id: 'economie', label: 'Économie', shortLabel: 'Économie', icon: '🏭', color: '#42396b' },
        { id: 'tourisme', label: 'Tourisme', shortLabel: 'Tourisme', icon: '🥾', color: '#d97706' },
        { id: 'gemapi', label: 'GEMAPI', shortLabel: 'GEMAPI', icon: '🏞️', color: '#2563eb' },
        { id: 'batiment_travaux', label: 'Bâtiment-Travaux', shortLabel: 'Bâtiment-Travaux', icon: '🏗️', color: '#475569' },
        { id: 'dechets', label: 'Déchets', shortLabel: 'Déchets', icon: '♻️', color: '#16a34a' },
        { id: 'cooperation_mutualisation', label: 'Coopération-mutualisation', shortLabel: 'Coopération', icon: '🔗', color: '#7c3aed' },
        { id: 'logement_pvd', label: 'Logement-PVD', shortLabel: 'Logement-PVD', icon: '🏘️', color: '#db2777' }
    ];

    const PRIMARY_ADMIN_EMAIL = 'admin@ccmvr.fr';

    const PHASES_META = {
        1: {
            num: 1,
            short: 'Étape 1',
            deadline: 'Jusqu’au 15/02',
            title: 'Instance municipale',
            desc: 'Chaque commune crée de 0 à 3 fiches action par thématique (sans classement ni adhésion).',
            badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-200'
        },
        2: {
            num: 2,
            short: 'Étape 2',
            deadline: 'Jusqu’au 31/03',
            title: 'Commission EPCI',
            desc: 'Chaque commission examine les fiches communales, mesure le taux d’adhésion (%) et retient automatiquement de 0 à 3 actions.',
            badgeClass: 'bg-amber-100 text-amber-900 border-amber-200'
        },
        3: {
            num: 3,
            short: 'Étape 3',
            deadline: 'Jusqu’au 15/05',
            title: 'Analyse de faisabilité',
            desc: 'Partenariat techniciens & élus (accès réservé à l’Administration) : compétence EPCI, faisabilité financière, avis technicien et décision politique finale des élus.',
            badgeClass: 'bg-sky-100 text-sky-900 border-sky-200'
        },
        4: {
            num: 4,
            short: 'Étape 4',
            deadline: 'À partir du 15/05',
            title: 'Plan de mandat définitif',
            desc: 'Consultation libre des 0 à 3 axes retenus par thématique et de la frise chronologique 2026–2032.',
            badgeClass: 'bg-rose-100 text-rose-900 border-rose-200'
        }
    };

    const DISPOSITIF_ETAPES = [
        {
            num: 1,
            title: 'Instance municipale',
            period: 'Jusqu’au 15/02',
            actor: 'Chaque commune',
            desc: '0 à 3 fiches par thématique',
            colorClass: 'border-indigo-200 bg-indigo-50/60',
            badgeClass: 'bg-ccmvr_indigo text-white',
            pillClass: 'bg-indigo-100 text-indigo-900'
        },
        {
            num: 2,
            title: 'Commission EPCI',
            period: 'Jusqu’au 31/03',
            actor: 'Chaque commission',
            desc: 'Adhésion (%) · 0 à 3 actions',
            colorClass: 'border-amber-200 bg-amber-50/70',
            badgeClass: 'bg-ccmvr_orange text-white',
            pillClass: 'bg-amber-100 text-amber-900'
        },
        {
            num: 3,
            title: 'Analyse de faisabilité',
            period: 'Jusqu’au 15/05',
            actor: 'Techniciens & élus',
            desc: 'Compétence & faisabilité',
            colorClass: 'border-sky-200 bg-sky-50/70',
            badgeClass: 'bg-sky-600 text-white',
            pillClass: 'bg-sky-100 text-sky-900'
        },
        {
            num: 4,
            title: 'Plan de mandat',
            period: 'À partir du 15/05',
            actor: 'Accès libre',
            desc: '0 à 3 axes & frise 2026–2032',
            colorClass: 'border-rose-200 bg-rose-50/60',
            badgeClass: 'bg-ccmvr_framboise text-white',
            pillClass: 'bg-rose-100 text-rose-900'
        }
    ];

    const PORTEE_OPTIONS = [
        { value: 'notre_commune', label: 'Notre commune', desc: 'Action localisée sur notre territoire communal' },
        { value: 'plusieurs_communes', label: 'Plusieurs communes', desc: 'Projet mutualisé entre 2 communes ou plus' },
        { value: 'toutes_communes', label: 'Toutes les communes', desc: 'Action d’intérêt communautaire à l’échelle CCMVR' }
    ];

    const COUT_INVESTISSEMENT = [
        { value: '< 50 k€', label: '< 50 k€', hint: 'Petit équipement / étude', minK: 0, maxK: 50, midK: 25 },
        { value: '50 à 200 k€', label: '50 à 200 k€', hint: 'Projet structurant moyen', minK: 50, maxK: 200, midK: 125 },
        { value: '> 200 k€', label: '> 200 k€', hint: 'Opération majeure / PPI', minK: 200, maxK: 400, midK: 300 },
        { value: 'Je ne sais pas', label: 'Je ne sais pas', hint: 'À chiffrer avec les services', minK: 0, maxK: 0, midK: 0 }
    ];

    const COUT_FONCTIONNEMENT = [
        { value: 'Aucun', label: 'Aucun', hint: 'Pas de charge récurrente', midK: 0 },
        { value: '< 10 k€', label: '< 10 k€ / an', hint: 'Entretien ou gestion légère', midK: 5 },
        { value: '10 à 50 k€', label: '10 à 50 k€ / an', hint: 'Animation / maintenance', midK: 30 },
        { value: '> 50 k€', label: '> 50 k€ / an', hint: 'Service dédié / ETP', midK: 65 },
        { value: 'Je ne sais pas', label: 'Je ne sais pas', hint: 'À estimer en commission', midK: 0 }
    ];

    const FINANCEMENTS_SUGGESTIONS = [
        'DETR (État)',
        'DSIL (État)',
        'Département 43',
        'Région AuRA',
        'Fonds Vert',
        'Agence de l’Eau',
        'CAF / MSA',
        'Europe / LEADER',
        'Autofinancement / Recettes'
    ];

    const ACTEURS_OPTIONS = [
        'Communes',
        'Habitants',
        'Entreprises',
        'Associations',
        'Autres'
    ];

    const ECHEANCES = [
        { value: '2026-2028', short: '2026-2028', label: '2026-2028', badge: '2026–2028' },
        { value: '2029-2030', short: '2029-2030', label: '2029-2030', badge: '2029–2030' },
        { value: '2031-2032', short: '2031-2032', label: '2031-2032', badge: '2031–2032' }
    ];

    const ENJEUX_CCMVR = ['Éthique', 'Ambition', 'Conviction', 'Exigence'];
    const AVIS_TECHNICIEN = ['Favorable', 'Favorable sous réserve', 'Défavorable'];
    const DECISIONS_COMMISSION = ['Retenue', 'Retenue sous réserve', 'Non retenue'];

    const PUBLICS_CIBLES = [
        'Tous les habitants',
        'Familles / Enfance / Jeunesse',
        'Seniors / Publics fragiles',
        'Communes / Services publics',
        'Entreprises / Commerces / Agriculture',
        'Associations / Sport & Culture',
        'Visiteurs / Touristes',
        'Autre (préciser)'
    ];

    const BESOINS_TYPES = [
        'Créer un nouvel équipement ou service',
        'Rénover / moderniser / sécuriser l’existant',
        'Mutualiser des moyens entre communes',
        'Transition écologique / énergie / eau',
        'Attractivité économique / emploi / tourisme',
        'Mobilité / déplacements / accessibilité',
        'Lien social / solidarité / culture / sport',
        'Autre (préciser)'
    ];

    function getThemeById(id) {
        return THEMATIQUES.find(t => t.id === id) || { id, label: id, shortLabel: id, icon: '📌', color: '#42396b' };
    }

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatPortee(portee, communes) {
        if (portee === 'toutes_communes') return 'Toutes les communes (14)';
        if (portee === 'plusieurs_communes') {
            return (communes && communes.length)
                ? `Plusieurs communes (${communes.join(', ')})`
                : 'Plusieurs communes';
        }
        return 'Notre commune';
    }

    const FR_STOPWORDS = new Set([
        'les', 'des', 'une', 'pour', 'avec', 'dans', 'sur', 'par', 'aux', 'qui', 'que',
        'est', 'sont', 'etre', 'avoir', 'faire', 'plus', 'moins', 'tout', 'tous', 'toute',
        'toutes', 'cette', 'ces', 'son', 'ses', 'leur', 'leurs', 'nos', 'vos', 'notre',
        'votre', 'commune', 'communes', 'territoire', 'ccmvr', 'action', 'projet', 'mise',
        'place', 'entre', 'afin', 'vers', 'chez', 'sans', 'sous', 'bien', 'tres'
    ]);

    function normalizeForMatch(str) {
        return String(str || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/œ/gi, 'oe')
            .replace(/æ/gi, 'ae')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim();
    }

    function tokenizeFrench(str) {
        const norm = normalizeForMatch(str);
        if (!norm) return new Set();
        const tokens = norm.split(/\s+/).filter(w => w.length >= 3 && !FR_STOPWORDS.has(w));
        return new Set(tokens);
    }

    function jaccardSet(setA, setB) {
        if (!setA.size || !setB.size) return 0;
        let inter = 0;
        setA.forEach(t => { if (setB.has(t)) inter++; });
        if (inter === 0) return 0;
        const union = setA.size + setB.size - inter;
        return inter / union;
    }

    function computeSimilarity(propA, propB) {
        const titleA = tokenizeFrench(propA.intitule || '');
        const titleB = tokenizeFrench(propB.intitule || '');
        const descA = tokenizeFrench(`${propA.intitule || ''} ${propA.description || ''}`);
        const descB = tokenizeFrench(`${propB.intitule || ''} ${propB.description || ''}`);
        const simTitle = jaccardSet(titleA, titleB);
        const simDesc = jaccardSet(descA, descB);
        return Math.round(((simTitle * 2 + simDesc) / 3) * 100);
    }

    function parseBesoinPublics(str) {
        const raw = String(str || '').trim();
        const m = raw.match(/^Public\s*:\s*(.+?)\s*\|\s*Besoin\s*:\s*(.+?)(?:\s+—\s+(.+))?$/);
        if (m) {
            return {
                publicCible: m[1].trim(),
                typeBesoin: m[2].trim(),
                precision: (m[3] || '').trim()
            };
        }
        return {
            publicCible: 'Saisie libre (antérieure)',
            typeBesoin: 'Saisie libre (antérieure)',
            precision: raw
        };
    }

    return {
        SUPABASE_URL,
        SUPABASE_KEY,
        PRIMARY_ADMIN_EMAIL,
        COMMUNES,
        THEMATIQUES,
        PHASES_META,
        DISPOSITIF_ETAPES,
        PORTEE_OPTIONS,
        COUT_INVESTISSEMENT,
        COUT_FONCTIONNEMENT,
        FINANCEMENTS_SUGGESTIONS,
        ACTEURS_OPTIONS,
        ECHEANCES,
        ENJEUX_CCMVR,
        AVIS_TECHNICIEN,
        DECISIONS_COMMISSION,
        PUBLICS_CIBLES,
        BESOINS_TYPES,
        MAX_FICHES_PAR_COMMUNE: 3,
        MAX_SELECTION_COMMISSION: 3,
        getThemeById,
        escapeHtml,
        formatPortee,
        normalizeForMatch,
        tokenizeFrench,
        computeSimilarity,
        parseBesoinPublics
    };
})();
