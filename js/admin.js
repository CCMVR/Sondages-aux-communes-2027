// Tableau de bord Administrateur (v4.4) — Pilotage phases, Synthèse DGS, Fusion doublons, Paniers, Séance Commission, Analyse technicien & Exports
window.CCMVR_ADMIN = (function () {
    const CFG = window.CCMVR_CONFIG;
    const API = window.CCMVR_API;
    const MAP_UI = window.CCMVR_MAP_UI;
    const { escapeHtml } = CFG;

    const adm = {
        email: '',
        raw: {
            config: { mode_pilotage: 'manuel', phase_globale: 1, phase_overrides: {}, commission_live_open: false },
            elus: [],
            propositions: [],
            soutiens_p1: [],
            paniers_communes: [],
            votes_commission: [],
            arbitrages_commission: [],
            commune_codes: [],
            commission_codes: []
        },
        enriched: [],
        filtered: [],
        activeTab: 'synthese',
        synthStep: 1,
        synthGroupBy: 'theme',
        rankMode: 'soutiens', // 'soutiens' | 'communes'
        dbSubtab: 'props',
        techSelectedTheme: null,
        techLastSavedAt: null,
        mergeSelection: new Set(),
        adminBasketIds: [],
        commissionPollTimer: null,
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
        if (ov && [1, 2, 3, 4, 5].includes(Number(ov))) return Number(ov);
        if (c.mode_pilotage === 'dates') {
            const now = Date.now();
            let p = 1;
            if (c.date_debut_phase2 && now >= new Date(c.date_debut_phase2).getTime()) p = 2;
            if (c.date_debut_phase3 && now >= new Date(c.date_debut_phase3).getTime()) p = 3;
            if (c.date_debut_phase4 && now >= new Date(c.date_debut_phase4).getTime()) p = 4;
            if (c.date_debut_phase5 && now >= new Date(c.date_debut_phase5).getTime()) p = 5;
            return p;
        }
        return Number(c.phase_globale || 1);
    }

    function enrichData() {
        const soutiensByProp = {};
        adm.raw.soutiens_p1.forEach(s => {
            soutiensByProp[s.proposition_id] = (soutiensByProp[s.proposition_id] || 0) + 1;
        });

        const paniersByProp = {};
        adm.raw.paniers_communes.forEach(b => {
            if (!paniersByProp[b.proposition_id]) paniersByProp[b.proposition_id] = [];
            paniersByProp[b.proposition_id].push(b);
        });

        const votesCommByProp = {};
        adm.raw.votes_commission.forEach(vc => {
            if (!votesCommByProp[vc.proposition_id]) votesCommByProp[vc.proposition_id] = { pour: 0, contre: 0, abstention: 0 };
            if (votesCommByProp[vc.proposition_id][vc.vote] !== undefined) votesCommByProp[vc.proposition_id][vc.vote] += 1;
        });

        const arbByProp = {};
        adm.raw.arbitrages_commission.forEach(a => { arbByProp[a.proposition_id] = a; });

        adm.enriched = adm.raw.propositions.map(p => {
            const paniers = paniersByProp[p.id] || [];
            const vc = votesCommByProp[p.id] || { pour: 0, contre: 0, abstention: 0 };
            const arb = arbByProp[p.id] || null;
            const parsedQ3 = CFG.parseBesoinPublics(p.besoin_publics);
            return {
                ...p,
                statut: p.statut || 'active',
                publicCible: parsedQ3.publicCible,
                typeBesoin: parsedQ3.typeBesoin,
                soutiensCount: soutiensByProp[p.id] || 0,
                communesSoutienList: paniers.map(x => `${x.commune} (#${x.rang})`),
                communesNames: paniers.map(x => x.commune),
                communesCount: paniers.length,
                rang1Count: paniers.filter(x => x.rang === 1).length,
                smartVotes: vc,
                arbitrage: arb,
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

    // --- Connexion / Refresh ---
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
        const testElus = (adm.raw.elus || []).filter(e => e.is_test).length;
        if (testProps > 0 || testElus > 0) {
            banner.classList.remove('hidden');
            txt.textContent = `⚠️ Données de test actives : ${testProps} proposition(s) et ${testElus} élu(s) de test dans la base.`;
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

        fill('adm-filter-echeance', CFG.ECHEANCES.map(e => ({ v: e.value, l: e.value })), 'Toutes échéances');
        fill('adm-filter-invest', CFG.COUT_INVESTISSEMENT.map(i => ({ v: i.value, l: i.label })), 'Tous coûts invest.');
        fill('adm-filter-portee', CFG.PORTEE_OPTIONS.map(p => ({ v: p.value, l: p.label })), 'Toutes portées');

        const basketC = document.getElementById('adm-basket-commune');
        const basketT = document.getElementById('adm-basket-theme');
        if (basketC && !basketC.options.length) {
            basketC.innerHTML = CFG.COMMUNES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        }
        if (basketT && !basketT.options.length) {
            basketT.innerHTML = CFG.THEMATIQUES.map(t => `<option value="${escapeHtml(t.id)}">${t.icon} ${escapeHtml(t.label)}</option>`).join('');
        }

        const commSel = document.getElementById('adm-comm-theme-select');
        if (commSel && !commSel.options.length) {
            commSel.innerHTML = CFG.THEMATIQUES.map(t => `<option value="${escapeHtml(t.id)}">${t.icon} ${escapeHtml(t.label)}</option>`).join('');
            if (adm.raw.config.commission_live_theme) commSel.value = adm.raw.config.commission_live_theme;
        }
        const radarSel = document.getElementById('adm-radar-commune');
        if (radarSel && !radarSel.options.length) {
            radarSel.innerHTML = CFG.COMMUNES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        }
    }

    function stopAdmPoll() {
        if (adm.commissionPollTimer) {
            clearInterval(adm.commissionPollTimer);
            adm.commissionPollTimer = null;
        }
    }

    function switchTab(tabId) {
        if (tabId === 'maintenance' && adm.email.toLowerCase() !== CFG.PRIMARY_ADMIN_EMAIL) {
            tabId = 'synthese';
        }
        adm.activeTab = tabId;
        if (tabId !== 'commission') stopAdmPoll();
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
            case 'classement': renderClassement(); break;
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
        const paniers = adm.raw.paniers_communes || [];
        const arbs = adm.raw.arbitrages_commission || [];

        const communesAvecIdees = new Set(actives.map(p => p.commune)).size;
        const communesAvecPanier = new Set(paniers.map(b => b.commune)).size;
        const top3Commissions = arbs.filter(a => a.retenue_top3).length;
        const themesAvecTop3 = new Set(arbs.filter(a => a.retenue_top3).map(a => a.thematique)).size;
        const techArbitrees = arbs.filter(a => a.decision || a.est_competence || a.coherent_financier).length;
        const themesClosP4 = CFG.THEMATIQUES.filter(t => resolveEffectivePhase(t.id) >= 4).length;

        document.getElementById('adm-synth-cards').innerHTML = `
            <div class="p-4 rounded-2xl bg-indigo-50 border-2 border-indigo-200">
                <div class="text-xs font-extrabold uppercase tracking-wider text-ccmvr_indigo">Étape 1 · Boîte à idées</div>
                <div class="text-2xl font-extrabold text-slate-900 mt-1">${actives.length} idée(s)</div>
                <div class="text-xs text-slate-600 mt-1">${communesAvecIdees}/14 communes · ${adm.raw.elus.length} élu(s)</div>
            </div>
            <div class="p-4 rounded-2xl bg-amber-50 border-2 border-amber-200">
                <div class="text-xs font-extrabold uppercase tracking-wider text-amber-800">Étape 2 · Conseils municipaux</div>
                <div class="text-2xl font-extrabold text-slate-900 mt-1">${paniers.length} choix Top 3</div>
                <div class="text-xs text-slate-600 mt-1">${communesAvecPanier}/14 communes ont remonté des choix</div>
            </div>
            <div class="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-200">
                <div class="text-xs font-extrabold uppercase tracking-wider text-emerald-800">Étape 3 · Commissions EPCI</div>
                <div class="text-2xl font-extrabold text-slate-900 mt-1">${top3Commissions} action(s) Top 3</div>
                <div class="text-xs text-slate-600 mt-1">${themesAvecTop3}/12 commissions ont arbitré</div>
            </div>
            <div class="p-4 rounded-2xl bg-sky-50 border-2 border-sky-200">
                <div class="text-xs font-extrabold uppercase tracking-wider text-sky-800">Étape 4 · Analyse technicien</div>
                <div class="text-2xl font-extrabold text-slate-900 mt-1">${techArbitrees} analysée(s)</div>
                <div class="text-xs text-slate-600 mt-1">${themesClosP4}/12 commissions en Étape 4/5</div>
            </div>
        `;

        const relEl = document.getElementById('adm-synth-relances');
        if (relEl) {
            const allActives = adm.raw.propositions.filter(p => p.statut === 'active');
            const communesSansIdees = CFG.COMMUNES.filter(c => !allActives.some(p => p.commune === c));
            const communesSansPanier = CFG.COMMUNES.filter(c => !paniers.some(b => b.commune === c));
            const commissionsSansTop3 = CFG.THEMATIQUES.filter(t => !arbs.some(a => a.thematique === t.id && a.retenue_top3));
            const commissionsTechIncompletes = CFG.THEMATIQUES.filter(t => {
                const tTop3 = arbs.filter(a => a.thematique === t.id && a.retenue_top3);
                return tTop3.length > 0 && tTop3.some(a => !a.decision && !a.est_competence && !a.coherent_financier);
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
                        ${renderRelanceTile('Communes à 0 idée (Ét. 1)', communesSansIdees, c => c, 'Toutes ont contribué ✓')}
                        ${renderRelanceTile('Communes sans Top 3 (Ét. 2)', communesSansPanier, c => c, '14/14 ont un panier ✓')}
                        ${renderRelanceTile('Commissions sans Top 3 (Ét. 3)', commissionsSansTop3, t => t.shortLabel, '12/12 arbitrées ✓')}
                        ${renderRelanceTile('Analyse technicien à finir (Ét. 4)', commissionsTechIncompletes, t => t.shortLabel, 'Tout est analysé ✓')}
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
        groupWrap.classList.toggle('hidden', adm.synthStep >= 3);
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
                                <span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-900">${list.length} idée(s)</span>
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
                }).filter(Boolean).join('') || '<div class="text-center py-8 text-slate-600">Aucune idée enregistrée en Étape 1 pour ce filtre.</div>';
            } else {
                const communes = adm.filters.commune ? [adm.filters.commune] : CFG.COMMUNES;
                container.innerHTML = communes.map(c => {
                    const list = actives.filter(p => p.commune === c);
                    if (list.length === 0) return '';
                    return `
                        <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                            <div class="flex items-center justify-between">
                                <h4 class="font-extrabold text-sm text-ccmvr_indigo">🏛️ ${escapeHtml(c)}</h4>
                                <span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-900">${list.length} idée(s)</span>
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
                }).filter(Boolean).join('') || '<div class="text-center py-8 text-slate-600">Aucune idée enregistrée en Étape 1 pour ce filtre.</div>';
            }
        } else if (adm.synthStep === 2) {
            if (adm.synthGroupBy === 'theme') {
                const themes = adm.filters.thematique ? [CFG.getThemeById(adm.filters.thematique)] : CFG.THEMATIQUES;
                container.innerHTML = themes.map(t => {
                    const picked = actives.filter(p => p.thematique === t.id && p.communesCount > 0)
                        .sort((a, b) => b.communesCount - a.communesCount || (b.voix_commune_assemblee || 0) - (a.voix_commune_assemblee || 0));
                    if (picked.length === 0) return '';
                    return `
                        <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                            <div class="flex items-center justify-between">
                                <h4 class="font-extrabold text-sm text-ccmvr_indigo">${t.icon} ${escapeHtml(t.label)}</h4>
                                <span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">${picked.length} action(s) choisie(s)</span>
                            </div>
                            <div class="space-y-2">
                                ${picked.map(p => `
                                    <div class="p-3 rounded-xl bg-amber-50/40 border border-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
                                                <span class="px-2 py-0.5 rounded-full bg-ccmvr_orange text-white font-extrabold">${escapeHtml(p.commune)}</span>
                                                ${(p.voix_commune_assemblee !== null && p.voix_commune_assemblee !== undefined) ? `<span class="px-2 py-0.5 rounded-full bg-white border border-amber-300 font-bold">✋ ${p.voix_commune_assemblee} voix</span>` : ''}
                                                ${testBadge(p)}
                                            </div>
                                            <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                                            <div class="text-slate-600">${escapeHtml(p.communesSoutienList.join(' · '))}</div>
                                        </div>
                                        <span class="font-bold text-slate-600 shrink-0">${escapeHtml(p.cout_investissement)}</span>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    `;
                }).filter(Boolean).join('') || '<div class="text-center py-8 text-slate-600">Aucun Top 3 communal enregistré pour le moment.</div>';
            } else {
                const communes = adm.filters.commune ? [adm.filters.commune] : CFG.COMMUNES;
                container.innerHTML = communes.map(c => {
                    const cPaniers = paniers.filter(b => b.commune === c && (!adm.filters.thematique || b.thematique === adm.filters.thematique));
                    if (cPaniers.length === 0) return '';
                    return `
                        <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                            <div class="flex items-center justify-between">
                                <h4 class="font-extrabold text-sm text-ccmvr_indigo">🏛️ ${escapeHtml(c)}</h4>
                                <span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">${cPaniers.length} choix Top 3</span>
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                                ${cPaniers.map(b => {
                                    const p = adm.enriched.find(x => x.id === b.proposition_id);
                                    const th = CFG.getThemeById(b.thematique);
                                    return `
                                        <div class="p-3 rounded-xl bg-amber-50/40 border border-amber-200 text-xs space-y-1">
                                            <div class="flex items-center justify-between">
                                                <span class="font-bold text-indigo-900">${th.icon} ${escapeHtml(th.shortLabel)}</span>
                                                <span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 font-extrabold">#${b.rang}</span>
                                            </div>
                                            <div class="font-bold text-slate-900">${escapeHtml(p ? p.intitule : '(Supprimée)')}</div>
                                            ${p && p.voix_commune_assemblee !== null && p.voix_commune_assemblee !== undefined ? `<div class="text-[11px] font-bold text-amber-900">✋ ${p.voix_commune_assemblee} voix en conseil</div>` : ''}
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    `;
                }).filter(Boolean).join('') || '<div class="text-center py-8 text-slate-600">Aucun Top 3 communal enregistré pour le moment.</div>';
            }
        } else if (adm.synthStep === 3) {
            const themes = adm.filters.thematique ? [CFG.getThemeById(adm.filters.thematique)] : CFG.THEMATIQUES;
            container.innerHTML = themes.map(t => {
                const top3 = actives.filter(p => p.thematique === t.id && p.arbitrage && p.arbitrage.retenue_top3)
                    .sort((a, b) => Number(a.arbitrage.rang_commission || 99) - Number(b.arbitrage.rang_commission || 99));
                const candidatesCount = actives.filter(p => p.thematique === t.id && (p.communesCount > 0 || Number(p.origine_phase) === 3)).length;
                return `
                    <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                        <div class="flex items-center justify-between">
                            <h4 class="font-extrabold text-sm text-ccmvr_indigo">${t.icon} ${escapeHtml(t.label)}</h4>
                            <span class="text-xs font-bold px-2.5 py-0.5 rounded-full ${top3.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">
                                ${top3.length}/3 retenue(s) · ${candidatesCount} candidate(s)
                            </span>
                        </div>
                        ${top3.length === 0
                            ? '<div class="text-xs text-slate-500 italic">Top 3 commission non encore arrêté.</div>'
                            : `<div class="space-y-2">${top3.map((p, idx) => {
                                const arb = p.arbitrage || {};
                                const pour = arb.voix_pour_manuel ?? p.smartVotes.pour;
                                const contre = arb.voix_contre_manuel ?? p.smartVotes.contre;
                                return `
                                    <div class="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
                                                <span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-extrabold">Top #${idx + 1}</span>
                                                ${testBadge(p)}
                                            </div>
                                            <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                                        </div>
                                        <div class="font-bold text-emerald-800 shrink-0">👍 ${pour} / 👎 ${contre}</div>
                                    </div>
                                `;
                            }).join('')}</div>`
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
                                ${eff === 4 ? '🔒 Votes clos · Étape 4' : `En ${CFG.PHASES_META[eff].short}`}
                            </span>
                        </div>
                        ${top3.length === 0
                            ? '<div class="text-xs text-slate-500 italic">Aucune action Top 3 à instruire pour le moment.</div>'
                            : `<div class="space-y-2">${top3.map((p, idx) => {
                                const arb = p.arbitrage || {};
                                return `
                                    <div class="p-3 rounded-xl bg-sky-50/50 border border-sky-200 text-xs space-y-1">
                                        <div class="flex flex-wrap items-center gap-1.5">
                                            <span class="px-2 py-0.5 rounded-full bg-sky-700 text-white font-extrabold">Top #${idx + 1}</span>
                                            ${arb.decision ? `<span class="px-2 py-0.5 rounded-full bg-white border border-sky-300 font-bold text-sky-900">${escapeHtml(arb.decision)}</span>` : '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">En attente d’analyse technicien</span>'}
                                            ${arb.est_competence ? `<span class="text-slate-700">Compétence EPCI : <strong>${escapeHtml(arb.est_competence)}</strong></span>` : ''}
                                            ${arb.coherent_financier ? `<span class="text-slate-700">· Finances : <strong>${escapeHtml(arb.coherent_financier)}</strong></span>` : ''}
                                            ${testBadge(p)}
                                        </div>
                                        <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                                        ${arb.commentaire ? `<div class="text-slate-600 italic">💬 ${escapeHtml(arb.commentaire)}</div>` : ''}
                                    </div>
                                `;
                            }).join('')}</div>`
                        }
                    </div>
                `;
            }).join('');
        }
    }

    // --- 1. Pilotage des phases & Codes communaux ---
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

        [1, 2, 3, 4, 5].forEach(n => {
            const btn = document.getElementById(`adm-global-p${n}`);
            if (!btn) return;
            const active = !isDates && Number(cfg.phase_globale || 1) === n;
            btn.className = `px-3 py-2.5 rounded-xl text-xs font-extrabold border-2 transition-all ${active ? 'bg-amber-400 border-amber-500 text-slate-900 shadow-sm' : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-400'}`;
        });

        document.getElementById('adm-date-p2').value = toLocalInputVal(cfg.date_debut_phase2);
        document.getElementById('adm-date-p3').value = toLocalInputVal(cfg.date_debut_phase3);

        // Tableau dérogations thématique par thématique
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
                            <option value="1" ${ovVal === '1' ? 'selected' : ''}>Forcer Étape 1 (Idées)</option>
                            <option value="2" ${ovVal === '2' ? 'selected' : ''}>Forcer Étape 2 (Paniers)</option>
                            <option value="3" ${ovVal === '3' ? 'selected' : ''}>Forcer Étape 3 (Commission)</option>
                            <option value="4" ${ovVal === '4' ? 'selected' : ''}>Forcer Étape 4 (Analyse technicien)</option>
                            <option value="5" ${ovVal === '5' ? 'selected' : ''}>Forcer Étape 5 (Plan de mandat)</option>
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
                    window.CCMVR_APP.showToast(`Code de ${c} mis à jour.`, 'success');
                    renderCodesTables();
                } catch (err) {
                    window.CCMVR_APP.showToast(err.message, 'error');
                }
            }));
        }

        const commiBody = document.getElementById('adm-commission-codes-body');
        if (commiBody) {
            const codesMap = {};
            (adm.raw.commission_codes || []).forEach(c => { codesMap[c.thematique] = c.code_acces; });
            commiBody.innerHTML = CFG.THEMATIQUES.map(t => `
                <tr class="border-b border-slate-100">
                    <td class="py-1.5 pr-2 font-bold text-slate-800">${t.icon} ${escapeHtml(t.shortLabel)}</td>
                    <td class="py-1.5 pr-2">
                        <input type="text" data-commission-code-inp="${escapeHtml(t.id)}" value="${escapeHtml(codesMap[t.id] || '')}"
                            class="w-full px-2 py-1 rounded border border-slate-200 font-mono font-bold uppercase text-xs">
                    </td>
                    <td class="py-1.5 text-right whitespace-nowrap space-x-1">
                        <button type="button" data-copy-code="${escapeHtml(codesMap[t.id] || '')}" class="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-semibold">Copier</button>
                        <button type="button" data-save-commission-code="${escapeHtml(t.id)}" class="px-2 py-1 rounded bg-indigo-900 text-white font-bold">OK</button>
                    </td>
                </tr>
            `).join('');

            commiBody.querySelectorAll('[data-save-commission-code]').forEach(btn => btn.addEventListener('click', async () => {
                const th = btn.getAttribute('data-save-commission-code');
                const inp = commiBody.querySelector(`[data-commission-code-inp="${CSS.escape(th)}"]`);
                if (!inp || !inp.value.trim()) return;
                try {
                    const updated = await API.updateCommissionCodeAdmin(th, inp.value);
                    const row = (adm.raw.commission_codes || []).find(x => x.thematique === th);
                    if (row && updated) row.code_acces = updated.code_acces;
                    window.CCMVR_APP.showToast('Code de commission mis à jour.', 'success');
                    renderCodesTables();
                } catch (err) {
                    window.CCMVR_APP.showToast(err.message, 'error');
                }
            }));
        }

        document.querySelectorAll('[data-copy-code]').forEach(btn => btn.addEventListener('click', () => {
            const val = btn.getAttribute('data-copy-code');
            if (!val) return;
            navigator.clipboard?.writeText(val);
            window.CCMVR_APP.showToast(`Code copié : ${val}`, 'info');
        }));
    }

    function renderMaintenance() {
        const elus = adm.raw.elus || [];
        const props = adm.raw.propositions || [];
        const paniers = adm.raw.paniers_communes || [];
        const arbs = adm.raw.arbitrages_commission || [];

        const testElus = elus.filter(x => x.is_test).length;
        const realElus = elus.length - testElus;
        const testProps = props.filter(x => x.is_test).length;
        const realProps = props.length - testProps;
        const testPaniers = paniers.filter(x => x.is_test).length;
        const realPaniers = paniers.length - testPaniers;
        const testArbs = arbs.filter(x => x.is_test).length;
        const realArbs = arbs.length - testArbs;

        const statsEl = document.getElementById('adm-maint-stats');
        if (statsEl) {
            statsEl.innerHTML = `
                <div class="p-4 rounded-2xl bg-white border border-slate-200"><div class="text-xs font-bold text-slate-500 uppercase">Élus</div><div class="text-xl font-extrabold text-slate-900 mt-1">${realElus} réel(s) · <span class="text-amber-700">${testElus} test</span></div></div>
                <div class="p-4 rounded-2xl bg-white border border-slate-200"><div class="text-xs font-bold text-slate-500 uppercase">Propositions</div><div class="text-xl font-extrabold text-slate-900 mt-1">${realProps} réelle(s) · <span class="text-amber-700">${testProps} test</span></div></div>
                <div class="p-4 rounded-2xl bg-white border border-slate-200"><div class="text-xs font-bold text-slate-500 uppercase">Paniers (Étape 2)</div><div class="text-xl font-extrabold text-slate-900 mt-1">${realPaniers} réel(s) · <span class="text-amber-700">${testPaniers} test</span></div></div>
                <div class="p-4 rounded-2xl bg-white border border-slate-200"><div class="text-xs font-bold text-slate-500 uppercase">Arbitrages (Étape 3)</div><div class="text-xl font-extrabold text-slate-900 mt-1">${realArbs} réel(s) · <span class="text-amber-700">${testArbs} test</span></div></div>
            `;
        }
    }

    // --- 2. Vue d'ensemble : KPIs + Carte Choroplèthe + Matrice 14×12 ---
    function renderOverview() {
        const activeItems = adm.enriched.filter(p => p.statut === 'active');
        const mergedCount = adm.enriched.filter(p => p.statut === 'fusionnee').length;
        const paniersCount = adm.raw.paniers_communes.length;
        const communesMobilisees = new Set([
            ...activeItems.map(p => p.commune),
            ...adm.raw.paniers_communes.map(b => b.commune)
        ]).size;
        const top3Count = adm.raw.arbitrages_commission.filter(a => a.retenue_top3).length;

        const filteredActives = adm.filtered.filter(p => p.statut === 'active');
        const minPPI = filteredActives.reduce((s, p) => s + p.investBounds.minK, 0);
        const maxPPI = filteredActives.reduce((s, p) => s + p.investBounds.maxK, 0);

        const kpis = [
            { label: 'Idées actives (catalogue)', val: activeItems.length, sub: `${mergedCount} doublon(s) fusionné(s)`, cls: 'bg-indigo-50 border-indigo-100 text-indigo-950' },
            { label: 'Paniers communaux (Ét. 2)', val: `${paniersCount} / 504`, sub: `${new Set(adm.raw.paniers_communes.map(b => b.commune)).size}/14 communes ont choisi`, cls: 'bg-amber-50 border-amber-100 text-amber-900' },
            { label: 'Mobilisation globale', val: `${communesMobilisees} / 14`, sub: `${adm.raw.elus.length} élu(s) inscrit(s) · ${top3Count} Top 3 validés`, cls: 'bg-emerald-50 border-emerald-100 text-emerald-900' },
            { label: 'Enveloppe PPI (filtre)', val: `${(minPPI / 1000).toFixed(2)} – ${(maxPPI / 1000).toFixed(2)} M€`, sub: `${filteredActives.length} action(s) dans le filtre`, cls: 'bg-rose-50 border-rose-100 text-rose-900' }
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
        adm.raw.paniers_communes.forEach(b => { if (statsByCommune[b.commune]) statsByCommune[b.commune].points += 1; });
        adm.raw.elus.forEach(e => { if (statsByCommune[e.commune]) statsByCommune[e.commune].elus += 1; });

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

        // Matrice 14×12 (idées déposées / panier X/3)
        const matrixEl = document.getElementById('adm-matrix-container');
        const headerCells = CFG.THEMATIQUES.map(t =>
            `<th class="p-1.5 text-center text-xs font-bold text-slate-600" title="${escapeHtml(t.label)}">${t.icon}<div class="truncate max-w-[54px]">${escapeHtml(t.shortLabel)}</div></th>`
        ).join('');

        const rowsHtml = CFG.COMMUNES.map(c => {
            const cells = CFG.THEMATIQUES.map(t => {
                const ideas = activeItems.filter(p => p.commune === c && p.thematique === t.id).length;
                const basket = adm.raw.paniers_communes.filter(b => b.commune === c && b.thematique === t.id).length;
                let bg = 'bg-slate-100 text-slate-600';
                if (basket === 3) bg = 'bg-emerald-600 text-white';
                else if (basket > 0) bg = 'bg-amber-200 text-amber-950';
                else if (ideas > 0) bg = 'bg-indigo-100 text-indigo-900';

                return `<td class="p-1">
                    <button type="button" data-matrix-c="${escapeHtml(c)}" data-matrix-t="${escapeHtml(t.id)}"
                        class="matrix-cell w-full ${bg}"
                        title="${escapeHtml(c)} · ${escapeHtml(t.label)} : ${ideas} idée(s) déposée(s), panier ${basket}/3">
                        ${ideas || basket ? `${ideas}/${basket}` : '·'}
                    </button>
                </td>`;
            }).join('');
            return `<tr class="border-b border-slate-100"><td class="py-1.5 pr-3 text-xs font-bold text-slate-700 whitespace-nowrap">${escapeHtml(c)}</td>${cells}</tr>`;
        }).join('');

        matrixEl.innerHTML = `
            <div class="text-xs text-slate-500 mb-2">Format cellule : <strong>idées déposées / choix panier (sur 3)</strong></div>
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

    // --- 3. Catalogue & Fusion doublons (détection locale automatique) ---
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
                    if (score >= 32) {
                        pairs.push({ a: list[i], b: list[j], score, themeId: thId });
                    }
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
        document.getElementById('adm-props-wrap').classList.toggle('hidden', adm.dbSubtab !== 'props');
        document.getElementById('adm-elus-wrap').classList.toggle('hidden', adm.dbSubtab !== 'elus');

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
                    <td class="py-2.5 px-2 text-xs font-extrabold text-center">
                        <span class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-900">${p.communesCount} comm.</span>
                        <span class="text-slate-600 ml-1">👍${p.soutiensCount}</span>
                    </td>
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
        }).join('') || '<tr><td colspan="8" class="py-8 text-center text-slate-600">Aucune proposition trouvée.</td></tr>';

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
            window.CCMVR_APP.showToast('Proposition restaurée comme active.', 'success');
            await loadData();
        }));

        // Suivi Élus
        const propsByElu = {};
        adm.enriched.filter(p => p.statut === 'active').forEach(p => { propsByElu[p.elu_id] = (propsByElu[p.elu_id] || 0) + 1; });
        const elusFiltered = adm.raw.elus.filter(e => !adm.filters.commune || e.commune === adm.filters.commune);
        document.getElementById('adm-tbody-elus').innerHTML = elusFiltered.map(e => `
            <tr class="border-b border-slate-100">
                <td class="py-2 px-2 text-xs font-bold text-indigo-950">${escapeHtml(e.commune)}</td>
                <td class="py-2 px-2 text-sm font-semibold">${escapeHtml(e.prenom)} ${escapeHtml(e.nom)}</td>
                <td class="py-2 px-2 text-xs font-bold">${propsByElu[e.id] || 0}</td>
                <td class="py-2 px-2 text-xs text-slate-500">${new Date(e.last_seen_at).toLocaleString('fr-FR')}</td>
            </tr>
        `).join('');
    }

    function openMergeModal() {
        const selectedProps = Array.from(adm.mergeSelection).map(id => adm.enriched.find(p => p.id === id)).filter(Boolean);
        if (selectedProps.length < 2) return;
        const themes = new Set(selectedProps.map(p => p.thematique));
        if (themes.size > 1) {
            window.CCMVR_APP.showToast('Sélectionnez uniquement des idées appartenant à la même thématique.', 'warning');
            return;
        }
        document.getElementById('merge-target-options').innerHTML = selectedProps.map((p, idx) => `
            <label class="flex items-start gap-3 p-3.5 rounded-2xl border-2 border-slate-200 hover:border-indigo-500 cursor-pointer">
                <input type="radio" name="merge_target" value="${escapeHtml(p.id)}" ${idx === 0 ? 'checked' : ''} class="mt-1 accent-indigo-900">
                <div>
                    <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                    <div class="text-xs text-slate-500">${escapeHtml(p.commune)} · ${escapeHtml(p.auteur_nom)} · ${p.communesCount} commune(s) · 👍 ${p.soutiensCount}</div>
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

    // --- 4. Classement & Paniers des 14 communes ---
    function renderClassement() {
        const container = document.getElementById('adm-classement-container');
        document.getElementById('adm-rank-mode-soutiens').className = `px-3.5 py-2 rounded-xl text-xs font-bold ${adm.rankMode === 'soutiens' ? 'bg-indigo-900 text-white' : 'bg-slate-100 text-slate-700'}`;
        document.getElementById('adm-rank-mode-communes').className = `px-3.5 py-2 rounded-xl text-xs font-bold ${adm.rankMode === 'communes' ? 'bg-indigo-900 text-white' : 'bg-slate-100 text-slate-700'}`;

        const actives = adm.filtered.filter(p => p.statut === 'active');

        if (adm.rankMode === 'soutiens') {
            const themes = adm.filters.thematique ? [CFG.getThemeById(adm.filters.thematique)] : CFG.THEMATIQUES;
            container.innerHTML = themes.map(t => {
                const list = actives
                    .filter(p => p.thematique === t.id)
                    .sort((a, b) => b.communesCount - a.communesCount || b.rang1Count - a.rang1Count || b.soutiensCount - a.soutiensCount);
                if (list.length === 0) return '';
                return `
                    <div class="bg-white p-5 rounded-2xl border border-slate-200 mb-4">
                        <h3 class="font-extrabold text-indigo-950 mb-3">${t.icon} ${escapeHtml(t.label)} <span class="text-xs font-normal text-slate-500">(${list.length} idée(s) unique(s))</span></h3>
                        <div class="space-y-2.5">
                            ${list.map((p, idx) => `
                                <div class="p-3.5 rounded-xl border ${p.communesCount > 0 ? 'border-indigo-200 bg-indigo-50/30' : 'border-slate-200 bg-slate-50/50'} flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                        <div class="flex flex-wrap items-center gap-2 mb-1">
                                            <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold ${p.communesCount >= 3 ? 'bg-ccmvr_orange text-white' : 'bg-indigo-900 text-white'}">
                                                #${idx + 1} · ${p.communesCount} commune(s)/14
                                            </span>
                                            <span class="text-xs text-slate-500">Origine : ${escapeHtml(p.commune)} (${escapeHtml(p.auteur_nom)})</span>
                                        </div>
                                        <div class="font-bold text-slate-900">${escapeHtml(p.intitule)} ${p.is_test ? '<span class="ml-1 text-[11px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">🧪 Test</span>' : ''}</div>
                                        ${p.communesSoutienList.length ? `<div class="text-xs text-indigo-900 mt-1">Paniers : ${escapeHtml(p.communesSoutienList.join(' · '))}</div>` : ''}
                                    </div>
                                    <span class="text-xs font-bold text-slate-600 shrink-0">${escapeHtml(p.cout_investissement)}</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            }).filter(Boolean).join('') || '<div class="text-center py-10 text-slate-600">Aucune idée à classer.</div>';
        } else {
            const communes = adm.filters.commune ? [adm.filters.commune] : CFG.COMMUNES;
            container.innerHTML = communes.map(c => {
                const paniers = adm.raw.paniers_communes.filter(b => b.commune === c && (!adm.filters.thematique || b.thematique === adm.filters.thematique));
                if (paniers.length === 0) return '';
                return `
                    <div class="bg-white p-5 rounded-2xl border border-slate-200 mb-4">
                        <h3 class="font-extrabold text-indigo-950 mb-3">${escapeHtml(c)} <span class="text-xs font-normal text-slate-500">(${paniers.length} choix validé(s))</span></h3>
                        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            ${paniers.map(b => {
                                const p = adm.enriched.find(x => x.id === b.proposition_id);
                                const th = CFG.getThemeById(b.thematique);
                                return `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                                    <div class="flex justify-between font-bold text-indigo-900 mb-1">
                                        <span>${th.icon} ${escapeHtml(th.shortLabel)}</span>
                                        <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">Rang #${b.rang}</span>
                                    </div>
                                    <div class="font-bold text-slate-900 text-sm">${escapeHtml(p ? p.intitule : '(Supprimée)')}</div>
                                    <div class="text-xs text-slate-500 mt-1">Validé par : ${escapeHtml(b.valide_par || '-')}</div>
                                </div>`;
                            }).join('')}
                        </div>
                    </div>
                `;
            }).filter(Boolean).join('') || '<div class="text-center py-10 text-slate-600">Aucun panier communal enregistré pour cette sélection.</div>';
        }
    }

    // --- 4bis. Saisie / Correction Panier Communal côté Admin (Plan B mairie par mail) ---
    function openAdminBasketModal() {
        if (adm.filters.commune) document.getElementById('adm-basket-commune').value = adm.filters.commune;
        if (adm.filters.thematique) document.getElementById('adm-basket-theme').value = adm.filters.thematique;
        loadAdminBasketDraft();
        document.getElementById('admin-basket-modal').classList.add('active');
    }

    function loadAdminBasketDraft() {
        const c = document.getElementById('adm-basket-commune').value;
        const t = document.getElementById('adm-basket-theme').value;
        const existing = adm.raw.paniers_communes
            .filter(b => b.commune === c && b.thematique === t)
            .sort((a, b) => a.rang - b.rang);
        adm.adminBasketIds = existing.map(b => b.proposition_id);
        if (existing[0] && existing[0].valide_par) {
            document.getElementById('adm-basket-valide-par').value = existing[0].valide_par;
        } else {
            document.getElementById('adm-basket-valide-par').value = 'Saisie Admin (retour mairie)';
        }
        renderAdminBasketModal();
    }

    function renderAdminBasketModal() {
        const c = document.getElementById('adm-basket-commune').value;
        const t = document.getElementById('adm-basket-theme').value;
        document.getElementById('adm-basket-count').textContent = adm.adminBasketIds.length;
        const selEl = document.getElementById('adm-basket-selected');
        if (adm.adminBasketIds.length === 0) {
            selEl.innerHTML = '<div class="text-xs text-slate-600 italic">Aucune proposition dans ce panier.</div>';
        } else {
            selEl.innerHTML = adm.adminBasketIds.map((pid, idx) => {
                const p = adm.enriched.find(x => x.id === pid);
                return `
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-amber-200 text-xs">
                        <div class="font-bold text-slate-900 truncate">#${idx + 1} · ${escapeHtml(p ? p.intitule : pid)}</div>
                        <div class="flex gap-1 shrink-0">
                            ${idx > 0 ? `<button type="button" data-ab-up="${idx}" class="px-2 py-0.5 rounded bg-slate-100 font-bold">↑</button>` : ''}
                            ${idx < adm.adminBasketIds.length - 1 ? `<button type="button" data-ab-down="${idx}" class="px-2 py-0.5 rounded bg-slate-100 font-bold">↓</button>` : ''}
                            <button type="button" data-ab-rem="${escapeHtml(pid)}" class="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">✕</button>
                        </div>
                    </div>
                `;
            }).join('');
            selEl.querySelectorAll('[data-ab-up]').forEach(b => b.addEventListener('click', () => {
                const i = Number(b.getAttribute('data-ab-up'));
                [adm.adminBasketIds[i - 1], adm.adminBasketIds[i]] = [adm.adminBasketIds[i], adm.adminBasketIds[i - 1]];
                renderAdminBasketModal();
            }));
            selEl.querySelectorAll('[data-ab-down]').forEach(b => b.addEventListener('click', () => {
                const i = Number(b.getAttribute('data-ab-down'));
                [adm.adminBasketIds[i + 1], adm.adminBasketIds[i]] = [adm.adminBasketIds[i], adm.adminBasketIds[i + 1]];
                renderAdminBasketModal();
            }));
            selEl.querySelectorAll('[data-ab-rem]').forEach(b => b.addEventListener('click', () => {
                const pid = b.getAttribute('data-ab-rem');
                adm.adminBasketIds = adm.adminBasketIds.filter(x => x !== pid);
                renderAdminBasketModal();
            }));
        }

        const actives = adm.enriched
            .filter(p => p.commune === c && p.thematique === t && p.statut === 'active')
            .sort((a, b) => (b.voix_commune_assemblee || 0) - (a.voix_commune_assemblee || 0) || a.intitule.localeCompare(b.intitule));
        const catEl = document.getElementById('adm-basket-catalog');
        catEl.innerHTML = actives.map(p => {
            const inB = adm.adminBasketIds.includes(p.id);
            return `
                <div class="p-2.5 rounded-xl border ${inB ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200 bg-white'} flex items-center justify-between gap-2 text-xs">
                    <div class="min-w-0">
                        <div class="font-bold text-slate-900 truncate">${escapeHtml(p.intitule)}</div>
                        <div class="text-xs text-slate-500">${escapeHtml(p.commune)} · ${p.communesCount} soutien(s)</div>
                    </div>
                    <button type="button" data-ab-toggle="${escapeHtml(p.id)}"
                        class="px-3 py-1 rounded-lg font-bold shrink-0 ${inB ? 'bg-amber-200 text-amber-950' : 'bg-indigo-900 text-white'}">
                        ${inB ? 'Retirer' : '+ Ajouter'}
                    </button>
                </div>
            `;
        }).join('') || '<div class="text-xs text-slate-600 italic">Aucune proposition active sur cette thématique.</div>';

        catEl.querySelectorAll('[data-ab-toggle]').forEach(btn => btn.addEventListener('click', () => {
            const pid = btn.getAttribute('data-ab-toggle');
            if (adm.adminBasketIds.includes(pid)) {
                adm.adminBasketIds = adm.adminBasketIds.filter(x => x !== pid);
            } else {
                if (adm.adminBasketIds.length >= 3) {
                    window.CCMVR_APP.showToast('Maximum 3 propositions par panier communal.', 'warning');
                    return;
                }
                adm.adminBasketIds = [...adm.adminBasketIds, pid];
            }
            renderAdminBasketModal();
        }));
    }

    async function saveAdminBasketModal() {
        const c = document.getElementById('adm-basket-commune').value;
        const t = document.getElementById('adm-basket-theme').value;
        const vp = document.getElementById('adm-basket-valide-par').value.trim() || 'Saisie Admin';
        try {
            await API.saveCommuneBasketAdmin(c, t, adm.adminBasketIds, vp);
            document.getElementById('admin-basket-modal').classList.remove('active');
            window.CCMVR_APP.showToast(`Panier de ${c} enregistré (${adm.adminBasketIds.length}/3).`, 'success');
            await loadData();
        } catch (err) {
            window.CCMVR_APP.showToast(err.message, 'error');
        }
    }

    // --- 5. Console Séance Commission (Vidéoprojecteur + Vote smartphone + Grille Slide 35) ---
    function renderCommissionConsole() {
        const themeId = document.getElementById('adm-comm-theme-select').value || CFG.THEMATIQUES[0].id;
        const cfg = adm.raw.config || {};
        const isLive = Boolean(cfg.commission_live_open) && cfg.commission_live_theme === themeId;

        const liveBtn = document.getElementById('btn-comm-toggle-live');
        liveBtn.textContent = isLive ? '⏹️ Fermer le vote smartphone en direct' : '📡 Ouvrir le vote smartphone en direct';
        liveBtn.className = isLive
            ? 'px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-sm'
            : 'px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm';

        // QR code commission dédié (#commission=<themeId>)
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
            .filter(p => p.thematique === themeId && p.statut === 'active' && (p.communesCount > 0 || Number(p.origine_phase) === 3))
            .sort((a, b) => b.communesCount - a.communesCount || b.rang1Count - a.rang1Count || b.soutiensCount - a.soutiensCount);

        const top3Selected = items.filter(p => p.arbitrage && p.arbitrage.retenue_top3).length;
        document.getElementById('adm-comm-top3-count').textContent = `${top3Selected} / 3`;

        const listEl = document.getElementById('adm-comm-list');
        if (items.length === 0) {
            listEl.innerHTML = '<div class="text-center py-10 text-slate-600">Aucune proposition active sur cette thématique.</div>';
        } else {
            listEl.innerHTML = items.map((p, idx) => {
                const arb = p.arbitrage || {};
                const pour = arb.voix_pour_manuel !== null && arb.voix_pour_manuel !== undefined ? arb.voix_pour_manuel : p.smartVotes.pour;
                const contre = arb.voix_contre_manuel !== null && arb.voix_contre_manuel !== undefined ? arb.voix_contre_manuel : p.smartVotes.contre;
                const abst = arb.voix_abstention_manuel !== null && arb.voix_abstention_manuel !== undefined ? arb.voix_abstention_manuel : p.smartVotes.abstention;
                const totalV = Math.max(1, pour + contre + abst);

                return `
                    <div class="p-5 rounded-2xl bg-white border-2 ${arb.retenue_top3 ? 'border-amber-400 shadow-lg' : 'border-slate-200'} space-y-4">
                        <div class="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <div class="flex flex-wrap items-center gap-2 mb-1">
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-indigo-900 text-white">#${idx + 1} · ${p.communesCount} commune(s)/14</span>
                                    <span class="text-xs text-slate-500">Origine : ${escapeHtml(p.commune)} · ${escapeHtml(p.cout_investissement)} · ${escapeHtml(p.echeance)}</span>
                                </div>
                                <h4 class="text-lg font-extrabold text-slate-900">${escapeHtml(p.intitule)}</h4>
                                <p class="text-xs text-slate-600 mt-1">${escapeHtml(p.description)}</p>
                                ${p.communesSoutienList.length ? `<div class="text-xs font-semibold text-indigo-800 mt-1">Soutiens : ${escapeHtml(p.communesSoutienList.join(' · '))}</div>` : ''}
                            </div>
                            <button type="button" data-toggle-top3="${escapeHtml(p.id)}"
                                class="px-4 py-2 rounded-xl text-xs font-extrabold shrink-0 border-2 ${arb.retenue_top3 ? 'bg-amber-400 border-amber-500 text-slate-900' : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400'}">
                                ${arb.retenue_top3 ? '⭐ Retenue Top 3' : '☆ Retenir en Top 3'}
                            </button>
                        </div>

                        <!-- Barres votes live + saisie manuelle -->
                        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                            <div class="lg:col-span-6 space-y-1.5">
                                <div class="flex justify-between text-xs font-bold">
                                    <span class="text-emerald-700">👍 Pour : ${pour} (live: ${p.smartVotes.pour})</span>
                                    <span class="text-rose-600">👎 Contre : ${contre} (live: ${p.smartVotes.contre})</span>
                                    <span class="text-slate-500">⚪ Abst. : ${abst}</span>
                                </div>
                                <div class="w-full h-3 rounded-full bg-slate-200 overflow-hidden flex">
                                    <div style="width:${(pour / totalV) * 100}%" class="bg-emerald-500"></div>
                                    <div style="width:${(contre / totalV) * 100}%" class="bg-rose-500"></div>
                                    <div style="width:${(abst / totalV) * 100}%" class="bg-slate-400"></div>
                                </div>
                            </div>
                            <div class="lg:col-span-6 flex flex-wrap items-center gap-2 text-xs">
                                <span class="font-bold text-slate-500">Saisie main levée (optionnel) :</span>
                                <input type="number" min="0" placeholder="Pour" data-arb-pour="${escapeHtml(p.id)}" value="${arb.voix_pour_manuel ?? ''}" class="w-16 px-2 py-1 rounded border border-slate-300">
                                <input type="number" min="0" placeholder="Contre" data-arb-contre="${escapeHtml(p.id)}" value="${arb.voix_contre_manuel ?? ''}" class="w-16 px-2 py-1 rounded border border-slate-300">
                                <input type="number" min="0" placeholder="Abst." data-arb-abst="${escapeHtml(p.id)}" value="${arb.voix_abstention_manuel ?? ''}" class="w-16 px-2 py-1 rounded border border-slate-300">
                                <button type="button" data-save-arb="${escapeHtml(p.id)}" class="px-3 py-1.5 rounded-lg bg-indigo-900 text-white font-bold ml-auto">
                                    💾 Enregistrer les voix
                                </button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            listEl.querySelectorAll('[data-toggle-top3]').forEach(btn => btn.addEventListener('click', async () => {
                const pid = btn.getAttribute('data-toggle-top3');
                const p = items.find(x => x.id === pid);
                const cur = Boolean(p.arbitrage && p.arbitrage.retenue_top3);
                if (!cur && top3Selected >= 3) {
                    window.CCMVR_APP.showToast('3 actions sont déjà retenues en Top 3 pour cette commission.', 'warning');
                    return;
                }
                await saveArbitrageForProp(pid, themeId, !cur);
            }));

            listEl.querySelectorAll('[data-save-arb]').forEach(btn => btn.addEventListener('click', async () => {
                const pid = btn.getAttribute('data-save-arb');
                const p = items.find(x => x.id === pid);
                await saveArbitrageForProp(pid, themeId, Boolean(p.arbitrage && p.arbitrage.retenue_top3));
            }));
        }

        stopAdmPoll();
        if (isLive) {
            adm.commissionPollTimer = setInterval(async () => {
                const fresh = await API.fetchAllAdminData();
                adm.raw.votes_commission = fresh.votes_commission;
                enrichData();
                renderCommissionConsole();
            }, 5000);
        }
    }

    async function saveArbitrageForProp(pid, themeId, retenueTop3) {
        const valOrNull = sel => {
            const el = document.querySelector(sel);
            return el && el.value !== '' ? parseInt(el.value, 10) : null;
        };
        const p = adm.enriched.find(x => x.id === pid) || {};
        const curArb = p.arbitrage || {};
        try {
            await API.upsertArbitrageAdmin({
                proposition_id: pid,
                thematique: themeId,
                voix_pour_manuel: valOrNull(`[data-arb-pour="${CSS.escape(pid)}"]`),
                voix_contre_manuel: valOrNull(`[data-arb-contre="${CSS.escape(pid)}"]`),
                voix_abstention_manuel: valOrNull(`[data-arb-abst="${CSS.escape(pid)}"]`),
                retenue_top3: retenueTop3,
                est_competence: curArb.est_competence || '',
                enjeux_servis: curArb.enjeux_servis || [],
                coherent_financier: curArb.coherent_financier || '',
                decision: curArb.decision || '',
                indicateurs_valides: curArb.indicateurs_valides || '',
                commentaire: curArb.commentaire || ''
            });
            window.CCMVR_APP.showToast('Vote commission enregistré.', 'success');
            await loadData();
        } catch (err) {
            window.CCMVR_APP.showToast(err.message, 'error');
        }
    }

    // --- 5bis. Étape 4 : Analyse technicien (Constellation + Top 3 + Repêchage #4/#5) ---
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
            const analyzed = top3.filter(p => p.arbitrage.decision || p.arbitrage.est_competence || p.arbitrage.coherent_financier).length;
            const done = phase >= 4 && top3.length > 0 && analyzed === top3.length;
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
            const analyzed = top3.filter(p => p.arbitrage.decision || p.arbitrage.est_competence || p.arbitrage.coherent_financier).length;
            const done = phase >= 4 && top3.length > 0 && analyzed === top3.length;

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
                        ${top3.length === 0 ? 'Aucun Top 3' : (done ? `${top3.length} axes · Analysé ✓` : `${top3.length} axes · ${analyzed}/${top3.length} analysé(s)`)}
                    </div>
                </button>
            `;
        }).join('');

        stage.innerHTML = `
            <svg class="constellation-lines" viewBox="0 0 680 680">${spokesHtml}</svg>
            <div class="constellation-center cursor-default">
                <div class="text-xs uppercase tracking-widest text-amber-300 font-bold">Analyse technicien</div>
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
            const saved = await API.upsertArbitrageAdmin({
                proposition_id: item.id,
                thematique: themeId,
                voix_pour_manuel: arb.voix_pour_manuel ?? null,
                voix_contre_manuel: arb.voix_contre_manuel ?? null,
                voix_abstention_manuel: arb.voix_abstention_manuel ?? null,
                retenue_top3: true,
                rang_commission: i + 1,
                est_competence: arb.est_competence || '',
                enjeux_servis: arb.enjeux_servis || [],
                coherent_financier: arb.coherent_financier || '',
                decision: arb.decision || '',
                indicateurs_valides: arb.indicateurs_valides || '',
                commentaire: arb.commentaire || ''
            });
            syncLocalArbitrage(saved);
        }
    }

    function renderTechCommissionDetail(themeId) {
        const theme = CFG.getThemeById(themeId);
        const phase = resolveEffectivePhase(themeId);
        const pMeta = CFG.PHASES_META[phase] || CFG.PHASES_META[1];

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

        document.getElementById('btn-tech-close-to-p4').classList.toggle('hidden', phase >= 4);
        document.getElementById('btn-tech-publish-p5').classList.toggle('hidden', phase !== 4);

        const top3El = document.getElementById('adm-tech-top3-list');
        const reserveWrap = document.getElementById('adm-tech-reserve-wrap');
        const reserveEl = document.getElementById('adm-tech-reserve-list');

        if (phase < 4) {
            top3El.innerHTML = `
                <div class="p-8 rounded-2xl bg-white border-2 border-dashed border-sky-200 text-center space-y-3">
                    <div class="text-3xl">🔒</div>
                    <h4 class="font-extrabold text-slate-900">Cette commission est encore en ${escapeHtml(pMeta.short)} (${escapeHtml(pMeta.title)})</h4>
                    <p class="text-xs text-slate-600 max-w-lg mx-auto">Pour ne pas perturber les élus pendant les votes en commission, l’analyse technicien n’est accessible qu’une fois les votes clôturés en passant cette commission en <strong>Étape 4</strong>.</p>
                </div>
            `;
            reserveWrap.classList.add('hidden');
            return;
        }

        const candidates = adm.enriched
            .filter(p => p.thematique === themeId && p.statut === 'active' && (p.communesCount > 0 || Number(p.origine_phase) === 3 || (p.arbitrage && p.arbitrage.retenue_top3)));

        const top3 = candidates
            .filter(p => p.arbitrage && p.arbitrage.retenue_top3)
            .sort((a, b) => Number(a.arbitrage.rang_commission || 99) - Number(b.arbitrage.rang_commission || 99));

        const reserves = candidates
            .filter(p => !(p.arbitrage && p.arbitrage.retenue_top3))
            .sort((a, b) => {
                const aPour = (a.arbitrage && a.arbitrage.voix_pour_manuel !== null && a.arbitrage.voix_pour_manuel !== undefined)
                    ? Number(a.arbitrage.voix_pour_manuel) : a.smartVotes.pour;
                const bPour = (b.arbitrage && b.arbitrage.voix_pour_manuel !== null && b.arbitrage.voix_pour_manuel !== undefined)
                    ? Number(b.arbitrage.voix_pour_manuel) : b.smartVotes.pour;
                if (bPour !== aPour) return bPour - aPour;
                return b.communesCount - a.communesCount;
            });

        if (top3.length === 0) {
            top3El.innerHTML = '<div class="p-6 rounded-2xl bg-white border border-dashed border-slate-300 text-center text-sm text-slate-600">Aucune action retenue en Top 3 pour le moment. Vous pouvez repêcher des propositions ci-dessous.</div>';
        } else {
            top3El.innerHTML = top3.map((p, idx) => {
                const arb = p.arbitrage || {};
                const pour = arb.voix_pour_manuel ?? p.smartVotes.pour;
                const contre = arb.voix_contre_manuel ?? p.smartVotes.contre;
                return `
                    <div class="p-5 rounded-2xl bg-white border-2 border-sky-300 shadow-md space-y-4">
                        <div class="flex flex-wrap items-start justify-between gap-3">
                            <div class="min-w-0 flex-1">
                                <div class="flex flex-wrap items-center gap-2 mb-1">
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-slate-900">⭐ Top #${idx + 1}</span>
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-900">${p.communesCount} commune(s) · 👍 ${pour} / 👎 ${contre}</span>
                                    <span class="text-xs text-slate-500">${escapeHtml(p.cout_investissement)}</span>
                                </div>
                                <h4 class="text-base font-extrabold text-slate-900">${escapeHtml(p.intitule)}</h4>
                                <p class="text-xs text-slate-600 mt-1">${escapeHtml(p.description)}</p>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                                ${idx > 0 ? `<button type="button" data-tech-up="${escapeHtml(p.id)}" title="Monter" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">↑</button>` : ''}
                                ${idx < top3.length - 1 ? `<button type="button" data-tech-down="${escapeHtml(p.id)}" title="Descendre" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold">↓</button>` : ''}
                                <button type="button" data-tech-remove-top3="${escapeHtml(p.id)}" class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold">✕ Retirer du Top 3</button>
                            </div>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-100 text-xs">
                            <div>
                                <label class="block font-bold text-slate-600 mb-1">1. Compétence EPCI</label>
                                <select data-tech-comp="${escapeHtml(p.id)}" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white">
                                    <option value="">--</option>
                                    <option value="Oui" ${arb.est_competence === 'Oui' ? 'selected' : ''}>Oui</option>
                                    <option value="Non" ${arb.est_competence === 'Non' ? 'selected' : ''}>Non</option>
                                    <option value="À vérifier" ${arb.est_competence === 'À vérifier' ? 'selected' : ''}>À vérifier</option>
                                </select>
                            </div>
                            <div class="sm:col-span-2">
                                <label class="block font-bold text-slate-600 mb-1">2. Enjeux servis</label>
                                <div class="flex flex-wrap gap-1.5">
                                    ${CFG.ENJEUX_CCMVR.map(ej => {
                                        const active = (arb.enjeux_servis || []).includes(ej);
                                        return `<label class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${active ? 'bg-indigo-900 text-white border-indigo-900' : 'bg-white border-slate-200'} cursor-pointer">
                                            <input type="checkbox" data-tech-enjeu="${escapeHtml(p.id)}" value="${escapeHtml(ej)}" ${active ? 'checked' : ''} class="hidden">
                                            <span>${escapeHtml(ej)}</span>
                                        </label>`;
                                    }).join('')}
                                </div>
                            </div>
                            <div>
                                <label class="block font-bold text-slate-600 mb-1">3. Cohérence fin.</label>
                                <select data-tech-fin="${escapeHtml(p.id)}" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white">
                                    <option value="">--</option>
                                    <option value="Oui" ${arb.coherent_financier === 'Oui' ? 'selected' : ''}>Oui</option>
                                    <option value="À redimensionner" ${arb.coherent_financier === 'À redimensionner' ? 'selected' : ''}>À redimensionner</option>
                                    <option value="Non" ${arb.coherent_financier === 'Non' ? 'selected' : ''}>Non</option>
                                </select>
                            </div>
                            <div>
                                <label class="block font-bold text-slate-600 mb-1">Décision</label>
                                <select data-tech-dec="${escapeHtml(p.id)}" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white">
                                    <option value="">--</option>
                                    ${CFG.DECISIONS_COMMISSION.map(d => `<option value="${escapeHtml(d)}" ${arb.decision === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}
                                </select>
                            </div>
                            <div>
                                <label class="block font-bold text-slate-600 mb-1">Échéance (Frise)</label>
                                <select data-tech-ech="${escapeHtml(p.id)}" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white">
                                    ${CFG.ECHEANCES.map(e => `<option value="${escapeHtml(e.value)}" ${p.echeance === e.value ? 'selected' : ''}>${escapeHtml(e.label)}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <input type="text" data-tech-ind="${escapeHtml(p.id)}" value="${escapeHtml(arb.indicateurs_valides || p.indicateurs || '')}"
                                placeholder="4. Indicateurs validés..." class="px-3 py-2 rounded-lg border border-slate-300 bg-white">
                            <input type="text" data-tech-comm="${escapeHtml(p.id)}" value="${escapeHtml(arb.commentaire || '')}"
                                placeholder="Avis technicien (faisabilité, réserve, service pilote)..." class="px-3 py-2 rounded-lg border border-slate-300 bg-white">
                        </div>
                        <div class="flex justify-end">
                            <button type="button" data-save-tech="${escapeHtml(p.id)}" class="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-extrabold">
                                💾 Enregistrer l’analyse technicien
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
                const arb = p.arbitrage || {};
                const pour = arb.voix_pour_manuel ?? p.smartVotes.pour;
                const contre = arb.voix_contre_manuel ?? p.smartVotes.contre;
                return `
                    <div class="p-4 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-2 mb-1">
                                <span class="px-2 py-0.5 rounded-full text-xs font-extrabold bg-slate-100 text-slate-700">Rang #${idx + 4}</span>
                                <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-900">${p.communesCount} commune(s) · 👍 ${pour} / 👎 ${contre}</span>
                                <span class="text-xs text-slate-500">${escapeHtml(p.cout_investissement)} · ${escapeHtml(p.echeance)}</span>
                            </div>
                            <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                            <div class="text-xs text-slate-600 line-clamp-2 mt-0.5">${escapeHtml(p.description)}</div>
                        </div>
                        <button type="button" data-tech-draft="${escapeHtml(p.id)}" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shrink-0">
                            ⬆️ Repêcher dans le Top 3
                        </button>
                    </div>
                `;
            }).join('');
        }

        top3El.querySelectorAll('[data-tech-enjeu]').forEach(cb => cb.addEventListener('change', () => {
            const lbl = cb.closest('label');
            lbl.className = `inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${cb.checked ? 'bg-indigo-900 text-white border-indigo-900' : 'bg-white border-slate-200'} cursor-pointer`;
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
                window.CCMVR_APP.showToast('Ordre du Top 3 mis à jour.', 'success');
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
                const savedRemoved = await API.upsertArbitrageAdmin({
                    proposition_id: pid,
                    thematique: themeId,
                    voix_pour_manuel: arb.voix_pour_manuel ?? null,
                    voix_contre_manuel: arb.voix_contre_manuel ?? null,
                    voix_abstention_manuel: arb.voix_abstention_manuel ?? null,
                    retenue_top3: false,
                    rang_commission: null,
                    est_competence: arb.est_competence || '',
                    enjeux_servis: arb.enjeux_servis || [],
                    coherent_financier: arb.coherent_financier || '',
                    decision: arb.decision || '',
                    indicateurs_valides: arb.indicateurs_valides || '',
                    commentaire: arb.commentaire || ''
                });
                syncLocalArbitrage(savedRemoved);
                const remaining = top3.filter(x => x.id !== pid);
                await saveTechTop3Order(themeId, remaining);
                adm.techLastSavedAt = new Date();
                window.CCMVR_APP.showToast('Action retirée du Top 3. Vous pouvez repêcher une proposition de réserve.', 'info');
                refreshLocalAdminView();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        }));

        reserveEl.querySelectorAll('[data-tech-draft]').forEach(btn => btn.addEventListener('click', async () => {
            if (top3.length >= 3) {
                window.CCMVR_APP.showToast('Le Top 3 contient déjà 3 actions. Retirez-en une d’abord.', 'warning');
                return;
            }
            const pid = btn.getAttribute('data-tech-draft');
            const item = reserves.find(x => x.id === pid);
            if (!item) return;
            const arb = item.arbitrage || {};
            try {
                const savedDraft = await API.upsertArbitrageAdmin({
                    proposition_id: pid,
                    thematique: themeId,
                    voix_pour_manuel: arb.voix_pour_manuel ?? null,
                    voix_contre_manuel: arb.voix_contre_manuel ?? null,
                    voix_abstention_manuel: arb.voix_abstention_manuel ?? null,
                    retenue_top3: true,
                    rang_commission: top3.length + 1,
                    est_competence: arb.est_competence || '',
                    enjeux_servis: arb.enjeux_servis || [],
                    coherent_financier: arb.coherent_financier || '',
                    decision: arb.decision || '',
                    indicateurs_valides: arb.indicateurs_valides || '',
                    commentaire: arb.commentaire || ''
                });
                syncLocalArbitrage(savedDraft);
                adm.techLastSavedAt = new Date();
                window.CCMVR_APP.showToast('Proposition repêchée dans le Top 3 !', 'success');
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
            const enjeux = Array.from(document.querySelectorAll(`[data-tech-enjeu="${CSS.escape(pid)}"]:checked`)).map(c => c.value);
            const newEch = valStr(`[data-tech-ech="${CSS.escape(pid)}"]`);
            try {
                if (newEch && newEch !== p.echeance) {
                    await API.updatePropositionAdmin(pid, { echeance: newEch });
                    syncLocalProp(pid, { echeance: newEch });
                }
                const savedTech = await API.upsertArbitrageAdmin({
                    proposition_id: pid,
                    thematique: themeId,
                    voix_pour_manuel: curArb.voix_pour_manuel ?? null,
                    voix_contre_manuel: curArb.voix_contre_manuel ?? null,
                    voix_abstention_manuel: curArb.voix_abstention_manuel ?? null,
                    retenue_top3: Boolean(curArb.retenue_top3),
                    rang_commission: curArb.rang_commission ?? null,
                    est_competence: valStr(`[data-tech-comp="${CSS.escape(pid)}"]`),
                    enjeux_servis: enjeux,
                    coherent_financier: valStr(`[data-tech-fin="${CSS.escape(pid)}"]`),
                    decision: valStr(`[data-tech-dec="${CSS.escape(pid)}"]`),
                    indicateurs_valides: valStr(`[data-tech-ind="${CSS.escape(pid)}"]`),
                    commentaire: valStr(`[data-tech-comm="${CSS.escape(pid)}"]`)
                });
                syncLocalArbitrage(savedTech);
                adm.techLastSavedAt = new Date();
                window.CCMVR_APP.showToast('Analyse technicien enregistrée.', 'success');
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
                    { type: 'bar', label: 'Idées actives', data: CFG.THEMATIQUES.map(t => items.filter(p => p.thematique === t.id).length), backgroundColor: 'rgba(66, 57, 107, 0.85)', borderRadius: 6, yAxisID: 'y' },
                    { type: 'line', label: 'Soutiens communaux (paniers)', data: CFG.THEMATIQUES.map(t => items.filter(p => p.thematique === t.id).reduce((s, p) => s + p.communesCount, 0)), borderColor: '#EA8E00', backgroundColor: '#EA8E00', tension: 0.3, yAxisID: 'y1' }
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
                datasets: [{ label: 'Idées', data: CFG.COUT_FONCTIONNEMENT.map(f => items.filter(p => p.cout_fonctionnement === f.value).length), backgroundColor: '#42396B', borderRadius: 6 }]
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

        // 7. Q3 Public cible
        destroyChart('publics');
        const pubCounts = {};
        items.forEach(p => { pubCounts[p.publicCible] = (pubCounts[p.publicCible] || 0) + 1; });
        const pubSorted = Object.entries(pubCounts).sort((a, b) => b[1] - a[1]);
        adm.charts.publics = new window.Chart(document.getElementById('chart-publics'), {
            type: 'bar',
            data: {
                labels: pubSorted.map(x => x[0]),
                datasets: [{ label: 'Propositions', data: pubSorted.map(x => x[1]), backgroundColor: '#EA8E00', borderRadius: 6 }]
            },
            options: { indexAxis: 'y', responsive: true, plugins: { legend: { display: false } } }
        });

        // 8. Q3 Type de besoin
        destroyChart('besoins');
        const besCounts = {};
        items.forEach(p => { besCounts[p.typeBesoin] = (besCounts[p.typeBesoin] || 0) + 1; });
        const besSorted = Object.entries(besCounts).sort((a, b) => b[1] - a[1]);
        adm.charts.besoins = new window.Chart(document.getElementById('chart-besoins'), {
            type: 'bar',
            data: {
                labels: besSorted.map(x => x[0]),
                datasets: [{ label: 'Propositions', data: besSorted.map(x => x[1]), backgroundColor: '#42396B', borderRadius: 6 }]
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

    // --- Edition, Suppression, Impression Fiche Action ---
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
            window.CCMVR_APP.showToast('Proposition mise à jour.', 'success');
            await loadData();
        } catch (err) {
            window.CCMVR_APP.showToast(err.message, 'error');
        }
    }

    async function deleteProp(id) {
        if (!confirm('Supprimer définitivement cette proposition ?')) return;
        try {
            await API.deletePropositionAdmin(id);
            window.CCMVR_APP.showToast('Proposition supprimée.', 'info');
            await loadData();
        } catch (err) {
            window.CCMVR_APP.showToast(err.message, 'error');
        }
    }

    function buildFicheHtml(p, indexLabel = '') {
        const th = CFG.getThemeById(p.thematique);
        const arb = p.arbitrage || {};
        return `
            <div style="font-family: Inter, sans-serif; color: #1e293b; max-width: 780px; margin: 0 auto;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 3px solid #42396B; padding-bottom: 12px; margin-bottom: 18px;">
                    <div>
                        <div style="font-size:11px; text-transform:uppercase; letter-spacing:1px; color:#EA8E00; font-weight:700;">Plan-guide du mandat 2026–2032 · CCMVR ${indexLabel ? `· ${escapeHtml(indexLabel)}` : ''}</div>
                        <h1 style="font-size:22px; font-weight:800; color:#42396B; margin:4px 0 0;">Fiche Action Projet</h1>
                    </div>
                    <div style="text-align:right; font-size:12px;">
                        <div><strong>Origine :</strong> ${escapeHtml(p.commune)}</div>
                        <div><strong>Soutiens :</strong> ${p.communesCount} commune(s)/14</div>
                    </div>
                </div>
                <table style="width:100%; border-collapse:collapse; font-size:13px;">
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; width:30%; background:#f8fafc;"><strong>1. Intitulé</strong></td><td style="padding:8px; border:1px solid #cbd5e1;"><strong>${escapeHtml(p.intitule)}</strong></td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Thématique</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(th.label)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Élu proposant</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.auteur_nom)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Communes soutenant l’action</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.communesSoutienList.join(', ') || 'Aucune')}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Portée envisagée</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(CFG.formatPortee(p.portee_communes, p.communes_concernees))}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>2. Contenu concret</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.description)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Besoin & publics</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.besoin_publics)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>3. Partenaires</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml((p.acteurs_associer || []).join(', '))}${p.acteurs_autres ? ` (${escapeHtml(p.acteurs_autres)})` : ''}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Échéance</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.echeance)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>4. Coûts estimés</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">Invest. : ${escapeHtml(p.cout_investissement)} · Fonct. : ${escapeHtml(p.cout_fonctionnement)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Financements</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.financements || 'À définir')}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>5. Indicateurs</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(arb.indicateurs_valides || p.indicateurs || 'À définir')}</td></tr>
                    ${arb.decision ? `<tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Décision & Enjeux</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(arb.decision)}${(arb.enjeux_servis || []).length ? ` · Enjeux : ${escapeHtml(arb.enjeux_servis.join(', '))}` : ''}</td></tr>` : ''}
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
            .sort((a, b) => b.communesCount - a.communesCount || b.rang1Count - a.rang1Count || b.soutiensCount - a.soutiensCount);

        let top3 = candidates.filter(p => p.arbitrage && p.arbitrage.retenue_top3);
        const isProvisoire = top3.length === 0;
        if (isProvisoire) top3 = candidates.slice(0, 3);

        if (top3.length === 0) {
            window.CCMVR_APP.showToast('Aucune proposition disponible pour cette thématique.', 'warning');
            return;
        }

        const coverHtml = `
            <div style="font-family: Inter, sans-serif; color: #1e293b; max-width: 780px; margin: 0 auto; padding-top: 24px;">
                <div style="border-left: 6px solid #42396B; padding-left: 16px; margin-bottom: 24px;">
                    <div style="font-size:12px; font-weight:800; color:#EA8E00; text-transform:uppercase; letter-spacing:1px;">Plan-guide du mandat 2026–2032 · CCMVR</div>
                    <h1 style="font-size:28px; font-weight:800; color:#42396B; margin:6px 0;">Dossier Commission — Top ${top3.length} Actions</h1>
                    <div style="font-size:16px; font-weight:700; color:#334155;">${escapeHtml(th.label)} ${isProvisoire ? '· (Pré-sélection provisoire)' : '· (Validé en commission)'}</div>
                </div>
                <p style="font-size:13px; color:#475569; margin-bottom:20px;">Édité le ${new Date().toLocaleDateString('fr-FR')} · ${candidates.length} idée(s) étudiée(s) sur cette thématique.</p>
                <table style="width:100%; border-collapse:collapse; font-size:13px;">
                    <thead>
                        <tr style="background:#42396B; color:#fff;">
                            <th style="padding:8px; text-align:left;">#</th>
                            <th style="padding:8px; text-align:left;">Action</th>
                            <th style="padding:8px; text-align:left;">Soutiens</th>
                            <th style="padding:8px; text-align:left;">Investissement</th>
                            <th style="padding:8px; text-align:left;">Échéance</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${top3.map((p, idx) => `
                            <tr>
                                <td style="padding:8px; border:1px solid #cbd5e1; font-weight:800;">#${idx + 1}</td>
                                <td style="padding:8px; border:1px solid #cbd5e1; font-weight:700;">${escapeHtml(p.intitule)}</td>
                                <td style="padding:8px; border:1px solid #cbd5e1;">${p.communesCount} comm.</td>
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
            'Statut', 'Fusionnee_Dans_ID', 'Thematique', 'Commune_Origine', 'Elu_Auteur',
            'Nb_Communes_Soutien', 'Liste_Communes_Paniers', 'Soutiens_P1', 'Top3_Commission',
            'Intitule', 'Description', 'Public_Cible', 'Type_Besoin', 'Besoin_Publics_Complet',
            'Portee', 'Communes_Concernees', 'Cout_Investissement', 'Cout_Fonctionnement',
            'Financements', 'Acteurs', 'Echeance', 'Indicateurs'
        ];
        const rows = adm.filtered.map(p => [
            p.statut, p.merged_into_id || '', CFG.getThemeById(p.thematique).label, p.commune, p.auteur_nom,
            p.communesCount, p.communesSoutienList.join(' | '), p.soutiensCount, (p.arbitrage && p.arbitrage.retenue_top3) ? 'Oui' : 'Non',
            p.intitule, p.description, p.publicCible, p.typeBesoin, p.besoin_publics,
            p.portee_communes, (p.communes_concernees || []).join(', '), p.cout_investissement, p.cout_fonctionnement,
            p.financements, (p.acteurs_associer || []).join(', '), p.echeance, p.indicateurs
        ]);
        downloadCsv(`Export_Catalogue_CCMVR_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }

    function exportGrilleCommissionCsv() {
        const headers = [
            'Thematique', 'Nb_Communes_Soutien', 'Communes_Paniers', 'Intitule', 'Description',
            'Cout_Investissement', 'Cout_Fonctionnement', 'Echeance',
            'Votes_Pour', 'Votes_Contre', 'Votes_Abstention', 'Retenue_Top3_Commission',
            'Grille_1_Competence', 'Grille_2_Enjeux', 'Grille_3_Coherence_Financiere', 'Grille_Decision', 'Indicateurs_Valides'
        ];
        const actives = adm.filtered.filter(p => p.statut === 'active')
            .sort((a, b) => a.thematique.localeCompare(b.thematique) || b.communesCount - a.communesCount);
        const rows = actives.map(p => {
            const arb = p.arbitrage || {};
            const pour = arb.voix_pour_manuel ?? p.smartVotes.pour;
            const contre = arb.voix_contre_manuel ?? p.smartVotes.contre;
            const abst = arb.voix_abstention_manuel ?? p.smartVotes.abstention;
            return [
                CFG.getThemeById(p.thematique).label, p.communesCount, p.communesSoutienList.join(' | '), p.intitule, p.description,
                p.cout_investissement, p.cout_fonctionnement, p.echeance,
                pour, contre, abst, arb.retenue_top3 ? 'Oui' : 'Non',
                arb.est_competence || '', (arb.enjeux_servis || []).join(', '), arb.coherent_financier || '', arb.decision || '', arb.indicateurs_valides || p.indicateurs || ''
            ];
        });
        downloadCsv(`Grille_Analyse_Commissions_Slide35_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }

    function exportPaniersCsv() {
        const headers = ['Commune', 'Thematique', 'Rang', 'Intitule_Proposition', 'Origine_Proposition', 'Valide_Par'];
        const rows = adm.raw.paniers_communes.map(b => {
            const p = adm.enriched.find(x => x.id === b.proposition_id);
            return [b.commune, CFG.getThemeById(b.thematique).label, b.rang, p ? p.intitule : '', p ? p.commune : '', b.valide_par || ''];
        });
        downloadCsv(`Paniers_14_Communes_CCMVR_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }

    function exportMatrixCsv() {
        const actives = adm.enriched.filter(p => p.statut === 'active');
        const headers = ['Commune', ...CFG.THEMATIQUES.map(t => t.label)];
        const rows = CFG.COMMUNES.map(c => [
            c,
            ...CFG.THEMATIQUES.map(t => {
                const ideas = actives.filter(p => p.commune === c && p.thematique === t.id).length;
                const basket = adm.raw.paniers_communes.filter(b => b.commune === c && b.thematique === t.id).length;
                return `${ideas} idée(s) / panier ${basket}/3`;
            })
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
            stopAdmPoll();
            document.getElementById('admin-dashboard').classList.remove('active');
            API.signOutAdmin();
        });
        document.getElementById('btn-admin-refresh').addEventListener('click', loadData);

        const btnRotateCodes = document.getElementById('btn-adm-rotate-all-codes');
        if (btnRotateCodes) {
            btnRotateCodes.addEventListener('click', async () => {
                if (!confirm('Régénérer aléatoirement les 14 codes communes et les 12 codes commissions ?\n\nLes anciens codes cesseront immédiatement de fonctionner.')) return;
                btnRotateCodes.disabled = true;
                try {
                    const res = await API.rotateAllCodesAdmin();
                    await loadData();
                    window.CCMVR_APP.showToast(`${res.commune_codes_rotated || 14} codes communes et ${res.commission_codes_rotated || 12} codes commissions régénérés.`, 'success');
                } catch (err) {
                    window.CCMVR_APP.showToast(err.message, 'error');
                } finally {
                    btnRotateCodes.disabled = false;
                }
            });
        }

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
        [1, 2, 3, 4, 5].forEach(n => {
            const btn = document.getElementById(`adm-global-p${n}`);
            if (!btn) return;
            btn.addEventListener('click', async () => {
                const updates = { mode_pilotage: 'manuel', phase_globale: n };
                if (n >= 4) updates.commission_live_open = false;
                adm.raw.config = await API.saveConfigAdmin(updates);
                renderPilotage();
                renderTechniciensPanel();
                window.CCMVR_APP.showToast(`Tout le territoire basculé en Étape ${n}.`, 'success');
            });
        });

        // Étape 4 Analyse technicien (Constellation + Détail + Repêchage)
        document.getElementById('btn-tech-back-constellation').addEventListener('click', () => {
            adm.techSelectedTheme = null;
            renderTechniciensPanel();
        });
        document.getElementById('btn-tech-all-p4').addEventListener('click', async () => {
            try {
                adm.raw.config = await API.saveConfigAdmin({ mode_pilotage: 'manuel', phase_globale: 4, phase_overrides: {}, commission_live_open: false });
                window.CCMVR_APP.showToast('Toutes les commissions sont passées en Étape 4 (Analyse technicien).', 'success');
                renderPilotage();
                renderTechniciensPanel();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });
        document.getElementById('btn-tech-all-p5').addEventListener('click', async () => {
            if (!confirm('Publier le Plan de mandat définitif (Étape 5) pour toutes les commissions ? Les avis techniques deviendront visibles aux élus.')) return;
            try {
                adm.raw.config = await API.saveConfigAdmin({ mode_pilotage: 'manuel', phase_globale: 5, phase_overrides: {}, commission_live_open: false });
                window.CCMVR_APP.showToast('Plan de mandat définitif (Étape 5) publié !', 'success');
                renderPilotage();
                renderTechniciensPanel();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });
        document.getElementById('btn-tech-close-to-p4').addEventListener('click', async () => {
            const themeId = adm.techSelectedTheme;
            if (!themeId) return;
            const nextOv = { ...(adm.raw.config.phase_overrides || {}), [themeId]: 4 };
            const updates = { phase_overrides: nextOv };
            if (adm.raw.config.commission_live_theme === themeId) updates.commission_live_open = false;
            try {
                adm.raw.config = await API.saveConfigAdmin(updates);
                window.CCMVR_APP.showToast('Votes commission clôturés : passage en Étape 4 (Analyse technicien).', 'success');
                renderTechniciensPanel();
                renderPilotage();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });
        document.getElementById('btn-tech-publish-p5').addEventListener('click', async () => {
            const themeId = adm.techSelectedTheme;
            if (!themeId) return;
            const nextOv = { ...(adm.raw.config.phase_overrides || {}), [themeId]: 5 };
            try {
                adm.raw.config = await API.saveConfigAdmin({ phase_overrides: nextOv });
                window.CCMVR_APP.showToast('Commission publiée dans le Plan de mandat définitif (Étape 5) !', 'success');
                renderTechniciensPanel();
                renderPilotage();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            }
        });
        document.getElementById('btn-save-dates').addEventListener('click', async () => {
            const d2 = document.getElementById('adm-date-p2').value;
            const d3 = document.getElementById('adm-date-p3').value;
            adm.raw.config = await API.saveConfigAdmin({
                mode_pilotage: 'dates',
                date_debut_phase2: d2 ? new Date(d2).toISOString() : null,
                date_debut_phase3: d3 ? new Date(d3).toISOString() : null
            });
            renderPilotage();
            window.CCMVR_APP.showToast('Calendrier automatique enregistré.', 'success');
        });

        // Catalogue & Fusion
        document.getElementById('adm-subtab-props').addEventListener('click', () => { adm.dbSubtab = 'props'; renderCatalogue(); });
        document.getElementById('adm-subtab-elus').addEventListener('click', () => { adm.dbSubtab = 'elus'; renderCatalogue(); });
        document.getElementById('btn-clear-merge').addEventListener('click', () => { adm.mergeSelection.clear(); renderCatalogue(); });
        document.getElementById('btn-open-merge-modal').addEventListener('click', openMergeModal);
        document.getElementById('btn-close-merge-modal').addEventListener('click', () => document.getElementById('admin-merge-modal').classList.remove('active'));
        document.getElementById('btn-confirm-merge').addEventListener('click', confirmMerge);

        // Classement & Saisie Panier Admin
        document.getElementById('adm-rank-mode-soutiens').addEventListener('click', () => { adm.rankMode = 'soutiens'; renderClassement(); });
        document.getElementById('adm-rank-mode-communes').addEventListener('click', () => { adm.rankMode = 'communes'; renderClassement(); });
        document.getElementById('btn-open-admin-basket').addEventListener('click', openAdminBasketModal);
        document.getElementById('btn-close-admin-basket').addEventListener('click', () => document.getElementById('admin-basket-modal').classList.remove('active'));
        document.getElementById('adm-basket-commune').addEventListener('change', loadAdminBasketDraft);
        document.getElementById('adm-basket-theme').addEventListener('change', loadAdminBasketDraft);
        document.getElementById('btn-save-admin-basket').addEventListener('click', saveAdminBasketModal);

        // Commission
        document.getElementById('adm-comm-theme-select').addEventListener('change', renderCommissionConsole);
        document.getElementById('btn-comm-toggle-live').addEventListener('click', async () => {
            const themeId = document.getElementById('adm-comm-theme-select').value;
            const curLive = Boolean(adm.raw.config.commission_live_open) && adm.raw.config.commission_live_theme === themeId;
            adm.raw.config = await API.saveConfigAdmin({
                commission_live_theme: themeId,
                commission_live_open: !curLive
            });
            renderCommissionConsole();
            window.CCMVR_APP.showToast(!curLive ? 'Vote smartphone en direct OUVERT !' : 'Vote en direct fermé.', 'info');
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
        document.getElementById('btn-exp-paniers').addEventListener('click', exportPaniersCsv);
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
                window.CCMVR_APP.showToast(`Jeu de test injecté : ${res.propositions_created} idées, ${res.paniers_created} choix communaux, ${res.arbitrages_created} arbitrages !`, 'success');
                await loadData();
            } catch (err) {
                window.CCMVR_APP.showToast(err.message, 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = prev;
            }
        });
        document.getElementById('btn-maint-clear-test').addEventListener('click', async () => {
            if (!confirm('Supprimer toutes les données de test (is_test) ? Les données réelles saisies en dehors des tests seront conservées.')) return;
            try {
                const res = await API.clearTestDataAdmin();
                window.CCMVR_APP.showToast(`Données de test supprimées (${res.deleted_propositions} idées, ${res.deleted_elus} élus). Données réelles conservées.`, 'success');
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
