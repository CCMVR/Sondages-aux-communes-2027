// Couche d'accès Supabase (RPC sécurisées v2 + Auth/CRUD Admin)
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
            return new Error("La base de données n'est pas encore à jour : exécutez le script supabase_mandat2027.sql dans Supabase SQL Editor.");
        }
        return new Error(msg);
    }

    async function callRpc(fnName, params) {
        const sb = getClient();
        const { data, error } = params ? await sb.rpc(fnName, params) : await sb.rpc(fnName);
        if (error) throw normalizeError(error);
        return data;
    }

    // --- Parcours Élus (Étapes 1, 2 et 3) ---
    async function getPhasesState() {
        return await callRpc('mandat2027_get_phases_state');
    }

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

    async function getUserOverview(commune, eluId) {
        return await callRpc('mandat2027_get_user_overview', {
            p_commune: commune,
            p_elu_id: eluId
        });
    }

    async function getPhase1Mine(commune, thematique, eluId) {
        return await callRpc('mandat2027_get_phase1_mine', {
            p_commune: commune,
            p_thematique: thematique,
            p_elu_id: eluId
        });
    }

    async function getTerritoryCatalog(thematique, eluId, commune) {
        return await callRpc('mandat2027_get_territory_catalog', {
            p_thematique: thematique,
            p_elu_id: eluId,
            p_commune: commune
        });
    }

    async function toggleSoutienP1(eluId, propositionId) {
        return await callRpc('mandat2027_toggle_soutien_p1', {
            p_elu_id: eluId,
            p_proposition_id: propositionId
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

    async function verifyCommuneCode(commune, code) {
        return await callRpc('mandat2027_verify_commune_code', {
            p_commune: commune,
            p_code: code
        });
    }

    async function saveCommuneBasket(commune, thematique, code, propositionIds, validePar) {
        return await callRpc('mandat2027_save_commune_basket', {
            p_commune: commune,
            p_thematique: thematique,
            p_code: code,
            p_proposition_ids: propositionIds,
            p_valide_par: validePar || ''
        });
    }

    async function getCommissionSession(thematique, eluId) {
        return await callRpc('mandat2027_get_commission_session', {
            p_thematique: thematique,
            p_elu_id: eluId
        });
    }

    async function castCommissionVote(eluId, propositionId, vote) {
        return await callRpc('mandat2027_cast_commission_vote', {
            p_elu_id: eluId,
            p_proposition_id: propositionId,
            p_vote: vote
        });
    }

    async function getMySummary(commune, eluId) {
        return await callRpc('mandat2027_get_my_summary', {
            p_commune: commune,
            p_elu_id: eluId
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
        const [cfgRes, codesRes, elusRes, propsRes, soutiensRes, paniersRes, votesCommRes, arbRes] = await Promise.all([
            sb.from('mandat2027_config').select('*').eq('id', 'global').maybeSingle(),
            sb.from('mandat2027_commune_codes').select('*').order('commune', { ascending: true }),
            sb.from('mandat2027_elus').select('*').order('commune', { ascending: true }).order('nom', { ascending: true }),
            sb.from('mandat2027_propositions').select('*').order('created_at', { ascending: false }),
            sb.from('mandat2027_soutiens_p1').select('*'),
            sb.from('mandat2027_paniers_communes').select('*').order('commune', { ascending: true }).order('rang', { ascending: true }),
            sb.from('mandat2027_votes_commission').select('*'),
            sb.from('mandat2027_arbitrages_commission').select('*')
        ]);

        const errs = [cfgRes, codesRes, elusRes, propsRes, soutiensRes, paniersRes, votesCommRes, arbRes]
            .map(r => r.error)
            .filter(Boolean);
        if (errs.length > 0) throw normalizeError(errs[0]);

        return {
            config: cfgRes.data || { id: 'global', mode_pilotage: 'manuel', phase_globale: 1, phase_overrides: {}, commission_live_open: false },
            commune_codes: codesRes.data || [],
            elus: elusRes.data || [],
            propositions: propsRes.data || [],
            soutiens_p1: soutiensRes.data || [],
            paniers_communes: paniersRes.data || [],
            votes_commission: votesCommRes.data || [],
            arbitrages_commission: arbRes.data || []
        };
    }

    async function saveConfigAdmin(fields) {
        const sb = getClient();
        const { data, error } = await sb
            .from('mandat2027_config')
            .update({ ...fields, updated_at: new Date().toISOString() })
            .eq('id', 'global')
            .select()
            .single();
        if (error) throw normalizeError(error);
        return data;
    }

    async function updateCommuneCodeAdmin(commune, codeAcces) {
        const sb = getClient();
        const { data, error } = await sb
            .from('mandat2027_commune_codes')
            .update({ code_acces: codeAcces.trim().toUpperCase(), updated_at: new Date().toISOString() })
            .eq('commune', commune)
            .select()
            .single();
        if (error) throw normalizeError(error);
        return data;
    }

    async function mergePropositionsAdmin(targetId, sourceIds) {
        return await callRpc('mandat2027_admin_merge_propositions', {
            p_target_id: targetId,
            p_source_ids: sourceIds
        });
    }

    async function restorePropositionAdmin(id) {
        const sb = getClient();
        const { error } = await sb
            .from('mandat2027_propositions')
            .update({ statut: 'active', merged_into_id: null })
            .eq('id', id);
        if (error) throw normalizeError(error);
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

    async function upsertArbitrageAdmin(payload) {
        const sb = getClient();
        const { data, error } = await sb
            .from('mandat2027_arbitrages_commission')
            .upsert({ ...payload, updated_at: new Date().toISOString() }, { onConflict: 'proposition_id' })
            .select()
            .single();
        if (error) throw normalizeError(error);
        return data;
    }

    return {
        getPhasesState,
        getElusCommune,
        upsertElu,
        getUserOverview,
        getPhase1Mine,
        getTerritoryCatalog,
        toggleSoutienP1,
        addProposition,
        verifyCommuneCode,
        saveCommuneBasket,
        getCommissionSession,
        castCommissionVote,
        getMySummary,
        signInAdmin,
        signOutAdmin,
        fetchAllAdminData,
        saveConfigAdmin,
        updateCommuneCodeAdmin,
        mergePropositionsAdmin,
        restorePropositionAdmin,
        updatePropositionAdmin,
        deletePropositionAdmin,
        upsertArbitrageAdmin
    };
})();
