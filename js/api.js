// Couche d'accès Supabase (RPC sécurisées v5.0 + Auth/CRUD Admin)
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
        if (code === 'PGRST202' || code === '42P01' || /Could not find the function|relation .* does not exist/i.test(msg) || (code === '42883' && /mandat2027_/i.test(msg))) {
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

    // --- Parcours Public (Étapes 1, 2 et 4) ---
    async function getPhasesState() {
        return await callRpc('mandat2027_get_phases_state');
    }

    async function verifyCommuneCode(commune, code) {
        return await callRpc('mandat2027_verify_commune_code', {
            p_commune: commune,
            p_code: code || ''
        });
    }

    async function verifyCommissionGlobalCode(code) {
        return await callRpc('mandat2027_verify_commission_global_code', {
            p_code: code || ''
        });
    }

    async function getCommuneOverview(commune, code) {
        return await callRpc('mandat2027_get_commune_overview', {
            p_commune: commune,
            p_code: code || ''
        });
    }

    async function getCommuneThemeFiches(commune, thematique, code) {
        return await callRpc('mandat2027_get_commune_theme_fiches', {
            p_commune: commune,
            p_thematique: thematique,
            p_code: code || ''
        });
    }

    async function communeAddFiche(payload) {
        return await callRpc('mandat2027_commune_add_fiche', {
            p_commune: payload.commune,
            p_thematique: payload.thematique,
            p_code: payload.code || '',
            p_rapporteur: payload.rapporteur || '',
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

    async function communeUpdateFiche(payload) {
        return await callRpc('mandat2027_commune_update_fiche', {
            p_commune: payload.commune,
            p_thematique: payload.thematique,
            p_code: payload.code || '',
            p_proposition_id: payload.proposition_id,
            p_rapporteur: payload.rapporteur || '',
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

    async function communeDeleteFiche(commune, thematique, code, propositionId) {
        return await callRpc('mandat2027_commune_delete_fiche', {
            p_commune: commune,
            p_thematique: thematique,
            p_code: code || '',
            p_proposition_id: propositionId
        });
    }

    async function getCommissionOverview(code) {
        return await callRpc('mandat2027_get_commission_overview', {
            p_code: code || ''
        });
    }

    async function getCommissionThemesPublic() {
        return await callRpc('mandat2027_get_commission_themes_public');
    }

    async function getCommissionSessionV2(thematique, code) {
        return await callRpc('mandat2027_get_commission_session_v2', {
            p_thematique: thematique,
            p_code: code || ''
        });
    }

    async function commissionSaveSessionMeta(thematique, code, dateCommission, nbPresents) {
        return await callRpc('mandat2027_commission_save_session_meta', {
            p_thematique: thematique,
            p_code: code || '',
            p_date_commission: dateCommission,
            p_nb_presents: Number(nbPresents)
        });
    }

    async function commissionSetAdhesion(thematique, code, propositionId, nbAdhesions) {
        return await callRpc('mandat2027_commission_set_adhesion', {
            p_thematique: thematique,
            p_code: code || '',
            p_proposition_id: propositionId,
            p_nb_adhesions: nbAdhesions === '' || nbAdhesions === null || nbAdhesions === undefined ? null : Number(nbAdhesions)
        });
    }

    async function commissionReorderTop3V2(thematique, code, orderedIds) {
        return await callRpc('mandat2027_commission_reorder_top3_v2', {
            p_thematique: thematique,
            p_code: code || '',
            p_ordered_ids: orderedIds || []
        });
    }

    async function commissionChooseTop3(thematique, code, chosenIds) {
        return await callRpc('mandat2027_commission_choose_top3', {
            p_thematique: thematique,
            p_code: code || '',
            p_chosen_ids: chosenIds || []
        });
    }

    async function commissionCreateOrMergeV2(payload) {
        return await callRpc('mandat2027_commission_create_or_merge_v2', {
            p_thematique: payload.thematique,
            p_code: payload.code || '',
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
            p_echeance: payload.echeance || '2029-2030',
            p_indicateurs: payload.indicateurs || '',
            p_nb_adhesions: payload.nb_adhesions === '' || payload.nb_adhesions === null || payload.nb_adhesions === undefined ? null : Number(payload.nb_adhesions),
            p_source_ids: payload.source_ids || []
        });
    }

    async function getPublicPlanOverview() {
        return await callRpc('mandat2027_get_public_plan_overview');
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
        const [cfgRes, propsRes, paniersRes, arbRes, commCodesRes, sessRes] = await Promise.all([
            sb.from('mandat2027_config').select('*').eq('id', 'global').maybeSingle(),
            sb.from('mandat2027_propositions').select('*').order('created_at', { ascending: false }),
            sb.from('mandat2027_paniers_communes').select('*').order('commune', { ascending: true }).order('rang', { ascending: true }),
            sb.from('mandat2027_arbitrages_commission').select('*'),
            sb.from('mandat2027_commune_codes').select('*').order('commune', { ascending: true }),
            sb.from('mandat2027_commission_sessions').select('*').order('thematique', { ascending: true })
        ]);

        const errs = [cfgRes, propsRes, paniersRes, arbRes, commCodesRes, sessRes]
            .map(r => r.error)
            .filter(Boolean);
        if (errs.length > 0) throw normalizeError(errs[0]);

        return {
            config: cfgRes.data || { id: 'global', mode_pilotage: 'manuel', phase_globale: 1, phase_overrides: {}, commission_access_code: '' },
            propositions: propsRes.data || [],
            paniers_communes: paniersRes.data || [],
            arbitrages_commission: arbRes.data || [],
            commune_codes: commCodesRes.data || [],
            commission_sessions: sessRes.data || []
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

    async function updateCommissionGlobalCodeAdmin(code) {
        return await saveConfigAdmin({ commission_access_code: code.trim().toUpperCase() });
    }

    async function upsertCommissionSessionAdmin(thematique, dateCommission, nbPresents) {
        const sb = getClient();
        const { data, error } = await sb
            .from('mandat2027_commission_sessions')
            .upsert({
                thematique,
                date_commission: dateCommission || null,
                nb_presents: nbPresents === '' || nbPresents === null || nbPresents === undefined ? null : Number(nbPresents),
                updated_at: new Date().toISOString()
            }, { onConflict: 'thematique' })
            .select()
            .single();
        if (error) throw normalizeError(error);
        return data;
    }

    async function recomputeCommissionTop3Admin(thematique) {
        return await callRpc('mandat2027_admin_recompute_top3', {
            p_thematique: thematique
        });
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

    return {
        getPhasesState,
        verifyCommuneCode,
        verifyCommissionGlobalCode,
        getCommuneOverview,
        getCommuneThemeFiches,
        communeAddFiche,
        communeUpdateFiche,
        communeDeleteFiche,
        getCommissionOverview,
        getCommissionThemesPublic,
        getCommissionSessionV2,
        commissionSaveSessionMeta,
        commissionSetAdhesion,
        commissionReorderTop3V2,
        commissionChooseTop3,
        commissionCreateOrMergeV2,
        getPublicPlanOverview,
        getCommissionPublicTop3,
        getPlanMandatDefinitif,
        signInAdmin,
        signOutAdmin,
        fetchAllAdminData,
        saveConfigAdmin,
        updateCommuneCodeAdmin,
        updateCommissionGlobalCodeAdmin,
        upsertCommissionSessionAdmin,
        recomputeCommissionTop3Admin,
        rotateAllCodesAdmin,
        seedTestDataAdmin,
        clearTestDataAdmin,
        resetAllDataAdmin,
        mergePropositionsAdmin,
        restorePropositionAdmin,
        updatePropositionAdmin,
        deletePropositionAdmin,
        upsertArbitrageAdmin
    };
})();
