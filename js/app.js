// Logique principale côté Élus — Méthode en 3 étapes (Plan-guide CCMVR 2026-2032, v2)
window.CCMVR_APP = (function () {
    const CFG = window.CCMVR_CONFIG;
    const API = window.CCMVR_API;
    const MAP_UI = window.CCMVR_MAP_UI;
    const { escapeHtml } = CFG;

    const STORAGE_KEY = 'ccmvr_mandat2027_session_v2';
    const VIEW_MODE_KEY = 'ccmvr_themes_view_mode_v1';

    const state = {
        commune: '',
        elu: null,
        phasesState: null, // { mode_pilotage, phase_globale, date_debut_phase2, date_debut_phase3, effective_phases, commission_live_theme, commission_live_open }
        overviewByTheme: {},
        currentTheme: null,
        themesViewMode: localStorage.getItem(VIEW_MODE_KEY) || 'constellation',
        deepLinkCommissionTheme: null,
        p1Mine: [],
        p1CuriousOpen: false,
        catalogItems: [],
        basketDraftIds: [],
        commissionData: { live_open: false, items: [] },
        commissionPollTimer: null,
        detailProp: null,
        propDraft: resetDraftObject(),
        propStep: 1,
        dupCheckTimer: null,
        qrInstanceMain: null,
        qrInstanceModal: null
    };

    function resetDraftObject() {
        return {
            intitule: '',
            description: '',
            besoin_publics: '',
            portee_communes: 'notre_commune',
            communes_concernees: [],
            cout_investissement: '',
            cout_fonctionnement: '',
            financements: '',
            acteurs_associer: [],
            acteurs_autres: '',
            echeance: '',
            indicateurs: ''
        };
    }

    function showToast(message, type = 'info') {
        const el = document.getElementById('toast-banner');
        if (!el) return;
        const colors = {
            info: 'bg-slate-900 text-white',
            success: 'bg-emerald-600 text-white',
            warning: 'bg-amber-500 text-white',
            error: 'bg-rose-600 text-white'
        };
        el.className = `fixed bottom-6 left-1/2 -translate-x-1/2 z-[120] px-5 py-3 rounded-2xl shadow-2xl text-sm font-semibold transition-all duration-300 max-w-[92vw] text-center ${colors[type] || colors.info}`;
        el.textContent = message;
        el.classList.remove('hidden', 'opacity-0', 'translate-y-4');
        clearTimeout(showToast._timer);
        showToast._timer = setTimeout(() => {
            el.classList.add('opacity-0', 'translate-y-4');
            setTimeout(() => el.classList.add('hidden'), 300);
        }, 3800);
    }

    function stopCommissionPolling() {
        if (state.commissionPollTimer) {
            clearInterval(state.commissionPollTimer);
            state.commissionPollTimer = null;
        }
    }

    function goToStep(stepId) {
        if (stepId !== 'step-theme-hub') stopCommissionPolling();
        document.querySelectorAll('.step').forEach(el => {
            if (el.id !== stepId) {
                el.classList.remove('active');
                setTimeout(() => {
                    if (!el.classList.contains('active')) el.style.display = 'none';
                }, 320);
            }
        });
        const target = document.getElementById(stepId);
        if (!target) return;
        target.style.display = 'block';
        requestAnimationFrame(() => {
            requestAnimationFrame(() => target.classList.add('active'));
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        updateHeader();
    }

    function getPhaseForTheme(themeId) {
        const ov = state.overviewByTheme[themeId];
        if (ov && ov.phase) return Number(ov.phase);
        const eff = state.phasesState && state.phasesState.effective_phases;
        if (eff && eff[themeId]) return Number(eff[themeId]);
        return Number((state.phasesState && state.phasesState.phase_globale) || 1);
    }

    function updateHeader() {
        const badge = document.getElementById('header-profile-badge');
        const progPill = document.getElementById('header-progress-pill');
        if (state.elu && state.commune) {
            badge.classList.remove('hidden');
            badge.classList.add('flex');
            document.getElementById('header-commune-name').textContent = state.commune;
            document.getElementById('header-elu-name').textContent = `${state.elu.prenom} ${state.elu.nom}`;

            const activeThemes = CFG.THEMATIQUES.filter(t => {
                const st = state.overviewByTheme[t.id];
                if (!st) return false;
                if (st.phase === 1) return st.my_propositions_count > 0;
                if (st.phase === 2) return st.commune_basket_count > 0;
                return st.commission_top3_count > 0;
            }).length;
            progPill.classList.add('hidden', 'md:flex');
            document.getElementById('header-progress-count').textContent = `${activeThemes}/12`;
        } else if (state.commune) {
            badge.classList.remove('hidden');
            badge.classList.add('flex');
            document.getElementById('header-commune-name').textContent = state.commune;
            document.getElementById('header-elu-name').textContent = 'Élu non identifié';
            progPill.classList.add('hidden');
            progPill.classList.remove('md:flex', 'flex');
        } else {
            badge.classList.add('hidden');
            badge.classList.remove('flex');
            progPill.classList.add('hidden');
            progPill.classList.remove('md:flex', 'flex');
        }
    }

    function saveSessionLocal() {
        if (state.commune && state.elu) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ commune: state.commune, elu: state.elu }));
        }
    }

    function loadSessionLocal() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    }

    function parseHashDeepLink() {
        const h = window.location.hash || '';
        const m = h.match(/commission=([a-z0-9_]+)/i);
        if (m) {
            const themeExists = CFG.THEMATIQUES.some(t => t.id === m[1]);
            if (themeExists) state.deepLinkCommissionTheme = m[1];
        }
    }

    async function loadPublicPhasesState() {
        renderAccueilTimeline();
        try {
            state.phasesState = await API.getPhasesState();
            renderAccueilPhaseBanner();
            renderAccueilTimeline();
        } catch (err) {
            console.warn(err.message);
        }
    }

    function renderAccueilTimeline() {
        const el = document.getElementById('accueil-timeline');
        if (!el) return;
        const ps = state.phasesState || { phase_globale: 1, mode_pilotage: 'manuel' };
        const activePhase = Number(ps.phase_globale || 1);
        const fmt = d => d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '';
        const steps = [
            { num: 1, label: 'Boîte à idées', sub: '0 à 3 idées individuelles' },
            { num: 2, label: 'Panier commune', sub: ps.mode_pilotage === 'dates' && ps.date_debut_phase2 ? `Dès le ${fmt(ps.date_debut_phase2)}` : '3 choix par thématique' },
            { num: 3, label: 'Commission EPCI', sub: ps.mode_pilotage === 'dates' && ps.date_debut_phase3 ? `Dès le ${fmt(ps.date_debut_phase3)}` : 'Top 3 & grille d’analyse' }
        ];
        el.innerHTML = steps.map(s => {
            const done = s.num < activePhase;
            const current = s.num === activePhase;
            const cardCls = current
                ? 'bg-white border-2 border-ccmvr_orange shadow-md'
                : done
                    ? 'bg-emerald-50/80 border border-emerald-200'
                    : 'bg-white/60 border border-slate-200 opacity-75';
            const dotCls = current
                ? 'bg-ccmvr_orange text-white active-pulse'
                : done
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-600';
            return `
                <div class="p-3 rounded-2xl ${cardCls} flex items-center gap-3 transition-all">
                    <div class="timeline-step-dot ${dotCls}">${done ? '✓' : s.num}</div>
                    <div class="min-w-0">
                        <div class="text-xs font-extrabold text-slate-900 truncate flex items-center gap-1.5">
                            ${escapeHtml(s.label)}
                            ${current ? '<span class="text-xs px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 uppercase">En cours</span>' : ''}
                        </div>
                        <div class="text-xs text-slate-500 truncate">${escapeHtml(s.sub)}</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderAccueilPhaseBanner() {
        const el = document.getElementById('accueil-phase-banner');
        if (!el || !state.phasesState) return;
        const p = Number(state.phasesState.phase_globale || 1);
        const meta = CFG.PHASES_META[p] || CFG.PHASES_META[1];
        let dateInfo = '';
        if (state.phasesState.mode_pilotage === 'dates') {
            const fmt = d => d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : null;
            const d2 = fmt(state.phasesState.date_debut_phase2);
            const d3 = fmt(state.phasesState.date_debut_phase3);
            const parts = [];
            if (d2) parts.push(`Étape 2 dès le ${d2}`);
            if (d3) parts.push(`Étape 3 dès le ${d3}`);
            if (parts.length) dateInfo = ` · Calendrier : ${parts.join(' · ')}`;
        }
        const liveNote = state.phasesState.commission_live_open && state.phasesState.commission_live_theme
            ? ` · 🔴 Commission en direct : ${CFG.getThemeById(state.phasesState.commission_live_theme).shortLabel}`
            : '';
        el.classList.remove('hidden');
        el.innerHTML = `
            <span class="w-2 h-2 rounded-full bg-ccmvr_orange animate-pulse"></span>
            <span><strong>${escapeHtml(meta.short)} en cours :</strong> ${escapeHtml(meta.title)}${escapeHtml(dateInfo)}${escapeHtml(liveNote)}</span>
        `;
    }

    // --- QR Code ---
    function initQRCode() {
        const url = window.location.href.split('#')[0];
        const urlDisplay = document.getElementById('accueil-url-display');
        if (urlDisplay) urlDisplay.textContent = url;
        const container = document.getElementById('accueil-qrcode');
        if (container && window.QRCode) {
            container.innerHTML = '';
            state.qrInstanceMain = new window.QRCode(container, {
                text: url, width: 132, height: 132, colorDark: '#42396B', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M
            });
        }
    }

    function openQrModal() {
        const modal = document.getElementById('qr-modal');
        const box = document.getElementById('qr-modal-box');
        const url = window.location.href.split('#')[0];
        box.innerHTML = '';
        if (window.QRCode) {
            state.qrInstanceModal = new window.QRCode(box, {
                text: url, width: 240, height: 240, colorDark: '#42396B', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.H
            });
        }
        modal.classList.add('active');
    }

    function downloadQrPng() {
        const el = document.getElementById('qr-modal-box').querySelector('canvas, img')
            || document.getElementById('accueil-qrcode').querySelector('canvas, img');
        if (!el) return;
        const url = el.tagName === 'CANVAS' ? el.toDataURL('image/png') : el.src;
        if (!url) return;
        const a = document.createElement('a');
        a.href = url;
        a.download = 'QR_Enquete_Communes_CCMVR_2027.png';
        a.click();
    }

    // --- Étape 1+2 fusionnées : Sélection commune sur carte SVG + Identification inline ---
    function renderCommuneSelector() {
        MAP_UI.render(document.getElementById('commune-map-container'), {
            mode: 'select',
            selectedCommune: state.commune,
            onSelect: (name) => selectCommune(name)
        });
        const gridEl = document.getElementById('commune-pills-grid');
        gridEl.innerHTML = CFG.COMMUNES.map(c => `
            <button type="button" data-pick-commune="${escapeHtml(c)}"
                class="pill-toggle ${c === state.commune ? 'selected' : ''} justify-center text-xs py-1.5">
                ${escapeHtml(c)}
            </button>
        `).join('');
        gridEl.querySelectorAll('[data-pick-commune]').forEach(btn => {
            btn.addEventListener('click', () => selectCommune(btn.getAttribute('data-pick-commune')));
        });

        const placeholder = document.getElementById('elu-placeholder-panel');
        const inlinePanel = document.getElementById('elu-inline-panel');
        if (state.commune) {
            placeholder.classList.add('hidden');
            inlinePanel.classList.remove('hidden');
            inlinePanel.classList.remove('slide-in-panel');
            void inlinePanel.offsetWidth;
            inlinePanel.classList.add('slide-in-panel');
        } else {
            placeholder.classList.remove('hidden');
            inlinePanel.classList.add('hidden');
        }
    }

    function selectCommune(communeName) {
        state.commune = communeName;
        renderCommuneSelector();
        updateHeader();
        loadElusForCommune();
        if (window.innerWidth < 1024) {
            const panel = document.getElementById('elu-inline-panel');
            if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }

    // --- Étape 2 : Identification Élu ---
    async function loadElusForCommune() {
        document.getElementById('elu-commune-badge').textContent = state.commune;
        const listWrap = document.getElementById('existing-elus-section');
        const listEl = document.getElementById('existing-elus-list');
        listEl.innerHTML = '<div class="text-sm text-slate-600 italic py-2">Chargement...</div>';
        listWrap.classList.remove('hidden');

        try {
            const elus = await API.getElusCommune(state.commune);
            if (!elus || elus.length === 0) {
                listWrap.classList.add('hidden');
            } else {
                listEl.innerHTML = elus.map(e => `
                    <button type="button" data-elu-id="${escapeHtml(e.id)}" data-elu-prenom="${escapeHtml(e.prenom)}" data-elu-nom="${escapeHtml(e.nom)}"
                        class="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white hover:border-indigo-700 hover:bg-indigo-50/50 transition-all text-left group">
                        <div class="flex items-center gap-3 min-w-0">
                            <span class="w-9 h-9 rounded-full bg-indigo-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                ${escapeHtml((e.prenom[0] || '') + (e.nom[0] || '')).toUpperCase()}
                            </span>
                            <div class="truncate">
                                <div class="font-semibold text-slate-800 truncate">${escapeHtml(e.prenom)} ${escapeHtml(e.nom)}</div>
                                <div class="text-xs text-slate-600">Retrouver ma sauvegarde</div>
                            </div>
                        </div>
                        <span class="text-xs font-semibold text-indigo-800 opacity-70 group-hover:opacity-100">Reprendre →</span>
                    </button>
                `).join('');
                listEl.querySelectorAll('[data-elu-id]').forEach(btn => {
                    btn.addEventListener('click', () => enterAsElu({
                        id: btn.getAttribute('data-elu-id'),
                        commune: state.commune,
                        prenom: btn.getAttribute('data-elu-prenom'),
                        nom: btn.getAttribute('data-elu-nom')
                    }));
                });
            }
        } catch (err) {
            listWrap.classList.add('hidden');
            showToast(err.message, 'error');
        }
    }

    async function submitEluForm(e) {
        e.preventDefault();
        const prenom = document.getElementById('elu-prenom').value.trim();
        const nom = document.getElementById('elu-nom').value.trim();
        if (!prenom || !nom) {
            showToast('Veuillez renseigner votre prénom et votre nom.', 'warning');
            return;
        }
        const btn = e.target.querySelector('button[type="submit"]');
        const prev = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = 'Connexion...';
        try {
            const elu = await API.upsertElu(state.commune, prenom, nom);
            await enterAsElu(elu);
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = prev;
        }
    }

    async function enterAsElu(elu) {
        state.elu = elu;
        state.commune = elu.commune || state.commune;
        saveSessionLocal();
        await refreshUserOverview();

        if (state.deepLinkCommissionTheme) {
            const target = state.deepLinkCommissionTheme;
            state.deepLinkCommissionTheme = null;
            await openThemeHub(target);
            return;
        }

        goToStep('step-themes');
        renderConstellation();
    }

    async function refreshUserOverview() {
        if (!state.commune || !state.elu) return;
        try {
            const data = await API.getUserOverview(state.commune, state.elu.id);
            state.phasesState = data.phases || state.phasesState;
            const map = {};
            (data.overview || []).forEach(r => {
                map[r.thematique] = {
                    phase: Number(r.phase || 1),
                    my_propositions_count: Number(r.my_propositions_count || 0),
                    territory_propositions_count: Number(r.territory_propositions_count || 0),
                    commune_basket_count: Number(r.commune_basket_count || 0),
                    commission_top3_count: Number(r.commission_top3_count || 0)
                };
            });
            state.overviewByTheme = map;
            updateHeader();
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    // --- Étape 3 : Constellation des 12 thématiques ---
    function renderConstellation() {
        document.getElementById('themes-commune-badge').textContent = state.commune;
        document.getElementById('themes-elu-badge').textContent = `${state.elu.prenom} ${state.elu.nom}`;

        const stage = document.getElementById('constellation-stage');
        const themes = CFG.THEMATIQUES;
        const total = themes.length;
        const cx = 340, cy = 340, radius = 248;

        const liveTheme = state.phasesState && state.phasesState.commission_live_open
            ? state.phasesState.commission_live_theme
            : null;

        let spokesHtml = `<circle class="constellation-orbit" cx="${cx}" cy="${cy}" r="${radius}" />`;
        let activeCount = 0;
        let totalMyProps = 0;
        let totalBasket = 0;

        themes.forEach((t, i) => {
            const st = state.overviewByTheme[t.id] || { phase: getPhaseForTheme(t.id), my_propositions_count: 0, commune_basket_count: 0, commission_top3_count: 0 };
            totalMyProps += st.my_propositions_count;
            totalBasket += st.commune_basket_count;
            const contributed = (st.phase === 1 && st.my_propositions_count > 0)
                || (st.phase === 2 && st.commune_basket_count > 0)
                || (st.phase === 3 && st.commission_top3_count > 0);
            if (contributed) activeCount++;

            const angle = (-90 + i * (360 / total)) * (Math.PI / 180);
            const x = cx + radius * Math.cos(angle);
            const y = cy + radius * Math.sin(angle);
            spokesHtml += `<line class="constellation-spoke ${contributed ? 'active-theme' : ''}" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" />`;
        });

        const nodesHtml = themes.map((t, i) => {
            const angle = (-90 + i * (360 / total)) * (Math.PI / 180);
            const leftPct = 50 + (radius / 680) * 100 * Math.cos(angle);
            const topPct = 50 + (radius / 680) * 100 * Math.sin(angle);
            const st = state.overviewByTheme[t.id] || {
                phase: getPhaseForTheme(t.id),
                my_propositions_count: 0,
                territory_propositions_count: 0,
                commune_basket_count: 0,
                commission_top3_count: 0
            };
            const isLive = liveTheme === t.id && st.phase === 3;
            const contributed = (st.phase === 1 && st.my_propositions_count > 0)
                || (st.phase === 2 && st.commune_basket_count > 0)
                || (st.phase === 3 && st.commission_top3_count > 0);

            let subStatus = '';
            let phaseTag = '';
            if (st.phase === 1) {
                phaseTag = '<span class="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 text-xs font-extrabold">Ét. 1</span>';
                subStatus = `Mes idées : ${st.my_propositions_count}/3`;
            } else if (st.phase === 2) {
                phaseTag = '<span class="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">Ét. 2</span>';
                subStatus = `Panier : ${st.commune_basket_count}/3 · ${st.territory_propositions_count} idées`;
            } else {
                phaseTag = isLive
                    ? '<span class="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-xs font-extrabold animate-pulse">🔴 DIRECT</span>'
                    : '<span class="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-extrabold">Ét. 3</span>';
                subStatus = st.commission_top3_count > 0 ? `Top 3 validé` : `Commission (${st.territory_propositions_count})`;
            }

            return `
                <button type="button" data-open-theme="${escapeHtml(t.id)}"
                    style="left:${leftPct.toFixed(2)}%; top:${topPct.toFixed(2)}%; --node-color:${t.color};"
                    class="constellation-node ${contributed ? 'contributed' : ''}">
                    <div class="absolute -top-2 -right-2 shadow-sm">${phaseTag}</div>
                    <div class="text-2xl leading-none mb-1">${t.icon}</div>
                    <div class="text-xs font-bold text-slate-800 leading-tight line-clamp-2">${escapeHtml(t.shortLabel)}</div>
                    <div class="mt-1 text-xs font-semibold ${contributed ? 'text-amber-700' : 'text-slate-600'}">${escapeHtml(subStatus)}</div>
                </button>
            `;
        }).join('');

        stage.innerHTML = `
            <svg class="constellation-lines" viewBox="0 0 680 680">${spokesHtml}</svg>
            <button type="button" id="constellation-center-btn" class="constellation-center">
                <div class="text-xs uppercase tracking-widest text-amber-300 font-bold">Plan-guide</div>
                <div class="text-lg font-extrabold leading-tight my-0.5">2026–2032</div>
                <div class="text-xs text-indigo-100">${activeCount}/12 thèmes actifs</div>
                <div class="mt-1.5 text-xs px-2.5 py-0.5 rounded-full bg-white/15 font-semibold">
                    ${totalMyProps} idées · ${totalBasket} panier
                </div>
            </button>
            ${nodesHtml}
        `;

        document.getElementById('constellation-center-btn').addEventListener('click', openMySummaryModal);
        stage.querySelectorAll('[data-open-theme]').forEach(btn => {
            btn.addEventListener('click', () => openThemeHub(btn.getAttribute('data-open-theme')));
        });

        renderThemesList();
        applyThemesViewMode();
    }

    function renderThemesList() {
        const listStage = document.getElementById('themes-list-stage');
        if (!listStage) return;
        const liveTheme = state.phasesState && state.phasesState.commission_live_open
            ? state.phasesState.commission_live_theme
            : null;

        listStage.innerHTML = CFG.THEMATIQUES.map(t => {
            const st = state.overviewByTheme[t.id] || {
                phase: getPhaseForTheme(t.id),
                my_propositions_count: 0,
                territory_propositions_count: 0,
                commune_basket_count: 0,
                commission_top3_count: 0
            };
            const isLive = liveTheme === t.id && st.phase === 3;
            const contributed = (st.phase === 1 && st.my_propositions_count > 0)
                || (st.phase === 2 && st.commune_basket_count > 0)
                || (st.phase === 3 && st.commission_top3_count > 0);
            const pMeta = CFG.PHASES_META[st.phase] || CFG.PHASES_META[1];
            const infoText = st.phase === 1
                ? `Mes idées : ${st.my_propositions_count}/3`
                : st.phase === 2
                    ? `Panier commune : ${st.commune_basket_count}/3 · ${st.territory_propositions_count} idées`
                    : (st.commission_top3_count > 0 ? 'Top 3 Commission validé' : `Séance Commission (${st.territory_propositions_count} idées)`);

            return `
                <button type="button" data-list-open-theme="${escapeHtml(t.id)}"
                    class="p-4 rounded-2xl bg-white border-2 ${contributed ? 'border-ccmvr_anis' : 'border-slate-200'} hover:border-ccmvr_indigo shadow-sm hover:shadow-md transition-all text-left flex items-center gap-3.5">
                    <div class="w-11 h-11 rounded-xl bg-indigo-50 flex items-center justify-center text-2xl shrink-0">${t.icon}</div>
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center justify-between gap-2 mb-0.5">
                            <span class="text-xs px-2 py-0.5 rounded-full font-extrabold border ${isLive ? 'bg-rose-600 text-white border-rose-600 animate-pulse' : pMeta.badgeClass}">
                                ${isLive ? '🔴 DIRECT' : pMeta.short}
                            </span>
                            ${contributed ? '<span class="text-xs font-extrabold text-emerald-600">✓</span>' : ''}
                        </div>
                        <div class="font-extrabold text-sm text-slate-900 truncate">${escapeHtml(t.label)}</div>
                        <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(infoText)}</div>
                    </div>
                </button>
            `;
        }).join('');

        listStage.querySelectorAll('[data-list-open-theme]').forEach(btn => {
            btn.addEventListener('click', () => openThemeHub(btn.getAttribute('data-list-open-theme')));
        });
    }

    function applyThemesViewMode() {
        const isList = state.themesViewMode === 'list';
        document.getElementById('constellation-stage').classList.toggle('hidden', isList);
        document.getElementById('themes-list-stage').classList.toggle('hidden', !isList);

        const btnConst = document.getElementById('btn-view-constellation');
        const btnList = document.getElementById('btn-view-list');
        if (btnConst && btnList) {
            btnConst.className = !isList
                ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-ccmvr_indigo shadow-sm'
                : 'px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-800';
            btnList.className = isList
                ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-ccmvr_indigo shadow-sm'
                : 'px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-800';
        }
    }

    function setThemesViewMode(mode) {
        state.themesViewMode = mode;
        localStorage.setItem(VIEW_MODE_KEY, mode);
        applyThemesViewMode();
    }

    // --- Synthèse personnelle ---
    async function openMySummaryModal() {
        const modal = document.getElementById('summary-modal');
        const body = document.getElementById('summary-modal-content');
        body.innerHTML = '<div class="py-10 text-center text-slate-600">Chargement de votre synthèse...</div>';
        modal.classList.add('active');

        try {
            const data = await API.getMySummary(state.commune, state.elu.id);
            const props = data.propositions || [];
            const basket = data.basket || [];

            body.innerHTML = `
                <div class="grid grid-cols-3 gap-3 mb-6">
                    <div class="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-100">
                        <div class="text-xs text-indigo-700 font-semibold">Mes idées déposées</div>
                        <div class="text-2xl font-extrabold text-indigo-950">${props.length}</div>
                    </div>
                    <div class="p-3.5 rounded-2xl bg-amber-50 border border-amber-100">
                        <div class="text-xs text-amber-700 font-semibold">Choix panier commune</div>
                        <div class="text-2xl font-extrabold text-amber-900">${basket.length}</div>
                    </div>
                    <div class="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-100">
                        <div class="text-xs text-emerald-700 font-semibold">Commune</div>
                        <div class="text-sm font-bold text-emerald-950 truncate mt-1">${escapeHtml(state.commune)}</div>
                    </div>
                </div>

                <h4 class="font-bold text-slate-800 mb-2">Mes propositions individuelles (Étape 1)</h4>
                ${props.length === 0
                    ? '<p class="text-sm text-slate-500 italic mb-6">Aucune proposition déposée pour le moment.</p>'
                    : `<div class="space-y-2 mb-6">${props.map(p => {
                        const th = CFG.getThemeById(p.thematique);
                        return `<div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                            <div class="min-w-0">
                                <div class="text-xs font-bold text-indigo-800">${th.icon} ${escapeHtml(th.label)}</div>
                                <div class="font-semibold text-slate-800 truncate">${escapeHtml(p.intitule)}</div>
                            </div>
                            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-900 text-white shrink-0">${p.communes_count} commune(s) · ${p.soutiens_count} 👍</span>
                        </div>`;
                    }).join('')}</div>`
                }

                <h4 class="font-bold text-slate-800 mb-2">Panier consolidé de ${escapeHtml(state.commune)} (Étape 2)</h4>
                ${basket.length === 0
                    ? '<p class="text-sm text-slate-500 italic">Aucun panier enregistré pour cette commune pour le moment.</p>'
                    : `<div class="space-y-2">${basket.map(b => {
                        const th = CFG.getThemeById(b.thematique);
                        return `<div class="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white border border-slate-200">
                            <div class="min-w-0">
                                <span class="text-xs font-semibold text-slate-500">${th.icon} ${escapeHtml(th.shortLabel)} · </span>
                                <span class="font-medium text-slate-800">${escapeHtml(b.intitule)}</span>
                            </div>
                            <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 shrink-0">Priorité #${b.rang}</span>
                        </div>`;
                    }).join('')}</div>`
                }
            `;
        } catch (err) {
            body.innerHTML = `<div class="text-rose-600 text-sm py-4">${escapeHtml(err.message)}</div>`;
        }
    }

    // --- Étape 4 : Hub Thématique adaptatif (Étape 1 / Étape 2 / Étape 3) ---
    async function openThemeHub(themeId) {
        state.currentTheme = themeId;
        state.p1CuriousOpen = false;
        const theme = CFG.getThemeById(themeId);
        document.getElementById('hub-theme-icon').textContent = theme.icon;
        document.getElementById('hub-theme-title').textContent = theme.label;
        document.getElementById('hub-commune-label').textContent = state.commune;

        await refreshUserOverview();
        const phase = getPhaseForTheme(themeId);
        const pMeta = CFG.PHASES_META[phase] || CFG.PHASES_META[1];
        const pBadge = document.getElementById('hub-phase-badge');
        pBadge.textContent = `${pMeta.short} · ${pMeta.title}`;
        pBadge.className = `inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold border ${pMeta.badgeClass}`;

        document.getElementById('hub-phase-1').classList.toggle('hidden', phase !== 1);
        document.getElementById('hub-phase-2').classList.toggle('hidden', phase !== 2);
        document.getElementById('hub-phase-3').classList.toggle('hidden', phase !== 3);

        goToStep('step-theme-hub');

        if (phase === 1) await loadPhase1View();
        else if (phase === 2) await loadPhase2View();
        else await loadPhase3View();
    }

    // --- HUB PHASE 1 : Boîte à idées individuelle (aveugle + bouton discret anti-doublon) ---
    async function loadPhase1View() {
        document.getElementById('p1-curious-panel').classList.add('hidden');
        document.getElementById('btn-toggle-p1-curious').textContent = '👀 Voir les propositions des autres élus en temps réel (pour éviter les doublons)';
        try {
            state.p1Mine = await API.getPhase1Mine(state.commune, state.currentTheme, state.elu.id) || [];
            renderPhase1Mine();
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    function renderPhase1Mine() {
        const count = state.p1Mine.length;
        document.getElementById('p1-prop-count').textContent = `${count} / 3`;
        const addBtn = document.getElementById('btn-open-add-prop');
        const maxReached = count >= CFG.MAX_PROPOSITIONS_PAR_ELU;
        addBtn.disabled = maxReached;
        addBtn.classList.toggle('opacity-50', maxReached);
        addBtn.classList.toggle('cursor-not-allowed', maxReached);

        const listEl = document.getElementById('p1-my-list');
        if (count === 0) {
            listEl.innerHTML = `
                <div class="p-6 rounded-2xl bg-white/80 border border-dashed border-slate-300 text-center">
                    <div class="text-3xl mb-1">💡</div>
                    <p class="font-bold text-slate-700">Vous n’avez pas encore déposé d’idée sur cette thématique.</p>
                    <p class="text-xs text-slate-500 mt-1">Vous pouvez proposer jusqu’à 3 actions concrètes (ou passer directement aux autres thématiques).</p>
                </div>
            `;
        } else {
            listEl.innerHTML = state.p1Mine.map((p, idx) => `
                <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-2 mb-1">
                            <span class="text-xs font-extrabold px-2 py-0.5 rounded-full bg-indigo-900 text-white">Ma proposition #${idx + 1}</span>
                            <span class="text-xs text-slate-600">${escapeHtml(p.cout_investissement)} · ${escapeHtml(p.echeance)}</span>
                        </div>
                        <div class="font-bold text-slate-900">${escapeHtml(p.intitule)}</div>
                        <div class="text-xs text-slate-500 line-clamp-2 mt-0.5">${escapeHtml(p.description)}</div>
                    </div>
                    <button type="button" data-p1-detail="${escapeHtml(p.id)}" class="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 shrink-0">
                        Relire la fiche
                    </button>
                </div>
            `).join('');

            listEl.querySelectorAll('[data-p1-detail]').forEach(b => {
                b.addEventListener('click', () => {
                    const prop = state.p1Mine.find(x => x.id === b.getAttribute('data-p1-detail'));
                    if (prop) openPropDetailModal(prop, 'p1_mine');
                });
            });
        }
    }

    async function togglePhase1Curious() {
        state.p1CuriousOpen = !state.p1CuriousOpen;
        const panel = document.getElementById('p1-curious-panel');
        const btn = document.getElementById('btn-toggle-p1-curious');
        panel.classList.toggle('hidden', !state.p1CuriousOpen);
        btn.textContent = state.p1CuriousOpen
            ? '🙈 Masquer les propositions des autres élus'
            : '👀 Voir les propositions des autres élus en temps réel (pour éviter les doublons)';

        if (state.p1CuriousOpen) {
            await loadPhase1Catalog();
        }
    }

    async function loadPhase1Catalog() {
        const cloudEl = document.getElementById('p1-cloud-stage');
        cloudEl.innerHTML = '<div class="text-sm text-slate-600 py-6">Chargement du catalogue territorial neutre...</div>';
        try {
            state.catalogItems = await API.getTerritoryCatalog(state.currentTheme, state.elu.id, state.commune) || [];
            renderPhase1CuriousCloud();
        } catch (err) {
            cloudEl.innerHTML = `<div class="text-sm text-rose-600 py-4">${escapeHtml(err.message)}</div>`;
        }
    }

    function renderPhase1CuriousCloud() {
        const q = (document.getElementById('p1-search-input').value || '').trim().toLowerCase();
        const items = state.catalogItems.filter(p => !q || `${p.intitule} ${p.description} ${p.besoin_publics}`.toLowerCase().includes(q));
        const cloudEl = document.getElementById('p1-cloud-stage');

        if (items.length === 0) {
            cloudEl.innerHTML = '<div class="text-sm text-slate-600 italic py-6">Aucune proposition déposée sur le territoire pour le moment.</div>';
            return;
        }
        const maxS = Math.max(1, ...items.map(i => Number(i.soutiens_count || 0)));
        cloudEl.innerHTML = items.map((p, idx) => {
            const sc = Number(p.soutiens_count || 0);
            const size = (0.86 + (sc / maxS) * 0.35).toFixed(2);
            return `
                <div class="cloud-bubble ${p.i_supported ? 'has-my-votes' : ''}" style="--bubble-idx:${idx}; font-size:${size}rem;">
                    <span class="font-bold px-1" data-cat-detail="${escapeHtml(p.id)}">
                        ${escapeHtml(p.intitule)}
                        ${p.is_mine ? '<span class="ml-1 text-xs px-1.5 py-0.5 rounded-full bg-amber-300 text-slate-900">Moi</span>' : ''}
                    </span>
                    <button type="button" data-p1-support="${escapeHtml(p.id)}"
                        class="px-2.5 py-1 rounded-full text-xs font-extrabold transition-all ${p.i_supported ? 'bg-amber-400 text-slate-900' : 'bg-indigo-50 text-indigo-900 hover:bg-indigo-100'}"
                        title="Soutenir cette idée (évite un doublon)">
                        👍 ${sc}
                    </button>
                </div>
            `;
        }).join('');

        cloudEl.querySelectorAll('[data-cat-detail]').forEach(el => {
            el.addEventListener('click', () => {
                const prop = state.catalogItems.find(x => x.id === el.getAttribute('data-cat-detail'));
                if (prop) openPropDetailModal(prop, 'p1_curious');
            });
        });
        cloudEl.querySelectorAll('[data-p1-support]').forEach(btn => {
            btn.addEventListener('click', async e => {
                e.stopPropagation();
                const pid = btn.getAttribute('data-p1-support');
                try {
                    const res = await API.toggleSoutienP1(state.elu.id, pid);
                    const item = state.catalogItems.find(x => x.id === pid);
                    if (item) {
                        item.i_supported = res.i_supported;
                        item.soutiens_count = res.soutiens_count;
                    }
                    renderPhase1CuriousCloud();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    }

    // --- HUB PHASE 2 : Consolidation en assemblée communale (Panier 3 idées + Code communal) ---
    async function loadPhase2View() {
        const cloudEl = document.getElementById('p2-catalog-cloud');
        cloudEl.innerHTML = '<div class="text-sm text-slate-600 py-8">Chargement du catalogue unique du territoire...</div>';
        try {
            const items = await API.getTerritoryCatalog(state.currentTheme, state.elu.id, state.commune) || [];
            state.catalogItems = items;
            // Initialiser le panier brouillon depuis ce qui est déjà enregistré pour la commune
            state.basketDraftIds = items
                .filter(i => i.in_my_commune_basket)
                .sort((a, b) => (a.my_commune_rang || 99) - (b.my_commune_rang || 99))
                .map(i => i.id);
            renderPhase2View();
        } catch (err) {
            cloudEl.innerHTML = `<div class="text-sm text-rose-600 py-6">${escapeHtml(err.message)}</div>`;
        }
    }

    function renderPhase2View() {
        const valInput = document.getElementById('p2-valide-par');
        if (valInput && !valInput.value && state.elu) {
            valInput.value = `${state.elu.prenom} ${state.elu.nom}`;
        }

        // Panier (3 emplacements)
        document.getElementById('p2-basket-count').textContent = `${state.basketDraftIds.length} / 3`;
        const basketEl = document.getElementById('p2-basket-list');
        if (state.basketDraftIds.length === 0) {
            basketEl.innerHTML = '<div class="text-xs text-slate-600 italic py-3">Aucune proposition sélectionnée dans le panier de la commune.</div>';
        } else {
            basketEl.innerHTML = state.basketDraftIds.map((id, idx) => {
                const p = state.catalogItems.find(x => x.id === id);
                if (!p) return '';
                return `
                    <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-white border border-amber-200 shadow-sm">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="w-7 h-7 rounded-full bg-ccmvr_orange text-white text-xs font-extrabold flex items-center justify-center shrink-0">#${idx + 1}</span>
                            <div class="min-w-0">
                                <div class="font-bold text-sm text-slate-900 truncate">${escapeHtml(p.intitule)}</div>
                                <div class="text-xs text-slate-500">${escapeHtml(p.cout_investissement)} · ${escapeHtml(p.echeance)}</div>
                            </div>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            ${idx > 0 ? `<button type="button" data-basket-up="${idx}" class="px-2 py-1 rounded bg-slate-50 border border-slate-200 text-xs font-bold">↑</button>` : ''}
                            ${idx < state.basketDraftIds.length - 1 ? `<button type="button" data-basket-down="${idx}" class="px-2 py-1 rounded bg-slate-50 border border-slate-200 text-xs font-bold">↓</button>` : ''}
                            <button type="button" data-basket-remove="${escapeHtml(id)}" class="px-2 py-1 rounded bg-rose-100 text-rose-700 text-xs font-bold">✕</button>
                        </div>
                    </div>
                `;
            }).join('');

            basketEl.querySelectorAll('[data-basket-up]').forEach(b => b.addEventListener('click', () => {
                const i = Number(b.getAttribute('data-basket-up'));
                [state.basketDraftIds[i - 1], state.basketDraftIds[i]] = [state.basketDraftIds[i], state.basketDraftIds[i - 1]];
                renderPhase2View();
            }));
            basketEl.querySelectorAll('[data-basket-down]').forEach(b => b.addEventListener('click', () => {
                const i = Number(b.getAttribute('data-basket-down'));
                [state.basketDraftIds[i + 1], state.basketDraftIds[i]] = [state.basketDraftIds[i], state.basketDraftIds[i + 1]];
                renderPhase2View();
            }));
            basketEl.querySelectorAll('[data-basket-remove]').forEach(b => b.addEventListener('click', () => {
                const pid = b.getAttribute('data-basket-remove');
                state.basketDraftIds = state.basketDraftIds.filter(x => x !== pid);
                renderPhase2View();
            }));
        }

        // Catalogue filtré (100 % neutre & anonyme)
        const q = (document.getElementById('p2-search-input').value || '').trim().toLowerCase();
        const inv = document.getElementById('p2-filter-invest').value;
        const filtered = state.catalogItems.filter(p => {
            if (inv && p.cout_investissement !== inv) return false;
            if (q && !`${p.intitule} ${p.description} ${p.besoin_publics}`.toLowerCase().includes(q)) return false;
            return true;
        });

        const cloudEl = document.getElementById('p2-catalog-cloud');
        const listEl = document.getElementById('p2-catalog-list');
        if (filtered.length === 0) {
            cloudEl.innerHTML = '<div class="text-sm text-slate-600 italic py-6">Aucune idée trouvée dans le catalogue territorial.</div>';
            listEl.innerHTML = '';
            return;
        }

        cloudEl.innerHTML = filtered.map((p, idx) => {
            const inBasket = state.basketDraftIds.includes(p.id);
            const rang = inBasket ? state.basketDraftIds.indexOf(p.id) + 1 : null;
            return `
                <div class="cloud-bubble ${inBasket ? 'in-basket' : ''}" style="--bubble-idx:${idx};">
                    <span class="font-bold px-1" data-p2-detail="${escapeHtml(p.id)}">
                        ${rang ? `<span class="mr-1 px-1.5 py-0.5 rounded-full bg-white text-amber-800 text-xs font-extrabold">#${rang}</span>` : ''}
                        ${escapeHtml(p.intitule)}
                    </span>
                    <button type="button" data-p2-toggle="${escapeHtml(p.id)}"
                        class="px-2.5 py-1 rounded-full text-xs font-extrabold ${inBasket ? 'bg-white text-amber-800' : 'bg-indigo-900 text-white hover:bg-indigo-800'}">
                        ${inBasket ? '✓ Retirer' : '+ Panier'}
                    </button>
                </div>
            `;
        }).join('');

        listEl.innerHTML = filtered.map(p => {
            const inBasket = state.basketDraftIds.includes(p.id);
            const rang = inBasket ? state.basketDraftIds.indexOf(p.id) + 1 : null;
            return `
                <div class="p-4 rounded-2xl bg-white border ${inBasket ? 'border-amber-400 ring-2 ring-amber-200/60' : 'border-slate-200'} shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="min-w-0 flex-1 cursor-pointer" data-p2-detail="${escapeHtml(p.id)}">
                        <div class="flex flex-wrap items-center gap-2 mb-1">
                            ${rang ? `<span class="text-xs font-extrabold px-2 py-0.5 rounded-full bg-ccmvr_orange text-white">Panier #${rang}</span>` : ''}
                            <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${escapeHtml(p.cout_investissement)}</span>
                            <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${escapeHtml(p.echeance)}</span>
                            ${p.soutiens_count > 0 ? `<span class="text-xs font-bold text-indigo-800">👍 ${p.soutiens_count}</span>` : ''}
                        </div>
                        <div class="font-bold text-slate-900">${escapeHtml(p.intitule)}</div>
                        <div class="text-xs text-slate-500 line-clamp-2 mt-0.5">${escapeHtml(p.description)}</div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button type="button" data-p2-detail="${escapeHtml(p.id)}" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">Lire</button>
                        <button type="button" data-p2-toggle="${escapeHtml(p.id)}"
                            class="px-3.5 py-1.5 rounded-xl text-xs font-bold ${inBasket ? 'bg-amber-100 text-amber-900' : 'bg-indigo-900 text-white hover:bg-indigo-800'}">
                            ${inBasket ? 'Retirer du panier' : '+ Sélectionner'}
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        document.querySelectorAll('#hub-phase-2 [data-p2-detail]').forEach(el => {
            el.addEventListener('click', () => {
                const prop = state.catalogItems.find(x => x.id === el.getAttribute('data-p2-detail'));
                if (prop) openPropDetailModal(prop, 'p2_catalog');
            });
        });

        document.querySelectorAll('#hub-phase-2 [data-p2-toggle]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                toggleBasketProp(btn.getAttribute('data-p2-toggle'));
            });
        });
    }

    function toggleBasketProp(propId) {
        if (state.basketDraftIds.includes(propId)) {
            state.basketDraftIds = state.basketDraftIds.filter(id => id !== propId);
        } else {
            if (state.basketDraftIds.length >= CFG.MAX_PANIER_COMMUNE) {
                showToast('Votre panier communal est limité à 3 propositions par thématique.', 'warning');
                return;
            }
            state.basketDraftIds = [...state.basketDraftIds, propId];
        }
        renderPhase2View();
    }

    async function saveCommuneBasket() {
        const confirmCb = document.getElementById('p2-confirm-assemblee');
        if (confirmCb && !confirmCb.checked) {
            showToast('Cochez la confirmation au nom de l’assemblée communale avant d’enregistrer.', 'warning');
            return;
        }
        const validePar = (document.getElementById('p2-valide-par').value || '').trim() || `${state.elu.prenom} ${state.elu.nom}`;
        const btn = document.getElementById('p2-save-basket-btn');
        const prev = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = 'Enregistrement...';
        try {
            await API.saveCommuneBasket(
                state.commune,
                state.currentTheme,
                '',
                state.basketDraftIds,
                validePar
            );
            if (typeof window.confetti === 'function') {
                window.confetti({ particleCount: 65, spread: 60, origin: { y: 0.7 } });
            }
            showToast(`Panier officiel de ${state.commune} enregistré (${state.basketDraftIds.length}/3) !`, 'success');
            await Promise.all([loadPhase2View(), refreshUserOverview()]);
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = prev;
        }
    }

    // --- HUB PHASE 3 : Séance Commission EPCI (Vote smartphone en direct) ---
    async function loadPhase3View(silent = false) {
        const listEl = document.getElementById('p3-items-list');
        if (!silent) listEl.innerHTML = '<div class="text-sm text-slate-600 py-8 text-center">Chargement de la séance de commission...</div>';
        try {
            state.commissionData = await API.getCommissionSession(state.currentTheme, state.elu.id);
            renderPhase3View();
            stopCommissionPolling();
            if (state.commissionData.live_open) {
                state.commissionPollTimer = setInterval(() => loadPhase3View(true), 5000);
            }
        } catch (err) {
            listEl.innerHTML = `<div class="text-sm text-rose-600 py-6 text-center">${escapeHtml(err.message)}</div>`;
        }
    }

    function renderPhase3View() {
        const live = Boolean(state.commissionData.live_open);
        const banner = document.getElementById('p3-live-banner');
        banner.className = live
            ? 'p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5'
            : 'p-4 rounded-2xl bg-slate-100 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5';
        banner.innerHTML = live
            ? `<div><div class="text-xs font-extrabold text-rose-600 uppercase tracking-wider">🔴 Séance Commission en direct</div><div class="text-sm font-bold text-slate-800">Votez idée par idée depuis votre smartphone (Pour / Contre / Abstention).</div></div>`
            : `<div><div class="text-xs font-extrabold text-slate-500 uppercase tracking-wider">Synthèse Commission EPCI</div><div class="text-sm text-slate-700">Le vote en direct n’est pas ouvert actuellement. Vous consultez le classement issu des paniers communaux.</div></div>`;

        const items = state.commissionData.items || [];
        const listEl = document.getElementById('p3-items-list');
        if (items.length === 0) {
            listEl.innerHTML = '<div class="text-sm text-slate-600 italic text-center py-8">Aucune proposition sur cette thématique.</div>';
            return;
        }

        listEl.innerHTML = items.map((p, idx) => {
            const pour = p.voix_pour_manuel !== null && p.voix_pour_manuel !== undefined ? p.voix_pour_manuel : p.smart_pour;
            const contre = p.voix_contre_manuel !== null && p.voix_contre_manuel !== undefined ? p.voix_contre_manuel : p.smart_contre;
            const abst = p.voix_abstention_manuel !== null && p.voix_abstention_manuel !== undefined ? p.voix_abstention_manuel : p.smart_abstention;

            return `
                <div class="p-4 sm:p-5 rounded-2xl bg-white border-2 ${p.retenue_top3 ? 'border-amber-400 shadow-md' : 'border-slate-200'}">
                    <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-indigo-900 text-white">#${idx + 1} · ${p.communes_count} commune(s)/14</span>
                            ${p.retenue_top3 ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-slate-900">⭐ Retenue Top 3 Commission</span>' : ''}
                            ${p.decision ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">${escapeHtml(p.decision)}</span>` : ''}
                        </div>
                        <button type="button" data-p3-detail="${escapeHtml(p.id)}" class="text-xs font-bold text-indigo-800 hover:underline">Voir fiche complète</button>
                    </div>
                    <h4 class="font-extrabold text-base text-slate-900 mb-1">${escapeHtml(p.intitule)}</h4>
                    <p class="text-xs text-slate-600 line-clamp-2 mb-2">${escapeHtml(p.description)}</p>
                    ${(p.communes_list && p.communes_list.length) ? `
                        <div class="flex flex-wrap gap-1 mb-3">
                            ${p.communes_list.map(c => `<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-900">${escapeHtml(c)}</span>`).join('')}
                        </div>
                    ` : '<div class="text-xs text-slate-600 italic mb-3">Non retenue dans un panier communal (issue du catalogue)</div>'}

                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                        <div class="flex items-center gap-3 text-xs font-bold">
                            <span class="text-emerald-700">👍 Pour : ${pour}</span>
                            <span class="text-rose-600">👎 Contre : ${contre}</span>
                            <span class="text-slate-500">⚪ Abst. : ${abst}</span>
                        </div>
                        ${live ? `
                        <div class="flex items-center gap-2">
                            <button type="button" data-cast-vote="pour" data-prop-id="${escapeHtml(p.id)}"
                                class="px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 transition-all ${p.my_vote === 'pour' ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50'}">
                                👍 Pour
                            </button>
                            <button type="button" data-cast-vote="contre" data-prop-id="${escapeHtml(p.id)}"
                                class="px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 transition-all ${p.my_vote === 'contre' ? 'bg-rose-600 border-rose-600 text-white' : 'bg-white border-rose-200 text-rose-700 hover:bg-rose-50'}">
                                👎 Contre
                            </button>
                            <button type="button" data-cast-vote="abstention" data-prop-id="${escapeHtml(p.id)}"
                                class="px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 transition-all ${p.my_vote === 'abstention' ? 'bg-slate-700 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">
                                ⚪ Abstention
                            </button>
                        </div>` : ''}
                    </div>
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('[data-p3-detail]').forEach(btn => {
            btn.addEventListener('click', () => {
                const prop = items.find(x => x.id === btn.getAttribute('data-p3-detail'));
                if (prop) openPropDetailModal(prop, 'p3_commission');
            });
        });

        listEl.querySelectorAll('[data-cast-vote]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const pid = btn.getAttribute('data-prop-id');
                const vote = btn.getAttribute('data-cast-vote');
                try {
                    const res = await API.castCommissionVote(state.elu.id, pid, vote);
                    const item = items.find(x => x.id === pid);
                    if (item) {
                        item.my_vote = res.my_vote;
                        item.smart_pour = res.smart_pour;
                        item.smart_contre = res.smart_contre;
                        item.smart_abstention = res.smart_abstention;
                    }
                    renderPhase3View();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    }

    // --- Modal Détail Proposition (neutre en P1/P2, communes visibles en P3) ---
    function openPropDetailModal(p, context) {
        state.detailProp = { prop: p, context };
        document.getElementById('detail-intitule').textContent = p.intitule;
        document.getElementById('detail-badges').innerHTML = `
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900">${escapeHtml(p.echeance)}</span>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900">Invest. : ${escapeHtml(p.cout_investissement)}</span>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">Fonct. : ${escapeHtml(p.cout_fonctionnement)}</span>
            ${p.is_mine ? '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Ma proposition</span>' : '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-500">Proposition anonyme du territoire</span>'}
        `;
        document.getElementById('detail-description').textContent = p.description;
        document.getElementById('detail-besoin').textContent = p.besoin_publics;
        document.getElementById('detail-portee').textContent = CFG.formatPortee(p.portee_communes, p.communes_concernees);
        document.getElementById('detail-financements').textContent = p.financements || 'Non précisé';
        const acteurs = (p.acteurs_associer && p.acteurs_associer.length)
            ? p.acteurs_associer.join(', ') + (p.acteurs_autres ? ` (${p.acteurs_autres})` : '')
            : 'Non précisé';
        document.getElementById('detail-acteurs').textContent = acteurs;
        document.getElementById('detail-indicateurs').textContent = p.indicateurs || 'Non précisé';

        const bar = document.getElementById('detail-action-bar');
        if (context === 'p1_curious') {
            bar.classList.remove('hidden');
            bar.innerHTML = `
                <div class="text-sm font-bold">Soutiens (anti-doublon) : <span class="text-amber-300">${p.soutiens_count || 0}</span></div>
                <button type="button" id="btn-detail-p1-support" class="px-5 py-2.5 rounded-xl font-bold text-xs ${p.i_supported ? 'bg-amber-400 text-slate-900' : 'bg-white/20 text-white hover:bg-white/30'}">
                    ${p.i_supported ? '👍 Je soutiens déjà (retirer)' : '👍 Moi aussi, je soutiens'}
                </button>
            `;
            document.getElementById('btn-detail-p1-support').addEventListener('click', async () => {
                const res = await API.toggleSoutienP1(state.elu.id, p.id);
                p.i_supported = res.i_supported;
                p.soutiens_count = res.soutiens_count;
                openPropDetailModal(p, 'p1_curious');
                renderPhase1CuriousCloud();
            });
        } else if (context === 'p2_catalog') {
            const inBasket = state.basketDraftIds.includes(p.id);
            bar.classList.remove('hidden');
            bar.innerHTML = `
                <div class="text-sm font-bold">Panier de ${escapeHtml(state.commune)} (${state.basketDraftIds.length}/3)</div>
                <button type="button" id="btn-detail-p2-toggle" class="px-5 py-2.5 rounded-xl font-bold text-xs ${inBasket ? 'bg-rose-500 text-white' : 'bg-ccmvr_orange text-white'}">
                    ${inBasket ? 'Retirer du panier' : '+ Ajouter au panier communal'}
                </button>
            `;
            document.getElementById('btn-detail-p2-toggle').addEventListener('click', () => {
                toggleBasketProp(p.id);
                document.getElementById('prop-detail-modal').classList.remove('active');
            });
        } else {
            bar.classList.add('hidden');
            bar.innerHTML = '';
        }

        document.getElementById('prop-detail-modal').classList.add('active');
    }

    // --- Sauvegarde auto brouillon formulaire + suggestion discrète Q1 ---
    function getDraftStorageKey() {
        if (!state.elu || !state.currentTheme) return '';
        return `ccmvr_draft_${state.elu.id}_${state.currentTheme}`;
    }

    function saveFormDraftLocal() {
        const key = getDraftStorageKey();
        if (!key) return;
        const payload = {
            step: state.propStep,
            intitule: document.getElementById('prop-intitule').value,
            description: document.getElementById('prop-description').value,
            publicSel: document.getElementById('prop-public-select').value,
            publicAutre: document.getElementById('prop-public-autre').value,
            besoinSel: document.getElementById('prop-besoin-select').value,
            besoinAutre: document.getElementById('prop-besoin-autre').value,
            besoinPrecision: document.getElementById('prop-besoin-precision').value,
            portee_communes: state.propDraft.portee_communes,
            communes_concernees: state.propDraft.communes_concernees,
            cout_investissement: state.propDraft.cout_investissement,
            cout_fonctionnement: state.propDraft.cout_fonctionnement,
            financements: document.getElementById('prop-financements').value,
            acteurs_associer: state.propDraft.acteurs_associer,
            acteurs_autres: document.getElementById('prop-acteurs-autres').value,
            echeance: state.propDraft.echeance,
            indicateurs: document.getElementById('prop-indicateurs').value
        };
        const hasAny = payload.intitule || payload.description || payload.publicSel || payload.besoinSel
            || payload.cout_investissement || payload.echeance;
        if (hasAny) localStorage.setItem(key, JSON.stringify(payload));
    }

    function clearFormDraftLocal() {
        const key = getDraftStorageKey();
        if (key) localStorage.removeItem(key);
        const banner = document.getElementById('prop-draft-banner');
        if (banner) banner.classList.add('hidden');
    }

    function resetPropModalFields() {
        state.propDraft = resetDraftObject();
        state.propStep = 1;
        ['prop-intitule', 'prop-description', 'prop-public-autre', 'prop-besoin-autre', 'prop-besoin-precision', 'prop-financements', 'prop-acteurs-autres', 'prop-indicateurs']
            .forEach(id => { document.getElementById(id).value = ''; });
        document.getElementById('prop-public-select').value = '';
        document.getElementById('prop-besoin-select').value = '';
        document.getElementById('prop-public-autre').classList.add('hidden');
        document.getElementById('prop-besoin-autre').classList.add('hidden');
        document.getElementById('prop-intitule-count').textContent = '0/80';
        document.getElementById('prop-dup-hint').classList.add('hidden');
        document.getElementById('prop-dup-matches').classList.add('hidden');
    }

    function restoreFormDraftIfPresent() {
        const key = getDraftStorageKey();
        const banner = document.getElementById('prop-draft-banner');
        if (!key) { banner.classList.add('hidden'); return; }
        try {
            const raw = localStorage.getItem(key);
            if (!raw) { banner.classList.add('hidden'); return; }
            const d = JSON.parse(raw);
            document.getElementById('prop-intitule').value = d.intitule || '';
            document.getElementById('prop-intitule-count').textContent = `${(d.intitule || '').length}/80`;
            document.getElementById('prop-description').value = d.description || '';
            document.getElementById('prop-public-select').value = d.publicSel || '';
            document.getElementById('prop-public-autre').value = d.publicAutre || '';
            document.getElementById('prop-public-autre').classList.toggle('hidden', d.publicSel !== 'Autre (préciser)');
            document.getElementById('prop-besoin-select').value = d.besoinSel || '';
            document.getElementById('prop-besoin-autre').value = d.besoinAutre || '';
            document.getElementById('prop-besoin-autre').classList.toggle('hidden', d.besoinSel !== 'Autre (préciser)');
            document.getElementById('prop-besoin-precision').value = d.besoinPrecision || '';
            state.propDraft.portee_communes = d.portee_communes || 'notre_commune';
            state.propDraft.communes_concernees = d.communes_concernees || [];
            state.propDraft.cout_investissement = d.cout_investissement || '';
            state.propDraft.cout_fonctionnement = d.cout_fonctionnement || '';
            document.getElementById('prop-financements').value = d.financements || '';
            state.propDraft.acteurs_associer = d.acteurs_associer || [];
            document.getElementById('prop-acteurs-autres').value = d.acteurs_autres || '';
            state.propDraft.echeance = d.echeance || '';
            document.getElementById('prop-indicateurs').value = d.indicateurs || '';
            state.propStep = [1, 2, 3].includes(Number(d.step)) ? Number(d.step) : 1;
            banner.classList.remove('hidden');
        } catch {
            banner.classList.add('hidden');
        }
    }

    function updateQ1DuplicateSuggestion() {
        const val = (document.getElementById('prop-intitule').value || '').trim();
        const hint = document.getElementById('prop-dup-hint');
        const btn = document.getElementById('btn-toggle-prop-dups');
        const box = document.getElementById('prop-dup-matches');
        if (val.length < 4 || !state.catalogItems || state.catalogItems.length === 0) {
            hint.classList.add('hidden');
            return;
        }
        const queryTokens = CFG.tokenizeFrench(val);
        if (queryTokens.size === 0) { hint.classList.add('hidden'); return; }

        const matches = state.catalogItems
            .map(item => {
                const itemTokens = CFG.tokenizeFrench(`${item.intitule} ${item.description}`);
                let common = 0;
                queryTokens.forEach(t => { if (itemTokens.has(t)) common++; });
                const score = CFG.computeSimilarity({ intitule: val, description: val }, item);
                return { item, common, score };
            })
            .filter(m => m.common >= 1 && (m.score >= 15 || m.common >= 2))
            .sort((a, b) => b.score - a.score || b.common - a.common)
            .slice(0, 3);

        if (matches.length === 0) {
            hint.classList.add('hidden');
            return;
        }
        hint.classList.remove('hidden');
        btn.textContent = `💡 ${matches.length} idée${matches.length > 1 ? 's' : ''} proche${matches.length > 1 ? 's' : ''} existe${matches.length > 1 ? 'nt' : ''} déjà sur le territoire — Consulter`;
        box.innerHTML = matches.map(m => `
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-amber-200 text-xs">
                <div class="min-w-0">
                    <div class="font-bold text-slate-900 truncate">${escapeHtml(m.item.intitule)}</div>
                    <div class="text-xs text-slate-500 line-clamp-1">${escapeHtml(m.item.description)}</div>
                </div>
                <button type="button" data-dup-support="${escapeHtml(m.item.id)}"
                    class="px-2.5 py-1 rounded-lg font-bold shrink-0 ${m.item.i_supported ? 'bg-amber-400 text-slate-900' : 'bg-indigo-50 text-indigo-900 hover:bg-indigo-100'}">
                    👍 ${m.item.soutiens_count || 0}
                </button>
            </div>
        `).join('');

        box.querySelectorAll('[data-dup-support]').forEach(b => b.addEventListener('click', async () => {
            const pid = b.getAttribute('data-dup-support');
            try {
                const res = await API.toggleSoutienP1(state.elu.id, pid);
                const it = state.catalogItems.find(x => x.id === pid);
                if (it) { it.i_supported = res.i_supported; it.soutiens_count = res.soutiens_count; }
                updateQ1DuplicateSuggestion();
                showToast(res.i_supported ? 'Soutien ajouté ! Inutile de créer un doublon si cette idée vous convient.' : 'Soutien retiré.', 'info');
            } catch (err) {
                showToast(err.message, 'error');
            }
        }));
    }

    // --- Modal Formulaire 3 étapes (Nouvelle proposition en Phase 1) ---
    async function openAddPropositionModal() {
        if (state.p1Mine.length >= CFG.MAX_PROPOSITIONS_PAR_ELU) {
            showToast('Vous avez atteint le maximum de 3 propositions sur cette thématique.', 'warning');
            return;
        }
        const theme = CFG.getThemeById(state.currentTheme);
        document.getElementById('prop-modal-theme-label').textContent = `${theme.icon} ${theme.label}`;
        resetPropModalFields();
        restoreFormDraftIfPresent();
        renderPropFormControls();
        showPropStep(state.propStep);
        document.getElementById('prop-modal').classList.add('active');

        // Préchargement silencieux du catalogue neutre pour la suggestion discrète Q1
        try {
            state.catalogItems = await API.getTerritoryCatalog(state.currentTheme, state.elu.id, state.commune) || [];
            updateQ1DuplicateSuggestion();
        } catch { /* silencieux */ }
    }

    function renderPropFormControls() {
        const porteeWrap = document.getElementById('prop-portee-cards');
        porteeWrap.innerHTML = CFG.PORTEE_OPTIONS.map(opt => `
            <button type="button" data-portee="${opt.value}" class="choice-card ${state.propDraft.portee_communes === opt.value ? 'selected' : ''}">
                <div class="font-bold text-sm text-slate-800">${escapeHtml(opt.label)}</div>
                <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(opt.desc)}</div>
            </button>
        `).join('');
        porteeWrap.querySelectorAll('[data-portee]').forEach(btn => btn.addEventListener('click', () => {
            state.propDraft.portee_communes = btn.getAttribute('data-portee');
            renderPropFormControls();
            saveFormDraftLocal();
        }));

        document.getElementById('prop-plusieurs-wrap').classList.toggle('hidden', state.propDraft.portee_communes !== 'plusieurs_communes');
        const pillsWrap = document.getElementById('prop-communes-pills');
        pillsWrap.innerHTML = CFG.COMMUNES.map(c => `
            <button type="button" data-toggle-commune="${escapeHtml(c)}" class="pill-toggle text-xs ${state.propDraft.communes_concernees.includes(c) ? 'selected' : ''}">${escapeHtml(c)}</button>
        `).join('');
        pillsWrap.querySelectorAll('[data-toggle-commune]').forEach(btn => btn.addEventListener('click', () => {
            const c = btn.getAttribute('data-toggle-commune');
            const l = state.propDraft.communes_concernees;
            state.propDraft.communes_concernees = l.includes(c) ? l.filter(x => x !== c) : [...l, c];
            renderPropFormControls();
            saveFormDraftLocal();
        }));

        const investWrap = document.getElementById('prop-invest-cards');
        investWrap.innerHTML = CFG.COUT_INVESTISSEMENT.map(opt => `
            <button type="button" data-invest="${escapeHtml(opt.value)}" class="choice-card ${state.propDraft.cout_investissement === opt.value ? 'selected' : ''}">
                <div class="font-bold text-sm text-slate-800">${escapeHtml(opt.label)}</div>
                <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(opt.hint)}</div>
            </button>
        `).join('');
        investWrap.querySelectorAll('[data-invest]').forEach(btn => btn.addEventListener('click', () => {
            state.propDraft.cout_investissement = btn.getAttribute('data-invest');
            renderPropFormControls();
            saveFormDraftLocal();
        }));

        const fonctWrap = document.getElementById('prop-fonct-cards');
        fonctWrap.innerHTML = CFG.COUT_FONCTIONNEMENT.map(opt => `
            <button type="button" data-fonct="${escapeHtml(opt.value)}" class="choice-card ${state.propDraft.cout_fonctionnement === opt.value ? 'selected' : ''}">
                <div class="font-bold text-sm text-slate-800">${escapeHtml(opt.label)}</div>
                <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(opt.hint)}</div>
            </button>
        `).join('');
        fonctWrap.querySelectorAll('[data-fonct]').forEach(btn => btn.addEventListener('click', () => {
            state.propDraft.cout_fonctionnement = btn.getAttribute('data-fonct');
            renderPropFormControls();
            saveFormDraftLocal();
        }));

        const finChips = document.getElementById('prop-financements-chips');
        finChips.innerHTML = CFG.FINANCEMENTS_SUGGESTIONS.map(s => `
            <button type="button" data-add-fin="${escapeHtml(s)}" class="pill-toggle text-xs">+ ${escapeHtml(s)}</button>
        `).join('');
        finChips.querySelectorAll('[data-add-fin]').forEach(btn => btn.addEventListener('click', () => {
            const val = btn.getAttribute('data-add-fin');
            const input = document.getElementById('prop-financements');
            const cur = input.value.trim();
            if (!cur) input.value = val;
            else if (!cur.toLowerCase().includes(val.toLowerCase())) input.value = `${cur}, ${val}`;
        }));

        const actChips = document.getElementById('prop-acteurs-chips');
        actChips.innerHTML = CFG.ACTEURS_OPTIONS.map(a => `
            <button type="button" data-toggle-acteur="${escapeHtml(a)}" class="pill-toggle ${state.propDraft.acteurs_associer.includes(a) ? 'selected' : ''}">${escapeHtml(a)}</button>
        `).join('');
        actChips.querySelectorAll('[data-toggle-acteur]').forEach(btn => btn.addEventListener('click', () => {
            const a = btn.getAttribute('data-toggle-acteur');
            const l = state.propDraft.acteurs_associer;
            state.propDraft.acteurs_associer = l.includes(a) ? l.filter(x => x !== a) : [...l, a];
            renderPropFormControls();
            saveFormDraftLocal();
        }));
        document.getElementById('prop-acteurs-autres-wrap').classList.toggle('hidden', !state.propDraft.acteurs_associer.includes('Autres'));

        const echWrap = document.getElementById('prop-echeance-cards');
        echWrap.innerHTML = CFG.ECHEANCES.map(e => `
            <button type="button" data-echeance="${escapeHtml(e.value)}" class="choice-card ${state.propDraft.echeance === e.value ? 'selected' : ''}">
                <div class="text-xs font-bold uppercase tracking-wider text-amber-600">${escapeHtml(e.short)}</div>
                <div class="font-bold text-sm text-slate-800 mt-0.5">${escapeHtml(e.label)}</div>
                <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(e.badge)}</div>
            </button>
        `).join('');
        echWrap.querySelectorAll('[data-echeance]').forEach(btn => btn.addEventListener('click', () => {
            state.propDraft.echeance = btn.getAttribute('data-echeance');
            renderPropFormControls();
            saveFormDraftLocal();
        }));
    }

    function showPropStep(n) {
        state.propStep = n;
        [1, 2, 3].forEach(i => document.getElementById(`prop-step-${i}`).classList.toggle('hidden', i !== n));
        document.getElementById('prop-step-indicator').textContent = `Étape ${n} / 3`;
        document.getElementById('btn-prop-prev').classList.toggle('hidden', n === 1);
        document.getElementById('btn-prop-next').classList.toggle('hidden', n === 3);
        document.getElementById('btn-prop-submit').classList.toggle('hidden', n !== 3);
    }

    function validatePropStep(n) {
        if (n === 1) {
            state.propDraft.intitule = document.getElementById('prop-intitule').value.trim();
            state.propDraft.description = document.getElementById('prop-description').value.trim();

            const pubSel = document.getElementById('prop-public-select').value;
            const pubAutre = document.getElementById('prop-public-autre').value.trim();
            const besSel = document.getElementById('prop-besoin-select').value;
            const besAutre = document.getElementById('prop-besoin-autre').value.trim();
            const precision = document.getElementById('prop-besoin-precision').value.trim();

            const pubText = pubSel === 'Autre (préciser)' ? pubAutre : pubSel;
            const besText = besSel === 'Autre (préciser)' ? besAutre : besSel;

            if (!state.propDraft.intitule || !state.propDraft.description || !pubText || !besText) {
                showToast('Veuillez renseigner l’intitulé, le contenu, le public cible et le type de besoin.', 'warning');
                return false;
            }
            state.propDraft.besoin_publics = `Public : ${pubText} | Besoin : ${besText}${precision ? ` — ${precision}` : ''}`;

            if (state.propDraft.portee_communes === 'plusieurs_communes' && state.propDraft.communes_concernees.length === 0) {
                showToast('Veuillez sélectionner au moins une commune concernée.', 'warning');
                return false;
            }
        } else if (n === 2) {
            if (!state.propDraft.cout_investissement || !state.propDraft.cout_fonctionnement) {
                showToast('Veuillez choisir les estimations de coûts (ou "Je ne sais pas").', 'warning');
                return false;
            }
            state.propDraft.financements = document.getElementById('prop-financements').value.trim();
        } else if (n === 3) {
            state.propDraft.acteurs_autres = document.getElementById('prop-acteurs-autres').value.trim();
            state.propDraft.indicateurs = document.getElementById('prop-indicateurs').value.trim();
            if (!state.propDraft.echeance) {
                showToast('Veuillez sélectionner une échéance dans le mandat.', 'warning');
                return false;
            }
        }
        return true;
    }

    async function submitPropositionModal() {
        if (!validatePropStep(3)) return;
        const btn = document.getElementById('btn-prop-submit');
        const prev = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = 'Enregistrement...';
        try {
            let communesList = [];
            if (state.propDraft.portee_communes === 'notre_commune') communesList = [state.commune];
            else if (state.propDraft.portee_communes === 'plusieurs_communes') communesList = state.propDraft.communes_concernees;
            else communesList = [...CFG.COMMUNES];

            await API.addProposition({
                commune: state.commune,
                thematique: state.currentTheme,
                elu_id: state.elu.id,
                intitule: state.propDraft.intitule,
                description: state.propDraft.description,
                besoin_publics: state.propDraft.besoin_publics,
                portee_communes: state.propDraft.portee_communes,
                communes_concernees: communesList,
                cout_investissement: state.propDraft.cout_investissement,
                cout_fonctionnement: state.propDraft.cout_fonctionnement,
                financements: state.propDraft.financements,
                acteurs_associer: state.propDraft.acteurs_associer,
                acteurs_autres: state.propDraft.acteurs_autres,
                echeance: state.propDraft.echeance,
                indicateurs: state.propDraft.indicateurs
            });
            document.getElementById('prop-modal').classList.remove('active');
            clearFormDraftLocal();
            if (typeof window.confetti === 'function') {
                window.confetti({ particleCount: 70, spread: 65, origin: { y: 0.65 } });
            }
            showToast('Proposition déposée dans la boîte à idées du territoire !', 'success');
            await Promise.all([loadPhase1View(), refreshUserOverview()]);
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = prev;
        }
    }

    function openMerciScreen() {
        const themes = Object.values(state.overviewByTheme);
        const myProps = themes.reduce((s, t) => s + t.my_propositions_count, 0);
        const basketCnt = themes.reduce((s, t) => s + t.commune_basket_count, 0);
        document.getElementById('merci-stats').innerHTML = `
            <span class="px-3 py-1 rounded-full bg-indigo-50 text-indigo-900 font-bold text-sm">${escapeHtml(state.commune)}</span>
            <span class="px-3 py-1 rounded-full bg-amber-50 text-amber-800 font-bold text-sm">${myProps} idée(s) déposée(s)</span>
            <span class="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-bold text-sm">${basketCnt} choix panier commune</span>
        `;
        goToStep('step-merci');
    }

    function init() {
        parseHashDeepLink();
        initQRCode();
        loadPublicPhasesState();

        // Peupler filtre investissement Phase 2
        const p2Inv = document.getElementById('p2-filter-invest');
        if (p2Inv) {
            p2Inv.innerHTML = '<option value="">Tous coûts invest.</option>' +
                CFG.COUT_INVESTISSEMENT.map(i => `<option value="${escapeHtml(i.value)}">${escapeHtml(i.label)}</option>`).join('');
            p2Inv.addEventListener('change', renderPhase2View);
        }

        // Peupler listes déroulantes Q3 (Public & Besoin)
        const pubSel = document.getElementById('prop-public-select');
        const besSel = document.getElementById('prop-besoin-select');
        if (pubSel) {
            pubSel.innerHTML = '<option value="">Choisir un public...</option>' +
                CFG.PUBLICS_CIBLES.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
            pubSel.addEventListener('change', () => {
                document.getElementById('prop-public-autre').classList.toggle('hidden', pubSel.value !== 'Autre (préciser)');
            });
        }
        if (besSel) {
            besSel.innerHTML = '<option value="">Choisir un besoin...</option>' +
                CFG.BESOINS_TYPES.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
            besSel.addEventListener('change', () => {
                document.getElementById('prop-besoin-autre').classList.toggle('hidden', besSel.value !== 'Autre (préciser)');
            });
        }

        const saved = loadSessionLocal();
        if (saved && saved.commune && saved.elu && saved.elu.id) {
            const card = document.getElementById('resume-session-card');
            card.classList.remove('hidden');
            document.getElementById('resume-commune').textContent = saved.commune;
            document.getElementById('resume-elu').textContent = `${saved.elu.prenom} ${saved.elu.nom}`;
            document.getElementById('btn-resume-session').addEventListener('click', () => enterAsElu(saved.elu));
            document.getElementById('btn-new-session').addEventListener('click', () => {
                localStorage.removeItem(STORAGE_KEY);
                state.commune = '';
                state.elu = null;
                card.classList.add('hidden');
                goToStep('step-commune');
                renderCommuneSelector();
            });
        }

        document.getElementById('btn-start-survey').addEventListener('click', () => {
            goToStep('step-commune');
            renderCommuneSelector();
        });
        document.getElementById('btn-zoom-qr').addEventListener('click', openQrModal);
        document.getElementById('btn-close-qr').addEventListener('click', () => document.getElementById('qr-modal').classList.remove('active'));
        document.getElementById('btn-download-qr').addEventListener('click', downloadQrPng);
        document.getElementById('btn-download-qr-modal').addEventListener('click', downloadQrPng);

        document.getElementById('btn-back-to-accueil').addEventListener('click', () => goToStep('step-accueil'));
        document.getElementById('elu-form').addEventListener('submit', submitEluForm);

        document.getElementById('btn-change-profile').addEventListener('click', () => {
            goToStep('step-commune');
            renderCommuneSelector();
        });

        document.getElementById('btn-view-constellation').addEventListener('click', () => setThemesViewMode('constellation'));
        document.getElementById('btn-view-list').addEventListener('click', () => setThemesViewMode('list'));

        document.getElementById('btn-open-my-summary').addEventListener('click', openMySummaryModal);
        document.getElementById('btn-close-summary').addEventListener('click', () => document.getElementById('summary-modal').classList.remove('active'));
        document.getElementById('btn-finish-survey').addEventListener('click', openMerciScreen);

        document.getElementById('btn-back-to-themes').addEventListener('click', async () => {
            await refreshUserOverview();
            goToStep('step-themes');
            renderConstellation();
        });

        // Phase 1 events
        document.getElementById('btn-open-add-prop').addEventListener('click', openAddPropositionModal);
        document.getElementById('btn-toggle-p1-curious').addEventListener('click', togglePhase1Curious);
        document.getElementById('p1-search-input').addEventListener('input', renderPhase1CuriousCloud);

        // Phase 2 events
        document.getElementById('p2-search-input').addEventListener('input', renderPhase2View);
        document.getElementById('p2-save-basket-btn').addEventListener('click', saveCommuneBasket);

        // Phase 3 events
        document.getElementById('btn-p3-refresh').addEventListener('click', () => loadPhase3View(false));

        // Détail proposition
        document.getElementById('btn-close-detail').addEventListener('click', () => document.getElementById('prop-detail-modal').classList.remove('active'));

        // Formulaire 3 étapes (auto-brouillon + suggestion Q1)
        document.getElementById('prop-intitule').addEventListener('input', e => {
            document.getElementById('prop-intitule-count').textContent = `${e.target.value.length}/80`;
            saveFormDraftLocal();
            clearTimeout(state.dupCheckTimer);
            state.dupCheckTimer = setTimeout(updateQ1DuplicateSuggestion, 250);
        });
        document.getElementById('btn-toggle-prop-dups').addEventListener('click', () => {
            document.getElementById('prop-dup-matches').classList.toggle('hidden');
        });
        document.getElementById('btn-clear-prop-draft').addEventListener('click', () => {
            clearFormDraftLocal();
            resetPropModalFields();
            renderPropFormControls();
            showPropStep(1);
        });
        ['prop-description', 'prop-public-autre', 'prop-besoin-autre', 'prop-besoin-precision', 'prop-financements', 'prop-acteurs-autres', 'prop-indicateurs']
            .forEach(id => { document.getElementById(id).addEventListener('input', saveFormDraftLocal); });
        ['prop-public-select', 'prop-besoin-select']
            .forEach(id => { document.getElementById(id).addEventListener('change', saveFormDraftLocal); });

        document.getElementById('btn-close-prop-modal').addEventListener('click', () => document.getElementById('prop-modal').classList.remove('active'));
        document.getElementById('btn-prop-prev').addEventListener('click', () => {
            if (state.propStep > 1) { showPropStep(state.propStep - 1); saveFormDraftLocal(); }
        });
        document.getElementById('btn-prop-next').addEventListener('click', () => {
            if (validatePropStep(state.propStep) && state.propStep < 3) { showPropStep(state.propStep + 1); saveFormDraftLocal(); }
        });
        document.getElementById('btn-prop-submit').addEventListener('click', submitPropositionModal);

        // Merci
        document.getElementById('btn-merci-back-themes').addEventListener('click', async () => {
            await refreshUserOverview();
            goToStep('step-themes');
            renderConstellation();
        });
        document.getElementById('btn-merci-home').addEventListener('click', () => goToStep('step-accueil'));

        // Fermeture modales standard (clic fond sombre + touche Échap)
        const backdropClosableIds = [
            'qr-modal', 'summary-modal', 'prop-detail-modal', 'prop-modal',
            'admin-login-modal', 'admin-basket-modal', 'admin-merge-modal', 'admin-edit-modal'
        ];
        backdropClosableIds.forEach(id => {
            const modal = document.getElementById(id);
            if (!modal) return;
            modal.addEventListener('click', e => {
                if (e.target === modal) modal.classList.remove('active');
            });
        });

        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;
            const escPriorityIds = [
                'admin-edit-modal', 'admin-merge-modal', 'admin-basket-modal',
                'prop-modal', 'prop-detail-modal', 'summary-modal', 'qr-modal', 'admin-login-modal'
            ];
            for (const id of escPriorityIds) {
                const modal = document.getElementById(id);
                if (modal && modal.classList.contains('active')) {
                    modal.classList.remove('active');
                    return;
                }
            }
            const projectorWrap = document.getElementById('adm-comm-panel-wrap');
            if (projectorWrap && projectorWrap.classList.contains('projector-fullscreen')) {
                projectorWrap.classList.remove('projector-fullscreen');
                const fsBtn = document.getElementById('btn-comm-fullscreen');
                if (fsBtn) fsBtn.textContent = '🖥️ Plein écran vidéoprojecteur';
            }
        });
    }

    return { init, showToast };
})();
