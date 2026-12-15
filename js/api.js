// Couche d'accès Supabase (RPC sécurisées v4.0 + Auth/CRUD Admin)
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

    async function updateMyProposition(payload) {
        return await callRpc('mandat2027_update_my_proposition', {
            p_commune: payload.commune,
            p_thematique: payload.thematique,
            p_elu_id: payload.elu_id,
            p_proposition_id: payload.proposition_id,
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

    async function deleteMyProposition(commune, thematique, eluId, propositionId) {
        return await callRpc('mandat2027_delete_my_proposition', {
            p_commune: commune,
            p_thematique: thematique,
            p_elu_id: eluId,
            p_proposition_id: propositionId
        });
    }

    async function verifyCommuneCode(commune, code) {
        return await callRpc('mandat2027_verify_commune_code', {
            p_commune: commune,
            p_code: code || ''
        });
    }

    async function getCommunePhase2Catalog(commune, thematique, code) {
        return await callRpc('mandat2027_get_commune_phase2_catalog', {
            p_commune: commune,
            p_thematique: thematique,
            p_code: code || ''
        });
    }

    async function setCommuneVote(commune, thematique, code, propositionId, voix) {
        return await callRpc('mandat2027_commune_set_votes', {
            p_commune: commune,
            p_thematique: thematique,
            p_code: code || '',
            p_proposition_id: propositionId,
            p_voix: voix === '' || voix === null || voix === undefined ? null : Number(voix)
        });
    }

    async function setCommuneVoteDetail(commune, thematique, code, propositionId, pour, contre, abstention, validePar) {
        return await callRpc('mandat2027_commune_set_vote_detail', {
            p_commune: commune,
            p_thematique: thematique,
            p_code: code || '',
            p_proposition_id: propositionId,
            p_pour: pour === '' || pour === null || pour === undefined ? null : Number(pour),
            p_contre: contre === '' || contre === null || contre === undefined ? null : Number(contre),
            p_abstention: abstention === '' || abstention === null || abstention === undefined ? null : Number(abstention),
            p_valide_par: validePar || ''
        });
    }

    async function communeCreateOrMergeAction(payload) {
        return await callRpc('mandat2027_commune_create_or_merge_action', {
            p_commune: payload.commune,
            p_thematique: payload.thematique,
            p_code: payload.code || '',
            p_elu_id: payload.elu_id || null,
            p_intitule: payload.intitule,
            p_description: payload.description,
            p_besoin_publics: payload.besoin_publics,
            p_portee_communes: payload.portee_communes || 'notre_commune',
            p_communes_concernees: payload.communes_concernees || [],
            p_cout_investissement: payload.cout_investissement || 'Je ne sais pas',
            p_cout_fonctionnement: payload.cout_fonctionnement || 'Je ne sais pas',
            p_financements: payload.financements || '',
            p_acteurs_associer: payload.acteurs_associer || [],
            p_acteurs_autres: payload.acteurs_autres || '',
            p_echeance: payload.echeance || 'Milieu de mandat (2028-2029)',
            p_indicateurs: payload.indicateurs || '',
            p_voix_assemblee: payload.voix_assemblee === '' || payload.voix_assemblee === null || payload.voix_assemblee === undefined ? null : Number(payload.voix_assemblee),
            p_source_ids: payload.source_ids || []
        });
    }

    async function saveCommuneBasket(commune, thematique, code, propositionIds, validePar) {
        return await callRpc('mandat2027_save_commune_basket', {
            p_commune: commune,
            p_thematique: thematique,
            p_code: code || '',
            p_proposition_ids: propositionIds,
            p_valide_par: validePar || ''
        });
    }

    async function verifyCommissionCode(thematique, code) {
        return await callRpc('mandat2027_verify_commission_code', {
            p_thematique: thematique,
            p_code: code || ''
        });
    }

    async function getCommissionSession(thematique, eluId, code) {
        return await callRpc('mandat2027_get_commission_session', {
            p_thematique: thematique,
            p_elu_id: eluId,
            p_code: code || ''
        });
    }

    async function castCommissionVote(eluId, propositionId, vote, code) {
        return await callRpc('mandat2027_cast_commission_vote', {
            p_elu_id: eluId,
            p_proposition_id: propositionId,
            p_vote: vote,
            p_code: code || ''
        });
    }

    async function commissionSaveArbitrage(payload) {
        return await callRpc('mandat2027_commission_save_arbitrage', {
            p_thematique: payload.thematique,
            p_code: payload.code || '',
            p_proposition_id: payload.proposition_id,
            p_voix_pour: payload.voix_pour === '' || payload.voix_pour === null || payload.voix_pour === undefined ? null : Number(payload.voix_pour),
            p_voix_contre: payload.voix_contre === '' || payload.voix_contre === null || payload.voix_contre === undefined ? null : Number(payload.voix_contre),
            p_voix_abstention: payload.voix_abstention === '' || payload.voix_abstention === null || payload.voix_abstention === undefined ? null : Number(payload.voix_abstention),
            p_retenue_top3: Boolean(payload.retenue_top3),
            p_est_competence: payload.est_competence || '',
            p_enjeux_servis: payload.enjeux_servis || [],
            p_coherent_financier: payload.coherent_financier || '',
            p_decision: payload.decision || '',
            p_indicateurs_valides: payload.indicateurs_valides || '',
            p_commentaire: payload.commentaire || ''
        });
    }

    async function commissionReorderTop3(thematique, code, orderedIds) {
        return await callRpc('mandat2027_commission_reorder_top3', {
            p_thematique: thematique,
            p_code: code || '',
            p_ordered_ids: orderedIds || []
        });
    }

    async function commissionCreateOrMergeAction(payload) {
        return await callRpc('mandat2027_commission_create_or_merge_action', {
            p_thematique: payload.thematique,
            p_code: payload.code || '',
            p_elu_id: payload.elu_id || null,
            p_intitule: payload.intitule,
            p_description: payload.description,
            p_besoin_publics: payload.besoin_publics,
            p_portee_communes: payload.portee_communes || 'toutes_communes',
            p_communes_concernees: payload.communes_concernees || [],
            p_cout_investissement: payload.cout_investissement || 'Je ne sais pas',
            p_cout_fonctionnement: payload.cout_fonctionnement || 'Je ne sais pas',
            p_financements: payload.financements || '',
            p_acteurs_associer: payload.acteurs_associer || [],
            p_acteurs_autres: payload.acteurs_autres || '',
            p_echeance: payload.echeance || 'Milieu de mandat (2028-2029)',
            p_indicateurs: payload.indicateurs || '',
            p_voix_pour: payload.voix_pour === '' || payload.voix_pour === null || payload.voix_pour === undefined ? null : Number(payload.voix_pour),
            p_source_ids: payload.source_ids || []
        });
    }

    async function getMySummary(commune, eluId) {
        return await callRpc('mandat2027_get_my_summary', {
            p_commune: commune,
            p_elu_id: eluId
        });
    }

    async function getCommissionPublicTop3(thematique) {
        return await callRpc('mandat2027_get_commission_public_top3', {
            p_thematique: thematique
        });
    }

    async function getPlanMandatDefinitif() {
        return await callRpc('mandat2027_get_plan_mandat_definitif');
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
        const [cfgRes, elusRes, propsRes, soutiensRes, paniersRes, votesCommRes, arbRes, commCodesRes, commissionCodesRes] = await Promise.all([
            sb.from('mandat2027_config').select('*').eq('id', 'global').maybeSingle(),
            sb.from('mandat2027_elus').select('*').order('commune', { ascending: true }).order('nom', { ascending: true }),
            sb.from('mandat2027_propositions').select('*').order('created_at', { ascending: false }),
            sb.from('mandat2027_soutiens_p1').select('*'),
            sb.from('mandat2027_paniers_communes').select('*').order('commune', { ascending: true }).order('rang', { ascending: true }),
            sb.from('mandat2027_votes_commission').select('*'),
            sb.from('mandat2027_arbitrages_commission').select('*'),
            sb.from('mandat2027_commune_codes').select('*').order('commune', { ascending: true }),
            sb.from('mandat2027_commission_codes').select('*').order('thematique', { ascending: true })
        ]);

        const errs = [cfgRes, elusRes, propsRes, soutiensRes, paniersRes, votesCommRes, arbRes, commCodesRes, commissionCodesRes]
            .map(r => r.error)
            .filter(Boolean);
        if (errs.length > 0) throw normalizeError(errs[0]);

        return {
            config: cfgRes.data || { id: 'global', mode_pilotage: 'manuel', phase_globale: 1, phase_overrides: {}, commission_live_open: false },
            elus: elusRes.data || [],
            propositions: propsRes.data || [],
            soutiens_p1: soutiensRes.data || [],
            paniers_communes: paniersRes.data || [],
            votes_commission: votesCommRes.data || [],
            arbitrages_commission: arbRes.data || [],
            commune_codes: commCodesRes.data || [],
            commission_codes: commissionCodesRes.data || []
        };
    }

    async function updateCommuneCodeAdmin(commune, code) {
        const sb = getClient();
        const { data, error } = await sb
            .from('mandat2027_commune_codes')
            .update({ code_acces: code.trim().toUpperCase(), updated_at: new Date().toISOString() })
            .eq('commune', commune)
            .select()
            .single();
        if (error) throw normalizeError(error);
        return data;
    }

    async function updateCommissionCodeAdmin(thematique, code) {
        const sb = getClient();
        const { data, error } = await sb
            .from('mandat2027_commission_codes')
            .update({ code_acces: code.trim().toUpperCase(), updated_at: new Date().toISOString() })
            .eq('thematique', thematique)
            .select()
            .single();
        if (error) throw normalizeError(error);
        return data;
    }

    async function rotateAllCodesAdmin() {
        return await callRpc('mandat2027_admin_rotate_all_codes');
    }

    async function seedTestDataAdmin() {
        return await callRpc('mandat2027_admin_seed_test_data');
    }

    async function clearTestDataAdmin() {
        return await callRpc('mandat2027_admin_clear_test_data');
    }

    async function resetAllDataAdmin(confirmation) {
        return await callRpc('mandat2027_admin_reset_all_data', {
            p_confirmation: confirmation
        });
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

    async function saveCommuneBasketAdmin(commune, thematique, propositionIds, validePar) {
        return await callRpc('mandat2027_admin_save_commune_basket', {
            p_commune: commune,
            p_thematique: thematique,
            p_proposition_ids: propositionIds,
            p_valide_par: validePar || 'Saisie Admin'
        });
    }

    return {
        getPhasesState,
        upsertElu,
        getUserOverview,
        getPhase1Mine,
        addProposition,
        updateMyProposition,
        deleteMyProposition,
        verifyCommuneCode,
        getCommunePhase2Catalog,
        setCommuneVote,
        setCommuneVoteDetail,
        communeCreateOrMergeAction,
        saveCommuneBasket,
        verifyCommissionCode,
        getCommissionSession,
        castCommissionVote,
        commissionSaveArbitrage,
        commissionReorderTop3,
        commissionCreateOrMergeAction,
        getMySummary,
        getCommissionPublicTop3,
        getPlanMandatDefinitif,
        signInAdmin,
        signOutAdmin,
        fetchAllAdminData,
        saveConfigAdmin,
        updateCommuneCodeAdmin,
        updateCommissionCodeAdmin,
        rotateAllCodesAdmin,
        seedTestDataAdmin,
        clearTestDataAdmin,
        resetAllDataAdmin,
        mergePropositionsAdmin,
        restorePropositionAdmin,
        updatePropositionAdmin,
        deletePropositionAdmin,
        upsertArbitrageAdmin,
        saveCommuneBasketAdmin
    };
})();
