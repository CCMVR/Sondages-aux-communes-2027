// Couche d'accès Supabase (RPC sécurisées côté Élus + CRUD/Auth côté Admin)
window.CCMVR_API = (function () {
    const { SUPABASE_URL, SUPABASE_KEY } = window.CCMVR_CONFIG;

    let client = null;
    function getClient() {
        if (!client) {
            if (!window.supabase || typeof window.supabase.createClient !== 'function') {
                throw new Error("La librairie Supabase n'a pas pu être chargée.");
            }
            client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        }
        return client;
    }

    function normalizeError(err) {
        if (!err) return new Error('Erreur inconnue.');
        const msg = err.message || err.error_description || String(err);
        const code = err.code || '';
        if (code === 'PGRST202' || code === '42P01' || code === '42883' || /Could not find the function|relation .* does not exist/i.test(msg)) {
            return new Error("La base de données n'est pas encore initialisée : exécutez le script supabase_mandat2027.sql dans Supabase SQL Editor.");
        }
        return new Error(msg);
    }

    async function callRpc(fnName, params) {
        const sb = getClient();
        const { data, error } = await sb.rpc(fnName, params);
        if (error) throw normalizeError(error);
        return data;
    }

    // --- Parcours Élu ---
    async function getElusCommune(commune) {
        return await callRpc('mandat2027_get_elus_commune', { p_commune: commune });
    }

    async function upsertElu(commune, prenom, nom) {
        const rows = await callRpc('mandat2027_upsert_elu', {
            p_commune: commune,
            p_prenom: prenom,
            p_nom: nom
        });
        return Array.isArray(rows) ? rows[0] : rows;
    }

    async function getCommuneOverview(commune, eluId) {
        return await callRpc('mandat2027_get_commune_overview', {
            p_commune: commune,
            p_elu_id: eluId
        });
    }

    async function getThemeData(commune, thematique, eluId) {
        return await callRpc('mandat2027_get_theme_data', {
            p_commune: commune,
            p_thematique: thematique,
            p_elu_id: eluId
        });
    }

    async function getMySummary(commune, eluId) {
        return await callRpc('mandat2027_get_my_summary', {
            p_commune: commune,
            p_elu_id: eluId
        });
    }

    async function addProposition(payload) {
        return await callRpc('mandat2027_add_proposition', {
            p_commune: payload.commune,
            p_thematique: payload.thematique,
            p_elu_id: payload.elu_id,
            p_intitule: payload.intitule,
            p_description: payload.description,
            p_besoin_publics: payload.besoin_publics,
            p_portee_communes: payload.portee_communes,
            p_communes_concernees: payload.communes_concernees || [],
            p_cout_investissement: payload.cout_investissement,
            p_cout_fonctionnement: payload.cout_fonctionnement,
            p_financements: payload.financements || '',
            p_acteurs_associer: payload.acteurs_associer || [],
            p_acteurs_autres: payload.acteurs_autres || '',
            p_echeance: payload.echeance,
            p_indicateurs: payload.indicateurs || ''
        });
    }

    async function adjustVote(eluId, propositionId, delta) {
        return await callRpc('mandat2027_adjust_vote', {
            p_elu_id: eluId,
            p_proposition_id: propositionId,
            p_delta: delta
        });
    }

    async function resetThemeVotes(eluId, thematique) {
        return await callRpc('mandat2027_reset_theme_votes', {
            p_elu_id: eluId,
            p_thematique: thematique
        });
    }

    // --- Administration ---
    async function signInAdmin(email, password) {
        const sb = getClient();
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw normalizeError(error);
        return data;
    }

    async function signOutAdmin() {
        const sb = getClient();
        await sb.auth.signOut();
    }

    async function fetchAllAdminData() {
        const sb = getClient();
        const [elusRes, propsRes, votesRes] = await Promise.all([
            sb.from('mandat2027_elus').select('*').order('commune', { ascending: true }).order('nom', { ascending: true }),
            sb.from('mandat2027_propositions').select('*').order('created_at', { ascending: false }),
            sb.from('mandat2027_votes').select('*')
        ]);

        if (elusRes.error) throw normalizeError(elusRes.error);
        if (propsRes.error) throw normalizeError(propsRes.error);
        if (votesRes.error) throw normalizeError(votesRes.error);

        return {
            elus: elusRes.data || [],
            propositions: propsRes.data || [],
            votes: votesRes.data || []
        };
    }

    async function updatePropositionAdmin(id, fields) {
        const sb = getClient();
        const { data, error } = await sb
            .from('mandat2027_propositions')
            .update(fields)
            .eq('id', id)
            .select()
            .single();
        if (error) throw normalizeError(error);
        return data;
    }

    async function deletePropositionAdmin(id) {
        const sb = getClient();
        const { error } = await sb
            .from('mandat2027_propositions')
            .delete()
            .eq('id', id);
        if (error) throw normalizeError(error);
    }

    return {
        getElusCommune,
        upsertElu,
        getCommuneOverview,
        getThemeData,
        getMySummary,
        addProposition,
        adjustVote,
        resetThemeVotes,
        signInAdmin,
        signOutAdmin,
        fetchAllAdminData,
        updatePropositionAdmin,
        deletePropositionAdmin
    };
})();
