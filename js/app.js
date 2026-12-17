// Logique principale côté Élus & Animateurs — Démarche en 5 étapes (Plan-guide CCMVR 2026-2032, v4.4)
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
        themesPlanTab: 'constellation',
        timelineItems: [],
        timelineFilterThemes: new Set(),
        timelineSearch: '',
        timelineDisplayMode: 'road',
        deepLinkCommissionTheme: null,
        p1Mine: [],
        catalogItems: [],
        basketDraftIds: [],
        communeCodeByCommune: {},
        commissionCodeByTheme: {},
        p2VoteTimers: {},
        p2MergeSelection: new Set(),
        p3MergeSelection: new Set(),
        animModalContext: null,
        commissionData: { live_open: false, items: [] },
        commissionPollTimer: null,
        detailProp: null,
        propDraft: resetDraftObject(),
        propStep: 1,
        editingPropId: null,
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

    function exitAllProjectorFullscreen() {
        document.body.classList.remove('has-projector-fullscreen');
        const configs = [
            { elId: 'p2-workspace', btnId: 'btn-p2-fullscreen', label: '🖥️ Plein écran' },
            { elId: 'p3-workspace', btnId: 'btn-p3-fullscreen', label: '🖥️ Plein écran' },
            { elId: 'adm-comm-panel-wrap', btnId: 'btn-comm-fullscreen', label: '🖥️ Plein écran vidéoprojecteur' }
        ];
        configs.forEach(c => {
            const el = document.getElementById(c.elId);
            if (el) el.classList.remove('projector-fullscreen');
            const btn = document.getElementById(c.btnId);
            if (btn) btn.textContent = c.label;
        });
    }

    function toggleProjectorFullscreen(elId, btnId, defaultLabel = '🖥️ Plein écran') {
        const el = document.getElementById(elId);
        if (!el) return;
        const active = el.classList.toggle('projector-fullscreen');
        document.body.classList.toggle('has-projector-fullscreen', active);
        const btn = document.getElementById(btnId);
        if (btn) btn.textContent = active ? '✕ Quitter plein écran' : defaultLabel;
    }

    function goToStep(stepId) {
        if (stepId !== 'step-theme-hub') {
            stopCommissionPolling();
            exitAllProjectorFullscreen();
        }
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
        const accents = ['#42396B', '#EA8E00', '#059669', '#0284c7', '#E4093B'];
        const dates = {
            2: ps.mode_pilotage === 'dates' && ps.date_debut_phase2 ? `Dès le ${fmt(ps.date_debut_phase2)}` : null,
            3: ps.mode_pilotage === 'dates' && ps.date_debut_phase3 ? `Dès le ${fmt(ps.date_debut_phase3)}` : null,
            4: ps.mode_pilotage === 'dates' && ps.date_debut_phase4 ? `Dès le ${fmt(ps.date_debut_phase4)}` : null,
            5: ps.mode_pilotage === 'dates' && ps.date_debut_phase5 ? `Dès le ${fmt(ps.date_debut_phase5)}` : null
        };
        const steps = (CFG.DISPOSITIF_ETAPES || []).map((st, idx) => ({
            num: st.num,
            label: st.title,
            deadline: dates[st.num] || st.period,
            sub: st.desc,
            actor: st.actor,
            accent: accents[idx] || '#42396B'
        }));

        el.innerHTML = steps.map(s => {
            const done = s.num < activePhase;
            const current = s.num === activePhase;
            const cardCls = current
                ? 'bg-white border-2 border-ccmvr_orange shadow-md'
                : done
                    ? 'bg-emerald-50/70 border border-emerald-200'
                    : 'bg-white/90 border border-slate-200';
            const dotCls = current
                ? 'bg-ccmvr_orange text-white active-pulse'
                : done
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700 border border-slate-200';
            const statusPill = current
                ? '<span class="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold uppercase tracking-wide">En cours</span>'
                : done
                    ? '<span class="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold uppercase tracking-wide">Terminée</span>'
                    : '<span class="text-[11px] font-semibold text-slate-500">' + escapeHtml(s.deadline) + '</span>';
            return `
                <div class="rounded-2xl ${cardCls} overflow-hidden flex flex-col justify-between transition-all">
                    <div class="h-1.5 w-full" style="background:${s.accent};"></div>
                    <div class="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                        <div class="space-y-2">
                            <div class="flex items-center justify-between gap-2">
                                <div class="timeline-step-dot ${dotCls}">${done ? '✓' : `0${s.num}`}</div>
                                ${statusPill}
                            </div>
                            <div>
                                <div class="text-sm font-extrabold text-slate-900 leading-snug">${escapeHtml(s.label)}</div>
                                <div class="text-xs text-slate-600 mt-0.5">${escapeHtml(s.sub)}</div>
                            </div>
                        </div>
                        <div class="pt-2 border-t border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            ${escapeHtml(s.actor)}
                        </div>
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
        const panel = document.getElementById('elu-inline-panel');
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // --- Étape 2 : Identification Élu (confidentielle, sans liste publique) ---
    function loadElusForCommune() {
        document.getElementById('elu-commune-badge').textContent = state.commune;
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
                || ((st.phase === 3 || st.phase === 4) && st.commission_top3_count > 0)
                || st.phase === 5;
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
                || ((st.phase === 3 || st.phase === 4) && st.commission_top3_count > 0)
                || st.phase === 5;

            let subStatus = '';
            let phaseTag = '';
            if (st.phase === 1) {
                phaseTag = '<span class="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 text-xs font-extrabold">Ét. 1</span>';
                subStatus = `Mes idées : ${st.my_propositions_count}/3`;
            } else if (st.phase === 2) {
                phaseTag = '<span class="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">Ét. 2</span>';
                subStatus = `Panier : ${st.commune_basket_count}/3 · ${st.territory_propositions_count} idées`;
            } else if (st.phase === 4) {
                phaseTag = '<span class="px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-900 text-xs font-extrabold">🛠️ Ét. 4</span>';
                subStatus = st.commission_top3_count > 0 ? `Analyse technicien (${st.commission_top3_count}/3)` : 'Analyse technicien';
            } else if (st.phase === 5) {
                phaseTag = '<span class="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-900 text-xs font-extrabold">🎯 Ét. 5</span>';
                subStatus = `Plan de mandat (${st.commission_top3_count || 0} axes)`;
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
                || ((st.phase === 3 || st.phase === 4) && st.commission_top3_count > 0)
                || st.phase === 5;
            const pMeta = CFG.PHASES_META[st.phase] || CFG.PHASES_META[1];
            const infoText = st.phase === 1
                ? `Mes idées : ${st.my_propositions_count}/3`
                : st.phase === 2
                    ? `Panier commune : ${st.commune_basket_count}/3 · ${st.territory_propositions_count} idées`
                    : st.phase === 4
                        ? `Analyse technicien en cours (${st.commission_top3_count || 0} axes)`
                        : st.phase === 5
                            ? `Plan de mandat définitif (${st.commission_top3_count || 0} axes)`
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
        const hasPhase5 = CFG.THEMATIQUES.some(t => getPhaseForTheme(t.id) === 5);
        const planTabs = document.getElementById('themes-plan-tabs');
        if (planTabs) {
            planTabs.classList.toggle('hidden', !hasPhase5);
            if (!hasPhase5) state.themesPlanTab = 'constellation';
        }

        const isTimeline = hasPhase5 && state.themesPlanTab === 'timeline';
        const isList = state.themesViewMode === 'list';

        document.getElementById('constellation-stage').classList.toggle('hidden', isTimeline || isList);
        document.getElementById('themes-list-stage').classList.toggle('hidden', isTimeline || !isList);
        const timelineStage = document.getElementById('themes-timeline-stage');
        if (timelineStage) timelineStage.classList.toggle('hidden', !isTimeline);

        const tabConst = document.getElementById('btn-themes-tab-constellation');
        const tabTime = document.getElementById('btn-themes-tab-timeline');
        if (tabConst && tabTime) {
            tabConst.className = !isTimeline
                ? 'px-4 py-2 rounded-xl text-xs font-extrabold bg-white text-ccmvr_indigo shadow-sm'
                : 'px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900';
            tabTime.className = isTimeline
                ? 'px-4 py-2 rounded-xl text-xs font-extrabold bg-white text-ccmvr_indigo shadow-sm'
                : 'px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900';
        }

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
        state.themesPlanTab = 'constellation';
        localStorage.setItem(VIEW_MODE_KEY, mode);
        applyThemesViewMode();
    }

    async function setThemesPlanTab(tab) {
        state.themesPlanTab = tab;
        applyThemesViewMode();
        if (tab === 'timeline') {
            await loadAndRenderMandatTimeline();
        }
    }

    async function loadAndRenderMandatTimeline() {
        const colsEl = document.getElementById('timeline-columns');
        const filtersEl = document.getElementById('timeline-commission-filters');
        if (!colsEl || !filtersEl) return;
        colsEl.innerHTML = '<div class="lg:col-span-3 py-10 text-center text-sm text-slate-600">Chargement de la frise chronologique du Plan de mandat...</div>';

        try {
            const data = await API.getPlanMandatDefinitif();
            state.timelineItems = (data && data.items) ? data.items : [];
            renderMandatTimeline();
        } catch (err) {
            colsEl.innerHTML = `<div class="lg:col-span-3 py-8 text-center text-sm text-rose-600">${escapeHtml(err.message)}</div>`;
        }
    }

    function getFilteredTimelineItems() {
        const items = state.timelineItems || [];
        const q = (state.timelineSearch || '').trim().toLowerCase();
        return items.filter(it => {
            if (state.timelineFilterThemes.size > 0 && !state.timelineFilterThemes.has(it.thematique)) return false;
            if (q && !`${it.intitule} ${it.description} ${it.besoin_publics} ${it.decision || ''} ${it.commentaire || ''}`.toLowerCase().includes(q)) return false;
            return true;
        });
    }

    function setTimelineDisplayMode(mode) {
        state.timelineDisplayMode = mode;
        const btnRoad = document.getElementById('btn-tl-mode-road');
        const btnCols = document.getElementById('btn-tl-mode-cols');
        if (btnRoad && btnCols) {
            btnRoad.className = mode === 'road'
                ? 'px-3 py-1 rounded-lg text-xs font-extrabold bg-white text-ccmvr_indigo shadow-sm'
                : 'px-3 py-1 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900';
            btnCols.className = mode === 'cols'
                ? 'px-3 py-1 rounded-lg text-xs font-extrabold bg-white text-ccmvr_indigo shadow-sm'
                : 'px-3 py-1 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900';
        }
        renderMandatTimeline();
    }

    function renderMandatTimeline() {
        const filtersEl = document.getElementById('timeline-commission-filters');
        const summaryEl = document.getElementById('timeline-summary-bar');
        const roadEl = document.getElementById('timeline-road-stage');
        const colsEl = document.getElementById('timeline-columns');
        if (!filtersEl || !colsEl) return;

        const items = state.timelineItems || [];
        const countsByTheme = {};
        items.forEach(it => { countsByTheme[it.thematique] = (countsByTheme[it.thematique] || 0) + 1; });

        const allActive = state.timelineFilterThemes.size === 0;
        const filterPills = [
            `<button type="button" data-tl-filter="" class="px-3 py-1.5 rounded-full text-xs font-extrabold border ${allActive ? 'bg-ccmvr_indigo text-white border-ccmvr_indigo' : 'bg-white text-slate-700 border-slate-200 hover:border-ccmvr_indigo'}">Toutes (${items.length})</button>`,
            ...CFG.THEMATIQUES.filter(t => countsByTheme[t.id] > 0 || getPhaseForTheme(t.id) === 5).map(t => {
                const active = state.timelineFilterThemes.has(t.id);
                const cnt = countsByTheme[t.id] || 0;
                return `<button type="button" data-tl-filter="${escapeHtml(t.id)}" class="px-3 py-1.5 rounded-full text-xs font-bold border ${active ? 'bg-ccmvr_indigo text-white border-ccmvr_indigo' : 'bg-white text-slate-700 border-slate-200 hover:border-ccmvr_indigo'}">${t.icon} ${escapeHtml(t.shortLabel)} (${cnt})</button>`;
            })
        ].join('');
        filtersEl.innerHTML = filterPills;

        filtersEl.querySelectorAll('[data-tl-filter]').forEach(btn => {
            btn.addEventListener('click', () => {
                const tid = btn.getAttribute('data-tl-filter') || '';
                if (!tid) {
                    state.timelineFilterThemes.clear();
                } else if (state.timelineFilterThemes.has(tid)) {
                    state.timelineFilterThemes.delete(tid);
                } else {
                    state.timelineFilterThemes.add(tid);
                }
                renderMandatTimeline();
            });
        });

        const visible = getFilteredTimelineItems();
        const periods = [
            { value: 'Début de mandat (2026-2027)', title: 'Début de mandat', years: '2026–2027', color: '#059669', headerClass: 'bg-emerald-600 text-white', borderClass: 'border-emerald-200 bg-emerald-50/40' },
            { value: 'Milieu de mandat (2028-2029)', title: 'Milieu de mandat', years: '2028–2029', color: '#ea8e00', headerClass: 'bg-amber-500 text-white', borderClass: 'border-amber-200 bg-amber-50/40' },
            { value: 'Fin de mandat (2030-2032)', title: 'Fin de mandat', years: '2030–2032', color: '#42396b', headerClass: 'bg-ccmvr_indigo text-white', borderClass: 'border-indigo-200 bg-indigo-50/40' }
        ];

        if (summaryEl) {
            const total = Math.max(1, visible.length);
            const c0 = visible.filter(it => it.echeance === periods[0].value).length;
            const c1 = visible.filter(it => it.echeance === periods[1].value).length;
            const c2 = visible.filter(it => it.echeance === periods[2].value).length;
            const nbThemes = new Set(visible.map(it => it.thematique)).size;
            summaryEl.innerHTML = `
                <div class="p-4 rounded-2xl bg-gradient-to-r from-indigo-950 to-ccmvr_indigo text-white shadow-md space-y-2.5">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div class="font-extrabold uppercase tracking-wider text-amber-300">Feuille de route 2026–2032 · ${visible.length} action(s) sur ${nbThemes} commission(s)</div>
                        <div class="flex flex-wrap items-center gap-3 font-bold">
                            <span class="text-emerald-300">2026–2027 : ${c0}</span>
                            <span class="text-amber-300">2028–2029 : ${c1}</span>
                            <span class="text-indigo-200">2030–2032 : ${c2}</span>
                        </div>
                    </div>
                    <div class="w-full h-2.5 rounded-full bg-white/15 overflow-hidden flex">
                        <div style="width:${(c0 / total) * 100}%" class="bg-emerald-400 transition-all duration-500"></div>
                        <div style="width:${(c1 / total) * 100}%" class="bg-amber-400 transition-all duration-500"></div>
                        <div style="width:${(c2 / total) * 100}%" class="bg-indigo-300 transition-all duration-500"></div>
                    </div>
                </div>
            `;
        }

        if (visible.length === 0) {
            if (roadEl) roadEl.innerHTML = '<div class="p-8 rounded-2xl bg-white border border-dashed border-slate-300 text-center text-sm text-slate-600">Aucune action publiée ne correspond à vos filtres pour le moment.</div>';
            colsEl.innerHTML = '<div class="lg:col-span-3 p-8 rounded-2xl bg-white border border-dashed border-slate-300 text-center text-sm text-slate-600">Aucune action publiée ne correspond à vos filtres pour le moment.</div>';
            return;
        }

        const isRoad = state.timelineDisplayMode === 'road';
        if (roadEl) roadEl.classList.toggle('hidden', !isRoad);
        colsEl.classList.toggle('hidden', isRoad);

        if (isRoad && roadEl) {
            let cardIdx = 0;
            const sectionsHtml = periods.map(per => {
                const list = visible.filter(it => it.echeance === per.value);
                if (list.length === 0) return '';
                const rowsHtml = list.map(it => {
                    const th = CFG.getThemeById(it.thematique);
                    const isLeft = (cardIdx % 2) === 0;
                    const idxAttr = cardIdx++;
                    const cardHtml = `
                        <button type="button" data-tl-open-prop="${escapeHtml(it.id)}"
                            style="--card-idx:${idxAttr}; border-left: 4px solid ${th.color};"
                            class="mandat-road-card w-full text-left p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-2">
                            <div class="flex flex-wrap items-center justify-between gap-1.5">
                                <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold text-white" style="background:${th.color};">
                                    ${th.icon} ${escapeHtml(th.shortLabel)}
                                </span>
                                <span class="px-2 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900">Axe #${it.rang_commission || '-'}</span>
                            </div>
                            <div class="font-extrabold text-sm sm:text-base text-slate-900 leading-snug">${escapeHtml(it.intitule)}</div>
                            <div class="text-xs text-slate-600 line-clamp-2">${escapeHtml(it.description)}</div>
                            <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs text-slate-500">
                                <span>Invest. : <strong class="text-slate-700">${escapeHtml(it.cout_investissement)}</strong></span>
                                ${it.decision ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">${escapeHtml(it.decision)}</span>` : ''}
                            </div>
                        </button>
                    `;
                    return `
                        <div class="mandat-road-row my-3">
                            ${isLeft ? `<div class="min-w-0">${cardHtml}</div>` : '<div class="mandat-road-spacer"></div>'}
                            <div class="mandat-road-dot" style="background:${per.color};"></div>
                            ${!isLeft ? `<div class="min-w-0">${cardHtml}</div>` : '<div class="mandat-road-spacer"></div>'}
                        </div>
                    `;
                }).join('');

                return `
                    <div class="space-y-4">
                        <div class="flex justify-center sm:justify-center">
                            <div class="mandat-milestone-pill" style="background:${per.color};">
                                <span>${escapeHtml(per.years)}</span>
                                <span class="opacity-75">·</span>
                                <span>${escapeHtml(per.title)}</span>
                                <span class="px-2 py-0.5 rounded-full bg-white/20 text-xs">${list.length}</span>
                            </div>
                        </div>
                        ${rowsHtml}
                    </div>
                `;
            }).join('');

            roadEl.innerHTML = `
                <div class="mandat-road-wrap">
                    <div class="mandat-road-rail"></div>
                    <div class="space-y-8">${sectionsHtml}</div>
                </div>
            `;
            roadEl.querySelectorAll('[data-tl-open-prop]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const pid = btn.getAttribute('data-tl-open-prop');
                    const prop = (state.timelineItems || []).find(x => x.id === pid);
                    if (prop) openPropDetailModal(prop, 'p5_plan');
                });
            });
            return;
        }

        colsEl.innerHTML = periods.map(per => {
            const list = visible.filter(it => it.echeance === per.value);
            return `
                <div class="rounded-2xl border-2 ${per.borderClass} overflow-hidden flex flex-col">
                    <div class="${per.headerClass} px-4 py-3 flex items-center justify-between">
                        <div>
                            <div class="text-xs font-bold uppercase tracking-wider opacity-90">${per.years}</div>
                            <div class="text-base font-extrabold">${per.title}</div>
                        </div>
                        <span class="px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-extrabold">${list.length}</span>
                    </div>
                    <div class="p-3 space-y-2.5 flex-1">
                        ${list.length === 0
                            ? '<div class="text-xs text-slate-500 italic py-6 text-center">Aucune action programmée sur cette période</div>'
                            : list.map(it => {
                                const th = CFG.getThemeById(it.thematique);
                                return `
                                    <button type="button" data-tl-open-prop="${escapeHtml(it.id)}"
                                        class="w-full text-left p-3.5 rounded-xl bg-white border border-slate-200 hover:border-ccmvr_indigo shadow-sm hover:shadow transition-all space-y-1.5">
                                        <div class="flex flex-wrap items-center justify-between gap-1.5">
                                            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800">
                                                ${th.icon} ${escapeHtml(th.shortLabel)}
                                            </span>
                                            <span class="px-2 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900">Axe #${it.rang_commission || '-'}</span>
                                        </div>
                                        <div class="font-extrabold text-sm text-slate-900 leading-snug">${escapeHtml(it.intitule)}</div>
                                        <div class="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                            <span>${escapeHtml(it.cout_investissement)}</span>
                                            ${it.decision ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">${escapeHtml(it.decision)}</span>` : ''}
                                        </div>
                                    </button>
                                `;
                            }).join('')}
                    </div>
                </div>
            `;
        }).join('');

        colsEl.querySelectorAll('[data-tl-open-prop]').forEach(btn => {
            btn.addEventListener('click', () => {
                const pid = btn.getAttribute('data-tl-open-prop');
                const prop = (state.timelineItems || []).find(x => x.id === pid);
                if (prop) openPropDetailModal(prop, 'p5_plan');
            });
        });
    }

    function printMandatTimeline() {
        const visible = getFilteredTimelineItems();
        if (visible.length === 0) {
            showToast('Aucune action à imprimer sur la sélection actuelle.', 'warning');
            return;
        }
        const periods = [
            { value: 'Début de mandat (2026-2027)', title: 'Début de mandat (2026–2027)', color: '#059669' },
            { value: 'Milieu de mandat (2028-2029)', title: 'Milieu de mandat (2028–2029)', color: '#d97706' },
            { value: 'Fin de mandat (2030-2032)', title: 'Fin de mandat (2030–2032)', color: '#42396B' }
        ];
        const filterLabel = state.timelineFilterThemes.size > 0
            ? Array.from(state.timelineFilterThemes).map(id => CFG.getThemeById(id).shortLabel).join(', ')
            : 'Toutes les commissions';
        const searchLabel = state.timelineSearch ? ` · Mot-clé : « ${state.timelineSearch} »` : '';

        const cont = document.getElementById('print-fiche-container');
        cont.classList.add('print-landscape');
        cont.innerHTML = `
            <div style="font-family: Inter, sans-serif; color: #1e293b;">
                <div style="display:flex; justify-content:space-between; align-items:flex-end; border-bottom:3px solid #42396B; padding-bottom:8px; margin-bottom:14px;">
                    <div>
                        <div style="font-size:10px; font-weight:800; color:#EA8E00; text-transform:uppercase;">CCMVR · Plan-guide du mandat 2026–2032</div>
                        <h1 style="font-size:18px; font-weight:800; color:#42396B; margin:2px 0;">Frise chronologique du Plan de mandat définitif</h1>
                        <div style="font-size:11px; color:#475569;">Périmètre : ${escapeHtml(filterLabel)}${escapeHtml(searchLabel)} · ${visible.length} action(s)</div>
                    </div>
                    <div style="font-size:10px; color:#64748b;">Édité le ${new Date().toLocaleDateString('fr-FR')}</div>
                </div>
                <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:12px; align-items:start;">
                    ${periods.map(per => {
                        const list = visible.filter(it => it.echeance === per.value);
                        return `
                            <div style="border:1.5px solid ${per.color}; border-radius:10px; overflow:hidden;">
                                <div style="background:${per.color}; color:#fff; padding:8px 10px; font-weight:800; font-size:12px; display:flex; justify-content:space-between;">
                                    <span>${escapeHtml(per.title)}</span>
                                    <span>${list.length}</span>
                                </div>
                                <div style="padding:8px; display:flex; flex-direction:column; gap:8px;">
                                    ${list.length === 0
                                        ? '<div style="font-size:11px; color:#64748b; font-style:italic; padding:12px 0; text-align:center;">Aucune action</div>'
                                        : list.map(it => {
                                            const th = CFG.getThemeById(it.thematique);
                                            return `
                                                <div style="border:1px solid #cbd5e1; border-radius:8px; padding:7px 9px; background:#fff; break-inside:avoid;">
                                                    <div style="font-size:10px; font-weight:700; color:#42396B; margin-bottom:2px;">${escapeHtml(th.shortLabel)} · Axe #${it.rang_commission || '-'}</div>
                                                    <div style="font-size:11.5px; font-weight:800; color:#0f172a; margin-bottom:3px;">${escapeHtml(it.intitule)}</div>
                                                    <div style="font-size:10px; color:#475569;">${escapeHtml(it.cout_investissement)}${it.decision ? ` · <strong>${escapeHtml(it.decision)}</strong>` : ''}</div>
                                                </div>
                                            `;
                                        }).join('')}
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
        const cleanup = () => cont.classList.remove('print-landscape');
        window.addEventListener('afterprint', cleanup, { once: true });
        setTimeout(() => { window.print(); }, 60);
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
                            <span class="px-2.5 py-1 rounded-full text-xs font-bold ${p.communes_count > 0 ? 'bg-emerald-600 text-white' : 'bg-indigo-900 text-white'} shrink-0">${p.communes_count > 0 ? '✓ Retenue Top 3 commune' : 'Enregistrée'}</span>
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
        state.p2MergeSelection.clear();
        state.p3MergeSelection.clear();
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
        const p45El = document.getElementById('hub-phase-4-5');
        if (p45El) p45El.classList.toggle('hidden', phase < 4);

        goToStep('step-theme-hub');

        if (phase === 1) await loadPhase1View();
        else if (phase === 2) await loadPhase2View();
        else if (phase === 3) await loadPhase3View();
        else await loadPhase45View(phase);
    }

    // --- HUB PHASE 1 : Boîte à idées individuelle (100% confidentielle) ---
    async function loadPhase1View() {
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
                    <div class="flex flex-wrap items-center gap-2 shrink-0">
                        <button type="button" data-p1-detail="${escapeHtml(p.id)}" class="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50">
                            Relire
                        </button>
                        <button type="button" data-p1-edit="${escapeHtml(p.id)}" class="px-3 py-2 rounded-xl bg-indigo-50 text-ccmvr_indigo hover:bg-indigo-100 text-xs font-bold">
                            ✏️ Modifier
                        </button>
                        <button type="button" data-p1-delete="${escapeHtml(p.id)}" class="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold">
                            🗑️ Supprimer
                        </button>
                    </div>
                </div>
            `).join('');

            listEl.querySelectorAll('[data-p1-detail]').forEach(b => {
                b.addEventListener('click', () => {
                    const prop = state.p1Mine.find(x => x.id === b.getAttribute('data-p1-detail'));
                    if (prop) openPropDetailModal(prop, 'p1_mine');
                });
            });
            listEl.querySelectorAll('[data-p1-edit]').forEach(b => {
                b.addEventListener('click', () => {
                    const prop = state.p1Mine.find(x => x.id === b.getAttribute('data-p1-edit'));
                    if (prop) openEditPropositionModal(prop);
                });
            });
            listEl.querySelectorAll('[data-p1-delete]').forEach(b => {
                b.addEventListener('click', async () => {
                    const pid = b.getAttribute('data-p1-delete');
                    const prop = state.p1Mine.find(x => x.id === pid);
                    if (!prop) return;
                    if (!confirm(`Supprimer votre proposition « ${prop.intitule} » ?`)) return;
                    try {
                        await API.deleteMyProposition(state.commune, state.currentTheme, state.elu.id, pid);
                        showToast('Proposition supprimée.', 'info');
                        await Promise.all([loadPhase1View(), refreshUserOverview()]);
                    } catch (err) {
                        showToast(err.message, 'error');
                    }
                });
            });
        }
    }

    // --- HUB PHASE 2 : Atelier Conseil Municipal (cloisonné par commune + code communal) ---
    async function loadPhase2View() {
        const code = state.communeCodeByCommune[state.commune] || '';
        const gate = document.getElementById('p2-code-gate');
        const ws = document.getElementById('p2-workspace');
        document.getElementById('p2-gate-commune').textContent = state.commune;
        document.getElementById('p2-ws-commune').textContent = state.commune;

        if (!code) {
            gate.classList.remove('hidden');
            ws.classList.add('hidden');
            document.getElementById('p2-code-input').value = '';
            return;
        }

        gate.classList.add('hidden');
        ws.classList.remove('hidden');
        const listEl = document.getElementById('p2-catalog-list');
        listEl.innerHTML = '<div class="text-sm text-slate-600 py-8 text-center">Chargement des propositions de votre commune...</div>';

        try {
            const data = await API.getCommunePhase2Catalog(state.commune, state.currentTheme, code);
            const items = (data && data.items) ? data.items : [];
            state.catalogItems = items;
            state.basketDraftIds = items
                .filter(i => i.in_my_commune_basket)
                .sort((a, b) => (a.my_commune_rang || 99) - (b.my_commune_rang || 99))
                .map(i => i.id);

            const valInput = document.getElementById('p2-valide-par');
            if (valInput) {
                valInput.value = (data && data.valide_par) ? data.valide_par : (state.elu ? `${state.elu.prenom} ${state.elu.nom}` : '');
            }
            renderPhase2View();
        } catch (err) {
            if (/code/i.test(err.message)) {
                delete state.communeCodeByCommune[state.commune];
                gate.classList.remove('hidden');
                ws.classList.add('hidden');
            } else {
                listEl.innerHTML = `<div class="text-sm text-rose-600 py-6 text-center">${escapeHtml(err.message)}</div>`;
            }
            showToast(err.message, 'error');
        }
    }

    function setP2SaveStatus(mode) {
        const el = document.getElementById('p2-autosave-status');
        if (!el) return;
        if (mode === 'saving') {
            el.className = 'text-xs font-semibold text-amber-700';
            el.textContent = '⏳ Enregistrement…';
        } else if (mode === 'saved') {
            const hhmm = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
            el.className = 'text-xs font-semibold text-emerald-700';
            el.textContent = `✓ Sauvegardé à ${hhmm}`;
        } else if (mode === 'error') {
            el.className = 'text-xs font-semibold text-rose-700';
            el.textContent = '⚠️ Erreur d’enregistrement';
        }
    }

    function renderPhase2View() {
        const mergeBar = document.getElementById('p2-merge-bar');
        mergeBar.classList.toggle('hidden', state.p2MergeSelection.size < 2);
        document.getElementById('p2-merge-count').textContent = state.p2MergeSelection.size;

        // Panier (3 emplacements, sélection identique à l'Étape 3)
        document.getElementById('p2-basket-count').textContent = `${state.basketDraftIds.length} / 3`;
        const basketEl = document.getElementById('p2-basket-list');
        if (state.basketDraftIds.length === 0) {
            basketEl.innerHTML = '<div class="text-xs text-slate-600 italic py-3">Aucune proposition sélectionnée dans le Top 3. Cliquez sur « ☆ Retenir Top 3 » sur les 3 actions choisies ci-dessous.</div>';
        } else {
            basketEl.innerHTML = state.basketDraftIds.map((id, idx) => {
                const p = state.catalogItems.find(x => x.id === id);
                if (!p) return '';
                const pPour = p.voix_commune_assemblee ?? 0;
                const pContre = p.voix_commune_contre ?? 0;
                const pAbst = p.voix_commune_abstention ?? 0;
                const voixTxt = ` · 👍 ${pPour} / 👎 ${pContre} / ⚪ ${pAbst}`;
                return `
                    <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-white border border-amber-300 shadow-sm">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="w-7 h-7 rounded-full bg-ccmvr_orange text-white text-xs font-extrabold flex items-center justify-center shrink-0">#${idx + 1}</span>
                            <div class="min-w-0">
                                <div class="font-bold text-sm text-slate-900 truncate">${escapeHtml(p.intitule)}</div>
                                <div class="text-xs text-slate-500">${escapeHtml(p.cout_investissement)} · ${escapeHtml(p.echeance)}${escapeHtml(voixTxt)}</div>
                            </div>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            ${idx > 0 ? `<button type="button" data-basket-up="${idx}" title="Monter" class="px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold">↑</button>` : ''}
                            ${idx < state.basketDraftIds.length - 1 ? `<button type="button" data-basket-down="${idx}" title="Descendre" class="px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold">↓</button>` : ''}
                            <button type="button" data-basket-remove="${escapeHtml(id)}" title="Retirer du Top 3" class="px-2 py-1 rounded bg-rose-100 text-rose-700 text-xs font-bold">✕</button>
                        </div>
                    </div>
                `;
            }).join('');

            basketEl.querySelectorAll('[data-basket-up]').forEach(b => b.addEventListener('click', async () => {
                const i = Number(b.getAttribute('data-basket-up'));
                [state.basketDraftIds[i - 1], state.basketDraftIds[i]] = [state.basketDraftIds[i], state.basketDraftIds[i - 1]];
                renderPhase2View();
                await persistBasketOrderSilent();
            }));
            basketEl.querySelectorAll('[data-basket-down]').forEach(b => b.addEventListener('click', async () => {
                const i = Number(b.getAttribute('data-basket-down'));
                [state.basketDraftIds[i + 1], state.basketDraftIds[i]] = [state.basketDraftIds[i], state.basketDraftIds[i + 1]];
                renderPhase2View();
                await persistBasketOrderSilent();
            }));
            basketEl.querySelectorAll('[data-basket-remove]').forEach(b => b.addEventListener('click', async () => {
                const pid = b.getAttribute('data-basket-remove');
                state.basketDraftIds = state.basketDraftIds.filter(x => x !== pid);
                renderPhase2View();
                await persistBasketOrderSilent();
            }));
        }

        const q = (document.getElementById('p2-search-input').value || '').trim().toLowerCase();
        const inv = document.getElementById('p2-filter-invest').value;
        const filtered = state.catalogItems.filter(p => {
            if (inv && p.cout_investissement !== inv) return false;
            if (q && !`${p.intitule} ${p.description} ${p.besoin_publics}`.toLowerCase().includes(q)) return false;
            return true;
        });

        const listEl = document.getElementById('p2-catalog-list');
        if (filtered.length === 0) {
            listEl.innerHTML = `
                <div class="p-6 rounded-2xl bg-white border border-dashed border-slate-300 text-center text-sm text-slate-600">
                    Aucune idée déposée dans votre commune sur cette thématique pour le moment. Vous pouvez créer une nouvelle action avec le bouton <strong>+ Créer une action</strong>.
                </div>`;
            return;
        }

        listEl.innerHTML = filtered.map((p, idx) => {
            const inBasket = state.basketDraftIds.includes(p.id);
            const rang = inBasket ? state.basketDraftIds.indexOf(p.id) + 1 : null;
            const checkedMerge = state.p2MergeSelection.has(p.id);
            const pourNum = Number(p.voix_commune_assemblee || 0);
            const contreNum = Number(p.voix_commune_contre || 0);
            const abstNum = Number(p.voix_commune_abstention || 0);
            const totalV = Math.max(1, pourNum + contreNum + abstNum);
            const pourVal = (p.voix_commune_assemblee !== null && p.voix_commune_assemblee !== undefined) ? p.voix_commune_assemblee : '';
            const contreVal = (p.voix_commune_contre !== null && p.voix_commune_contre !== undefined) ? p.voix_commune_contre : '';
            const abstVal = (p.voix_commune_abstention !== null && p.voix_commune_abstention !== undefined) ? p.voix_commune_abstention : '';
            return `
                <div class="p-4 sm:p-5 rounded-2xl bg-white border-2 ${inBasket ? 'border-amber-400 shadow-md' : 'border-slate-200'} space-y-3">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                        <div class="flex items-start gap-2.5 min-w-0 flex-1">
                            <input type="checkbox" data-p2-merge="${escapeHtml(p.id)}" ${checkedMerge ? 'checked' : ''}
                                title="Sélectionner pour regrouper avec une autre idée"
                                class="mt-1 w-4 h-4 accent-indigo-900 shrink-0 cursor-pointer">
                            <div class="min-w-0 cursor-pointer" data-p2-detail="${escapeHtml(p.id)}">
                                <div class="flex flex-wrap items-center gap-1.5 mb-1">
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-indigo-900 text-white">#${idx + 1}</span>
                                    ${rang ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-slate-900">⭐ Top #${rang} Commune</span>` : ''}
                                    ${Number(p.origine_phase) === 2 ? '<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900">Créée en séance</span>' : ''}
                                    <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">${escapeHtml(p.cout_investissement)}</span>
                                    <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">${escapeHtml(p.echeance)}</span>
                                </div>
                                <h4 class="font-extrabold text-base text-slate-900">${escapeHtml(p.intitule)}</h4>
                            </div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                            <button type="button" data-p2-detail="${escapeHtml(p.id)}" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50">Fiche</button>
                            <button type="button" data-p2-top3="${escapeHtml(p.id)}"
                                class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold border-2 ${inBasket ? 'bg-amber-400 border-amber-500 text-slate-900' : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400'}">
                                ${inBasket ? '⭐ Top 3' : '☆ Retenir Top 3'}
                            </button>
                        </div>
                    </div>

                    <p class="text-xs text-slate-600 line-clamp-2">${escapeHtml(p.description)}</p>

                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                        <div class="lg:col-span-5 space-y-1">
                            <div class="flex items-center gap-3 text-xs font-bold">
                                <span class="text-emerald-700">👍 Pour : ${pourNum}</span>
                                <span class="text-rose-600">👎 Contre : ${contreNum}</span>
                                <span class="text-slate-500">⚪ Abst. : ${abstNum}</span>
                            </div>
                            <div class="w-full h-2 rounded-full bg-slate-200 overflow-hidden flex">
                                <div style="width:${(pourNum / totalV) * 100}%" class="bg-emerald-500"></div>
                                <div style="width:${(contreNum / totalV) * 100}%" class="bg-rose-500"></div>
                                <div style="width:${(abstNum / totalV) * 100}%" class="bg-slate-400"></div>
                            </div>
                        </div>
                        <div class="lg:col-span-7 flex flex-wrap items-center justify-end gap-2 text-xs">
                            <div class="inline-flex items-center gap-0.5 font-bold text-emerald-700" title="Voix Pour">
                                <span class="mr-0.5">👍</span>
                                <button type="button" data-p2-step-pid="${escapeHtml(p.id)}" data-p2-step-field="pour" data-p2-step-delta="-1" class="w-6 h-6 rounded-md bg-white border border-emerald-200 hover:bg-emerald-50 font-extrabold">-</button>
                                <input type="number" min="0" data-p2-pour="${escapeHtml(p.id)}" value="${escapeHtml(pourVal)}" placeholder="0"
                                    class="w-11 text-center font-extrabold bg-white border border-emerald-200 rounded-md py-1">
                                <button type="button" data-p2-step-pid="${escapeHtml(p.id)}" data-p2-step-field="pour" data-p2-step-delta="1" class="w-6 h-6 rounded-md bg-white border border-emerald-200 hover:bg-emerald-50 font-extrabold">+</button>
                            </div>
                            <div class="inline-flex items-center gap-0.5 font-bold text-rose-700" title="Voix Contre">
                                <span class="mr-0.5">👎</span>
                                <button type="button" data-p2-step-pid="${escapeHtml(p.id)}" data-p2-step-field="contre" data-p2-step-delta="-1" class="w-6 h-6 rounded-md bg-white border border-rose-200 hover:bg-rose-50 font-extrabold">-</button>
                                <input type="number" min="0" data-p2-contre="${escapeHtml(p.id)}" value="${escapeHtml(contreVal)}" placeholder="0"
                                    class="w-11 text-center font-extrabold bg-white border border-rose-200 rounded-md py-1">
                                <button type="button" data-p2-step-pid="${escapeHtml(p.id)}" data-p2-step-field="contre" data-p2-step-delta="1" class="w-6 h-6 rounded-md bg-white border border-rose-200 hover:bg-rose-50 font-extrabold">+</button>
                            </div>
                            <div class="inline-flex items-center gap-0.5 font-bold text-slate-600" title="Abstentions">
                                <span class="mr-0.5">⚪</span>
                                <button type="button" data-p2-step-pid="${escapeHtml(p.id)}" data-p2-step-field="abst" data-p2-step-delta="-1" class="w-6 h-6 rounded-md bg-white border border-slate-200 hover:bg-slate-100 font-extrabold">-</button>
                                <input type="number" min="0" data-p2-abst="${escapeHtml(p.id)}" value="${escapeHtml(abstVal)}" placeholder="0"
                                    class="w-11 text-center font-extrabold bg-white border border-slate-200 rounded-md py-1">
                                <button type="button" data-p2-step-pid="${escapeHtml(p.id)}" data-p2-step-field="abst" data-p2-step-delta="1" class="w-6 h-6 rounded-md bg-white border border-slate-200 hover:bg-slate-100 font-extrabold">+</button>
                            </div>
                            <button type="button" data-p2-save-votes="${escapeHtml(p.id)}" class="px-3 py-1.5 rounded-lg bg-indigo-900 hover:bg-indigo-800 text-white font-bold">
                                Enregistrer les voix
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('[data-p2-detail]').forEach(el => {
            el.addEventListener('click', () => {
                const prop = state.catalogItems.find(x => x.id === el.getAttribute('data-p2-detail'));
                if (prop) openPropDetailModal(prop, 'p2_catalog');
            });
        });

        listEl.querySelectorAll('[data-p2-top3]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const pid = btn.getAttribute('data-p2-top3');
                if (state.basketDraftIds.includes(pid)) {
                    state.basketDraftIds = state.basketDraftIds.filter(x => x !== pid);
                } else {
                    if (state.basketDraftIds.length >= CFG.MAX_PANIER_COMMUNE) {
                        showToast('Votre Top 3 communal est limité à 3 propositions. Retirez-en une d’abord.', 'warning');
                        return;
                    }
                    state.basketDraftIds = [...state.basketDraftIds, pid];
                }
                renderPhase2View();
                await persistBasketOrderSilent();
            });
        });

        listEl.querySelectorAll('[data-p2-merge]').forEach(cb => {
            cb.addEventListener('change', () => {
                const pid = cb.getAttribute('data-p2-merge');
                if (cb.checked) state.p2MergeSelection.add(pid);
                else state.p2MergeSelection.delete(pid);
                renderPhase2View();
            });
        });

        const saveVoteDetail = (pid, delayMs = 0) => {
            const code = state.communeCodeByCommune[state.commune] || '';
            const parseVal = sel => {
                const el = listEl.querySelector(sel);
                if (!el || el.value === '') return null;
                return Math.max(0, parseInt(el.value, 10) || 0);
            };
            const pour = parseVal(`[data-p2-pour="${CSS.escape(pid)}"]`);
            const contre = parseVal(`[data-p2-contre="${CSS.escape(pid)}"]`);
            const abst = parseVal(`[data-p2-abst="${CSS.escape(pid)}"]`);
            const validePar = (document.getElementById('p2-valide-par')?.value || '').trim();

            const it = state.catalogItems.find(x => x.id === pid);
            if (it) {
                it.voix_commune_assemblee = pour;
                it.voix_commune_contre = contre;
                it.voix_commune_abstention = abst;
            }
            setP2SaveStatus('saving');

            if (state.p2VoteTimers[pid]) clearTimeout(state.p2VoteTimers[pid]);
            state.p2VoteTimers[pid] = setTimeout(async () => {
                delete state.p2VoteTimers[pid];
                try {
                    await API.setCommuneVoteDetail(state.commune, state.currentTheme, code, pid, pour, contre, abst, validePar);
                    renderPhase2View();
                    setP2SaveStatus('saved');
                    if (delayMs === 0) showToast('Voix enregistrées.', 'success');
                } catch (err) {
                    setP2SaveStatus('error');
                    showToast(err.message, 'error');
                }
            }, delayMs);
        };

        listEl.querySelectorAll('[data-p2-save-votes]').forEach(btn => {
            btn.addEventListener('click', () => {
                const pid = btn.getAttribute('data-p2-save-votes');
                if (pid) saveVoteDetail(pid, 0);
            });
        });

        listEl.querySelectorAll('[data-p2-step-pid]').forEach(btn => {
            btn.addEventListener('click', () => {
                const pid = btn.getAttribute('data-p2-step-pid');
                const field = btn.getAttribute('data-p2-step-field');
                const delta = parseInt(btn.getAttribute('data-p2-step-delta'), 10) || 0;
                const inp = listEl.querySelector(`[data-p2-${field}="${CSS.escape(pid)}"]`);
                if (!inp) return;
                const cur = inp.value === '' ? 0 : (parseInt(inp.value, 10) || 0);
                inp.value = String(Math.max(0, cur + delta));
                saveVoteDetail(pid, 350);
            });
        });
    }

    async function persistBasketOrderSilent() {
        const code = state.communeCodeByCommune[state.commune] || '';
        if (!code) return;
        const validePar = (document.getElementById('p2-valide-par')?.value || '').trim() || (state.elu ? `${state.elu.prenom} ${state.elu.nom}` : 'Conseil municipal');
        try {
            setP2SaveStatus('saving');
            await API.saveCommuneBasket(state.commune, state.currentTheme, code, state.basketDraftIds, validePar);
            setP2SaveStatus('saved');
            await refreshUserOverview();
            showToast(`Top 3 communal enregistré (${state.basketDraftIds.length}/3).`, 'success');
        } catch (err) {
            setP2SaveStatus('error');
            showToast(err.message, 'error');
        }
    }

    // --- HUB PHASES 4 & 5 : Top 3 retenu (lecture seule en Étape 4 / Plan de mandat en Étape 5) ---
    async function loadPhase45View(phase) {
        const banner = document.getElementById('p45-banner');
        const listEl = document.getElementById('p45-items-list');
        if (!banner || !listEl) return;

        if (phase === 4) {
            banner.innerHTML = `
                <div class="p-4 sm:p-5 rounded-2xl bg-sky-50 border border-sky-200 flex items-start gap-3">
                    <div class="text-2xl shrink-0">🛠️</div>
                    <div>
                        <div class="text-xs font-extrabold uppercase tracking-wider text-sky-800">Étape 4 · Analyse technicien en cours</div>
                        <div class="text-sm font-bold text-slate-900 mt-0.5">Voici les actions retenues par la commission sur cette thématique.</div>
                        <div class="text-xs text-slate-600 mt-0.5">Les avis techniques (compétence EPCI, cohérence financière, décision) sont en cours d’instruction et seront publiés à l’Étape 5.</div>
                    </div>
                </div>
            `;
        } else {
            banner.innerHTML = `
                <div class="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-rose-50 to-amber-50/70 border border-rose-200 flex items-start gap-3">
                    <div class="text-2xl shrink-0">🎯</div>
                    <div>
                        <div class="text-xs font-extrabold uppercase tracking-wider text-rose-800">Étape 5 · Plan de mandat définitif 2026–2032</div>
                        <div class="text-sm font-bold text-slate-900 mt-0.5">Les 3 axes définitifs retenus sur cette thématique (avec analyse technicien).</div>
                    </div>
                </div>
            `;
        }

        listEl.innerHTML = '<div class="py-8 text-center text-sm text-slate-600">Chargement des axes retenus...</div>';
        try {
            const data = await API.getCommissionPublicTop3(state.currentTheme);
            const items = (data && data.items) ? data.items : [];
            const nonRetenues = (data && data.non_retenues) ? data.non_retenues : [];

            const itemsHtml = items.length === 0
                ? '<div class="p-6 rounded-2xl bg-white border border-dashed border-slate-300 text-center text-sm text-slate-600">Aucun axe retenu en Top 3 sur cette commission pour le moment.</div>'
                : items.map((p, idx) => {
                    const enjeux = (p.enjeux_servis && p.enjeux_servis.length) ? p.enjeux_servis.join(', ') : '';
                    const hasTech = phase === 5 && (p.decision || p.est_competence || p.coherent_financier || enjeux || p.commentaire);
                    return `
                        <div class="p-5 rounded-2xl bg-white border-2 ${phase === 5 ? 'border-rose-200' : 'border-sky-200'} shadow-sm space-y-3">
                            <div class="flex flex-wrap items-start justify-between gap-3">
                                <div class="space-y-1 flex-1 min-w-0">
                                    <div class="flex flex-wrap items-center gap-1.5">
                                        <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-slate-900">⭐ Axe #${p.rang_commission || (idx + 1)}</span>
                                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-900">${p.communes_count || 0} commune(s)</span>
                                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">${escapeHtml(p.cout_investissement)}</span>
                                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800">${escapeHtml(p.echeance)}</span>
                                    </div>
                                    <h4 class="text-base sm:text-lg font-extrabold text-slate-900">${escapeHtml(p.intitule)}</h4>
                                    <p class="text-xs sm:text-sm text-slate-600">${escapeHtml(p.description)}</p>
                                </div>
                                <button type="button" data-p45-detail="${escapeHtml(p.id)}" class="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 shrink-0">Fiche complète</button>
                            </div>
                            ${hasTech ? `
                                <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                                    <div><span class="text-slate-500">Compétence EPCI :</span> <strong>${escapeHtml(p.est_competence || '—')}</strong></div>
                                    <div><span class="text-slate-500">Cohérence fin. :</span> <strong>${escapeHtml(p.coherent_financier || '—')}</strong></div>
                                    <div><span class="text-slate-500">Décision :</span> <strong class="text-emerald-700">${escapeHtml(p.decision || '—')}</strong></div>
                                    <div><span class="text-slate-500">Enjeux :</span> <strong>${escapeHtml(enjeux || '—')}</strong></div>
                                    ${p.indicateurs_valides ? `<div class="sm:col-span-2 lg:col-span-4"><span class="text-slate-500">Indicateurs validés :</span> <strong>${escapeHtml(p.indicateurs_valides)}</strong></div>` : ''}
                                    ${p.commentaire ? `<div class="sm:col-span-2 lg:col-span-4 text-slate-700"><span class="text-slate-500">Avis technicien :</span> ${escapeHtml(p.commentaire)}</div>` : ''}
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('');

            const nonRetenuesHtml = (phase === 5 && nonRetenues.length > 0) ? `
                <details class="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                    <summary class="cursor-pointer text-xs sm:text-sm font-extrabold text-slate-700 select-none">
                        📋 Propositions non retenues à l’analyse technique (${nonRetenues.length}) — voir les motifs
                    </summary>
                    <div class="mt-3 space-y-2.5">
                        ${nonRetenues.map(nr => `
                            <div class="p-3.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1.5">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <strong class="text-sm text-slate-900">${escapeHtml(nr.intitule)}</strong>
                                    ${nr.decision ? `<span class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 font-bold border border-rose-200">${escapeHtml(nr.decision)}</span>` : ''}
                                </div>
                                <div class="flex flex-wrap gap-3 text-slate-600">
                                    ${nr.est_competence ? `<span>Compétence EPCI : <strong>${escapeHtml(nr.est_competence)}</strong></span>` : ''}
                                    ${nr.coherent_financier ? `<span>Cohérence financière : <strong>${escapeHtml(nr.coherent_financier)}</strong></span>` : ''}
                                </div>
                                ${nr.commentaire ? `<div class="text-slate-700">Motif / avis technicien : ${escapeHtml(nr.commentaire)}</div>` : ''}
                            </div>
                        `).join('')}
                    </div>
                </details>
            ` : '';

            listEl.innerHTML = itemsHtml + nonRetenuesHtml;

            listEl.querySelectorAll('[data-p45-detail]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const prop = items.find(x => x.id === btn.getAttribute('data-p45-detail'));
                    if (prop) openPropDetailModal(prop, phase === 5 ? 'p5_plan' : 'p4_public');
                });
            });
        } catch (err) {
            listEl.innerHTML = `<div class="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center text-sm text-rose-700">${escapeHtml(err.message)}</div>`;
        }
    }

    // --- HUB PHASE 3 : Séance Commission EPCI (cloisonnée par commission + code commission) ---
    async function loadPhase3View(silent = false) {
        const code = state.commissionCodeByTheme[state.currentTheme] || '';
        const gate = document.getElementById('p3-code-gate');
        const ws = document.getElementById('p3-workspace');
        const th = CFG.getThemeById(state.currentTheme);
        document.getElementById('p3-gate-theme').textContent = `${th.icon} ${th.label}`;

        if (!code) {
            stopCommissionPolling();
            gate.classList.remove('hidden');
            ws.classList.add('hidden');
            document.getElementById('p3-code-input').value = '';
            return;
        }

        gate.classList.add('hidden');
        ws.classList.remove('hidden');
        const listEl = document.getElementById('p3-items-list');
        if (!silent) listEl.innerHTML = '<div class="text-sm text-slate-600 py-8 text-center">Chargement des Top 3 communaux de la commission...</div>';

        try {
            state.commissionData = await API.getCommissionSession(state.currentTheme, state.elu.id, code);
            renderPhase3View();
            stopCommissionPolling();
            if (state.commissionData.live_open) {
                state.commissionPollTimer = setInterval(() => loadPhase3View(true), 6000);
            }
        } catch (err) {
            if (/code/i.test(err.message)) {
                delete state.commissionCodeByTheme[state.currentTheme];
                gate.classList.remove('hidden');
                ws.classList.add('hidden');
            } else {
                listEl.innerHTML = `<div class="text-sm text-rose-600 py-6 text-center">${escapeHtml(err.message)}</div>`;
            }
            if (!silent) showToast(err.message, 'error');
        }
    }

    function renderPhase3View() {
        const isClosedPhase4 = Number(state.commissionData.phase) === 4;
        const live = !isClosedPhase4 && Boolean(state.commissionData.live_open);
        const banner = document.getElementById('p3-live-banner');
        banner.className = isClosedPhase4
            ? 'p-4 rounded-2xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4'
            : live
                ? 'p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4'
                : 'p-4 rounded-2xl bg-slate-100 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4';
        banner.innerHTML = isClosedPhase4
            ? `<div><div class="text-xs font-extrabold text-sky-800 uppercase tracking-wider">🔒 Votes en commission clos · Étape 4 en cours</div><div class="text-sm font-bold text-slate-800">Le vote de cette commission est clôturé. Les actions retenues sont en cours d’arbitrage technique par les services de la CCMVR.</div></div>`
            : live
                ? `<div><div class="text-xs font-extrabold text-rose-600 uppercase tracking-wider">🔴 Vote smartphone en direct ouvert</div><div class="text-sm font-bold text-slate-800">Les membres peuvent voter depuis leur téléphone ou l’animateur peut saisir le vote à main levée ci-dessous.</div></div>`
                : `<div><div class="text-xs font-extrabold text-slate-600 uppercase tracking-wider">Atelier Commission EPCI</div><div class="text-sm text-slate-700">Seules les actions retenues dans le Top 3 d’au moins une commune (+ actions créées en commission) sont affichées ici.</div></div>`;

        document.getElementById('btn-p3-create-action').classList.toggle('hidden', isClosedPhase4);
        document.getElementById('btn-p3-sort-votes').classList.toggle('hidden', isClosedPhase4);

        const items = state.commissionData.items || [];
        const top3Items = items
            .filter(x => x.retenue_top3)
            .sort((a, b) => (Number(a.rang_commission || 99) - Number(b.rang_commission || 99)));
        const top3Count = top3Items.length;
        document.getElementById('p3-top3-count').textContent = `${top3Count} / 3`;
        document.getElementById('p3-top3-box-count').textContent = `${top3Count} / 3`;

        const top3ListEl = document.getElementById('p3-top3-list');
        if (top3Items.length === 0) {
            top3ListEl.innerHTML = '<div class="text-xs text-slate-600 italic py-2">Aucune action sélectionnée dans le Top 3 pour le moment.</div>';
        } else {
            top3ListEl.innerHTML = top3Items.map((p, idx) => {
                const pour = p.voix_pour_manuel !== null && p.voix_pour_manuel !== undefined ? p.voix_pour_manuel : p.smart_pour;
                const contre = p.voix_contre_manuel !== null && p.voix_contre_manuel !== undefined ? p.voix_contre_manuel : p.smart_contre;
                return `
                    <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-white border border-amber-300 shadow-sm">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="w-7 h-7 rounded-full bg-ccmvr_orange text-white text-xs font-extrabold flex items-center justify-center shrink-0">#${idx + 1}</span>
                            <div class="min-w-0">
                                <div class="font-bold text-sm text-slate-900 truncate">${escapeHtml(p.intitule)}</div>
                                <div class="text-xs text-slate-500">${p.communes_count} commune(s) · 👍 ${pour} / 👎 ${contre}${isClosedPhase4 && p.decision ? ` · ${escapeHtml(p.decision)}` : ''}</div>
                            </div>
                        </div>
                        ${isClosedPhase4 ? '' : `
                        <div class="flex items-center gap-1 shrink-0">
                            ${idx > 0 ? `<button type="button" data-p3-up="${idx}" class="px-2 py-1 rounded bg-slate-50 border border-slate-200 text-xs font-bold" title="Monter">↑</button>` : ''}
                            ${idx < top3Items.length - 1 ? `<button type="button" data-p3-down="${idx}" class="px-2 py-1 rounded bg-slate-50 border border-slate-200 text-xs font-bold" title="Descendre">↓</button>` : ''}
                            <button type="button" data-p3-remove-top3="${escapeHtml(p.id)}" class="px-2 py-1 rounded bg-rose-100 text-rose-700 text-xs font-bold" title="Retirer du Top 3">✕</button>
                        </div>`}
                    </div>
                `;
            }).join('');
        }

        const mergeBar = document.getElementById('p3-merge-bar');
        mergeBar.classList.toggle('hidden', isClosedPhase4 || state.p3MergeSelection.size < 2);
        document.getElementById('p3-merge-count').textContent = state.p3MergeSelection.size;

        const listEl = document.getElementById('p3-items-list');
        if (items.length === 0) {
            listEl.innerHTML = '<div class="p-6 rounded-2xl bg-white border border-dashed border-slate-300 text-sm text-slate-600 italic text-center">Aucune action remontée par les communes sur cette thématique pour le moment.</div>';
            return;
        }

        listEl.innerHTML = items.map((p, idx) => {
            const pour = p.voix_pour_manuel !== null && p.voix_pour_manuel !== undefined ? p.voix_pour_manuel : p.smart_pour;
            const contre = p.voix_contre_manuel !== null && p.voix_contre_manuel !== undefined ? p.voix_contre_manuel : p.smart_contre;
            const abst = p.voix_abstention_manuel !== null && p.voix_abstention_manuel !== undefined ? p.voix_abstention_manuel : p.smart_abstention;
            const totalV = Math.max(1, Number(pour || 0) + Number(contre || 0) + Number(abst || 0));
            const checkedMerge = state.p3MergeSelection.has(p.id);
            const top3OrderIdx = p.retenue_top3 ? top3Items.findIndex(x => x.id === p.id) + 1 : null;

            return `
                <div class="p-4 sm:p-5 rounded-2xl bg-white border-2 ${p.retenue_top3 ? 'border-amber-400 shadow-md' : 'border-slate-200'} space-y-3">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                        <div class="flex items-start gap-2.5 min-w-0 flex-1">
                            ${isClosedPhase4 ? '' : `<input type="checkbox" data-p3-merge="${escapeHtml(p.id)}" ${checkedMerge ? 'checked' : ''}
                                title="Sélectionner pour regrouper en commission"
                                class="mt-1 w-4 h-4 accent-indigo-900 shrink-0 cursor-pointer">`}
                            <div class="min-w-0">
                                <div class="flex flex-wrap items-center gap-1.5 mb-1">
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-indigo-900 text-white">#${idx + 1} · ${p.communes_count} commune(s)/14</span>
                                    ${Number(p.origine_phase) === 3 ? '<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900">Créée en commission</span>' : ''}
                                    ${p.retenue_top3 ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-slate-900">⭐ Top #${top3OrderIdx || ''} Commission</span>` : ''}
                                    ${isClosedPhase4 && p.decision ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">${escapeHtml(p.decision)}</span>` : ''}
                                </div>
                                <h4 class="font-extrabold text-base text-slate-900">${escapeHtml(p.intitule)}</h4>
                            </div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                            <button type="button" data-p3-detail="${escapeHtml(p.id)}" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50">Fiche</button>
                            ${isClosedPhase4 ? '' : `
                            <button type="button" data-p3-top3="${escapeHtml(p.id)}"
                                class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold border-2 ${p.retenue_top3 ? 'bg-amber-400 border-amber-500 text-slate-900' : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400'}">
                                ${p.retenue_top3 ? '⭐ Top 3' : '☆ Retenir Top 3'}
                            </button>`}
                        </div>
                    </div>

                    <p class="text-xs text-slate-600 line-clamp-2">${escapeHtml(p.description)}</p>
                    ${(p.communes_list && p.communes_list.length) ? `
                        <div class="flex flex-wrap gap-1">
                            ${p.communes_list.map(c => `<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-900">${escapeHtml(c)}</span>`).join('')}
                        </div>
                    ` : ''}

                    <!-- Votes à main levée & smartphone -->
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                        <div class="lg:col-span-5 space-y-1">
                            <div class="flex items-center gap-3 text-xs font-bold">
                                <span class="text-emerald-700">👍 Pour : ${pour}</span>
                                <span class="text-rose-600">👎 Contre : ${contre}</span>
                                <span class="text-slate-500">⚪ Abst. : ${abst}</span>
                            </div>
                            <div class="w-full h-2 rounded-full bg-slate-200 overflow-hidden flex">
                                <div style="width:${(Number(pour || 0) / totalV) * 100}%" class="bg-emerald-500"></div>
                                <div style="width:${(Number(contre || 0) / totalV) * 100}%" class="bg-rose-500"></div>
                                <div style="width:${(Number(abst || 0) / totalV) * 100}%" class="bg-slate-400"></div>
                            </div>
                        </div>
                        ${isClosedPhase4 ? '<div class="lg:col-span-7 text-xs font-semibold text-sky-800 lg:text-right">Votes clôturés</div>' : `
                        <div class="lg:col-span-7 flex flex-wrap items-center gap-2 text-xs">
                            <span class="font-bold text-slate-600">✋ Main levée :</span>
                            <input type="number" min="0" placeholder="Pour" data-p3-pour="${escapeHtml(p.id)}" value="${p.voix_pour_manuel ?? ''}" class="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white">
                            <input type="number" min="0" placeholder="Contre" data-p3-contre="${escapeHtml(p.id)}" value="${p.voix_contre_manuel ?? ''}" class="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white">
                            <input type="number" min="0" placeholder="Abst." data-p3-abst="${escapeHtml(p.id)}" value="${p.voix_abstention_manuel ?? ''}" class="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white">
                            <button type="button" data-p3-save="${escapeHtml(p.id)}" class="px-3 py-1.5 rounded-lg bg-indigo-900 hover:bg-indigo-800 text-white font-bold">💾 Enregistrer les voix</button>
                            ${live ? `
                            <div class="flex items-center gap-1 ml-auto">
                                <button type="button" data-cast-vote="pour" data-prop-id="${escapeHtml(p.id)}" class="px-2.5 py-1 rounded-lg text-xs font-bold border ${p.my_vote === 'pour' ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-emerald-200 text-emerald-700'}">👍</button>
                                <button type="button" data-cast-vote="contre" data-prop-id="${escapeHtml(p.id)}" class="px-2.5 py-1 rounded-lg text-xs font-bold border ${p.my_vote === 'contre' ? 'bg-rose-600 border-rose-600 text-white' : 'bg-white border-rose-200 text-rose-700'}">👎</button>
                                <button type="button" data-cast-vote="abstention" data-prop-id="${escapeHtml(p.id)}" class="px-2.5 py-1 rounded-lg text-xs font-bold border ${p.my_vote === 'abstention' ? 'bg-slate-700 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-600'}">⚪</button>
                            </div>` : ''}
                        </div>`}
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

        listEl.querySelectorAll('[data-p3-merge]').forEach(cb => {
            cb.addEventListener('change', () => {
                const pid = cb.getAttribute('data-p3-merge');
                if (cb.checked) state.p3MergeSelection.add(pid);
                else state.p3MergeSelection.delete(pid);
                renderPhase3View();
            });
        });

        const saveP3Arb = async (pid, retenueTop3) => {
            const code = state.commissionCodeByTheme[state.currentTheme] || '';
            const intOrNull = sel => {
                const el = document.querySelector(sel);
                return el && el.value !== '' ? parseInt(el.value, 10) : null;
            };
            const valStr = sel => {
                const el = document.querySelector(sel);
                return el ? el.value : '';
            };
            const cur = items.find(x => x.id === pid) || {};
            try {
                await API.commissionSaveArbitrage({
                    thematique: state.currentTheme,
                    code,
                    proposition_id: pid,
                    voix_pour: intOrNull(`[data-p3-pour="${CSS.escape(pid)}"]`),
                    voix_contre: intOrNull(`[data-p3-contre="${CSS.escape(pid)}"]`),
                    voix_abstention: intOrNull(`[data-p3-abst="${CSS.escape(pid)}"]`),
                    retenue_top3: retenueTop3,
                    est_competence: cur.est_competence || '',
                    enjeux_servis: cur.enjeux_servis || [],
                    coherent_financier: cur.coherent_financier || '',
                    decision: cur.decision || '',
                    indicateurs_valides: cur.indicateurs_valides || '',
                    commentaire: cur.commentaire || ''
                });
                showToast('Vote commission enregistré.', 'success');
                await Promise.all([loadPhase3View(true), refreshUserOverview()]);
            } catch (err) {
                showToast(err.message, 'error');
            }
        };

        listEl.querySelectorAll('[data-p3-top3]').forEach(btn => btn.addEventListener('click', () => {
            const pid = btn.getAttribute('data-p3-top3');
            const cur = items.find(x => x.id === pid);
            const nextTop3 = !(cur && cur.retenue_top3);
            if (nextTop3 && top3Count >= 3) {
                showToast('3 actions sont déjà retenues en Top 3 pour cette commission.', 'warning');
                return;
            }
            saveP3Arb(pid, nextTop3);
        }));

        listEl.querySelectorAll('[data-p3-save]').forEach(btn => btn.addEventListener('click', () => {
            const pid = btn.getAttribute('data-p3-save');
            const cur = items.find(x => x.id === pid);
            saveP3Arb(pid, Boolean(cur && cur.retenue_top3));
        }));

        const reorderTop3 = async (orderedIds) => {
            const code = state.commissionCodeByTheme[state.currentTheme] || '';
            try {
                await API.commissionReorderTop3(state.currentTheme, code, orderedIds);
                await loadPhase3View(true);
            } catch (err) {
                showToast(err.message, 'error');
            }
        };
        top3ListEl.querySelectorAll('[data-p3-up]').forEach(btn => btn.addEventListener('click', () => {
            const i = Number(btn.getAttribute('data-p3-up'));
            const ids = top3Items.map(x => x.id);
            [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
            reorderTop3(ids);
        }));
        top3ListEl.querySelectorAll('[data-p3-down]').forEach(btn => btn.addEventListener('click', () => {
            const i = Number(btn.getAttribute('data-p3-down'));
            const ids = top3Items.map(x => x.id);
            [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]];
            reorderTop3(ids);
        }));
        top3ListEl.querySelectorAll('[data-p3-remove-top3]').forEach(btn => btn.addEventListener('click', () => {
            saveP3Arb(btn.getAttribute('data-p3-remove-top3'), false);
        }));

        listEl.querySelectorAll('[data-cast-vote]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const pid = btn.getAttribute('data-prop-id');
                const vote = btn.getAttribute('data-cast-vote');
                const code = state.commissionCodeByTheme[state.currentTheme] || '';
                try {
                    const res = await API.castCommissionVote(state.elu.id, pid, vote, code);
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

    // --- Modale Animateur partagée : Créer une action ou Regrouper/Fusionner (Étapes 2 & 3) ---
    function openAnimateurActionModal(phase, sourceIds = []) {
        state.animModalContext = { phase, sourceIds };
        const th = CFG.getThemeById(state.currentTheme);
        document.getElementById('anim-modal-context').textContent = phase === 2
            ? `Conseil municipal · ${state.commune} · ${th.label}`
            : `Commission EPCI · ${th.label}`;
        document.getElementById('anim-modal-title').textContent = sourceIds.length >= 2
            ? 'Regrouper des actions similaires en 1 action'
            : 'Créer une nouvelle action émergente';

        const pool = phase === 2 ? (state.catalogItems || []) : ((state.commissionData && state.commissionData.items) || []);
        const sources = sourceIds.map(id => pool.find(x => x.id === id)).filter(Boolean);

        const srcWrap = document.getElementById('anim-merge-sources-wrap');
        const srcList = document.getElementById('anim-merge-sources-list');
        if (sources.length >= 2) {
            srcWrap.classList.remove('hidden');
            srcList.innerHTML = sources.map(s => `<li><strong>${escapeHtml(s.intitule)}</strong></li>`).join('');
        } else {
            srcWrap.classList.add('hidden');
            srcList.innerHTML = '';
        }

        const first = sources[0] || null;
        const parsed = first ? CFG.parseBesoinPublics(first.besoin_publics) : null;
        document.getElementById('anim-intitule').value = first ? first.intitule : '';
        document.getElementById('anim-description').value = sources.length >= 2
            ? sources.map(s => s.description).join('\n\n')
            : (first ? first.description : '');
        document.getElementById('anim-public').value = (parsed && CFG.PUBLICS_CIBLES.includes(parsed.publicCible)) ? parsed.publicCible : CFG.PUBLICS_CIBLES[0];
        document.getElementById('anim-besoin').value = (parsed && CFG.BESOINS_TYPES.includes(parsed.typeBesoin)) ? parsed.typeBesoin : CFG.BESOINS_TYPES[0];
        document.getElementById('anim-portee').value = first ? first.portee_communes : (phase === 3 ? 'toutes_communes' : 'notre_commune');
        document.getElementById('anim-invest').value = first ? first.cout_investissement : CFG.COUT_INVESTISSEMENT[0].value;
        document.getElementById('anim-fonct').value = first ? first.cout_fonctionnement : CFG.COUT_FONCTIONNEMENT[0].value;
        document.getElementById('anim-echeance').value = first ? first.echeance : CFG.ECHEANCES[1].value;
        document.getElementById('anim-voix').value = '';
        document.getElementById('anim-financements').value = first ? (first.financements || '') : '';
        document.getElementById('anim-indicateurs').value = first ? (first.indicateurs || '') : '';

        document.getElementById('animateur-action-modal').classList.add('active');
    }

    async function submitAnimateurActionModal(e) {
        e.preventDefault();
        if (!state.animModalContext) return;
        const { phase, sourceIds } = state.animModalContext;
        const intitule = document.getElementById('anim-intitule').value.trim();
        const description = document.getElementById('anim-description').value.trim();
        const pub = document.getElementById('anim-public').value;
        const bes = document.getElementById('anim-besoin').value;
        if (!intitule || !description) {
            showToast('Veuillez renseigner l’intitulé et la description.', 'warning');
            return;
        }
        const btn = document.getElementById('btn-submit-anim-modal');
        const prev = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = 'Enregistrement...';
        try {
            const payload = {
                thematique: state.currentTheme,
                elu_id: state.elu ? state.elu.id : null,
                intitule,
                description,
                besoin_publics: `Public : ${pub} | Besoin : ${bes}`,
                portee_communes: document.getElementById('anim-portee').value,
                communes_concernees: phase === 2 ? [state.commune] : [],
                cout_investissement: document.getElementById('anim-invest').value,
                cout_fonctionnement: document.getElementById('anim-fonct').value,
                financements: document.getElementById('anim-financements').value.trim(),
                acteurs_associer: ['Communes'],
                acteurs_autres: '',
                echeance: document.getElementById('anim-echeance').value,
                indicateurs: document.getElementById('anim-indicateurs').value.trim(),
                source_ids: sourceIds
            };
            const voixVal = document.getElementById('anim-voix').value;

            if (phase === 2) {
                payload.commune = state.commune;
                payload.code = state.communeCodeByCommune[state.commune] || '';
                payload.voix_assemblee = voixVal;
                await API.communeCreateOrMergeAction(payload);
                state.p2MergeSelection.clear();
                document.getElementById('animateur-action-modal').classList.remove('active');
                showToast(sourceIds.length >= 2 ? 'Propositions regroupées en 1 action communale !' : 'Nouvelle action communale ajoutée !', 'success');
                await Promise.all([loadPhase2View(), refreshUserOverview()]);
            } else {
                payload.code = state.commissionCodeByTheme[state.currentTheme] || '';
                payload.voix_pour = voixVal;
                await API.commissionCreateOrMergeAction(payload);
                state.p3MergeSelection.clear();
                document.getElementById('animateur-action-modal').classList.remove('active');
                showToast(sourceIds.length >= 2 ? 'Actions regroupées en commission !' : 'Nouvelle action ajoutée en commission !', 'success');
                await Promise.all([loadPhase3View(), refreshUserOverview()]);
            }
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = prev;
        }
    }

    // --- Modal Détail Proposition (anonymisée en P2, communes visibles en P3) ---
    function openPropDetailModal(p, context) {
        state.detailProp = { prop: p, context };
        document.getElementById('detail-intitule').textContent = p.intitule;
        document.getElementById('detail-badges').innerHTML = `
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900">${escapeHtml(p.echeance)}</span>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900">Invest. : ${escapeHtml(p.cout_investissement)}</span>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">Fonct. : ${escapeHtml(p.cout_fonctionnement)}</span>
            ${context === 'p1_mine' ? '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Ma proposition</span>' : ''}
            ${context === 'p2_catalog' ? '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">Proposition anonyme de la commune</span>' : ''}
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
        if (context === 'p5_plan' && (p.decision || p.est_competence || p.coherent_financier || p.commentaire || (p.enjeux_servis && p.enjeux_servis.length))) {
            const enjeux = (p.enjeux_servis && p.enjeux_servis.length) ? p.enjeux_servis.join(', ') : '—';
            bar.classList.remove('hidden');
            bar.innerHTML = `
                <div class="w-full space-y-1.5 text-xs">
                    <div class="font-extrabold uppercase tracking-wider text-sky-900">🛠️ Analyse technicien CCMVR</div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <div>Compétence EPCI : <strong>${escapeHtml(p.est_competence || '—')}</strong></div>
                        <div>Cohérence financière : <strong>${escapeHtml(p.coherent_financier || '—')}</strong></div>
                        <div>Décision : <strong class="text-emerald-700">${escapeHtml(p.decision || '—')}</strong></div>
                        <div>Enjeux : <strong>${escapeHtml(enjeux)}</strong></div>
                    </div>
                    ${p.indicateurs_valides ? `<div>Indicateurs validés : <strong>${escapeHtml(p.indicateurs_valides)}</strong></div>` : ''}
                    ${p.commentaire ? `<div>Avis : ${escapeHtml(p.commentaire)}</div>` : ''}
                </div>
            `;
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

    // --- Modal Formulaire 3 étapes (Nouvelle proposition ou Édition en Phase 1) ---
    async function openAddPropositionModal() {
        if (state.p1Mine.length >= CFG.MAX_PROPOSITIONS_PAR_ELU) {
            showToast('Vous avez atteint le maximum de 3 propositions sur cette thématique.', 'warning');
            return;
        }
        state.editingPropId = null;
        document.getElementById('prop-modal-title').textContent = 'Proposer une action';
        document.getElementById('btn-prop-submit').textContent = 'Déposer l’idée ✓';
        const theme = CFG.getThemeById(state.currentTheme);
        document.getElementById('prop-modal-theme-label').textContent = `${theme.icon} ${theme.label}`;
        resetPropModalFields();
        restoreFormDraftIfPresent();
        renderPropFormControls();
        showPropStep(state.propStep);
        document.getElementById('prop-modal').classList.add('active');
    }

    function openEditPropositionModal(prop) {
        state.editingPropId = prop.id;
        const theme = CFG.getThemeById(state.currentTheme);
        document.getElementById('prop-modal-theme-label').textContent = `${theme.icon} ${theme.label}`;
        document.getElementById('prop-modal-title').textContent = 'Modifier ma proposition';
        document.getElementById('btn-prop-submit').textContent = 'Enregistrer les modifications ✓';
        resetPropModalFields();
        document.getElementById('prop-draft-banner').classList.add('hidden');

        document.getElementById('prop-intitule').value = prop.intitule || '';
        document.getElementById('prop-intitule-count').textContent = `${(prop.intitule || '').length}/80`;
        document.getElementById('prop-description').value = prop.description || '';

        const parsed = CFG.parseBesoinPublics(prop.besoin_publics);
        const pubSel = document.getElementById('prop-public-select');
        const besSel = document.getElementById('prop-besoin-select');
        if (CFG.PUBLICS_CIBLES.includes(parsed.publicCible)) {
            pubSel.value = parsed.publicCible;
            document.getElementById('prop-public-autre').classList.add('hidden');
        } else {
            pubSel.value = 'Autre (préciser)';
            document.getElementById('prop-public-autre').value = parsed.publicCible;
            document.getElementById('prop-public-autre').classList.remove('hidden');
        }
        if (CFG.BESOINS_TYPES.includes(parsed.typeBesoin)) {
            besSel.value = parsed.typeBesoin;
            document.getElementById('prop-besoin-autre').classList.add('hidden');
        } else {
            besSel.value = 'Autre (préciser)';
            document.getElementById('prop-besoin-autre').value = parsed.typeBesoin;
            document.getElementById('prop-besoin-autre').classList.remove('hidden');
        }
        document.getElementById('prop-besoin-precision').value = parsed.precision || '';

        state.propDraft.portee_communes = prop.portee_communes || 'notre_commune';
        state.propDraft.communes_concernees = Array.isArray(prop.communes_concernees) ? [...prop.communes_concernees] : [];
        state.propDraft.cout_investissement = prop.cout_investissement || '';
        state.propDraft.cout_fonctionnement = prop.cout_fonctionnement || '';
        document.getElementById('prop-financements').value = prop.financements || '';
        state.propDraft.acteurs_associer = Array.isArray(prop.acteurs_associer) ? [...prop.acteurs_associer] : [];
        document.getElementById('prop-acteurs-autres').value = prop.acteurs_autres || '';
        state.propDraft.echeance = prop.echeance || '';
        document.getElementById('prop-indicateurs').value = prop.indicateurs || '';

        renderPropFormControls();
        showPropStep(1);
        document.getElementById('prop-modal').classList.add('active');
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

            const payload = {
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
            };

            if (state.editingPropId) {
                await API.updateMyProposition({ ...payload, proposition_id: state.editingPropId });
                state.editingPropId = null;
                document.getElementById('prop-modal').classList.remove('active');
                showToast('Proposition mise à jour !', 'success');
            } else {
                await API.addProposition(payload);
                document.getElementById('prop-modal').classList.remove('active');
                clearFormDraftLocal();
                if (typeof window.confetti === 'function') {
                    window.confetti({ particleCount: 70, spread: 65, origin: { y: 0.65 } });
                }
                showToast('Proposition déposée dans votre boîte à idées !', 'success');
            }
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
        document.getElementById('btn-themes-tab-constellation').addEventListener('click', () => setThemesPlanTab('constellation'));
        document.getElementById('btn-themes-tab-timeline').addEventListener('click', () => setThemesPlanTab('timeline'));
        document.getElementById('btn-tl-mode-road').addEventListener('click', () => setTimelineDisplayMode('road'));
        document.getElementById('btn-tl-mode-cols').addEventListener('click', () => setTimelineDisplayMode('cols'));
        document.getElementById('timeline-search-input').addEventListener('input', e => {
            state.timelineSearch = e.target.value || '';
            renderMandatTimeline();
        });
        document.getElementById('btn-print-timeline').addEventListener('click', printMandatTimeline);

        document.getElementById('btn-open-my-summary').addEventListener('click', openMySummaryModal);
        document.getElementById('btn-close-summary').addEventListener('click', () => document.getElementById('summary-modal').classList.remove('active'));
        document.getElementById('btn-finish-survey').addEventListener('click', openMerciScreen);

        document.getElementById('btn-back-to-themes').addEventListener('click', async () => {
            await refreshUserOverview();
            goToStep('step-themes');
            renderConstellation();
        });

        // Peupler listes déroulantes modale Animateur
        const animPub = document.getElementById('anim-public');
        const animBes = document.getElementById('anim-besoin');
        const animPor = document.getElementById('anim-portee');
        const animInv = document.getElementById('anim-invest');
        const animFon = document.getElementById('anim-fonct');
        const animEch = document.getElementById('anim-echeance');
        if (animPub) animPub.innerHTML = CFG.PUBLICS_CIBLES.filter(v => v !== 'Autre (préciser)').map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
        if (animBes) animBes.innerHTML = CFG.BESOINS_TYPES.filter(v => v !== 'Autre (préciser)').map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
        if (animPor) animPor.innerHTML = CFG.PORTEE_OPTIONS.map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join('');
        if (animInv) animInv.innerHTML = CFG.COUT_INVESTISSEMENT.map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join('');
        if (animFon) animFon.innerHTML = CFG.COUT_FONCTIONNEMENT.map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join('');
        if (animEch) animEch.innerHTML = CFG.ECHEANCES.map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.value)}</option>`).join('');

        // Phase 1 events
        document.getElementById('btn-open-add-prop').addEventListener('click', openAddPropositionModal);

        // Phase 2 events (code communal + animateur)
        document.getElementById('p2-code-form').addEventListener('submit', async e => {
            e.preventDefault();
            const code = document.getElementById('p2-code-input').value.trim();
            if (!code) return;
            const btn = document.getElementById('p2-code-submit');
            btn.disabled = true;
            try {
                const ok = await API.verifyCommuneCode(state.commune, code);
                if (!ok) {
                    showToast(`Code d'accès invalide pour ${state.commune}.`, 'error');
                    return;
                }
                state.communeCodeByCommune[state.commune] = code;
                await loadPhase2View();
            } catch (err) {
                showToast(err.message, 'error');
            } finally {
                btn.disabled = false;
            }
        });
        document.getElementById('btn-p2-lock').addEventListener('click', () => {
            exitAllProjectorFullscreen();
            delete state.communeCodeByCommune[state.commune];
            state.p2MergeSelection.clear();
            loadPhase2View();
        });
        document.getElementById('btn-p2-fullscreen').addEventListener('click', () => {
            toggleProjectorFullscreen('p2-workspace', 'btn-p2-fullscreen', '🖥️ Plein écran');
        });
        document.getElementById('btn-p2-create-action').addEventListener('click', () => openAnimateurActionModal(2, []));
        document.getElementById('btn-p2-sort-votes').addEventListener('click', () => {
            state.catalogItems = [...state.catalogItems].sort((a, b) => Number(b.voix_commune_assemblee || 0) - Number(a.voix_commune_assemblee || 0));
            renderPhase2View();
            showToast('Idées classées par nombre de voix (décroissant).', 'info');
        });
        document.getElementById('btn-p2-clear-merge').addEventListener('click', () => {
            state.p2MergeSelection.clear();
            renderPhase2View();
        });
        document.getElementById('btn-p2-open-merge').addEventListener('click', () => {
            openAnimateurActionModal(2, Array.from(state.p2MergeSelection));
        });
        document.getElementById('p2-search-input').addEventListener('input', renderPhase2View);
        document.getElementById('p2-valide-par').addEventListener('change', persistBasketOrderSilent);

        // Phase 3 events (code commission + animateur)
        document.getElementById('p3-code-form').addEventListener('submit', async e => {
            e.preventDefault();
            const code = document.getElementById('p3-code-input').value.trim();
            if (!code) return;
            const btn = document.getElementById('p3-code-submit');
            btn.disabled = true;
            try {
                const ok = await API.verifyCommissionCode(state.currentTheme, code);
                if (!ok) {
                    showToast('Code d’accès invalide pour cette commission.', 'error');
                    return;
                }
                state.commissionCodeByTheme[state.currentTheme] = code;
                await loadPhase3View(false);
            } catch (err) {
                showToast(err.message, 'error');
            } finally {
                btn.disabled = false;
            }
        });
        document.getElementById('btn-p3-lock').addEventListener('click', () => {
            exitAllProjectorFullscreen();
            delete state.commissionCodeByTheme[state.currentTheme];
            state.p3MergeSelection.clear();
            loadPhase3View(false);
        });
        document.getElementById('btn-p3-fullscreen').addEventListener('click', () => {
            toggleProjectorFullscreen('p3-workspace', 'btn-p3-fullscreen', '🖥️ Plein écran');
        });
        document.getElementById('btn-p3-create-action').addEventListener('click', () => openAnimateurActionModal(3, []));
        document.getElementById('btn-p3-sort-votes').addEventListener('click', () => {
            const getPour = p => Number(p.voix_pour_manuel !== null && p.voix_pour_manuel !== undefined ? p.voix_pour_manuel : (p.smart_pour || 0));
            state.commissionData.items = [...(state.commissionData.items || [])].sort((a, b) => {
                if (Boolean(a.retenue_top3) !== Boolean(b.retenue_top3)) return a.retenue_top3 ? -1 : 1;
                if (a.retenue_top3 && b.retenue_top3) return Number(a.rang_commission || 99) - Number(b.rang_commission || 99);
                return getPour(b) - getPour(a) || Number(b.communes_count || 0) - Number(a.communes_count || 0);
            });
            renderPhase3View();
            showToast('Actions classées par nombre de voix Pour (Top 3 conservé en tête).', 'info');
        });
        document.getElementById('btn-p3-clear-merge').addEventListener('click', () => {
            state.p3MergeSelection.clear();
            renderPhase3View();
        });
        document.getElementById('btn-p3-open-merge').addEventListener('click', () => {
            openAnimateurActionModal(3, Array.from(state.p3MergeSelection));
        });
        document.getElementById('btn-p3-refresh').addEventListener('click', () => loadPhase3View(false));

        // Modale Animateur
        document.getElementById('btn-close-anim-modal').addEventListener('click', () => document.getElementById('animateur-action-modal').classList.remove('active'));
        document.getElementById('btn-cancel-anim-modal').addEventListener('click', () => document.getElementById('animateur-action-modal').classList.remove('active'));
        document.getElementById('anim-action-form').addEventListener('submit', submitAnimateurActionModal);

        // Détail proposition
        document.getElementById('btn-close-detail').addEventListener('click', () => document.getElementById('prop-detail-modal').classList.remove('active'));

        // Formulaire 3 étapes (auto-brouillon)
        document.getElementById('prop-intitule').addEventListener('input', e => {
            document.getElementById('prop-intitule-count').textContent = `${e.target.value.length}/80`;
            saveFormDraftLocal();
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
            'qr-modal', 'summary-modal', 'prop-detail-modal', 'prop-modal', 'animateur-action-modal',
            'admin-login-modal', 'admin-basket-modal', 'admin-merge-modal', 'admin-edit-modal', 'admin-reset-modal'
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
                'admin-reset-modal', 'admin-edit-modal', 'admin-merge-modal', 'admin-basket-modal',
                'animateur-action-modal', 'prop-modal', 'prop-detail-modal', 'summary-modal', 'qr-modal', 'admin-login-modal'
            ];
            for (const id of escPriorityIds) {
                const modal = document.getElementById(id);
                if (modal && modal.classList.contains('active')) {
                    modal.classList.remove('active');
                    return;
                }
            }
            exitAllProjectorFullscreen();
        });
    }

    return { init, showToast };
})();
