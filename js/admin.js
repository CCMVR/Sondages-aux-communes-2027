// Tableau de bord Administrateur (v5.0) — Pilotage 4 étapes, Synthèse DGS, Fusion doublons, Séance Commission, Analyse de faisabilité & Exports
window.CCMVR_ADMIN = (function () {
    const CFG = window.CCMVR_CONFIG;
    const API = window.CCMVR_API;
    const MAP_UI = window.CCMVR_MAP_UI;
    const { escapeHtml } = CFG;

    const adm = {
        email: '',
        raw: {
            config: { mode_pilotage: 'manuel', phase_globale: 1, phase_overrides: {}, commission_access_code: '' },
            propositions: [],
            paniers_communes: [],
            arbitrages_commission: [],
            commune_codes: [],
            commission_sessions: []
        },
        enriched: [],
        filtered: [],
        activeTab: 'synthese',
        synthStep: 1,
        synthGroupBy: 'theme',
        techSelectedTheme: null,
        techLastSavedAt: null,
        mergeSelection: new Set(),
        commQrInstance: null,
        filters: {
            commune: '',
            thematique: '',
            publicCible: '',
            typeBesoin: '',
            echeance: '',
            invest: '',
            portee: '',
            statut: 'active',
            search: ''
        },
        charts: {}
    };

    function getInvestBounds(val) {
        return CFG.COUT_INVESTISSEMENT.find(x => x.value === val) || { minK: 0, maxK: 0, midK: 0 };
    }

    function resolveEffectivePhase(themeId) {
        const c = adm.raw.config || {};
        const ov = (c.phase_overrides || {})[themeId];
        if (ov && [1, 2, 3, 4].includes(Number(ov))) return Number(ov);
        if (c.mode_pilotage === 'dates') {
            const now = Date.now();
            let p = 1;
            if (c.date_debut_phase2 && now >= new Date(c.date_debut_phase2).getTime()) p = 2;
            if (c.date_debut_phase3 && now >= new Date(c.date_debut_phase3).getTime()) p = 3;
            if (c.date_debut_phase4 && now >= new Date(c.date_debut_phase4).getTime()) p = 4;
            return p;
        }
        return Math.min(4, Math.max(1, Number(c.phase_globale || 1)));
    }

    function getSessionForTheme(themeId) {
        return (adm.raw.commission_sessions || []).find(s => s.thematique === themeId) || null;
    }

    function enrichData() {
        const paniersByProp = {};
        (adm.raw.paniers_communes || []).forEach(b => {
            if (!paniersByProp[b.proposition_id]) paniersByProp[b.proposition_id] = [];
            paniersByProp[b.proposition_id].push(b);
        });

        const arbByProp = {};
        (adm.raw.arbitrages_commission || []).forEach(a => { arbByProp[a.proposition_id] = a; });

        const sessByTheme = {};
        (adm.raw.commission_sessions || []).forEach(s => { sessByTheme[s.thematique] = s; });

        adm.enriched = (adm.raw.propositions || []).map(p => {
            const paniers = paniersByProp[p.id] || [];
            const uniqueCommunes = Array.from(new Set(paniers.map(x => x.commune)));
            const arb = arbByProp[p.id] || null;
            const sess = sessByTheme[p.thematique] || null;
            const nbPresents = sess && sess.nb_presents ? Number(sess.nb_presents) : null;
            const nbAdh = arb && arb.nb_adhesions !== null && arb.nb_adhesions !== undefined ? Number(arb.nb_adhesions) : null;
            const pctAdh = (nbPresents && nbPresents > 0 && nbAdh !== null) ? Math.round((nbAdh / nbPresents) * 100) : null;
            const parsedQ3 = CFG.parseBesoinPublics(p.besoin_publics);

            return {
                ...p,
                statut: p.statut || 'active',
                publicCible: parsedQ3.publicCible,
                typeBesoin: parsedQ3.typeBesoin,
                communesNames: uniqueCommunes,
                communesCount: uniqueCommunes.length,
                arbitrage: arb,
                nbAdhesions: nbAdh,
                nbPresents,
                dateCommission: sess ? sess.date_commission : null,
                pctAdhesion: pctAdh,
                investBounds: getInvestBounds(p.cout_investissement)
            };
        });
    }

    function applyFilters() {
        const f = adm.filters;
        const q = (f.search || '').toLowerCase();
        adm.filtered = adm.enriched.filter(p => {
            if (f.statut && p.statut !== f.statut) return false;
            if (f.commune && p.commune !== f.commune && !p.communesNames.includes(f.commune)) return false;
            if (f.thematique && p.thematique !== f.thematique) return false;
            if (f.publicCible && p.publicCible !== f.publicCible) return false;
            if (f.typeBesoin && p.typeBesoin !== f.typeBesoin) return false;
            if (f.echeance && p.echeance !== f.echeance) return false;
            if (f.invest && p.cout_investissement !== f.invest) return false;
            if (f.portee && p.portee_communes !== f.portee) return false;
            if (q) {
                const hay = `${p.intitule} ${p.description} ${p.besoin_publics} ${p.auteur_nom} ${p.commune} ${p.financements}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
        renderActiveTab();
    }

    async function login() {
        const userEl = document.getElementById('admin-user');
        const pwdEl = document.getElementById('admin-pwd');
        const btn = document.getElementById('btn-admin-login');
        let email = userEl.value.trim();
        const pwd = pwdEl.value;
        if (!email || !pwd) return;

        if (email.toLowerCase() === 'admin2') email = 'admin2@ccmvr.fr';
        else if (email.toLowerCase() === 'admin') email = 'admin@ccmvr.fr';

        btn.disabled = true;
        btn.textContent = 'Connexion...';
        try {
            await API.signInAdmin(email, pwd);
            adm.email = email;
            const isPrimary = email.toLowerCase() === CFG.PRIMARY_ADMIN_EMAIL;
            const maintBtn = document.querySelector('[data-admin-tab="maintenance"]');
            if (maintBtn) maintBtn.classList.toggle('hidden', !isPrimary);

            document.getElementById('admin-user-email').textContent = email;
            document.getElementById('admin-login-modal').classList.remove('active');
            userEl.value = '';
            pwdEl.value = '';
            document.getElementById('admin-dashboard').classList.add('active');
            await loadData();
            switchTab('synthese');
        } catch (err) {
            window.CCMVR_APP.showToast(`Connexion refusée : ${err.message}`, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Déverrouiller';
        }
    }

    function syncLocalArbitrage(savedRow) {
        if (!savedRow || !savedRow.proposition_id) return;
        const list = adm.raw.arbitrages_commission || [];
        const idx = list.findIndex(a => a.proposition_id === savedRow.proposition_id);
        if (idx >= 0) list[idx] = savedRow;
        else list.push(savedRow);
        adm.raw.arbitrages_commission = list;
    }

    function syncLocalProp(propId, fields) {
        const p = (adm.raw.propositions || []).find(x => x.id === propId);
        if (p && fields) Object.assign(p, fields);
    }

    function refreshLocalAdminView() {
        enrichData();
        applyFilters();
    }

    async function loadData() {
        try {
            adm.raw = await API.fetchAllAdminData();
            enrichData();
            renderTestBanner();
            populateFilterSelects();
            applyFilters();
        } catch (err) {
            window.CCMVR_APP.showToast(err.message, 'error');
        }
    }

    function renderTestBanner() {
        const banner = document.getElementById('adm-test-banner');
        const txt = document.getElementById('adm-test-banner-text');
        if (!banner || !txt) return;
        const testProps = (adm.raw.propositions || []).filter(p => p.is_test).length;
        if (testProps > 0) {
            banner.classList.remove('hidden');
            txt.textContent = `⚠️ Données de test actives : ${testProps} fiche(s) action de test dans la base.`;
        } else {
            banner.classList.add('hidden');
        }
    }

    function populateFilterSelects() {
        const fill = (elId, items, firstLabel) => {
            const el = document.getElementById(elId);
            if (!el) return;
            const prev = el.value;
            el.innerHTML = `<option value="">${firstLabel}</option>` +
                items.map(it => `<option value="${escapeHtml(it.v)}">${escapeHtml(it.l)}</option>`).join('');
            el.value = prev;
        };
        fill('adm-filter-commune', CFG.COMMUNES.map(c => ({ v: c, l: c })), 'Toutes communes (14)');
        fill('adm-filter-theme', CFG.THEMATIQUES.map(t => ({ v: t.id, l: `${t.icon} ${t.label}` })), 'Toutes thématiques (12)');

        const publicVals = Array.from(new Set(adm.enriched.map(p => p.publicCible))).filter(Boolean).sort();
        const besoinVals = Array.from(new Set(adm.enriched.map(p => p.typeBesoin))).filter(Boolean).sort();
        fill('adm-filter-public', publicVals.map(v => ({ v, l: v })), 'Tous publics (Q3)');
        fill('adm-filter-besoin', besoinVals.map(v => ({ v, l: v })), 'Tous besoins (Q3)');

        fill('adm-filter-echeance', CFG.ECHEANCES.map(e => ({ v: e.value, l: e.label })), 'Toutes échéances');
        fill('adm-filter-invest', CFG.COUT_INVESTISSEMENT.map(i => ({ v: i.value, l: i.label })), 'Tous coûts invest.');
        fill('adm-filter-portee', CFG.PORTEE_OPTIONS.map(p => ({ v: p.value, l: p.label })), 'Toutes portées');

        const commSel = document.getElementById('adm-comm-theme-select');
        if (commSel && !commSel.options.length) {
            commSel.innerHTML = CFG.THEMATIQUES.map(t => `<option value="${escapeHtml(t.id)}">${t.icon} ${escapeHtml(t.label)}</option>`).join('');
        }
        const radarSel = document.getElementById('adm-radar-commune');
        if (radarSel && !radarSel.options.length) {
            radarSel.innerHTML = CFG.COMMUNES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        }
    }

    function switchTab(tabId) {
        if (tabId === 'maintenance' && adm.email.toLowerCase() !== CFG.PRIMARY_ADMIN_EMAIL) {
            tabId = 'synthese';
        }
        adm.activeTab = tabId;
        document.querySelectorAll('[data-admin-tab]').forEach(btn => {
            const active = btn.getAttribute('data-admin-tab') === tabId;
            const isMaint = btn.getAttribute('data-admin-tab') === 'maintenance';
            const hiddenCls = (isMaint && adm.email.toLowerCase() !== CFG.PRIMARY_ADMIN_EMAIL) ? ' hidden' : '';
            btn.className = (active
                ? 'px-3.5 py-2 rounded-xl bg-indigo-900 text-white text-xs sm:text-sm font-bold shadow-sm whitespace-nowrap'
                : 'px-3.5 py-2 rounded-xl text-slate-600 hover:bg-slate-200/70 text-xs sm:text-sm font-semibold whitespace-nowrap') + hiddenCls;
        });
        document.querySelectorAll('.adm-tab-panel').forEach(p => {
            p.classList.toggle('hidden', p.id !== `adm-panel-${tabId}`);
        });
        renderActiveTab();
    }

    function renderActiveTab() {
        switch (adm.activeTab) {
            case 'synthese': renderSyntheseDgs(); break;
            case 'pilotage': renderPilotage(); break;
            case 'overview': renderOverview(); break;
            case 'catalogue': renderCatalogue(); break;
            case 'commission': renderCommissionConsole(); break;
            case 'techniciens': renderTechniciensPanel(); break;
            case 'charts': renderCharts(); break;
            case 'maintenance': renderMaintenance(); break;
            default: break;
        }
    }

    // --- 0. Synthèse par étape (Vue DGS) ---
    function renderSyntheseDgs() {
        const actives = adm.filtered.filter(p => p.statut === 'active');
        const arbs = adm.raw.arbitrages_commission || [];
        const sessions = adm.raw.commission_sessions || [];

        const communesAvecFiches = new Set(actives.filter(p => p.commune !== 'Commission EPCI').map(p => p.commune)).size;
        const sessionsReady = sessions.filter(s => s.date_commission && s.nb_presents >= 1).length;
        const top3Commissions = arbs.filter(a => a.retenue_top3).length;
        const themesAvecTop3 = new Set(arbs.filter(a => a.retenue_top3).map(a => a.thematique)).size;
        const techArbitrees = arbs.filter(a => a.decision || a.est_competence || a.coherent_financier || a.avis_technicien).length;
        const themesPublies = CFG.THEMATIQUES.filter(t => resolveEffectivePhase(t.id) === 4).length;

        document.getElementById('adm-synth-cards').innerHTML = `
            <div class="p-4 rounded-2xl bg-indigo-50 border-2 border-indigo-200">
                <div class="text-xs font-extrabold uppercase tracking-wider text-ccmvr_indigo">Étape 1 · Instances municipales</div>
                <div class="text-2xl font-extrabold text-slate-900 mt-1">${actives.length} fiche(s)</div>
                <div class="text-xs text-slate-600 mt-1">${communesAvecFiches}/14 communes ont saisi (0 à 3/thème)</div>
            </div>
            <div class="p-4 rounded-2xl bg-amber-50 border-2 border-amber-200">
                <div class="text-xs font-extrabold uppercase tracking-wider text-amber-800">Étape 2 · Commissions EPCI</div>
                <div class="text-2xl font-extrabold text-slate-900 mt-1">${top3Commissions} action(s) retenue(s)</div>
                <div class="text-xs text-slate-600 mt-1">${sessionsReady}/12 séances configurées · ${themesAvecTop3}/12 priorisées</div>
            </div>
            <div class="p-4 rounded-2xl bg-sky-50 border-2 border-sky-200">
                <div class="text-xs font-extrabold uppercase tracking-wider text-sky-800">Étape 3 · Analyse de faisabilité</div>
                <div class="text-2xl font-extrabold text-slate-900 mt-1">${techArbitrees} analysée(s)</div>
                <div class="text-xs text-slate-600 mt-1">Partenariat techniciens &amp; élus (Admin)</div>
            </div>
            <div class="p-4 rounded-2xl bg-rose-50 border-2 border-rose-200">
                <div class="text-xs font-extrabold uppercase tracking-wider text-rose-800">Étape 4 · Plan de mandat</div>
                <div class="text-2xl font-extrabold text-slate-900 mt-1">${themesPublies}/12 publiée(s)</div>
                <div class="text-xs text-slate-600 mt-1">Consultation libre à partir du 15/05</div>
            </div>
        `;

        const relEl = document.getElementById('adm-synth-relances');
        if (relEl) {
            const allActives = adm.raw.propositions.filter(p => p.statut === 'active');
            const communesSansFiches = CFG.COMMUNES.filter(c => !allActives.some(p => p.commune === c));
            const commissionsSansSeance = CFG.THEMATIQUES.filter(t => !sessions.some(s => s.thematique === t.id && s.date_commission && s.nb_presents >= 1));
            const commissionsSansTop3 = CFG.THEMATIQUES.filter(t => !arbs.some(a => a.thematique === t.id && a.retenue_top3));
            const commissionsTechIncompletes = CFG.THEMATIQUES.filter(t => {
                const tTop3 = arbs.filter(a => a.thematique === t.id && a.retenue_top3);
                return tTop3.length > 0 && tTop3.some(a => !a.decision && !a.est_competence && !a.coherent_financier && !a.avis_technicien);
            });

            const renderRelanceTile = (title, list, getLabel, okText) => `
                <div class="p-3.5 rounded-2xl border ${list.length === 0 ? 'bg-emerald-50/70 border-emerald-200' : 'bg-amber-50/70 border-amber-200'} space-y-1.5">
                    <div class="flex items-center justify-between gap-2 text-xs font-extrabold ${list.length === 0 ? 'text-emerald-800' : 'text-amber-900'}">
                        <span>${title}</span>
                        <span class="px-2 py-0.5 rounded-full ${list.length === 0 ? 'bg-emerald-200/70 text-emerald-900' : 'bg-amber-300/70 text-amber-950'}">${list.length}</span>
                    </div>
                    <div class="flex flex-wrap gap-1 text-[11px]">
                        ${list.length === 0
                            ? `<span class="text-emerald-700 font-semibold">${okText}</span>`
                            : list.map(x => `<span class="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-slate-700 font-semibold">${escapeHtml(getLabel(x))}</span>`).join('')}
                    </div>
                </div>
            `;

            relEl.innerHTML = `
                <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                    <div class="text-xs font-extrabold uppercase tracking-wider text-ccmvr_indigo">📣 Suivi &amp; Relances rapides</div>
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                        ${renderRelanceTile('Communes à 0 fiche (Ét. 1)', communesSansFiches, c => c, 'Toutes ont contribué ✓')}
                        ${renderRelanceTile('Séances sans date/présents (Ét. 2)', commissionsSansSeance, t => t.shortLabel, '12/12 configurées ✓')}
                        ${renderRelanceTile('Commissions sans sélection (Ét. 2)', commissionsSansTop3, t => t.shortLabel, '12/12 priorisées ✓')}
                        ${renderRelanceTile('Analyse de faisabilité à finir (Ét. 3)', commissionsTechIncompletes, t => t.shortLabel, 'Tout est analysé ✓')}
                    </div>
                </div>
            `;
        }

        document.querySelectorAll('[data-synth-step]').forEach(btn => {
            const active = Number(btn.getAttribute('data-synth-step')) === adm.synthStep;
            btn.className = active
                ? 'px-3.5 py-2 rounded-xl bg-indigo-900 text-white text-xs font-extrabold'
                : 'px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200';
        });

        const groupWrap = document.getElementById('adm-synth-group-wrap');
        groupWrap.classList.toggle('hidden', adm.synthStep >= 2);
        document.getElementById('btn-synth-group-theme').className = adm.synthGroupBy === 'theme'
            ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-ccmvr_indigo shadow-sm'
            : 'px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500';
        document.getElementById('btn-synth-group-commune').className = adm.synthGroupBy === 'commune'
            ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-ccmvr_indigo shadow-sm'
            : 'px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500';

        const container = document.getElementById('adm-synthese-content');
        const testBadge = p => p.is_test ? '<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-bold">🧪 Test</span>' : '';

        if (adm.synthStep === 1) {
            if (adm.synthGroupBy === 'theme') {
                const themes = adm.filters.thematique ? [CFG.getThemeById(adm.filters.thematique)] : CFG.THEMATIQUES;
                container.innerHTML = themes.map(t => {
                    const list = actives.filter(p => p.thematique === t.id);
                    if (list.length === 0) return '';
                    return `
                        <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                            <div class="flex items-center justify-between">
                                <h4 class="font-extrabold text-sm text-ccmvr_indigo">${t.icon} ${escapeHtml(t.label)}</h4>
                                <span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-900">${list.length} fiche(s)</span>
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                                ${list.map(p => `
                                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                                        <div class="flex items-center justify-between gap-2">
                                            <span class="font-extrabold text-indigo-950">${escapeHtml(p.commune)} · ${escapeHtml(p.auteur_nom)}</span>
                                            ${testBadge(p)}
                                        </div>
                                        <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                                        <div class="text-slate-600 line-clamp-2">${escapeHtml(p.description)}</div>
                                        <div class="text-[11px] text-slate-500">${escapeHtml(p.cout_investissement)} · ${escapeHtml(p.echeance)}</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    `;
                }).filter(Boolean).join('') || '<div class="text-center py-8 text-slate-600">Aucune fiche enregistrée en Étape 1 pour ce filtre.</div>';
            } else {
                const communes = adm.filters.commune ? [adm.filters.commune] : CFG.COMMUNES;
                container.innerHTML = communes.map(c => {
                    const list = actives.filter(p => p.commune === c);
                    if (list.length === 0) return '';
                    return `
                        <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                            <div class="flex items-center justify-between">
                                <h4 class="font-extrabold text-sm text-ccmvr_indigo">🏛️ ${escapeHtml(c)}</h4>
                                <span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-900">${list.length} fiche(s)</span>
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                                ${list.map(p => {
                                    const th = CFG.getThemeById(p.thematique);
                                    return `
                                        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                                            <div class="flex items-center justify-between gap-2">
                                                <span class="font-bold text-ccmvr_orange">${th.icon} ${escapeHtml(th.shortLabel)} · ${escapeHtml(p.auteur_nom)}</span>
                                                ${testBadge(p)}
                                            </div>
                                            <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                                            <div class="text-[11px] text-slate-500">${escapeHtml(p.cout_investissement)} · ${escapeHtml(p.echeance)}</div>
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    `;
                }).filter(Boolean).join('') || '<div class="text-center py-8 text-slate-600">Aucune fiche enregistrée en Étape 1 pour ce filtre.</div>';
            }
        } else if (adm.synthStep === 2) {
            const themes = adm.filters.thematique ? [CFG.getThemeById(adm.filters.thematique)] : CFG.THEMATIQUES;
            container.innerHTML = themes.map(t => {
                const sess = getSessionForTheme(t.id);
                const top3 = actives.filter(p => p.thematique === t.id && p.arbitrage && p.arbitrage.retenue_top3)
                    .sort((a, b) => Number(a.arbitrage.rang_commission || 99) - Number(b.arbitrage.rang_commission || 99));
                const candidatesCount = actives.filter(p => p.thematique === t.id).length;
                const sessLabel = (sess && sess.date_commission && sess.nb_presents)
                    ? `${new Date(`${sess.date_commission}T00:00:00`).toLocaleDateString('fr-FR')} · ${sess.nb_presents} présent(s)`
                    : 'Séance non configurée';
                return `
                    <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <h4 class="font-extrabold text-sm text-ccmvr_indigo">${t.icon} ${escapeHtml(t.label)}</h4>
                            <div class="flex items-center gap-2 text-xs">
                                <span class="text-slate-500 font-semibold">${escapeHtml(sessLabel)}</span>
                                <span class="font-bold px-2.5 py-0.5 rounded-full ${top3.length > 0 ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-600'}">
                                    ${top3.length}/3 retenue(s) · ${candidatesCount} fiche(s)
                                </span>
                            </div>
                        </div>
                        ${top3.length === 0
                            ? '<div class="text-xs text-slate-500 italic">Aucune adhésion saisie pour le moment.</div>'
                            : `<div class="space-y-2">${top3.map((p, idx) => `
                                <div class="p-3 rounded-xl bg-amber-50/50 border border-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div>
                                        <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
                                            <span class="px-2 py-0.5 rounded-full bg-ccmvr_orange text-white font-extrabold">#${idx + 1}</span>
                                            <span class="text-slate-500">${p.communesCount} commune(s)</span>
                                            ${testBadge(p)}
                                        </div>
                                        <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                                    </div>
                                    <div class="font-extrabold text-emerald-700 shrink-0">
                                        ${p.pctAdhesion !== null ? `${p.pctAdhesion} % (${p.nbAdhesions}/${p.nbPresents})` : `${p.nbAdhesions ?? 0} adhésion(s)`}
                                    </div>
                                </div>
                            `).join('')}</div>`
                        }
                    </div>
                `;
            }).join('');
        } else {
            const themes = adm.filters.thematique ? [CFG.getThemeById(adm.filters.thematique)] : CFG.THEMATIQUES;
            container.innerHTML = themes.map(t => {
                const eff = resolveEffectivePhase(t.id);
                const top3 = actives.filter(p => p.thematique === t.id && p.arbitrage && p.arbitrage.retenue_top3)
                    .sort((a, b) => Number(a.arbitrage.rang_commission || 99) - Number(b.arbitrage.rang_commission || 99));
                return `
                    <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                        <div class="flex items-center justify-between">
                            <h4 class="font-extrabold text-sm text-ccmvr_indigo">${t.icon} ${escapeHtml(t.label)}</h4>
                            <span class="text-xs font-bold px-2.5 py-0.5 rounded-full border ${CFG.PHASES_META[eff].badgeClass}">
                                ${escapeHtml(CFG.PHASES_META[eff].short)} · ${escapeHtml(CFG.PHASES_META[eff].title)}
                            </span>
                        </div>
                        ${top3.length === 0
                            ? '<div class="text-xs text-slate-500 italic">Aucune action sélectionnée à analyser pour le moment.</div>'
                            : `<div class="space-y-2">${top3.map((p, idx) => {
                                const arb = p.arbitrage || {};
                                const commElu = arb.commentaire_elu || arb.commentaire || '';
                                return `
                                    <div class="p-3 rounded-xl bg-sky-50/50 border border-sky-200 text-xs space-y-1">
                                        <div class="flex flex-wrap items-center gap-1.5">
                                            <span class="px-2 py-0.5 rounded-full bg-sky-700 text-white font-extrabold">#${idx + 1}</span>
                                            ${arb.decision ? `<span class="px-2 py-0.5 rounded-full bg-white border border-sky-300 font-bold text-sky-900">Élus : ${escapeHtml(arb.decision)}</span>` : '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">En attente d’analyse de faisabilité</span>'}
                                            ${arb.est_competence ? `<span class="text-slate-700">Compétence EPCI : <strong>${escapeHtml(arb.est_competence)}</strong></span>` : ''}
                                            ${arb.coherent_financier ? `<span class="text-slate-700">· Faisabilité fin. : <strong>${escapeHtml(arb.coherent_financier)}</strong></span>` : ''}
                                            ${arb.avis_technicien ? `<span class="text-slate-700">· Avis tech. : <strong>${escapeHtml(arb.avis_technicien)}</strong></span>` : ''}
                                            ${testBadge(p)}
                                        </div>
                                        <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                                        ${arb.commentaire_technicien ? `<div class="text-sky-900 italic">🔧 Technicien : ${escapeHtml(arb.commentaire_technicien)}</div>` : ''}
                                        ${commElu ? `<div class="text-indigo-950 italic">🏛️ Élus : ${escapeHtml(commElu)}</div>` : ''}
                                    </div>
                                `;
                            }).join('')}</div>`
                        }
                    </div>
                `;
            }).join('');
        }
    }

    // --- 1. Pilotage & Codes ---
    function toLocalInputVal(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function renderPilotage() {
        const cfg = adm.raw.config || {};
        const isDates = cfg.mode_pilotage === 'dates';

        document.getElementById('adm-mode-manuel').className = `px-4 py-2 rounded-xl text-xs font-bold ${!isDates ? 'bg-indigo-900 text-white' : 'bg-slate-100 text-slate-700'}`;
        document.getElementById('adm-mode-dates').className = `px-4 py-2 rounded-xl text-xs font-bold ${isDates ? 'bg-indigo-900 text-white' : 'bg-slate-100 text-slate-700'}`;

        [1, 2, 3, 4].forEach(n => {
            const btn = document.getElementById(`adm-global-p${n}`);
            if (!btn) return;
            const active = !isDates && Number(cfg.phase_globale || 1) === n;
            btn.className = `px-3 py-2.5 rounded-xl text-xs font-extrabold border-2 transition-all ${active ? 'bg-amber-400 border-amber-500 text-slate-900 shadow-sm' : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-400'}`;
        });

        document.getElementById('adm-date-p2').value = toLocalInputVal(cfg.date_debut_phase2);
        document.getElementById('adm-date-p3').value = toLocalInputVal(cfg.date_debut_phase3);
        document.getElementById('adm-date-p4').value = toLocalInputVal(cfg.date_debut_phase4);

        const overrides = cfg.phase_overrides || {};
        document.getElementById('adm-theme-overrides-body').innerHTML = CFG.THEMATIQUES.map(t => {
            const eff = resolveEffectivePhase(t.id);
            const ovVal = overrides[t.id] ? String(overrides[t.id]) : '';
            return `
                <tr class="border-b border-slate-100">
                    <td class="py-2 px-2 text-xs font-bold text-slate-800">${t.icon} ${escapeHtml(t.label)}</td>
                    <td class="py-2 px-2 text-xs">
                        <span class="px-2 py-0.5 rounded-full font-bold border ${CFG.PHASES_META[eff].badgeClass}">Étape ${eff}</span>
                    </td>
                    <td class="py-2 px-2 text-right">
                        <select data-override-theme="${escapeHtml(t.id)}" class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white">
                            <option value="" ${ovVal === '' ? 'selected' : ''}>Suivre le mode global</option>
                            <option value="1" ${ovVal === '1' ? 'selected' : ''}>Forcer Étape 1 (Instance mun.)</option>
                            <option value="2" ${ovVal === '2' ? 'selected' : ''}>Forcer Étape 2 (Commission)</option>
                            <option value="3" ${ovVal === '3' ? 'selected' : ''}>Forcer Étape 3 (Faisabilité)</option>
                            <option value="4" ${ovVal === '4' ? 'selected' : ''}>Forcer Étape 4 (Plan de mandat)</option>
                        </select>
                    </td>
                </tr>
            `;
        }).join('');

        document.querySelectorAll('[data-override-theme]').forEach(sel => {
            sel.addEventListener('change', async () => {
                const th = sel.getAttribute('data-override-theme');
                const nextOv = { ...(adm.raw.config.phase_overrides || {}) };
                if (!sel.value) delete nextOv[th];
                else nextOv[th] = Number(sel.value);
                try {
                    adm.raw.config = await API.saveConfigAdmin({ phase_overrides: nextOv });
                    renderPilotage();
                    window.CCMVR_APP.showToast('Dérogation thématique enregistrée.', 'success');
                } catch (err) {
                    window.CCMVR_APP.showToast(err.message, 'error');
                }
            });
        });

        renderCodesTables();
    }

    function renderCodesTables() {
        const commBody = document.getElementById('adm-commune-codes-body');
        if (commBody) {
            const codesMap = {};
            (adm.raw.commune_codes || []).forEach(c => { codesMap[c.commune] = c.code_acces; });
            commBody.innerHTML = CFG.COMMUNES.map(c => `
                <tr class="border-b border-slate-100">
                    <td class="py-1.5 pr-2 font-bold text-slate-800">${escapeHtml(c)}</td>
                    <td class="py-1.5 pr-2">
                        <input type="text" data-commune-code-inp="${escapeHtml(c)}" value="${escapeHtml(codesMap[c] || '')}"
                            class="w-full px-2 py-1 rounded border border-slate-200 font-mono font-bold uppercase text-xs">
                    </td>
                    <td class="py-1.5 text-right whitespace-nowrap space-x-1">
                        <button type="button" data-copy-code="${escapeHtml(codesMap[c] || '')}" class="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-semibold">Copier</button>
                        <button type="button" data-save-commune-code="${escapeHtml(c)}" class="px-2 py-1 rounded bg-indigo-900 text-white font-bold">OK</button>
                    </td>
                </tr>
            `).join('');

            commBody.querySelectorAll('[data-save-commune-code]').forEach(btn => btn.addEventListener('click', async () => {
                const c = btn.getAttribute('data-save-commune-code');
                const inp = commBody.querySelector(`[data-commune-code-inp="${CSS.escape(c)}"]`);
                if (!inp || !inp.value.trim()) return;
                try {
                    const updated = await API.updateCommuneCodeAdmin(c, inp.value);
                    const row = (adm.raw.commune_codes || []).find(x => x.commune === c);
                    if (row && updated) row.code_acces = updated.code_acces;
                    window.CCMVR_APP.showToast(`Mot de passe de ${c} mis à jour.`, 'success');
                    renderCodesTables();
                } catch (err) {
                    window.CCMVR_APP.showToast(err.message, 'error');
                }
            }));
        }

        const globalInp = document.getElementById('adm-commission-global-code');
        if (globalInp) {
            globalInp.value = (adm.raw.config && adm.raw.config.commission_access_code) || '';
        }

        document.querySelectorAll('[data-copy-code]').forEach(btn => btn.addEventListener('click', () => {
            const val = btn.getAttribute('data-copy-code');
            if (!val) return;
            navigator.clipboard?.writeText(val);
            window.CCMVR_APP.showToast(`Mot de passe copié : ${val}`, 'info');
        }));
    }

    function renderMaintenance() {
        const props = adm.raw.propositions || [];
        const arbs = adm.raw.arbitrages_commission || [];
        const sess = adm.raw.commission_sessions || [];

        const testProps = props.filter(x => x.is_test).length;
        const realProps = props.length - testProps;
        const testArbs = arbs.filter(x => x.is_test).length;
        const realArbs = arbs.length - testArbs;
        const testSess = sess.filter(x => x.is_test).length;
        const realSess = sess.length - testSess;
        const top3Real = arbs.filter(x => !x.is_test && x.retenue_top3).length;

        const statsEl = document.getElementById('adm-maint-stats');
        if (statsEl) {
            statsEl.innerHTML = `
                <div class="p-4 rounded-2xl bg-white border border-slate-200"><div class="text-xs font-bold text-slate-500 uppercase">Fiches action</div><div class="text-xl font-extrabold text-slate-900 mt-1">${realProps} réelle(s) · <span class="text-amber-700">${testProps} test</span></div></div>
                <div class="p-4 rounded-2xl bg-white border border-slate-200"><div class="text-xs font-bold text-slate-500 uppercase">Séances (Ét. 2)</div><div class="text-xl font-extrabold text-slate-900 mt-1">${realSess} réelle(s) · <span class="text-amber-700">${testSess} test</span></div></div>
                <div class="p-4 rounded-2xl bg-white border border-slate-200"><div class="text-xs font-bold text-slate-500 uppercase">Adhésions / Analyses</div><div class="text-xl font-extrabold text-slate-900 mt-1">${realArbs} réelle(s) · <span class="text-amber-700">${testArbs} test</span></div></div>
                <div class="p-4 rounded-2xl bg-white border border-slate-200"><div class="text-xs font-bold text-slate-500 uppercase">Axes retenus (réels)</div><div class="text-xl font-extrabold text-slate-900 mt-1">${top3Real} axe(s)</div></div>
            `;
        }
    }

    // --- 2. Vue d'ensemble : KPIs + Carte Choroplèthe + Matrice 14×12 ---
    function renderOverview() {
        const activeItems = adm.enriched.filter(p => p.statut === 'active');
        const mergedCount = adm.enriched.filter(p => p.statut === 'fusionnee').length;
        const communesMobilisees = new Set(activeItems.filter(p => p.commune !== 'Commission EPCI').map(p => p.commune)).size;
        const top3Count = adm.raw.arbitrages_commission.filter(a => a.retenue_top3).length;

        const filteredActives = adm.filtered.filter(p => p.statut === 'active');
        const minPPI = filteredActives.reduce((s, p) => s + p.investBounds.minK, 0);
        const maxPPI = filteredActives.reduce((s, p) => s + p.investBounds.maxK, 0);

        const kpis = [
            { label: 'Fiches action actives', val: activeItems.length, sub: `${mergedCount} doublon(s) fusionné(s)`, cls: 'bg-indigo-50 border-indigo-100 text-indigo-950' },
            { label: 'Communes mobilisées (Ét. 1)', val: `${communesMobilisees} / 14`, sub: '0 à 3 fiches par thématique', cls: 'bg-amber-50 border-amber-100 text-amber-900' },
            { label: 'Actions priorisées (Ét. 2)', val: top3Count, sub: `${adm.raw.commission_sessions.length}/12 séances renseignées`, cls: 'bg-emerald-50 border-emerald-100 text-emerald-900' },
            { label: 'Enveloppe PPI (filtre)', val: `${(minPPI / 1000).toFixed(2)} – ${(maxPPI / 1000).toFixed(2)} M€`, sub: `${filteredActives.length} fiche(s) dans le filtre`, cls: 'bg-rose-50 border-rose-100 text-rose-900' }
        ];

        document.getElementById('adm-kpi-grid').innerHTML = kpis.map(k => `
            <div class="p-4 rounded-2xl border ${k.cls}">
                <div class="text-xs font-bold uppercase tracking-wider opacity-80">${escapeHtml(k.label)}</div>
                <div class="text-2xl font-extrabold mt-1">${escapeHtml(k.val)}</div>
                <div class="text-xs opacity-75 mt-1">${escapeHtml(k.sub)}</div>
            </div>
        `).join('');

        const statsByCommune = {};
        CFG.COMMUNES.forEach(c => { statsByCommune[c] = { count: 0, points: 0, elus: 0 }; });
        activeItems.forEach(p => { if (statsByCommune[p.commune]) statsByCommune[p.commune].count += 1; });

        MAP_UI.render(document.getElementById('adm-map-container'), {
            mode: 'admin',
            selectedCommune: adm.filters.commune,
            statsByCommune,
            onSelect: (c) => {
                adm.filters.commune = adm.filters.commune === c ? '' : c;
                document.getElementById('adm-filter-commune').value = adm.filters.commune;
                applyFilters();
            }
        });

        const matrixEl = document.getElementById('adm-matrix-container');
        const headerCells = CFG.THEMATIQUES.map(t =>
            `<th class="p-1.5 text-center text-xs font-bold text-slate-600" title="${escapeHtml(t.label)}">${t.icon}<div class="truncate max-w-[54px]">${escapeHtml(t.shortLabel)}</div></th>`
        ).join('');

        const rowsHtml = CFG.COMMUNES.map(c => {
            const cells = CFG.THEMATIQUES.map(t => {
                const fiches = activeItems.filter(p => p.commune === c && p.thematique === t.id).length;
                let bg = 'bg-slate-100 text-slate-600';
                if (fiches >= 3) bg = 'bg-emerald-600 text-white';
                else if (fiches === 2) bg = 'bg-amber-200 text-amber-950';
                else if (fiches === 1) bg = 'bg-indigo-100 text-indigo-900';

                return `<td class="p-1">
                    <button type="button" data-matrix-c="${escapeHtml(c)}" data-matrix-t="${escapeHtml(t.id)}"
                        class="matrix-cell w-full ${bg}"
                        title="${escapeHtml(c)} · ${escapeHtml(t.label)} : ${fiches} fiche(s) (0 à 3)">
                        ${fiches > 0 ? fiches : '·'}
                    </button>
                </td>`;
            }).join('');
            return `<tr class="border-b border-slate-100"><td class="py-1.5 pr-3 text-xs font-bold text-slate-700 whitespace-nowrap">${escapeHtml(c)}</td>${cells}</tr>`;
        }).join('');

        matrixEl.innerHTML = `
            <div class="text-xs text-slate-500 mb-2">Nombre de fiches action déposées par commune × thématique (<strong>0 à 3</strong>)</div>
            <table class="w-full border-collapse">
                <thead><tr class="border-b border-slate-200"><th class="text-left text-xs font-bold text-slate-500 pb-2">Commune</th>${headerCells}</tr></thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        `;
        matrixEl.querySelectorAll('[data-matrix-c]').forEach(b => b.addEventListener('click', () => {
            adm.filters.commune = b.getAttribute('data-matrix-c');
            adm.filters.thematique = b.getAttribute('data-matrix-t');
            document.getElementById('adm-filter-commune').value = adm.filters.commune;
            document.getElementById('adm-filter-theme').value = adm.filters.thematique;
            applyFilters();
            switchTab('catalogue');
        }));
    }

    // --- 3. Catalogue & Fusion doublons ---
    function detectDuplicatePairs() {
        const actives = adm.enriched.filter(p => p.statut === 'active' && (!adm.filters.thematique || p.thematique === adm.filters.thematique));
        const byTheme = {};
        actives.forEach(p => {
            if (!byTheme[p.thematique]) byTheme[p.thematique] = [];
            byTheme[p.thematique].push(p);
        });
        const pairs = [];
        Object.entries(byTheme).forEach(([thId, list]) => {
            for (let i = 0; i < list.length; i++) {
                for (let j = i + 1; j < list.length; j++) {
                    const score = CFG.computeSimilarity(list[i], list[j]);
                    if (score >= 32) pairs.push({ a: list[i], b: list[j], score, themeId: thId });
                }
            }
        });
        return pairs.sort((x, y) => y.score - x.score).slice(0, 8);
    }

    function renderDuplicateAlerts() {
        const wrap = document.getElementById('adm-dup-alerts');
        if (!wrap) return;
        const pairs = detectDuplicatePairs();
        if (pairs.length === 0) {
            wrap.classList.add('hidden');
            wrap.innerHTML = '';
            return;
        }
        wrap.classList.remove('hidden');
        wrap.innerHTML = `
            <div class="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-2.5">
                <div class="flex items-center justify-between">
                    <div class="text-xs sm:text-sm font-extrabold text-ccmvr_indigo">⚡ ${pairs.length} doublon(s) potentiel(s) détecté(s) automatiquement</div>
                    <span class="text-xs text-slate-500">Analyse lexicale locale</span>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                    ${pairs.map(pr => {
                        const th = CFG.getThemeById(pr.themeId);
                        return `
                            <div class="p-3 rounded-xl bg-white border border-indigo-100 flex items-center justify-between gap-2 text-xs">
                                <div class="min-w-0">
                                    <div class="font-bold text-amber-700">${th.icon} ${escapeHtml(th.shortLabel)} · Similarité ${pr.score}%</div>
                                    <div class="font-semibold text-slate-900 truncate">1. ${escapeHtml(pr.a.intitule)} <span class="text-slate-600">(${escapeHtml(pr.a.commune)})</span></div>
                                    <div class="font-semibold text-slate-900 truncate">2. ${escapeHtml(pr.b.intitule)} <span class="text-slate-600">(${escapeHtml(pr.b.commune)})</span></div>
                                </div>
                                <button type="button" data-quick-merge-a="${escapeHtml(pr.a.id)}" data-quick-merge-b="${escapeHtml(pr.b.id)}"
                                    class="px-3 py-1.5 rounded-lg bg-ccmvr_indigo text-white font-bold shrink-0 hover:bg-indigo-800">
                                    🔗 Fusionner
                                </button>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
        wrap.querySelectorAll('[data-quick-merge-a]').forEach(btn => {
            btn.addEventListener('click', () => {
                adm.mergeSelection = new Set([btn.getAttribute('data-quick-merge-a'), btn.getAttribute('data-quick-merge-b')]);
                renderCatalogue();
                openMergeModal();
            });
        });
    }

    function renderCatalogue() {
        renderDuplicateAlerts();

        const mergeBar = document.getElementById('adm-merge-bar');
        const selCount = adm.mergeSelection.size;
        mergeBar.classList.toggle('hidden', selCount < 2);
        document.getElementById('adm-merge-count').textContent = selCount;

        const tbody = document.getElementById('adm-tbody-props');
        tbody.innerHTML = adm.filtered.map(p => {
            const th = CFG.getThemeById(p.thematique);
            const checked = adm.mergeSelection.has(p.id);
            const isMerged = p.statut === 'fusionnee';
            const adhBadge = p.pctAdhesion !== null
                ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold">${p.pctAdhesion}% (${p.nbAdhesions}/${p.nbPresents})</span>`
                : (p.nbAdhesions !== null ? `<span class="text-slate-600">${p.nbAdhesions} adh.</span>` : '<span class="text-slate-400">—</span>');
            return `
                <tr class="border-b border-slate-100 hover:bg-slate-50 ${isMerged ? 'opacity-60 bg-slate-50' : ''}">
                    <td class="py-2.5 px-2 text-center">
                        ${!isMerged ? `<input type="checkbox" data-merge-check="${escapeHtml(p.id)}" ${checked ? 'checked' : ''} class="w-4 h-4 accent-indigo-900">` : '🔗'}
                    </td>
                    <td class="py-2.5 px-2 text-xs font-bold text-indigo-950">${escapeHtml(p.commune)}</td>
                    <td class="py-2.5 px-2 text-xs">${th.icon} ${escapeHtml(th.shortLabel)}</td>
                    <td class="py-2.5 px-2 text-xs text-slate-700">${escapeHtml(p.auteur_nom)}</td>
                    <td class="py-2.5 px-2 text-sm font-bold text-slate-900 max-w-xs">
                        ${escapeHtml(p.intitule)}
                        ${p.is_test ? '<span class="ml-1 text-[11px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">🧪 Test</span>' : ''}
                        ${isMerged ? '<span class="ml-1 text-xs px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">Fusionnée</span>' : ''}
                    </td>
                    <td class="py-2.5 px-2 text-xs text-center">${adhBadge}</td>
                    <td class="py-2.5 px-2 text-xs">${escapeHtml(p.cout_investissement)}</td>
                    <td class="py-2.5 px-2 text-right whitespace-nowrap space-x-1">
                        ${isMerged
                            ? `<button type="button" data-restore-id="${escapeHtml(p.id)}" class="px-2 py-1 rounded bg-emerald-50 text-emerald-700 text-xs font-semibold">Restaurer</button>`
                            : `<button type="button" data-print-id="${escapeHtml(p.id)}" class="px-2 py-1 rounded bg-slate-100 text-xs font-semibold">🖨️ Fiche</button>
                               <button type="button" data-edit-id="${escapeHtml(p.id)}" class="px-2 py-1 rounded bg-indigo-50 text-indigo-800 text-xs font-semibold">Éditer</button>`
                        }
                        <button type="button" data-del-id="${escapeHtml(p.id)}" class="px-2 py-1 rounded bg-rose-50 text-rose-700 text-xs font-semibold">Suppr.</button>
                    </td>
                </tr>
            `;
        }).join('') || '<tr><td colspan="8" class="py-8 text-center text-slate-600">Aucune fiche trouvée.</td></tr>';

        tbody.querySelectorAll('[data-merge-check]').forEach(cb => cb.addEventListener('change', () => {
            const id = cb.getAttribute('data-merge-check');
            if (cb.checked) adm.mergeSelection.add(id);
            else adm.mergeSelection.delete(id);
            renderCatalogue();
        }));
        tbody.querySelectorAll('[data-print-id]').forEach(b => b.addEventListener('click', () => printFicheAction(b.getAttribute('data-print-id'))));
        tbody.querySelectorAll('[data-edit-id]').forEach(b => b.addEventListener('click', () => openEditModal(b.getAttribute('data-edit-id'))));
        tbody.querySelectorAll('[data-del-id]').forEach(b => b.addEventListener('click', () => deleteProp(b.getAttribute('data-del-id'))));
        tbody.querySelectorAll('[data-restore-id]').forEach(b => b.addEventListener('click', async () => {
            await API.restorePropositionAdmin(b.getAttribute('data-restore-id'));
            window.CCMVR_APP.showToast('Fiche restaurée comme active.', 'success');
            await loadData();
        }));
    }

    function openMergeModal() {
        const selectedProps = Array.from(adm.mergeSelection).map(id => adm.enriched.find(p => p.id === id)).filter(Boolean);
        if (selectedProps.length < 2) return;
        const themes = new Set(selectedProps.map(p => p.thematique));
        if (themes.size > 1) {
            window.CCMVR_APP.showToast('Sélectionnez uniquement des fiches appartenant à la même thématique.', 'warning');
            return;
        }
        document.getElementById('merge-target-options').innerHTML = selectedProps.map((p, idx) => `
            <label class="flex items-start gap-3 p-3.5 rounded-2xl border-2 border-slate-200 hover:border-indigo-500 cursor-pointer">
                <input type="radio" name="merge_target" value="${escapeHtml(p.id)}" ${idx === 0 ? 'checked' : ''} class="mt-1 accent-indigo-900">
                <div>
                    <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                    <div class="text-xs text-slate-500">${escapeHtml(p.commune)} · ${escapeHtml(p.auteur_nom)}</div>
                    <div class="text-xs text-slate-600 mt-1 line-clamp-2">${escapeHtml(p.description)}</div>
                </div>
            </label>
        `).join('');
        document.getElementById('admin-merge-modal').classList.add('active');
    }

    async function confirmMerge() {
        const radio = document.querySelector('input[name="merge_target"]:checked');
        if (!radio) return;
        const targetId = radio.value;
        const sourceIds = Array.from(adm.mergeSelection).filter(id => id !== targetId);
        try {
            const res = await API.mergePropositionsAdmin(targetId, sourceIds);
            document.getElementById('admin-merge-modal').classList.remove('active');
            adm.mergeSelection.clear();
            window.CCMVR_APP.showToast(`${res.merged_count} doublon(s) fusionné(s) avec succès !`, 'success');
            await loadData();
        } catch (err) {
            window.CCMVR_APP.showToast(err.message, 'error');
        }
    }

    function buildArbitragePayload(pid, themeId, curArb = {}, overrides = {}) {
        return {
            proposition_id: pid,
            thematique: themeId,
            nb_adhesions: curArb.nb_adhesions ?? null,
            retenue_top3: Boolean(curArb.retenue_top3),
            rang_commission: curArb.rang_commission ?? null,
            est_competence: curArb.est_competence || '',
            enjeux_servis: curArb.enjeux_servis || [],
            coherent_financier: curArb.coherent_financier || '',
            avis_technicien: curArb.avis_technicien || '',
            commentaire_technicien: curArb.commentaire_technicien || '',
            decision: curArb.decision || '',
            commentaire_elu: curArb.commentaire_elu || '',
            indicateurs_valides: curArb.indicateurs_valides || '',
            commentaire: curArb.commentaire || '',
            ...overrides
        };
    }

    // --- 4. Console Séance Commission ---
    function renderCommissionConsole() {
        const themeId = document.getElementById('adm-comm-theme-select').value || CFG.THEMATIQUES[0].id;
        const sess = getSessionForTheme(themeId);
        document.getElementById('adm-comm-date').value = (sess && sess.date_commission) || '';
        document.getElementById('adm-comm-presents').value = (sess && sess.nb_presents) || '';

        const nbPresents = sess && sess.nb_presents ? Number(sess.nb_presents) : null;
        const sessionReady = Boolean(sess && sess.date_commission && nbPresents >= 1);

        const baseUrl = window.location.href.split('#')[0];
        const commUrl = `${baseUrl}#commission=${themeId}`;
        document.getElementById('adm-comm-qr-url').textContent = commUrl;
        const qrEl = document.getElementById('adm-comm-qrcode');
        if (qrEl && window.QRCode) {
            qrEl.innerHTML = '';
            adm.commQrInstance = new window.QRCode(qrEl, {
                text: commUrl, width: 112, height: 112, colorDark: '#42396B', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M
            });
        }

        const items = adm.enriched
            .filter(p => p.thematique === themeId && p.statut === 'active')
            .sort((a, b) => (b.nbAdhesions ?? -1) - (a.nbAdhesions ?? -1) || b.communesCount - a.communesCount);

        const top3Selected = items.filter(p => p.arbitrage && p.arbitrage.retenue_top3).length;
        document.getElementById('adm-comm-top3-count').textContent = `${top3Selected} / 3`;

        const listEl = document.getElementById('adm-comm-list');
        if (items.length === 0) {
            listEl.innerHTML = '<div class="text-center py-10 text-slate-600">Aucune fiche action active sur cette thématique.</div>';
            return;
        }

        const sortedPos = items.filter(x => Number(x.nbAdhesions || 0) > 0);
        const hasTie = sortedPos.length > 3 && Number(sortedPos[2].nbAdhesions || 0) === Number(sortedPos[3].nbAdhesions || 0);
        const tieResolved = Boolean(sess && sess.top3_tie_resolved);
        const tieAlertHtml = (hasTie && !tieResolved)
            ? `<div class="tie-alert-box p-4 rounded-2xl text-xs sm:text-sm text-rose-950 font-semibold">
                   🚨 <strong>Égalité détectée sur le Top 3 :</strong> plusieurs fiches ont obtenu le même nombre d’adhésions (${sortedPos[2].nbAdhesions}). Rendez-vous sur l’interface Commission Étape 2 pour départager les ex-æquo et choisir un vrai Top 3 distinct.
               </div>`
            : '';

        listEl.innerHTML = tieAlertHtml + items.map((p, idx) => {
            const arb = p.arbitrage || {};
            const adhNum = p.nbAdhesions ?? 0;
            const pct = p.pctAdhesion;
            return `
                <div class="p-5 rounded-2xl bg-white border-2 ${arb.retenue_top3 ? 'border-amber-400 shadow-lg' : 'border-slate-200'} space-y-4">
                    <div class="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <div class="flex flex-wrap items-center gap-2 mb-1">
                                <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-indigo-900 text-white">#${idx + 1} · ${p.communesCount} commune(s)</span>
                                ${arb.retenue_top3 ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-slate-900">⭐ Retenue #${arb.rang_commission || ''}</span>` : ''}
                                <span class="text-xs text-slate-500">Origine : ${escapeHtml(p.commune)} · ${escapeHtml(p.cout_investissement)} · ${escapeHtml(p.echeance)}</span>
                            </div>
                            <h4 class="text-lg font-extrabold text-slate-900">${escapeHtml(p.intitule)}</h4>
                            <p class="text-xs text-slate-600 mt-1">${escapeHtml(p.description)}</p>
                        </div>
                    </div>

                    <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                        <div class="lg:col-span-6 space-y-1.5">
                            <div class="flex justify-between text-xs font-bold">
                                <span class="text-ccmvr_indigo">Taux d’adhésion</span>
                                <span class="${pct !== null ? 'text-emerald-700 font-extrabold' : 'text-slate-500'}">
                                    ${pct !== null ? `${pct} % (${adhNum} / ${nbPresents} présents)` : 'En attente'}
                                </span>
                            </div>
                            <div class="adhesion-bar-track">
                                <div class="adhesion-bar-fill" style="width:${pct !== null ? Math.min(100, Math.max(0, pct)) : 0}%; height:100%; background-color:#10b981;"></div>
                            </div>
                        </div>
                        <div class="lg:col-span-6 flex flex-wrap items-center justify-end gap-2 text-xs">
                            <span class="font-bold text-slate-600">Nb d’adhésions :</span>
                            <input type="number" min="0" max="${nbPresents || 999}" placeholder="0" data-arb-adh="${escapeHtml(p.id)}" value="${arb.nb_adhesions ?? ''}" ${!sessionReady ? 'disabled' : ''}
                                class="w-20 px-2 py-1.5 rounded-lg border border-slate-300 text-center font-bold bg-white disabled:opacity-40">
                            <button type="button" data-save-adh="${escapeHtml(p.id)}" ${!sessionReady ? 'disabled' : ''}
                                class="px-3.5 py-1.5 rounded-lg bg-indigo-900 text-white font-bold disabled:opacity-40">
                                💾 Enregistrer
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('[data-save-adh]').forEach(btn => btn.addEventListener('click', async () => {
            const pid = btn.getAttribute('data-save-adh');
            const inp = listEl.querySelector(`[data-arb-adh="${CSS.escape(pid)}"]`);
            const val = inp && inp.value !== '' ? parseInt(inp.value, 10) : null;
            if (val !== null && (val < 0 || (nbPresents && val > nbPresents))) {
                window.CCMVR_APP.showToast(`Le nombre d’adhésions doit être compris entre 0 et ${nbPresents}.`, 'warning');
                return;
            }
            const p = adm.enriched.find(x => x.id === pid) || {};
            const curArb = p.arbitrage || {};
            try {
                await API.upsertArbitrageAdmin(buildArbitragePayload(pid, themeId, curArb, {
                    nb_adhesions: val
                }));
                await API.recomputeCommissionTop3Admin(themeId);
                window.CCMVR_APP.showToast('Adhésion enregistrée et sélection mise à jour.', 'success');
                await loadData();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        }));
    }

    // --- 5. Étape 3 : Analyse de faisabilité (Constellation + Sélection 0..3 + Repêchage #4/#5/#6) ---
    function renderTechniciensPanel() {
        const constView = document.getElementById('adm-tech-constellation-view');
        const detailView = document.getElementById('adm-tech-detail-view');
        if (!constView || !detailView) return;

        if (!adm.techSelectedTheme) {
            constView.classList.remove('hidden');
            detailView.classList.add('hidden');
            renderTechConstellation();
        } else {
            constView.classList.add('hidden');
            detailView.classList.remove('hidden');
            renderTechCommissionDetail(adm.techSelectedTheme);
        }
    }

    function renderTechConstellation() {
        const stage = document.getElementById('adm-tech-constellation-stage');
        if (!stage) return;

        const themes = CFG.THEMATIQUES;
        const total = themes.length;
        const cx = 340, cy = 340, radius = 248;

        let spokesHtml = `<circle class="constellation-orbit" cx="${cx}" cy="${cy}" r="${radius}" />`;
        let readyCount = 0;

        themes.forEach((t, i) => {
            const phase = resolveEffectivePhase(t.id);
            const top3 = adm.enriched.filter(p => p.thematique === t.id && p.statut === 'active' && p.arbitrage && p.arbitrage.retenue_top3);
            const analyzed = top3.filter(p => p.arbitrage.decision || p.arbitrage.est_competence || p.arbitrage.coherent_financier || p.arbitrage.avis_technicien).length;
            const done = phase >= 3 && top3.length > 0 && analyzed === top3.length;
            if (done) readyCount++;

            const angle = (-90 + i * (360 / total)) * (Math.PI / 180);
            const x = cx + radius * Math.cos(angle);
            const y = cy + radius * Math.sin(angle);
            spokesHtml += `<line class="constellation-spoke ${done ? 'active-theme' : ''}" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" />`;
        });

        const nodesHtml = themes.map((t, i) => {
            const angle = (-90 + i * (360 / total)) * (Math.PI / 180);
            const leftPct = 50 + (radius / 680) * 100 * Math.cos(angle);
            const topPct = 50 + (radius / 680) * 100 * Math.sin(angle);
            const phase = resolveEffectivePhase(t.id);
            const pMeta = CFG.PHASES_META[phase] || CFG.PHASES_META[1];
            const top3 = adm.enriched.filter(p => p.thematique === t.id && p.statut === 'active' && p.arbitrage && p.arbitrage.retenue_top3);
            const analyzed = top3.filter(p => p.arbitrage.decision || p.arbitrage.est_competence || p.arbitrage.coherent_financier || p.arbitrage.avis_technicien).length;
            const done = phase >= 3 && top3.length > 0 && analyzed === top3.length;

            return `
                <button type="button" data-tech-open-theme="${escapeHtml(t.id)}"
                    style="left:${leftPct.toFixed(2)}%; top:${topPct.toFixed(2)}%; --node-color:${t.color};"
                    class="constellation-node ${done ? 'contributed' : ''}">
                    <div class="absolute -top-2 -right-2 shadow-sm">
                        <span class="px-1.5 py-0.5 rounded-full text-xs font-extrabold border ${pMeta.badgeClass}">${escapeHtml(pMeta.short)}</span>
                    </div>
                    <div class="text-2xl leading-none mb-1">${t.icon}</div>
                    <div class="text-xs font-bold text-slate-800 leading-tight line-clamp-2">${escapeHtml(t.shortLabel)}</div>
                    <div class="mt-1 text-xs font-semibold ${done ? 'text-emerald-700' : (top3.length > 0 ? 'text-sky-700' : 'text-slate-600')}">
                        ${top3.length === 0 ? '0 sélectionnée' : (done ? `${top3.length} axe(s) · Analysé ✓` : `${top3.length} axe(s) · ${analyzed}/${top3.length} analysé(s)`)}
                    </div>
                </button>
            `;
        }).join('');

        stage.innerHTML = `
            <svg class="constellation-lines" viewBox="0 0 680 680">${spokesHtml}</svg>
            <div class="constellation-center cursor-default">
                <div class="text-xs uppercase tracking-widest text-amber-300 font-bold">Faisabilité</div>
                <div class="text-lg font-extrabold leading-tight my-0.5">12 Commissions</div>
                <div class="text-xs text-indigo-100">${readyCount}/12 analysées</div>
            </div>
            ${nodesHtml}
        `;

        stage.querySelectorAll('[data-tech-open-theme]').forEach(btn => {
            btn.addEventListener('click', () => {
                adm.techSelectedTheme = btn.getAttribute('data-tech-open-theme');
                renderTechniciensPanel();
            });
        });
    }

    async function saveTechTop3Order(themeId, orderedTop3) {
        for (let i = 0; i < orderedTop3.length; i++) {
            const item = orderedTop3[i];
            const arb = item.arbitrage || {};
            const saved = await API.upsertArbitrageAdmin(buildArbitragePayload(item.id, themeId, arb, {
                retenue_top3: true,
                rang_commission: i + 1
            }));
            syncLocalArbitrage(saved);
        }
    }

    function renderTechCommissionDetail(themeId) {
        const theme = CFG.getThemeById(themeId);
        const phase = resolveEffectivePhase(themeId);
        const pMeta = CFG.PHASES_META[phase] || CFG.PHASES_META[1];
        const sess = getSessionForTheme(themeId);

        document.getElementById('adm-tech-detail-title').textContent = `${theme.icon} ${theme.label}`;
        const badge = document.getElementById('adm-tech-phase-badge');
        badge.textContent = `${pMeta.short} · ${pMeta.title}`;
        badge.className = `px-3 py-1 rounded-full text-xs font-extrabold border ${pMeta.badgeClass}`;
        const saveStatusEl = document.getElementById('adm-tech-save-status');
        if (saveStatusEl) {
            saveStatusEl.textContent = adm.techLastSavedAt
                ? `✓ Sauvegardé à ${adm.techLastSavedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                : '';
        }

        const sessInfoEl = document.getElementById('adm-tech-session-info');
        if (sessInfoEl) {
            const sessTxt = (sess && sess.date_commission && sess.nb_presents)
                ? `Séance du ${new Date(`${sess.date_commission}T00:00:00`).toLocaleDateString('fr-FR')} (${sess.nb_presents} présent(s)) · `
                : '';
            sessInfoEl.textContent = `${sessTxt}Partenariat techniciens & élus : Compétence EPCI, Faisabilité financière, Avis technicien, Avis final élu (décision politique) et repêchage possible (#4, #5, #6…).`;
        }

        document.getElementById('btn-tech-close-to-p3').classList.toggle('hidden', phase >= 3);
        document.getElementById('btn-tech-publish-p4').classList.toggle('hidden', phase !== 3);

        const top3El = document.getElementById('adm-tech-top3-list');
        const reserveWrap = document.getElementById('adm-tech-reserve-wrap');
        const reserveEl = document.getElementById('adm-tech-reserve-list');

        if (phase < 3) {
            top3El.innerHTML = `
                <div class="p-8 rounded-2xl bg-white border-2 border-dashed border-sky-200 text-center space-y-3">
                    <div class="text-3xl">🔒</div>
                    <h4 class="font-extrabold text-slate-900">Cette commission est encore en ${escapeHtml(pMeta.short)} (${escapeHtml(pMeta.title)})</h4>
                    <p class="text-xs text-slate-600 max-w-lg mx-auto">Passez cette commission en <strong>Étape 3 (Analyse de faisabilité)</strong> pour clore les saisies d’adhésion et démarrer l’instruction techniciens &amp; élus.</p>
                </div>
            `;
            reserveWrap.classList.add('hidden');
            return;
        }

        const candidates = adm.enriched.filter(p => p.thematique === themeId && p.statut === 'active');

        const top3 = candidates
            .filter(p => p.arbitrage && p.arbitrage.retenue_top3)
            .sort((a, b) => Number(a.arbitrage.rang_commission || 99) - Number(b.arbitrage.rang_commission || 99));

        const reserves = candidates
            .filter(p => !(p.arbitrage && p.arbitrage.retenue_top3))
            .sort((a, b) => (b.nbAdhesions ?? -1) - (a.nbAdhesions ?? -1) || b.communesCount - a.communesCount);

        const getTechCardClass = (dec) => {
            if (dec === 'Retenue') return 'tech-card-retenue';
            if (dec === 'Retenue sous réserve') return 'tech-card-reserve';
            if (dec === 'Non retenue') return 'tech-card-non-retenue';
            return 'bg-white border-sky-300';
        };

        const getTechDecisionBadge = (dec) => {
            if (dec === 'Retenue') return '<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-600 text-white">✓ Retenue</span>';
            if (dec === 'Retenue sous réserve') return '<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-500 text-white">⚠ Sous réserve</span>';
            if (dec === 'Non retenue') return '<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-rose-600 text-white">✕ Non retenue</span>';
            return '';
        };

        if (top3.length === 0) {
            top3El.innerHTML = '<div class="p-6 rounded-2xl bg-white border border-dashed border-slate-300 text-center text-sm text-slate-600">Aucune action retenue pour le moment. Vous pouvez repêcher des propositions ci-dessous.</div>';
        } else {
            top3El.innerHTML = top3.map((p, idx) => {
                const arb = p.arbitrage || {};
                const adhLabel = p.pctAdhesion !== null
                    ? `${p.pctAdhesion}% adhésion (${p.nbAdhesions}/${p.nbPresents})`
                    : `${p.nbAdhesions ?? 0} adhésion(s)`;
                return `
                    <div data-tech-card="${escapeHtml(p.id)}" class="p-5 rounded-2xl border-2 shadow-md space-y-4 transition-colors ${getTechCardClass(arb.decision)}">
                        <div class="flex flex-wrap items-start justify-between gap-3">
                            <div class="min-w-0 flex-1">
                                <div class="flex flex-wrap items-center gap-2 mb-1">
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-slate-900">⭐ Axe #${idx + 1}</span>
                                    ${getTechDecisionBadge(arb.decision)}
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900">${escapeHtml(adhLabel)}</span>
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-900">${p.communesCount} commune(s)</span>
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-slate-200 text-slate-700">Invest. : <strong>${escapeHtml(p.cout_investissement)}</strong></span>
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-slate-200 text-slate-700">Fonct. : <strong>${escapeHtml(p.cout_fonctionnement)}</strong></span>
                                </div>
                                <h4 class="text-base font-extrabold text-slate-900">${escapeHtml(p.intitule)}</h4>
                                <p class="text-xs text-slate-600 mt-1">${escapeHtml(p.description)}</p>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                                ${idx > 0 ? `<button type="button" data-tech-up="${escapeHtml(p.id)}" title="Monter" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">↑</button>` : ''}
                                ${idx < top3.length - 1 ? `<button type="button" data-tech-down="${escapeHtml(p.id)}" title="Descendre" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">↓</button>` : ''}
                                <button type="button" data-tech-remove-top3="${escapeHtml(p.id)}" class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold">✕ Retirer</button>
                            </div>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
                            <div>
                                <label class="block font-bold text-slate-600 mb-1">1. Compétence EPCI</label>
                                <select data-tech-comp="${escapeHtml(p.id)}" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white">
                                    <option value="">--</option>
                                    <option value="Oui" ${arb.est_competence === 'Oui' ? 'selected' : ''}>Oui</option>
                                    <option value="Non" ${arb.est_competence === 'Non' ? 'selected' : ''}>Non</option>
                                    <option value="À vérifier" ${arb.est_competence === 'À vérifier' ? 'selected' : ''}>À vérifier</option>
                                </select>
                            </div>
                            <div>
                                <label class="block font-bold text-slate-600 mb-1">2. Faisabilité financière</label>
                                <select data-tech-fin="${escapeHtml(p.id)}" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white">
                                    <option value="">--</option>
                                    <option value="Oui" ${arb.coherent_financier === 'Oui' ? 'selected' : ''}>Oui</option>
                                    <option value="À redimensionner" ${arb.coherent_financier === 'À redimensionner' ? 'selected' : ''}>À redimensionner</option>
                                    <option value="Non" ${arb.coherent_financier === 'Non' ? 'selected' : ''}>Non</option>
                                </select>
                            </div>
                            <div>
                                <label class="block font-bold text-slate-600 mb-1">3. Échéance (Frise)</label>
                                <select data-tech-ech="${escapeHtml(p.id)}" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white">
                                    ${CFG.ECHEANCES.map(e => `<option value="${escapeHtml(e.value)}" ${p.echeance === e.value ? 'selected' : ''}>${escapeHtml(e.label)}</option>`).join('')}
                                </select>
                            </div>
                            <div>
                                <label class="block font-bold text-slate-600 mb-1">4. Indicateurs validés</label>
                                <input type="text" data-tech-ind="${escapeHtml(p.id)}" value="${escapeHtml(arb.indicateurs_valides || p.indicateurs || '')}"
                                    placeholder="Indicateurs de réussite..." class="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white">
                            </div>
                        </div>
                        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                            <div class="p-3 rounded-xl bg-sky-50 border border-sky-200 space-y-2">
                                <div class="font-extrabold uppercase tracking-wider text-sky-900">🔧 Volet technique</div>
                                <div>
                                    <label class="block font-bold text-slate-700 mb-1">Avis technicien</label>
                                    <select data-tech-avis-tech="${escapeHtml(p.id)}" class="w-full px-2.5 py-2 rounded-lg border border-sky-300 bg-white">
                                        <option value="">--</option>
                                        ${CFG.AVIS_TECHNICIEN.map(a => `<option value="${escapeHtml(a)}" ${arb.avis_technicien === a ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}
                                    </select>
                                </div>
                                <div>
                                    <label class="block font-bold text-slate-700 mb-1">Commentaire technicien</label>
                                    <textarea rows="2" data-tech-comm-tech="${escapeHtml(p.id)}" placeholder="Observations techniques, contraintes, phasage..." class="w-full px-2.5 py-2 rounded-lg border border-sky-300 bg-white">${escapeHtml(arb.commentaire_technicien || '')}</textarea>
                                </div>
                            </div>
                            <div class="p-3 rounded-xl bg-indigo-50 border-2 border-indigo-200 space-y-2">
                                <div class="font-extrabold uppercase tracking-wider text-ccmvr_indigo">🏛️ Décision politique finale (Élus)</div>
                                <div>
                                    <label class="block font-bold text-slate-700 mb-1">Avis final élu</label>
                                    <select data-tech-dec="${escapeHtml(p.id)}" class="w-full px-2.5 py-2 rounded-lg border border-indigo-300 bg-white font-semibold">
                                        <option value="">--</option>
                                        ${CFG.DECISIONS_COMMISSION.map(d => `<option value="${escapeHtml(d)}" ${arb.decision === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}
                                    </select>
                                </div>
                                <div>
                                    <label class="block font-bold text-slate-700 mb-1">Commentaire élu</label>
                                    <textarea rows="2" data-tech-comm-elu="${escapeHtml(p.id)}" placeholder="Motivation politique, arbitrage de la présidence / bureau..." class="w-full px-2.5 py-2 rounded-lg border border-indigo-300 bg-white">${escapeHtml(arb.commentaire_elu || arb.commentaire || '')}</textarea>
                                </div>
                            </div>
                        </div>
                        <div class="flex justify-end">
                            <button type="button" data-save-tech="${escapeHtml(p.id)}" class="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-extrabold">
                                💾 Enregistrer l’analyse de faisabilité
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        reserveWrap.classList.remove('hidden');
        if (reserves.length === 0) {
            reserveEl.innerHTML = '<div class="text-xs text-slate-500 italic py-3">Aucune proposition de réserve disponible sur cette commission.</div>';
        } else {
            reserveEl.innerHTML = reserves.map((p, idx) => {
                const rangLabel = `#${idx + 4}`;
                const isTopReserve = idx < 3; // #4, #5, #6
                const adhLabel = p.pctAdhesion !== null
                    ? `${p.pctAdhesion}% adhésion (${p.nbAdhesions}/${p.nbPresents})`
                    : `${p.nbAdhesions ?? 0} adhésion(s)`;
                return `
                    <div class="p-4 rounded-2xl bg-white border ${isTopReserve ? 'border-amber-300 bg-amber-50/30' : 'border-slate-200'} flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-2 mb-1">
                                <span class="px-2 py-0.5 rounded-full text-xs font-extrabold ${isTopReserve ? 'bg-amber-200 text-amber-950' : 'bg-slate-100 text-slate-700'}">Rang ${rangLabel}</span>
                                <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800">${escapeHtml(adhLabel)}</span>
                                <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-900">${p.communesCount} commune(s)</span>
                                <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">Invest. : <strong>${escapeHtml(p.cout_investissement)}</strong></span>
                                <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">Fonct. : <strong>${escapeHtml(p.cout_fonctionnement)}</strong></span>
                                <span class="text-xs text-slate-500">${escapeHtml(p.echeance)}</span>
                            </div>
                            <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                            <div class="text-xs text-slate-600 line-clamp-2 mt-0.5">${escapeHtml(p.description)}</div>
                        </div>
                        <button type="button" data-tech-draft="${escapeHtml(p.id)}" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shrink-0">
                            ⬆️ Repêcher dans la sélection (0 à 3)
                        </button>
                    </div>
                `;
            }).join('');
        }

        top3El.querySelectorAll('[data-tech-dec]').forEach(sel => sel.addEventListener('change', () => {
            const pid = sel.getAttribute('data-tech-dec');
            const card = top3El.querySelector(`[data-tech-card="${CSS.escape(pid)}"]`);
            if (!card) return;
            card.classList.remove('tech-card-retenue', 'tech-card-reserve', 'tech-card-non-retenue', 'bg-white', 'border-sky-300');
            card.className = `p-5 rounded-2xl border-2 shadow-md space-y-4 transition-colors ${getTechCardClass(sel.value)}`;
        }));

        top3El.querySelectorAll('[data-tech-up], [data-tech-down]').forEach(btn => btn.addEventListener('click', async () => {
            const pid = btn.getAttribute('data-tech-up') || btn.getAttribute('data-tech-down');
            const isUp = btn.hasAttribute('data-tech-up');
            const idx = top3.findIndex(x => x.id === pid);
            const swapIdx = isUp ? idx - 1 : idx + 1;
            if (idx < 0 || swapIdx < 0 || swapIdx >= top3.length) return;
            const next = [...top3];
            [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
            try {
                await saveTechTop3Order(themeId, next);
                adm.techLastSavedAt = new Date();
                window.CCMVR_APP.showToast('Ordre mis à jour.', 'success');
                refreshLocalAdminView();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        }));

        top3El.querySelectorAll('[data-tech-remove-top3]').forEach(btn => btn.addEventListener('click', async () => {
            const pid = btn.getAttribute('data-tech-remove-top3');
            const item = top3.find(x => x.id === pid);
            if (!item) return;
            const arb = item.arbitrage || {};
            try {
                const savedRemoved = await API.upsertArbitrageAdmin(buildArbitragePayload(pid, themeId, arb, {
                    retenue_top3: false,
                    rang_commission: null
                }));
                syncLocalArbitrage(savedRemoved);
                const remaining = top3.filter(x => x.id !== pid);
                await saveTechTop3Order(themeId, remaining);
                adm.techLastSavedAt = new Date();
                window.CCMVR_APP.showToast('Action retirée de la sélection. Vous pouvez repêcher une proposition (#4, #5, #6...).', 'info');
                refreshLocalAdminView();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        }));

        reserveEl.querySelectorAll('[data-tech-draft]').forEach(btn => btn.addEventListener('click', async () => {
            if (top3.length >= 3) {
                window.CCMVR_APP.showToast('La sélection contient déjà 3 actions. Retirez-en une d’abord.', 'warning');
                return;
            }
            const pid = btn.getAttribute('data-tech-draft');
            const item = reserves.find(x => x.id === pid);
            if (!item) return;
            const arb = item.arbitrage || {};
            try {
                const savedDraft = await API.upsertArbitrageAdmin(buildArbitragePayload(pid, themeId, arb, {
                    retenue_top3: true,
                    rang_commission: top3.length + 1
                }));
                syncLocalArbitrage(savedDraft);
                adm.techLastSavedAt = new Date();
                window.CCMVR_APP.showToast('Proposition repêchée dans la sélection !', 'success');
                refreshLocalAdminView();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        }));

        top3El.querySelectorAll('[data-save-tech]').forEach(btn => btn.addEventListener('click', async () => {
            const pid = btn.getAttribute('data-save-tech');
            const p = adm.enriched.find(x => x.id === pid) || {};
            const curArb = p.arbitrage || {};
            const valStr = sel => {
                const el = document.querySelector(sel);
                return el ? el.value : '';
            };
            const newEch = valStr(`[data-tech-ech="${CSS.escape(pid)}"]`);
            const commEluVal = valStr(`[data-tech-comm-elu="${CSS.escape(pid)}"]`);
            try {
                if (newEch && newEch !== p.echeance) {
                    await API.updatePropositionAdmin(pid, { echeance: newEch });
                    syncLocalProp(pid, { echeance: newEch });
                }
                const savedTech = await API.upsertArbitrageAdmin(buildArbitragePayload(pid, themeId, curArb, {
                    est_competence: valStr(`[data-tech-comp="${CSS.escape(pid)}"]`),
                    coherent_financier: valStr(`[data-tech-fin="${CSS.escape(pid)}"]`),
                    avis_technicien: valStr(`[data-tech-avis-tech="${CSS.escape(pid)}"]`),
                    commentaire_technicien: valStr(`[data-tech-comm-tech="${CSS.escape(pid)}"]`),
                    decision: valStr(`[data-tech-dec="${CSS.escape(pid)}"]`),
                    commentaire_elu: commEluVal,
                    indicateurs_valides: valStr(`[data-tech-ind="${CSS.escape(pid)}"]`),
                    commentaire: commEluVal
                }));
                syncLocalArbitrage(savedTech);
                adm.techLastSavedAt = new Date();
                window.CCMVR_APP.showToast('Analyse de faisabilité enregistrée.', 'success');
                refreshLocalAdminView();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        }));
    }

    // --- 6. Graphiques Chart.js ---
    function destroyChart(key) {
        if (adm.charts[key]) { adm.charts[key].destroy(); adm.charts[key] = null; }
    }

    function renderCharts() {
        if (!window.Chart) return;
        const items = adm.filtered.filter(p => p.statut === 'active');
        const thLabels = CFG.THEMATIQUES.map(t => t.shortLabel);

        destroyChart('themes');
        adm.charts.themes = new window.Chart(document.getElementById('chart-themes'), {
            data: {
                labels: thLabels,
                datasets: [
                    { type: 'bar', label: 'Fiches actives', data: CFG.THEMATIQUES.map(t => items.filter(p => p.thematique === t.id).length), backgroundColor: 'rgba(66, 57, 107, 0.85)', borderRadius: 6, yAxisID: 'y' },
                    { type: 'line', label: 'Communes associées', data: CFG.THEMATIQUES.map(t => items.filter(p => p.thematique === t.id).reduce((s, p) => s + p.communesCount, 0)), borderColor: '#EA8E00', backgroundColor: '#EA8E00', tension: 0.3, yAxisID: 'y1' }
                ]
            },
            options: { responsive: true, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true, position: 'left' }, y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false } } } }
        });

        destroyChart('ppi');
        const echColors = ['#42396B', '#EA8E00', '#BDC106'];
        adm.charts.ppi = new window.Chart(document.getElementById('chart-ppi'), {
            type: 'bar',
            data: {
                labels: thLabels,
                datasets: CFG.ECHEANCES.map((e, idx) => ({
                    label: e.short,
                    data: CFG.THEMATIQUES.map(t => items.filter(p => p.thematique === t.id && p.echeance === e.value).reduce((s, p) => s + p.investBounds.midK, 0)),
                    backgroundColor: echColors[idx]
                }))
            },
            options: { responsive: true, plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } }
        });

        destroyChart('invest');
        adm.charts.invest = new window.Chart(document.getElementById('chart-invest'), {
            type: 'doughnut',
            data: {
                labels: CFG.COUT_INVESTISSEMENT.map(i => i.label),
                datasets: [{ data: CFG.COUT_INVESTISSEMENT.map(i => items.filter(p => p.cout_investissement === i.value).length), backgroundColor: ['#BDC106', '#EA8E00', '#E4093B', '#94a3b8'] }]
            },
            options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
        });

        destroyChart('fonct');
        adm.charts.fonct = new window.Chart(document.getElementById('chart-fonct'), {
            type: 'bar',
            data: {
                labels: CFG.COUT_FONCTIONNEMENT.map(f => f.label),
                datasets: [{ label: 'Fiches', data: CFG.COUT_FONCTIONNEMENT.map(f => items.filter(p => p.cout_fonctionnement === f.value).length), backgroundColor: '#42396B', borderRadius: 6 }]
            },
            options: { indexAxis: 'y', responsive: true, plugins: { legend: { display: false } } }
        });

        renderRadarChart();

        destroyChart('portee');
        adm.charts.portee = new window.Chart(document.getElementById('chart-portee'), {
            type: 'bar',
            data: {
                labels: [...CFG.PORTEE_OPTIONS.map(p => p.label), ...CFG.ACTEURS_OPTIONS.map(a => `Associer : ${a}`)],
                datasets: [{
                    label: 'Occurrences',
                    data: [...CFG.PORTEE_OPTIONS.map(po => items.filter(p => p.portee_communes === po.value).length), ...CFG.ACTEURS_OPTIONS.map(a => items.filter(p => (p.acteurs_associer || []).includes(a)).length)],
                    backgroundColor: ['#42396B', '#EA8E00', '#BDC106', '#0284c7', '#16a34a', '#7c3aed', '#db2777', '#64748b'],
                    borderRadius: 6
                }]
            },
            options: { responsive: true, plugins: { legend: { display: false } } }
        });

        destroyChart('publics');
        const pubCounts = {};
        items.forEach(p => { pubCounts[p.publicCible] = (pubCounts[p.publicCible] || 0) + 1; });
        const pubSorted = Object.entries(pubCounts).sort((a, b) => b[1] - a[1]);
        adm.charts.publics = new window.Chart(document.getElementById('chart-publics'), {
            type: 'bar',
            data: {
                labels: pubSorted.map(x => x[0]),
                datasets: [{ label: 'Fiches', data: pubSorted.map(x => x[1]), backgroundColor: '#EA8E00', borderRadius: 6 }]
            },
            options: { indexAxis: 'y', responsive: true, plugins: { legend: { display: false } } }
        });

        destroyChart('besoins');
        const besCounts = {};
        items.forEach(p => { besCounts[p.typeBesoin] = (besCounts[p.typeBesoin] || 0) + 1; });
        const besSorted = Object.entries(besCounts).sort((a, b) => b[1] - a[1]);
        adm.charts.besoins = new window.Chart(document.getElementById('chart-besoins'), {
            type: 'bar',
            data: {
                labels: besSorted.map(x => x[0]),
                datasets: [{ label: 'Fiches', data: besSorted.map(x => x[1]), backgroundColor: '#42396B', borderRadius: 6 }]
            },
            options: { indexAxis: 'y', responsive: true, plugins: { legend: { display: false } } }
        });
    }

    function renderRadarChart() {
        const target = document.getElementById('adm-radar-commune').value || CFG.COMMUNES[0];
        destroyChart('radar');
        const all = adm.enriched.filter(p => p.statut === 'active');
        const div = Math.max(1, new Set(all.map(p => p.commune)).size);
        adm.charts.radar = new window.Chart(document.getElementById('chart-radar'), {
            type: 'radar',
            data: {
                labels: CFG.THEMATIQUES.map(t => t.shortLabel),
                datasets: [
                    { label: target, data: CFG.THEMATIQUES.map(t => all.filter(p => p.commune === target && p.thematique === t.id).length), borderColor: '#42396B', backgroundColor: 'rgba(66,57,107,0.22)' },
                    { label: 'Moyenne CCMVR', data: CFG.THEMATIQUES.map(t => Number((all.filter(p => p.thematique === t.id).length / div).toFixed(2))), borderColor: '#EA8E00', backgroundColor: 'rgba(234,142,0,0.16)' }
                ]
            },
            options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
        });
    }

    // --- Édition, Suppression, Impression Fiche Action ---
    function openEditModal(id) {
        const p = adm.enriched.find(x => x.id === id);
        if (!p) return;
        document.getElementById('edit-prop-id').value = p.id;
        document.getElementById('edit-intitule').value = p.intitule;
        document.getElementById('edit-description').value = p.description;
        document.getElementById('edit-besoin').value = p.besoin_publics;
        document.getElementById('edit-invest').value = p.cout_investissement;
        document.getElementById('edit-fonct').value = p.cout_fonctionnement;
        document.getElementById('edit-financements').value = p.financements || '';
        document.getElementById('edit-echeance').value = p.echeance;
        document.getElementById('edit-indicateurs').value = p.indicateurs || '';
        document.getElementById('admin-edit-modal').classList.add('active');
    }

    async function saveEditModal(e) {
        e.preventDefault();
        const id = document.getElementById('edit-prop-id').value;
        try {
            await API.updatePropositionAdmin(id, {
                intitule: document.getElementById('edit-intitule').value.trim(),
                description: document.getElementById('edit-description').value.trim(),
                besoin_publics: document.getElementById('edit-besoin').value.trim(),
                cout_investissement: document.getElementById('edit-invest').value,
                cout_fonctionnement: document.getElementById('edit-fonct').value,
                financements: document.getElementById('edit-financements').value.trim(),
                echeance: document.getElementById('edit-echeance').value,
                indicateurs: document.getElementById('edit-indicateurs').value.trim()
            });
            document.getElementById('admin-edit-modal').classList.remove('active');
            window.CCMVR_APP.showToast('Fiche action mise à jour.', 'success');
            await loadData();
        } catch (err) {
            window.CCMVR_APP.showToast(err.message, 'error');
        }
    }

    async function deleteProp(id) {
        if (!confirm('Supprimer définitivement cette fiche action ?')) return;
        try {
            await API.deletePropositionAdmin(id);
            window.CCMVR_APP.showToast('Fiche action supprimée.', 'info');
            await loadData();
        } catch (err) {
            window.CCMVR_APP.showToast(err.message, 'error');
        }
    }

    function buildFicheHtml(p, indexLabel = '') {
        const th = CFG.getThemeById(p.thematique);
        const arb = p.arbitrage || {};
        const adhTxt = p.pctAdhesion !== null
            ? `${p.pctAdhesion} % (${p.nbAdhesions}/${p.nbPresents} présents)`
            : (p.nbAdhesions !== null ? `${p.nbAdhesions} adhésion(s)` : 'Non renseignée');
        return `
            <div style="font-family: Inter, sans-serif; color: #1e293b; max-width: 780px; margin: 0 auto;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 3px solid #42396B; padding-bottom: 12px; margin-bottom: 18px;">
                    <div>
                        <div style="font-size:11px; text-transform:uppercase; letter-spacing:1px; color:#EA8E00; font-weight:700;">Plan-guide du mandat 2026–2032 · CCMVR ${indexLabel ? `· ${escapeHtml(indexLabel)}` : ''}</div>
                        <h1 style="font-size:22px; font-weight:800; color:#42396B; margin:4px 0 0;">Fiche Action Projet</h1>
                    </div>
                    <div style="text-align:right; font-size:12px;">
                        <div><strong>Origine :</strong> ${escapeHtml(p.commune)}</div>
                        <div><strong>Adhésion :</strong> ${escapeHtml(adhTxt)}</div>
                    </div>
                </div>
                <table style="width:100%; border-collapse:collapse; font-size:13px;">
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; width:30%; background:#f8fafc;"><strong>1. Intitulé</strong></td><td style="padding:8px; border:1px solid #cbd5e1;"><strong>${escapeHtml(p.intitule)}</strong></td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Thématique</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(th.label)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Rapporteur / Instance</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.auteur_nom)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Communes associées</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.communesNames.join(', ') || p.commune)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Portée envisagée</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(CFG.formatPortee(p.portee_communes, p.communes_concernees))}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>2. Contenu concret</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.description)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Besoin &amp; publics</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.besoin_publics)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>3. Partenaires</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml((p.acteurs_associer || []).join(', '))}${p.acteurs_autres ? ` (${escapeHtml(p.acteurs_autres)})` : ''}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Échéance</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.echeance)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>4. Coûts estimés</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">Invest. : ${escapeHtml(p.cout_investissement)} · Fonct. : ${escapeHtml(p.cout_fonctionnement)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Financements</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.financements || 'À définir')}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>5. Indicateurs</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(arb.indicateurs_valides || p.indicateurs || 'À définir')}</td></tr>
                    ${(arb.decision || arb.avis_technicien || arb.est_competence || arb.coherent_financier) ? `<tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Analyse de faisabilité</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">Compétence : ${escapeHtml(arb.est_competence || '—')} · Faisabilité fin. : ${escapeHtml(arb.coherent_financier || '—')}<br>Avis technicien : ${escapeHtml(arb.avis_technicien || '—')}${arb.commentaire_technicien ? ` (${escapeHtml(arb.commentaire_technicien)})` : ''}<br><strong>Avis final élu : ${escapeHtml(arb.decision || '—')}</strong>${(arb.commentaire_elu || arb.commentaire) ? ` (${escapeHtml(arb.commentaire_elu || arb.commentaire)})` : ''}</td></tr>` : ''}
                </table>
            </div>
        `;
    }

    function printFicheAction(id) {
        const p = adm.enriched.find(x => x.id === id);
        if (!p) return;
        document.getElementById('print-fiche-container').innerHTML = buildFicheHtml(p);
        window.print();
    }

    function printCommissionDossierTop3() {
        const themeId = document.getElementById('adm-comm-theme-select').value || adm.filters.thematique || CFG.THEMATIQUES[0].id;
        const th = CFG.getThemeById(themeId);
        const candidates = adm.enriched
            .filter(p => p.thematique === themeId && p.statut === 'active')
            .sort((a, b) => (b.nbAdhesions ?? -1) - (a.nbAdhesions ?? -1) || b.communesCount - a.communesCount);

        let top3 = candidates.filter(p => p.arbitrage && p.arbitrage.retenue_top3);
        const isProvisoire = top3.length === 0;
        if (isProvisoire) top3 = candidates.slice(0, 3);

        if (top3.length === 0) {
            window.CCMVR_APP.showToast('Aucune fiche action disponible pour cette thématique.', 'warning');
            return;
        }

        const coverHtml = `
            <div style="font-family: Inter, sans-serif; color: #1e293b; max-width: 780px; margin: 0 auto; padding-top: 24px;">
                <div style="border-left: 6px solid #42396B; padding-left: 16px; margin-bottom: 24px;">
                    <div style="font-size:12px; font-weight:800; color:#EA8E00; text-transform:uppercase; letter-spacing:1px;">Plan-guide du mandat 2026–2032 · CCMVR</div>
                    <h1 style="font-size:28px; font-weight:800; color:#42396B; margin:6px 0;">Dossier Commission — Sélection (${top3.length} action(s))</h1>
                    <div style="font-size:16px; font-weight:700; color:#334155;">${escapeHtml(th.label)} ${isProvisoire ? '· (Provisoire)' : '· (Priorisation par adhésion)'}</div>
                </div>
                <p style="font-size:13px; color:#475569; margin-bottom:20px;">Édité le ${new Date().toLocaleDateString('fr-FR')} · ${candidates.length} fiche(s) étudiée(s) sur cette thématique.</p>
                <table style="width:100%; border-collapse:collapse; font-size:13px;">
                    <thead>
                        <tr style="background:#42396B; color:#fff;">
                            <th style="padding:8px; text-align:left;">#</th>
                            <th style="padding:8px; text-align:left;">Action</th>
                            <th style="padding:8px; text-align:left;">Adhésion</th>
                            <th style="padding:8px; text-align:left;">Investissement</th>
                            <th style="padding:8px; text-align:left;">Échéance</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${top3.map((p, idx) => `
                            <tr>
                                <td style="padding:8px; border:1px solid #cbd5e1; font-weight:800;">#${idx + 1}</td>
                                <td style="padding:8px; border:1px solid #cbd5e1; font-weight:700;">${escapeHtml(p.intitule)}</td>
                                <td style="padding:8px; border:1px solid #cbd5e1;">${p.pctAdhesion !== null ? `${p.pctAdhesion}%` : `${p.nbAdhesions ?? 0}`}</td>
                                <td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.cout_investissement)}</td>
                                <td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.echeance)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;

        const pagesHtml = top3.map((p, idx) => `
            <div class="print-page-break">
                ${buildFicheHtml(p, `Action retenue #${idx + 1}`)}
            </div>
        `).join('');

        document.getElementById('print-fiche-container').innerHTML = coverHtml + pagesHtml;
        window.print();
    }

    // --- 7. Exports CSV ---
    function downloadCsv(filename, headers, rows) {
        const sep = ';';
        const esc = v => {
            const s = (v === null || v === undefined ? '' : String(v)).replace(/"/g, '""');
            return /("|;|\n|\r)/.test(s) ? `"${s}"` : s;
        };
        const content = [headers.map(esc).join(sep), ...rows.map(r => r.map(esc).join(sep))].join('\n');
        const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), content], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
    }

    function exportAllCsv() {
        const headers = [
            'Statut', 'Fusionnee_Dans_ID', 'Thematique', 'Commune_Origine', 'Rapporteur_Instance',
            'Nb_Communes', 'Communes_Associees', 'Nb_Adhesions', 'Nb_Presents', 'Pct_Adhesion', 'Retenue_Selection',
            'Intitule', 'Description', 'Public_Cible', 'Type_Besoin', 'Besoin_Publics_Complet',
            'Portee', 'Communes_Concernees', 'Cout_Investissement', 'Cout_Fonctionnement',
            'Financements', 'Acteurs', 'Echeance', 'Indicateurs'
        ];
        const rows = adm.filtered.map(p => [
            p.statut, p.merged_into_id || '', CFG.getThemeById(p.thematique).label, p.commune, p.auteur_nom,
            p.communesCount, p.communesNames.join(' | '), p.nbAdhesions ?? '', p.nbPresents ?? '', p.pctAdhesion !== null ? `${p.pctAdhesion}%` : '',
            (p.arbitrage && p.arbitrage.retenue_top3) ? 'Oui' : 'Non',
            p.intitule, p.description, p.publicCible, p.typeBesoin, p.besoin_publics,
            p.portee_communes, (p.communes_concernees || []).join(', '), p.cout_investissement, p.cout_fonctionnement,
            p.financements, (p.acteurs_associer || []).join(', '), p.echeance, p.indicateurs
        ]);
        downloadCsv(`Export_Catalogue_CCMVR_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }

    function exportGrilleCommissionCsv() {
        const headers = [
            'Thematique', 'Date_Commission', 'Nb_Presents', 'Nb_Communes', 'Communes', 'Intitule', 'Description',
            'Cout_Investissement', 'Cout_Fonctionnement', 'Echeance',
            'Nb_Adhesions', 'Pct_Adhesion', 'Retenue_Selection',
            'Grille_1_Competence', 'Grille_2_Faisabilite_Financiere', 'Avis_Technicien', 'Commentaire_Technicien', 'Avis_Final_Elu', 'Commentaire_Elu', 'Indicateurs_Valides'
        ];
        const actives = adm.filtered.filter(p => p.statut === 'active')
            .sort((a, b) => a.thematique.localeCompare(b.thematique) || (b.nbAdhesions ?? -1) - (a.nbAdhesions ?? -1));
        const rows = actives.map(p => {
            const arb = p.arbitrage || {};
            return [
                CFG.getThemeById(p.thematique).label, p.dateCommission || '', p.nbPresents ?? '',
                p.communesCount, p.communesNames.join(' | '), p.intitule, p.description,
                p.cout_investissement, p.cout_fonctionnement, p.echeance,
                p.nbAdhesions ?? '', p.pctAdhesion !== null ? `${p.pctAdhesion}%` : '', arb.retenue_top3 ? 'Oui' : 'Non',
                arb.est_competence || '', arb.coherent_financier || '', arb.avis_technicien || '', arb.commentaire_technicien || '', arb.decision || '', arb.commentaire_elu || arb.commentaire || '', arb.indicateurs_valides || p.indicateurs || ''
            ];
        });
        downloadCsv(`Grille_Analyse_Faisabilite_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }

    function exportFichesCommunesCsv() {
        const headers = ['Commune', 'Thematique', 'Intitule_Fiche', 'Rapporteur_Instance', 'Investissement', 'Echeance'];
        const actives = adm.enriched.filter(p => p.statut === 'active' && p.commune !== 'Commission EPCI')
            .sort((a, b) => a.commune.localeCompare(b.commune) || a.thematique.localeCompare(b.thematique));
        const rows = actives.map(p => [
            p.commune, CFG.getThemeById(p.thematique).label, p.intitule, p.auteur_nom, p.cout_investissement, p.echeance
        ]);
        downloadCsv(`Fiches_14_Communes_CCMVR_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }

    function exportMatrixCsv() {
        const actives = adm.enriched.filter(p => p.statut === 'active');
        const headers = ['Commune', ...CFG.THEMATIQUES.map(t => t.label)];
        const rows = CFG.COMMUNES.map(c => [
            c,
            ...CFG.THEMATIQUES.map(t => `${actives.filter(p => p.commune === c && p.thematique === t.id).length} fiche(s)`)
        ]);
        downloadCsv(`Matrice_14x12_CCMVR_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }

    function init() {
        document.getElementById('btn-open-admin').addEventListener('click', () => {
            document.getElementById('admin-login-modal').classList.add('active');
            document.getElementById('admin-user').focus();
        });
        document.getElementById('btn-close-admin-login').addEventListener('click', () => document.getElementById('admin-login-modal').classList.remove('active'));
        document.getElementById('btn-admin-login').addEventListener('click', login);
        document.getElementById('admin-pwd').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
        document.getElementById('btn-admin-logout').addEventListener('click', () => {
            document.getElementById('admin-dashboard').classList.remove('active');
            API.signOutAdmin();
        });
        document.getElementById('btn-admin-refresh').addEventListener('click', loadData);

        const btnRotateCodes = document.getElementById('btn-adm-rotate-all-codes');
        if (btnRotateCodes) {
            btnRotateCodes.addEventListener('click', async () => {
                if (!confirm('Régénérer aléatoirement les 14 mots de passe communes et le mot de passe unique des commissions ?\n\nLes anciens codes cesseront immédiatement de fonctionner.')) return;
                btnRotateCodes.disabled = true;
                try {
                    const res = await API.rotateAllCodesAdmin();
                    await loadData();
                    window.CCMVR_APP.showToast(`${res.commune_codes_rotated || 14} codes communes et le code unique commissions régénérés.`, 'success');
                } catch (err) {
                    window.CCMVR_APP.showToast(err.message, 'error');
                } finally {
                    btnRotateCodes.disabled = false;
                }
            });
        }

        document.getElementById('btn-copy-commission-global-code')?.addEventListener('click', () => {
            const val = document.getElementById('adm-commission-global-code').value.trim();
            if (!val) return;
            navigator.clipboard?.writeText(val);
            window.CCMVR_APP.showToast(`Mot de passe unique copié : ${val}`, 'info');
        });
        document.getElementById('btn-save-commission-global-code')?.addEventListener('click', async () => {
            const val = document.getElementById('adm-commission-global-code').value.trim();
            if (!val) return;
            try {
                adm.raw.config = await API.updateCommissionGlobalCodeAdmin(val);
                renderCodesTables();
                window.CCMVR_APP.showToast('Mot de passe unique des commissions enregistré.', 'success');
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });

        const bindF = (id, key) => document.getElementById(id).addEventListener('change', e => { adm.filters[key] = e.target.value; applyFilters(); });
        bindF('adm-filter-commune', 'commune');
        bindF('adm-filter-theme', 'thematique');
        bindF('adm-filter-public', 'publicCible');
        bindF('adm-filter-besoin', 'typeBesoin');
        bindF('adm-filter-echeance', 'echeance');
        bindF('adm-filter-invest', 'invest');
        bindF('adm-filter-portee', 'portee');
        bindF('adm-filter-statut', 'statut');
        document.getElementById('adm-filter-search').addEventListener('input', e => { adm.filters.search = e.target.value; applyFilters(); });
        document.getElementById('btn-adm-reset-filters').addEventListener('click', () => {
            adm.filters = { commune: '', thematique: '', publicCible: '', typeBesoin: '', echeance: '', invest: '', portee: '', statut: 'active', search: '' };
            ['adm-filter-commune', 'adm-filter-theme', 'adm-filter-public', 'adm-filter-besoin', 'adm-filter-echeance', 'adm-filter-invest', 'adm-filter-portee', 'adm-filter-search'].forEach(id => { document.getElementById(id).value = ''; });
            document.getElementById('adm-filter-statut').value = 'active';
            applyFilters();
        });

        document.querySelectorAll('[data-admin-tab]').forEach(btn => btn.addEventListener('click', () => switchTab(btn.getAttribute('data-admin-tab'))));

        // Pilotage
        document.getElementById('adm-mode-manuel').addEventListener('click', async () => {
            adm.raw.config = await API.saveConfigAdmin({ mode_pilotage: 'manuel' });
            renderPilotage();
        });
        document.getElementById('adm-mode-dates').addEventListener('click', async () => {
            adm.raw.config = await API.saveConfigAdmin({ mode_pilotage: 'dates' });
            renderPilotage();
        });
        [1, 2, 3, 4].forEach(n => {
            const btn = document.getElementById(`adm-global-p${n}`);
            if (!btn) return;
            btn.addEventListener('click', async () => {
                adm.raw.config = await API.saveConfigAdmin({ mode_pilotage: 'manuel', phase_globale: n });
                renderPilotage();
                renderTechniciensPanel();
                window.CCMVR_APP.showToast(`Tout le territoire basculé en Étape ${n}.`, 'success');
            });
        });

        document.getElementById('btn-save-dates').addEventListener('click', async () => {
            const d2 = document.getElementById('adm-date-p2').value;
            const d3 = document.getElementById('adm-date-p3').value;
            const d4 = document.getElementById('adm-date-p4').value;
            adm.raw.config = await API.saveConfigAdmin({
                mode_pilotage: 'dates',
                date_debut_phase2: d2 ? new Date(d2).toISOString() : null,
                date_debut_phase3: d3 ? new Date(d3).toISOString() : null,
                date_debut_phase4: d4 ? new Date(d4).toISOString() : null
            });
            renderPilotage();
            window.CCMVR_APP.showToast('Calendrier automatique enregistré.', 'success');
        });

        // Étape 3 Analyse de faisabilité
        document.getElementById('btn-tech-back-constellation').addEventListener('click', () => {
            adm.techSelectedTheme = null;
            renderTechniciensPanel();
        });
        document.getElementById('btn-tech-all-p3').addEventListener('click', async () => {
            try {
                adm.raw.config = await API.saveConfigAdmin({ mode_pilotage: 'manuel', phase_globale: 3, phase_overrides: {} });
                window.CCMVR_APP.showToast('Toutes les commissions sont passées en Étape 3 (Analyse de faisabilité).', 'success');
                renderPilotage();
                renderTechniciensPanel();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });
        document.getElementById('btn-tech-all-p4').addEventListener('click', async () => {
            if (!confirm('Publier le Plan de mandat définitif (Étape 4) pour toutes les commissions ? Les axes retenus et analyses deviendront consultables librement.')) return;
            try {
                adm.raw.config = await API.saveConfigAdmin({ mode_pilotage: 'manuel', phase_globale: 4, phase_overrides: {} });
                window.CCMVR_APP.showToast('Plan de mandat définitif (Étape 4) publié !', 'success');
                renderPilotage();
                renderTechniciensPanel();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });
        document.getElementById('btn-tech-close-to-p3').addEventListener('click', async () => {
            const themeId = adm.techSelectedTheme;
            if (!themeId) return;
            const nextOv = { ...(adm.raw.config.phase_overrides || {}), [themeId]: 3 };
            try {
                adm.raw.config = await API.saveConfigAdmin({ phase_overrides: nextOv });
                window.CCMVR_APP.showToast('Passage en Étape 3 (Analyse de faisabilité).', 'success');
                renderTechniciensPanel();
                renderPilotage();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });
        document.getElementById('btn-tech-publish-p4').addEventListener('click', async () => {
            const themeId = adm.techSelectedTheme;
            if (!themeId) return;
            const nextOv = { ...(adm.raw.config.phase_overrides || {}), [themeId]: 4 };
            try {
                adm.raw.config = await API.saveConfigAdmin({ phase_overrides: nextOv });
                window.CCMVR_APP.showToast('Commission publiée dans le Plan de mandat définitif (Étape 4) !', 'success');
                renderTechniciensPanel();
                renderPilotage();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });

        // Catalogue & Fusion
        document.getElementById('btn-clear-merge').addEventListener('click', () => { adm.mergeSelection.clear(); renderCatalogue(); });
        document.getElementById('btn-open-merge-modal').addEventListener('click', openMergeModal);
        document.getElementById('btn-close-merge-modal').addEventListener('click', () => document.getElementById('admin-merge-modal').classList.remove('active'));
        document.getElementById('btn-confirm-merge').addEventListener('click', confirmMerge);

        // Commission
        document.getElementById('adm-comm-theme-select').addEventListener('change', renderCommissionConsole);
        document.getElementById('btn-adm-save-session').addEventListener('click', async () => {
            const themeId = document.getElementById('adm-comm-theme-select').value;
            const d = document.getElementById('adm-comm-date').value;
            const n = document.getElementById('adm-comm-presents').value;
            if (!d || !n || Number(n) < 1) {
                window.CCMVR_APP.showToast('Renseignez la date et le nombre de présents (≥ 1).', 'warning');
                return;
            }
            try {
                await API.upsertCommissionSessionAdmin(themeId, d, Number(n));
                window.CCMVR_APP.showToast('Séance enregistrée.', 'success');
                await loadData();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });
        document.getElementById('btn-comm-fullscreen').addEventListener('click', () => {
            const wrap = document.getElementById('adm-comm-panel-wrap');
            const btn = document.getElementById('btn-comm-fullscreen');
            const active = wrap.classList.toggle('projector-fullscreen');
            document.body.classList.toggle('has-projector-fullscreen', active);
            if (btn) btn.textContent = active ? '✕ Quitter plein écran' : '🖥️ Plein écran vidéoprojecteur';
        });
        document.getElementById('btn-comm-print-top3').addEventListener('click', printCommissionDossierTop3);

        // Radar & Edit
        document.getElementById('adm-radar-commune').addEventListener('change', renderRadarChart);
        document.getElementById('btn-close-edit-modal').addEventListener('click', () => document.getElementById('admin-edit-modal').classList.remove('active'));
        document.getElementById('admin-edit-form').addEventListener('submit', saveEditModal);

        // Exports
        document.getElementById('btn-exp-all').addEventListener('click', exportAllCsv);
        document.getElementById('btn-exp-grille').addEventListener('click', exportGrilleCommissionCsv);
        document.getElementById('btn-exp-paniers').addEventListener('click', exportFichesCommunesCsv);
        document.getElementById('btn-exp-matrix').addEventListener('click', exportMatrixCsv);
        document.getElementById('btn-exp-dossier-top3').addEventListener('click', printCommissionDossierTop3);

        // Synthèse DGS
        document.querySelectorAll('[data-synth-step]').forEach(btn => btn.addEventListener('click', () => {
            adm.synthStep = Number(btn.getAttribute('data-synth-step'));
            renderSyntheseDgs();
        }));
        document.getElementById('btn-synth-group-theme').addEventListener('click', () => {
            adm.synthGroupBy = 'theme';
            renderSyntheseDgs();
        });
        document.getElementById('btn-synth-group-commune').addEventListener('click', () => {
            adm.synthGroupBy = 'commune';
            renderSyntheseDgs();
        });

        // Maintenance & Données de test (exclusif admin@ccmvr.fr)
        document.getElementById('btn-maint-seed-test').addEventListener('click', async () => {
            const btn = document.getElementById('btn-maint-seed-test');
            const prev = btn.textContent;
            btn.disabled = true;
            btn.textContent = 'Injection en cours...';
            try {
                const res = await API.seedTestDataAdmin();
                window.CCMVR_APP.showToast(`Jeu de test injecté : ${res.propositions_created} fiches, ${res.arbitrages_created} adhésions/analyses !`, 'success');
                await loadData();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = prev;
            }
        });
        document.getElementById('btn-maint-clear-test').addEventListener('click', async () => {
            if (!confirm('Supprimer toutes les données de test (is_test) ? Les données réelles seront conservées.')) return;
            try {
                const res = await API.clearTestDataAdmin();
                window.CCMVR_APP.showToast(`Données de test supprimées (${res.deleted_propositions} fiches). Données réelles conservées.`, 'success');
                await loadData();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });
        document.getElementById('btn-maint-open-reset').addEventListener('click', () => {
            document.getElementById('adm-reset-confirm-input').value = '';
            document.getElementById('admin-reset-modal').classList.add('active');
        });
        document.getElementById('btn-close-reset-modal').addEventListener('click', () => document.getElementById('admin-reset-modal').classList.remove('active'));
        document.getElementById('btn-cancel-reset-modal').addEventListener('click', () => document.getElementById('admin-reset-modal').classList.remove('active'));
        document.getElementById('btn-maint-confirm-reset').addEventListener('click', async () => {
            const conf = document.getElementById('adm-reset-confirm-input').value.trim();
            if (conf !== 'REINITIALISER') {
                window.CCMVR_APP.showToast('Tapez exactement REINITIALISER pour confirmer.', 'warning');
                return;
            }
            try {
                await API.resetAllDataAdmin(conf);
                document.getElementById('admin-reset-modal').classList.remove('active');
                window.CCMVR_APP.showToast('Base Plan-guide réinitialisée (test + réel).', 'info');
                await loadData();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });
    }

    return { init };
})();
