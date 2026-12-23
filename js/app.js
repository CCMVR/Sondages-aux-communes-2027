// Logique principale côté Public & Commissions — Démarche en 4 étapes (Plan-guide CCMVR 2026-2032, v5.0)
window.CCMVR_APP = (function () {
    const CFG = window.CCMVR_CONFIG;
    const API = window.CCMVR_API;
    const MAP_UI = window.CCMVR_MAP_UI;
    const { escapeHtml } = CFG;

    const VIEW_MODE_KEY = 'ccmvr_themes_view_mode_v1';

    const state = {
        accessMode: '', // '' | 'commune' | 'commission' | 'public_plan'
        commune: '',
        communeCode: '',
        rapporteur: '',
        commissionGlobalCode: '',
        phasesState: null,
        overviewByTheme: {},
        currentTheme: null,
        themesViewMode: localStorage.getItem(VIEW_MODE_KEY) || 'constellation',
        themesPlanTab: 'constellation',
        timelineItems: [],
        timelineFilterThemes: new Set(),
        timelineSearch: '',
        timelineDisplayMode: 'road',
        deepLinkCommissionTheme: null,
        pendingCommissionTheme: null,
        p1Fiches: [],
        commissionData: { date_commission: null, nb_presents: null, top3_tie_resolved: false, items: [] },
        p2AdhesionTimers: {},
        tieSelection: new Set(),
        propModalMode: 'commune_add', // 'commune_add' | 'commune_edit' | 'commission_create' | 'commission_merge'
        propModalSourceIds: [],
        editingPropId: null,
        propDraft: resetDraftObject(),
        propStep: 1,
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

    function exitAllProjectorFullscreen() {
        document.body.classList.remove('has-projector-fullscreen');
        const configs = [
            { elId: 'p2-workspace', btnId: 'btn-p2-fullscreen', label: '🖥️ Plein écran' },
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
        if (state.accessMode === 'commune' && state.commune && state.communeCode) {
            badge.classList.remove('hidden');
            badge.classList.add('flex');
            document.getElementById('header-commune-name').textContent = state.commune;
            document.getElementById('header-elu-name').textContent = state.rapporteur || 'Instance municipale';

            const activeThemes = CFG.THEMATIQUES.filter(t => {
                const st = state.overviewByTheme[t.id];
                return st && st.commune_fiches_count > 0;
            }).length;
            progPill.classList.add('hidden', 'md:flex');
            document.getElementById('header-progress-count').textContent = `${activeThemes}/12`;
        } else if (state.accessMode === 'commission' && state.commissionGlobalCode) {
            badge.classList.remove('hidden');
            badge.classList.add('flex');
            document.getElementById('header-commune-name').textContent = 'Commissions EPCI';
            document.getElementById('header-elu-name').textContent = 'Accès agents';
            const doneThemes = CFG.THEMATIQUES.filter(t => {
                const st = state.overviewByTheme[t.id];
                return st && st.top3_count > 0;
            }).length;
            progPill.classList.add('hidden', 'md:flex');
            document.getElementById('header-progress-count').textContent = `${doneThemes}/12`;
        } else if (state.accessMode === 'public_plan') {
            badge.classList.remove('hidden');
            badge.classList.add('flex');
            document.getElementById('header-commune-name').textContent = 'Plan de mandat';
            document.getElementById('header-elu-name').textContent = 'Consultation libre';
            progPill.classList.add('hidden');
            progPill.classList.remove('md:flex', 'flex');
        } else {
            badge.classList.add('hidden');
            badge.classList.remove('flex');
            progPill.classList.add('hidden');
            progPill.classList.remove('md:flex', 'flex');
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
        renderAccueilActions();
        try {
            state.phasesState = await API.getPhasesState();
            renderAccueilPhaseBanner();
            renderAccueilTimeline();
            renderAccueilActions();
        } catch (err) {
            console.warn(err.message);
        }
    }

    function renderAccueilTimeline() {
        const el = document.getElementById('accueil-timeline');
        if (!el) return;
        const ps = state.phasesState || { phase_globale: 1, mode_pilotage: 'manuel' };
        const activePhase = Number(ps.phase_globale || 1);
        const fmt = d => d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : '';
        const accents = ['#42396B', '#EA8E00', '#0284c7', '#E4093B'];
        const dates = {
            2: ps.mode_pilotage === 'dates' && ps.date_debut_phase2 ? `Dès le ${fmt(ps.date_debut_phase2)}` : null,
            3: ps.mode_pilotage === 'dates' && ps.date_debut_phase3 ? `Dès le ${fmt(ps.date_debut_phase3)}` : null,
            4: ps.mode_pilotage === 'dates' && ps.date_debut_phase4 ? `Dès le ${fmt(ps.date_debut_phase4)}` : null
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
                ? `<span class="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold uppercase tracking-wide">En cours · ${escapeHtml(s.deadline)}</span>`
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
        el.classList.remove('hidden');
        el.innerHTML = `
            <span class="w-2 h-2 rounded-full bg-ccmvr_orange animate-pulse"></span>
            <span><strong>${escapeHtml(meta.short)} en cours :</strong> ${escapeHtml(meta.title)} (${escapeHtml(meta.deadline)})</span>
        `;
    }

    function renderAccueilActions() {
        const wrap = document.getElementById('accueil-actions-wrap');
        if (!wrap) return;
        const ps = state.phasesState || { phase_globale: 1, effective_phases: {} };
        const globalPhase = Number(ps.phase_globale || 1);
        const effVals = Object.values(ps.effective_phases || {}).map(Number);
        const hasP1 = globalPhase === 1 || effVals.includes(1);
        const hasP2 = globalPhase === 2 || effVals.includes(2);
        const hasP4 = globalPhase === 4 || effVals.includes(4);

        const arrowSvg = `<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" clip-rule="evenodd" /></svg>`;

        let html = '';
        if (globalPhase === 1) {
            html += `<button type="button" id="btn-go-commune" class="btn-ccmvr px-8 py-4 rounded-full font-bold text-base flex items-center gap-2.5">Accéder à mon instance municipale ${arrowSvg}</button>`;
            if (hasP2) html += `<button type="button" id="btn-go-commission" class="px-5 py-3.5 rounded-full border-2 border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-sm">Accès Commission EPCI</button>`;
            if (hasP4) html += `<button type="button" id="btn-go-public-plan" class="px-5 py-3.5 rounded-full border-2 border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-900 font-bold text-sm">Consulter le Plan de mandat</button>`;
        } else if (globalPhase === 2) {
            html += `<button type="button" id="btn-go-commission" class="btn-ccmvr px-8 py-4 rounded-full font-bold text-base flex items-center gap-2.5">Accès Commission EPCI (agents) ${arrowSvg}</button>`;
            if (hasP1) html += `<button type="button" id="btn-go-commune" class="px-5 py-3.5 rounded-full border-2 border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-ccmvr_indigo font-bold text-sm">Accès Instance municipale</button>`;
            if (hasP4) html += `<button type="button" id="btn-go-public-plan" class="px-5 py-3.5 rounded-full border-2 border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-900 font-bold text-sm">Consulter le Plan de mandat</button>`;
        } else if (globalPhase === 3) {
            html += `
                <div class="w-full p-4 rounded-2xl bg-sky-50 border border-sky-200 text-left space-y-1">
                    <div class="text-xs font-extrabold uppercase tracking-wider text-sky-800">🛠️ Étape 3 · Analyse de faisabilité (jusqu’au 15/05)</div>
                    <div class="text-sm font-bold text-slate-900">Instruction en cours (partenariat techniciens &amp; élus) — Accès réservé à l’Administration.</div>
                    <div class="text-xs text-slate-600">Le Plan de mandat définitif sera consultable librement ici à partir du 15/05.</div>
                </div>
            `;
            if (hasP4) html += `<button type="button" id="btn-go-public-plan" class="btn-ccmvr px-7 py-3.5 rounded-full font-bold text-sm flex items-center gap-2">Consulter les thématiques publiées ${arrowSvg}</button>`;
            if (hasP2) html += `<button type="button" id="btn-go-commission" class="px-5 py-3 rounded-full border-2 border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-sm">Accès Commission EPCI</button>`;
            if (hasP1) html += `<button type="button" id="btn-go-commune" class="px-5 py-3 rounded-full border-2 border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-ccmvr_indigo font-bold text-sm">Accès Instance municipale</button>`;
        } else {
            html += `<button type="button" id="btn-go-public-plan" class="btn-ccmvr px-8 py-4 rounded-full font-bold text-base flex items-center gap-2.5">Consulter le Plan de mandat 2026–2032 ${arrowSvg}</button>`;
            if (hasP2) html += `<button type="button" id="btn-go-commission" class="px-5 py-3.5 rounded-full border-2 border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-sm">Accès Commission EPCI</button>`;
        }

        wrap.innerHTML = html;

        document.getElementById('btn-go-commune')?.addEventListener('click', () => {
            goToStep('step-commune');
            renderCommuneSelector();
        });
        document.getElementById('btn-go-commission')?.addEventListener('click', () => {
            enterCommissionThemesView();
        });
        document.getElementById('btn-go-public-plan')?.addEventListener('click', () => {
            enterPublicPlanMode();
        });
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

    // --- Étape 1 : Sélection commune + mot de passe communal ---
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
            document.getElementById('elu-commune-badge').textContent = state.commune;
        } else {
            placeholder.classList.remove('hidden');
            inlinePanel.classList.add('hidden');
        }
    }

    function selectCommune(communeName) {
        state.commune = communeName;
        renderCommuneSelector();
        const panel = document.getElementById('elu-inline-panel');
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    async function submitCommuneAuthForm(e) {
        e.preventDefault();
        if (!state.commune) {
            showToast('Veuillez sélectionner une commune.', 'warning');
            return;
        }
        const code = document.getElementById('commune-code-input').value.trim();
        const rapporteur = document.getElementById('commune-rapporteur-input').value.trim();
        if (!code) {
            showToast('Veuillez saisir le mot de passe de votre commune.', 'warning');
            return;
        }
        const btn = document.getElementById('btn-commune-auth-submit');
        const prev = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = 'Vérification...';
        try {
            const ok = await API.verifyCommuneCode(state.commune, code);
            if (!ok) {
                showToast(`Mot de passe invalide pour ${state.commune}.`, 'error');
                return;
            }
            state.accessMode = 'commune';
            state.communeCode = code;
            state.rapporteur = rapporteur;
            await refreshOverview();
            goToStep('step-themes');
            renderConstellation();
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = prev;
        }
    }

    // --- Étape 2 : Parcours Thème → Mot de passe → Page Séance → Fiches ---
    async function enterCommissionThemesView() {
        state.accessMode = 'commission';
        await refreshOverview();
        goToStep('step-themes');
        renderConstellation();
    }

    function openCommissionAuthForTheme(themeId) {
        state.pendingCommissionTheme = themeId || null;
        const badge = document.getElementById('comm-auth-theme-badge');
        if (badge) {
            if (themeId) {
                const th = CFG.getThemeById(themeId);
                badge.textContent = `${th.icon} ${th.label}`;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }
        document.getElementById('commission-global-code-input').value = '';
        goToStep('step-commission-auth');
    }

    async function openCommissionSessionStep(themeId) {
        state.currentTheme = themeId;
        state.pendingCommissionTheme = themeId;
        const th = CFG.getThemeById(themeId);
        document.getElementById('comm-session-theme-icon').textContent = th.icon;
        document.getElementById('comm-session-theme-title').textContent = th.label;

        try {
            const data = await API.getCommissionSessionV2(themeId, state.commissionGlobalCode);
            state.commissionData = {
                date_commission: data.date_commission || null,
                nb_presents: data.nb_presents ? Number(data.nb_presents) : null,
                items: data.items || []
            };
            document.getElementById('comm-session-date').value = state.commissionData.date_commission || '';
            document.getElementById('comm-session-presents').value = state.commissionData.nb_presents || '';
        } catch (err) {
            showToast(err.message, 'error');
            return;
        }
        goToStep('step-commission-session');
    }

    async function submitCommissionAuthForm(e) {
        e.preventDefault();
        const code = document.getElementById('commission-global-code-input').value.trim();
        if (!code) return;
        const btn = document.getElementById('btn-commission-auth-submit');
        const prev = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = 'Vérification...';
        try {
            const ok = await API.verifyCommissionGlobalCode(code);
            if (!ok) {
                showToast('Mot de passe unique des commissions invalide.', 'error');
                return;
            }
            state.commissionGlobalCode = code;
            state.accessMode = 'commission';
            await refreshOverview();
            const targetTheme = state.pendingCommissionTheme || state.deepLinkCommissionTheme;
            state.deepLinkCommissionTheme = null;
            if (targetTheme) {
                await openCommissionSessionStep(targetTheme);
                return;
            }
            goToStep('step-themes');
            renderConstellation();
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = prev;
        }
    }

    async function submitCommissionSessionForm(e) {
        e.preventDefault();
        const themeId = state.currentTheme || state.pendingCommissionTheme;
        if (!themeId) return;
        const d = document.getElementById('comm-session-date').value;
        const n = document.getElementById('comm-session-presents').value;
        if (!d || !n || Number(n) < 1) {
            showToast('Veuillez renseigner la date de la commission et le nombre de personnes présentes (≥ 1).', 'warning');
            return;
        }
        const btn = document.getElementById('btn-comm-session-continue');
        const prev = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = 'Enregistrement...';
        try {
            await API.commissionSaveSessionMeta(themeId, state.commissionGlobalCode, d, Number(n));
            await openCommissionFichesHub(themeId);
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = prev;
        }
    }

    async function enterCommissionMode() {
        state.accessMode = 'commission';
        await refreshOverview();
        if (state.deepLinkCommissionTheme) {
            const target = state.deepLinkCommissionTheme;
            state.deepLinkCommissionTheme = null;
            await openThemeHub(target);
            return;
        }
        goToStep('step-themes');
        renderConstellation();
    }

    async function enterPublicPlanMode() {
        state.accessMode = 'public_plan';
        state.themesPlanTab = 'timeline';
        await refreshOverview();
        goToStep('step-themes');
        renderConstellation();
        if (CFG.THEMATIQUES.some(t => getPhaseForTheme(t.id) === 4)) {
            await loadAndRenderMandatTimeline();
        }
    }

    async function refreshOverview() {
        try {
            let data = null;
            if (state.accessMode === 'commune' && state.commune && state.communeCode) {
                data = await API.getCommuneOverview(state.commune, state.communeCode);
            } else if (state.accessMode === 'commission' && state.commissionGlobalCode) {
                data = await API.getCommissionOverview(state.commissionGlobalCode);
            } else if (state.accessMode === 'commission') {
                data = await API.getCommissionThemesPublic();
            } else {
                data = await API.getPublicPlanOverview();
            }
            if (data && data.phases) state.phasesState = data.phases;
            const map = {};
            ((data && data.overview) || []).forEach(r => {
                map[r.thematique] = {
                    phase: Number(r.phase || 1),
                    commune_fiches_count: Number(r.commune_fiches_count || 0),
                    fiches_count: Number(r.fiches_count || 0),
                    top3_count: Number(r.top3_count || 0),
                    axes_count: Number(r.axes_count || 0),
                    date_commission: r.date_commission || null,
                    nb_presents: r.nb_presents ? Number(r.nb_presents) : null
                };
            });
            state.overviewByTheme = map;
            updateHeader();
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    // --- Écran des 12 thématiques (Constellation & Vue liste) ---
    function renderConstellation() {
        const titleEl = document.getElementById('themes-title');
        const eluBadge = document.getElementById('themes-elu-badge');
        const commBadge = document.getElementById('themes-commune-badge');
        const sumBtn = document.getElementById('btn-open-my-summary');
        const finBtn = document.getElementById('btn-finish-survey');

        if (state.accessMode === 'commune') {
            titleEl.textContent = 'Instance municipale · Choisissez une thématique';
            eluBadge.textContent = state.rapporteur || 'Instance municipale';
            commBadge.textContent = state.commune;
            sumBtn.classList.remove('hidden');
            finBtn.classList.remove('hidden');
        } else if (state.accessMode === 'commission') {
            titleEl.textContent = 'Commissions EPCI · Choisissez une thématique';
            eluBadge.textContent = 'Accès agents administratifs';
            commBadge.textContent = '12 commissions';
            sumBtn.classList.add('hidden');
            finBtn.classList.add('hidden');
        } else {
            titleEl.textContent = 'Plan de mandat 2026–2032';
            eluBadge.textContent = 'Consultation libre (lecture seule)';
            commBadge.textContent = 'CCMVR';
            sumBtn.classList.add('hidden');
            finBtn.classList.add('hidden');
        }

        const stage = document.getElementById('constellation-stage');
        const themes = CFG.THEMATIQUES;
        const total = themes.length;
        const cx = 340, cy = 340, radius = 248;

        let spokesHtml = `<circle class="constellation-orbit" cx="${cx}" cy="${cy}" r="${radius}" />`;
        let activeCount = 0;
        let totalCount = 0;

        themes.forEach((t, i) => {
            const st = state.overviewByTheme[t.id] || { phase: getPhaseForTheme(t.id), commune_fiches_count: 0, fiches_count: 0, top3_count: 0, axes_count: 0 };
            let contributed = false;
            if (state.accessMode === 'commune') {
                totalCount += st.commune_fiches_count;
                contributed = st.commune_fiches_count > 0;
            } else if (state.accessMode === 'commission') {
                totalCount += st.top3_count;
                contributed = st.top3_count > 0;
            } else {
                totalCount += st.axes_count;
                contributed = st.phase === 4 && st.axes_count > 0;
            }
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
            const st = state.overviewByTheme[t.id] || { phase: getPhaseForTheme(t.id), commune_fiches_count: 0, fiches_count: 0, top3_count: 0, axes_count: 0 };

            let contributed = false;
            let subStatus = '';
            let phaseTag = '';

            if (st.phase === 1) {
                phaseTag = '<span class="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 text-xs font-extrabold">Ét. 1</span>';
                subStatus = state.accessMode === 'commune' ? `Fiches : ${st.commune_fiches_count}/3` : 'Instance municipale';
                contributed = state.accessMode === 'commune' && st.commune_fiches_count > 0;
            } else if (st.phase === 2) {
                phaseTag = '<span class="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">Ét. 2</span>';
                subStatus = state.accessMode === 'commission' ? `${st.fiches_count} fiche(s) · ${st.top3_count}/3` : 'Commission EPCI';
                contributed = state.accessMode === 'commission' && st.top3_count > 0;
            } else if (st.phase === 3) {
                phaseTag = '<span class="px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-900 text-xs font-extrabold">🛠️ Ét. 3</span>';
                subStatus = 'Analyse en cours';
            } else {
                phaseTag = '<span class="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-900 text-xs font-extrabold">🎯 Ét. 4</span>';
                subStatus = `Plan (${st.axes_count || 0} axe(s))`;
                contributed = st.axes_count > 0;
            }

            return `
                <button type="button" data-open-theme="${escapeHtml(t.id)}"
                    style="left:${leftPct.toFixed(2)}%; top:${topPct.toFixed(2)}%; --node-color:${t.color};"
                    class="constellation-node ${contributed ? 'contributed' : ''}">
                    <div class="absolute -top-2 -right-2 shadow-sm">${phaseTag}</div>
                    <div class="text-2xl leading-none mb-1">${t.icon}</div>
                    <div class="text-xs font-bold text-slate-800 leading-tight line-clamp-2">${escapeHtml(t.shortLabel)}</div>
                    <div class="mt-1 text-xs font-semibold ${contributed ? 'text-emerald-700' : 'text-slate-600'}">${escapeHtml(subStatus)}</div>
                </button>
            `;
        }).join('');

        const centerSub = state.accessMode === 'commune'
            ? `${totalCount} fiche(s) créée(s)`
            : state.accessMode === 'commission'
                ? `${totalCount} action(s) retenue(s)`
                : `${totalCount} axe(s) publié(s)`;

        stage.innerHTML = `
            <svg class="constellation-lines" viewBox="0 0 680 680">${spokesHtml}</svg>
            <button type="button" id="constellation-center-btn" class="constellation-center">
                <div class="text-xs uppercase tracking-widest text-amber-300 font-bold">Plan-guide</div>
                <div class="text-lg font-extrabold leading-tight my-0.5">2026–2032</div>
                <div class="text-xs text-indigo-100">${activeCount}/12 thèmes actifs</div>
                <div class="mt-1.5 text-xs px-2.5 py-0.5 rounded-full bg-white/15 font-semibold">
                    ${escapeHtml(centerSub)}
                </div>
            </button>
            ${nodesHtml}
        `;

        document.getElementById('constellation-center-btn').addEventListener('click', () => {
            if (state.accessMode === 'commune') openMySummaryModal();
        });
        stage.querySelectorAll('[data-open-theme]').forEach(btn => {
            btn.addEventListener('click', () => openThemeHub(btn.getAttribute('data-open-theme')));
        });

        renderThemesList();
        applyThemesViewMode();
    }

    function renderThemesList() {
        const listStage = document.getElementById('themes-list-stage');
        if (!listStage) return;

        listStage.innerHTML = CFG.THEMATIQUES.map(t => {
            const st = state.overviewByTheme[t.id] || { phase: getPhaseForTheme(t.id), commune_fiches_count: 0, fiches_count: 0, top3_count: 0, axes_count: 0 };
            const pMeta = CFG.PHASES_META[st.phase] || CFG.PHASES_META[1];
            let contributed = false;
            let infoText = pMeta.title;

            if (st.phase === 1) {
                contributed = state.accessMode === 'commune' && st.commune_fiches_count > 0;
                infoText = state.accessMode === 'commune' ? `Fiches de la commune : ${st.commune_fiches_count}/3 (0 à 3)` : 'Instance municipale';
            } else if (st.phase === 2) {
                contributed = state.accessMode === 'commission' && st.top3_count > 0;
                infoText = state.accessMode === 'commission'
                    ? `${st.fiches_count} fiche(s) · ${st.top3_count}/3 retenue(s)`
                    : 'Commission EPCI';
            } else if (st.phase === 3) {
                infoText = 'Analyse de faisabilité en cours (Admin)';
            } else {
                contributed = st.axes_count > 0;
                infoText = `Plan de mandat définitif (${st.axes_count || 0} axe(s))`;
            }

            return `
                <button type="button" data-list-open-theme="${escapeHtml(t.id)}"
                    class="p-4 rounded-2xl bg-white border-2 ${contributed ? 'theme-list-done' : 'border-slate-200'} hover:border-ccmvr_indigo shadow-sm hover:shadow-md transition-all text-left flex items-center gap-3.5">
                    <div class="w-11 h-11 rounded-xl bg-indigo-50 flex items-center justify-center text-2xl shrink-0">${t.icon}</div>
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center justify-between gap-2 mb-0.5">
                            <span class="text-xs px-2 py-0.5 rounded-full font-extrabold border ${pMeta.badgeClass}">${escapeHtml(pMeta.short)}</span>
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
        const hasPhase4 = CFG.THEMATIQUES.some(t => getPhaseForTheme(t.id) === 4);
        const planTabs = document.getElementById('themes-plan-tabs');
        if (planTabs) {
            planTabs.classList.toggle('hidden', !hasPhase4);
            if (!hasPhase4) state.themesPlanTab = 'constellation';
        }

        const isTimeline = hasPhase4 && state.themesPlanTab === 'timeline';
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

    // --- Frise chronologique du Plan de mandat (Étape 4) ---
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
            if (q && !`${it.intitule} ${it.description} ${it.besoin_publics} ${it.avis_technicien || ''} ${it.commentaire_technicien || ''} ${it.decision || ''} ${it.commentaire_elu || ''} ${it.commentaire || ''}`.toLowerCase().includes(q)) return false;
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
        filtersEl.innerHTML = [
            `<button type="button" data-tl-filter="" class="px-3 py-1.5 rounded-full text-xs font-extrabold border ${allActive ? 'bg-ccmvr_indigo text-white border-ccmvr_indigo' : 'bg-white text-slate-700 border-slate-200 hover:border-ccmvr_indigo'}">Toutes (${items.length})</button>`,
            ...CFG.THEMATIQUES.filter(t => countsByTheme[t.id] > 0 || getPhaseForTheme(t.id) === 4).map(t => {
                const active = state.timelineFilterThemes.has(t.id);
                const cnt = countsByTheme[t.id] || 0;
                return `<button type="button" data-tl-filter="${escapeHtml(t.id)}" class="px-3 py-1.5 rounded-full text-xs font-bold border ${active ? 'bg-ccmvr_indigo text-white border-ccmvr_indigo' : 'bg-white text-slate-700 border-slate-200 hover:border-ccmvr_indigo'}">${t.icon} ${escapeHtml(t.shortLabel)} (${cnt})</button>`;
            })
        ].join('');

        filtersEl.querySelectorAll('[data-tl-filter]').forEach(btn => {
            btn.addEventListener('click', () => {
                const tid = btn.getAttribute('data-tl-filter') || '';
                if (!tid) state.timelineFilterThemes.clear();
                else if (state.timelineFilterThemes.has(tid)) state.timelineFilterThemes.delete(tid);
                else state.timelineFilterThemes.add(tid);
                renderMandatTimeline();
            });
        });

        const visible = getFilteredTimelineItems();
        const periods = [
            { value: '2026-2028', years: '2026–2028', color: '#059669', headerClass: 'bg-emerald-600 text-white', borderClass: 'border-emerald-200 bg-emerald-50/40' },
            { value: '2029-2030', years: '2029–2030', color: '#ea8e00', headerClass: 'bg-amber-500 text-white', borderClass: 'border-amber-200 bg-amber-50/40' },
            { value: '2031-2032', years: '2031–2032', color: '#42396b', headerClass: 'bg-ccmvr_indigo text-white', borderClass: 'border-indigo-200 bg-indigo-50/40' }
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
                            <span class="text-emerald-300">2026-2028 : ${c0}</span>
                            <span class="text-amber-300">2029-2030 : ${c1}</span>
                            <span class="text-indigo-200">2031-2032 : ${c2}</span>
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
                    const adhPill = (it.pct_adhesion !== null && it.pct_adhesion !== undefined)
                        ? `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-900">${it.pct_adhesion}% adhésion</span>`
                        : '';
                    const cardHtml = `
                        <button type="button" data-tl-open-prop="${escapeHtml(it.id)}"
                            style="--card-idx:${idxAttr}; border-left: 4px solid ${th.color};"
                            class="mandat-road-card w-full text-left p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-2">
                            <div class="flex flex-wrap items-center justify-between gap-1.5">
                                <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold text-white" style="background:${th.color};">
                                    ${th.icon} ${escapeHtml(th.shortLabel)}
                                </span>
                                <div class="flex items-center gap-1">
                                    ${adhPill}
                                    <span class="px-2 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900">Axe #${it.rang_commission || '-'}</span>
                                </div>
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
                        <div class="flex justify-center">
                            <div class="mandat-milestone-pill" style="background:${per.color};">
                                <span>${escapeHtml(per.years)}</span>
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
                    const prop = (state.timelineItems || []).find(x => x.id === btn.getAttribute('data-tl-open-prop'));
                    if (prop) openPropDetailModal(prop, 'p4_plan');
                });
            });
            return;
        }

        colsEl.innerHTML = periods.map(per => {
            const list = visible.filter(it => it.echeance === per.value);
            return `
                <div class="rounded-2xl border-2 ${per.borderClass} overflow-hidden flex flex-col">
                    <div class="${per.headerClass} px-4 py-3 flex items-center justify-between">
                        <div class="text-base font-extrabold">${escapeHtml(per.years)}</div>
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
                const prop = (state.timelineItems || []).find(x => x.id === btn.getAttribute('data-tl-open-prop'));
                if (prop) openPropDetailModal(prop, 'p4_plan');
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
            { value: '2026-2028', title: '2026-2028', color: '#059669' },
            { value: '2029-2030', title: '2029-2030', color: '#d97706' },
            { value: '2031-2032', title: '2031-2032', color: '#42396B' }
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

    // --- Synthèse de la commune (Étape 1) ---
    async function openMySummaryModal() {
        if (state.accessMode !== 'commune') return;
        const modal = document.getElementById('summary-modal');
        const body = document.getElementById('summary-modal-content');
        await refreshOverview();
        const totalFiches = Object.values(state.overviewByTheme).reduce((s, t) => s + (t.commune_fiches_count || 0), 0);
        const themesCount = Object.values(state.overviewByTheme).filter(t => t.commune_fiches_count > 0).length;

        body.innerHTML = `
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                <div class="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-100">
                    <div class="text-xs text-indigo-700 font-semibold">Fiches créées</div>
                    <div class="text-2xl font-extrabold text-indigo-950">${totalFiches}</div>
                </div>
                <div class="p-3.5 rounded-2xl bg-amber-50 border border-amber-100">
                    <div class="text-xs text-amber-700 font-semibold">Thématiques renseignées</div>
                    <div class="text-2xl font-extrabold text-amber-900">${themesCount} / 12</div>
                </div>
                <div class="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-100">
                    <div class="text-xs text-emerald-700 font-semibold">Commune</div>
                    <div class="text-sm font-bold text-emerald-950 truncate mt-1">${escapeHtml(state.commune)}</div>
                </div>
            </div>
            <div class="space-y-2">
                ${CFG.THEMATIQUES.map(t => {
                    const st = state.overviewByTheme[t.id] || { commune_fiches_count: 0 };
                    return `
                        <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                            <div class="font-semibold text-sm text-slate-800">${t.icon} ${escapeHtml(t.label)}</div>
                            <span class="px-2.5 py-1 rounded-full text-xs font-bold ${st.commune_fiches_count > 0 ? 'bg-indigo-900 text-white' : 'bg-slate-200 text-slate-600'}">
                                ${st.commune_fiches_count} / 3 fiches
                            </span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        modal.classList.add('active');
    }

    // --- Hub Thématique adaptatif (Étapes 1 / 2 / 3 / 4) ---
    async function openCommissionFichesHub(themeId) {
        state.currentTheme = themeId;
        const theme = CFG.getThemeById(themeId);
        document.getElementById('hub-theme-icon').textContent = theme.icon;
        document.getElementById('hub-theme-title').textContent = theme.label;
        document.getElementById('hub-commune-label').textContent = 'Commission EPCI';

        const pMeta = CFG.PHASES_META[2];
        const pBadge = document.getElementById('hub-phase-badge');
        pBadge.textContent = `${pMeta.short} · ${pMeta.title}`;
        pBadge.className = `inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold border ${pMeta.badgeClass}`;

        document.getElementById('hub-phase-1').classList.add('hidden');
        document.getElementById('hub-phase-2').classList.remove('hidden');
        document.getElementById('hub-phase-3').classList.add('hidden');
        document.getElementById('hub-phase-4').classList.add('hidden');

        goToStep('step-theme-hub');
        await Promise.all([loadPhase2View(), refreshOverview()]);
    }

    async function openThemeHub(themeId) {
        state.currentTheme = themeId;
        const theme = CFG.getThemeById(themeId);

        await refreshOverview();
        const phase = getPhaseForTheme(themeId);

        if (phase === 2) {
            if (!state.commissionGlobalCode) {
                openCommissionAuthForTheme(themeId);
                return;
            }
            await openCommissionSessionStep(themeId);
            return;
        }

        document.getElementById('hub-theme-icon').textContent = theme.icon;
        document.getElementById('hub-theme-title').textContent = theme.label;
        document.getElementById('hub-commune-label').textContent = state.accessMode === 'commune'
            ? state.commune
            : state.accessMode === 'commission'
                ? 'Commission EPCI'
                : 'Plan de mandat CCMVR';

        const pMeta = CFG.PHASES_META[phase] || CFG.PHASES_META[1];
        const pBadge = document.getElementById('hub-phase-badge');
        pBadge.textContent = `${pMeta.short} · ${pMeta.title}`;
        pBadge.className = `inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold border ${pMeta.badgeClass}`;

        document.getElementById('hub-phase-1').classList.toggle('hidden', phase !== 1);
        document.getElementById('hub-phase-2').classList.toggle('hidden', phase !== 2);
        document.getElementById('hub-phase-3').classList.toggle('hidden', phase !== 3);
        document.getElementById('hub-phase-4').classList.toggle('hidden', phase !== 4);

        goToStep('step-theme-hub');

        if (phase === 1) {
            if (state.accessMode !== 'commune') {
                document.getElementById('p1-my-list').innerHTML = '<div class="p-6 rounded-2xl bg-amber-50 border border-amber-200 text-center text-sm text-amber-900">Cette thématique est en Étape 1 (Instance municipale). Connectez-vous avec le mot de passe de votre commune depuis l’accueil.</div>';
                document.getElementById('btn-open-add-prop').disabled = true;
                return;
            }
            await loadPhase1View();
        } else if (phase === 4) {
            await loadPhase4View();
        }
    }

    // --- HUB PHASE 1 : Instance municipale (0 à 3 fiches, sans classement ni adhésion) ---
    async function loadPhase1View() {
        try {
            const res = await API.getCommuneThemeFiches(state.commune, state.currentTheme, state.communeCode);
            state.p1Fiches = (res && res.items) ? res.items : [];
            renderPhase1Fiches();
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    function renderPhase1Fiches() {
        const count = state.p1Fiches.length;
        document.getElementById('p1-prop-count').textContent = `${count} / 3`;
        const addBtn = document.getElementById('btn-open-add-prop');
        const maxReached = count >= CFG.MAX_FICHES_PAR_COMMUNE;
        addBtn.disabled = maxReached;
        addBtn.classList.toggle('opacity-50', maxReached);
        addBtn.classList.toggle('cursor-not-allowed', maxReached);

        const listEl = document.getElementById('p1-my-list');
        if (count === 0) {
            listEl.innerHTML = `
                <div class="p-6 rounded-2xl bg-white/80 border border-dashed border-slate-300 text-center">
                    <div class="text-3xl mb-1">📝</div>
                    <p class="font-bold text-slate-700">Aucune fiche action créée sur cette thématique.</p>
                    <p class="text-xs text-slate-500 mt-1">Vous pouvez créer de 0 à 3 fiches action (ou passer directement aux autres thématiques).</p>
                </div>
            `;
        } else {
            listEl.innerHTML = state.p1Fiches.map(p => `
                <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-2 mb-1">
                            <span class="text-xs font-extrabold px-2 py-0.5 rounded-full bg-indigo-900 text-white">Fiche action</span>
                            <span class="text-xs text-slate-600">${escapeHtml(p.cout_investissement)} · ${escapeHtml(p.echeance)}</span>
                            ${p.rapporteur ? `<span class="text-xs text-slate-500">· ${escapeHtml(p.rapporteur)}</span>` : ''}
                        </div>
                        <div class="font-bold text-slate-900">${escapeHtml(p.intitule)}</div>
                        <div class="text-xs text-slate-500 line-clamp-2 mt-0.5">${escapeHtml(p.description)}</div>
                    </div>
                    <div class="flex flex-wrap items-center gap-2 shrink-0">
                        <button type="button" data-p1-detail="${escapeHtml(p.id)}" class="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50">Relire</button>
                        <button type="button" data-p1-edit="${escapeHtml(p.id)}" class="px-3 py-2 rounded-xl bg-indigo-50 text-ccmvr_indigo hover:bg-indigo-100 text-xs font-bold">✏️ Modifier</button>
                        <button type="button" data-p1-delete="${escapeHtml(p.id)}" class="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold">🗑️ Supprimer</button>
                    </div>
                </div>
            `).join('');

            listEl.querySelectorAll('[data-p1-detail]').forEach(b => {
                b.addEventListener('click', () => {
                    const prop = state.p1Fiches.find(x => x.id === b.getAttribute('data-p1-detail'));
                    if (prop) openPropDetailModal(prop, 'p1_commune');
                });
            });
            listEl.querySelectorAll('[data-p1-edit]').forEach(b => {
                b.addEventListener('click', () => {
                    const prop = state.p1Fiches.find(x => x.id === b.getAttribute('data-p1-edit'));
                    if (prop) openEditPropositionModal(prop);
                });
            });
            listEl.querySelectorAll('[data-p1-delete]').forEach(b => {
                b.addEventListener('click', async () => {
                    const pid = b.getAttribute('data-p1-delete');
                    const prop = state.p1Fiches.find(x => x.id === pid);
                    if (!prop) return;
                    if (!confirm(`Supprimer la fiche action « ${prop.intitule} » ?`)) return;
                    try {
                        await API.communeDeleteFiche(state.commune, state.currentTheme, state.communeCode, pid);
                        showToast('Fiche action supprimée.', 'info');
                        await Promise.all([loadPhase1View(), refreshOverview()]);
                    } catch (err) {
                        showToast(err.message, 'error');
                    }
                });
            });
        }
    }

    // --- HUB PHASE 2 : Commission EPCI (Date + Nb présents + Adhésion % + Top 0..3 auto + départage ex-æquo) ---
    function computeTop3TieInfo(items) {
        const sortedPos = (items || [])
            .filter(x => Number(x.nb_adhesions || 0) > 0)
            .sort((a, b) => Number(b.nb_adhesions || 0) - Number(a.nb_adhesions || 0));

        if (sortedPos.length <= 3) return { hasTie: false };
        const threshold = Number(sortedPos[2].nb_adhesions || 0);
        if (threshold <= 0 || Number(sortedPos[3].nb_adhesions || 0) !== threshold) {
            return { hasTie: false };
        }
        const lockedItems = sortedPos.filter(x => Number(x.nb_adhesions || 0) > threshold);
        const tiedItems = sortedPos.filter(x => Number(x.nb_adhesions || 0) === threshold);
        const slotsToPick = Math.max(1, 3 - lockedItems.length);
        return { hasTie: true, threshold, lockedItems, tiedItems, slotsToPick };
    }

    function openTop3TieModal() {
        const items = state.commissionData.items || [];
        const tieInfo = computeTop3TieInfo(items);
        if (!tieInfo.hasTie) return;

        const nbPresents = state.commissionData.nb_presents;
        const pct = (nbPresents && nbPresents > 0) ? Math.round((tieInfo.threshold / nbPresents) * 100) : null;
        const scoreTxt = pct !== null ? `${pct} % (${tieInfo.threshold}/${nbPresents} présents)` : `${tieInfo.threshold} adhésion(s)`;

        document.getElementById('p2-tie-modal-desc').textContent =
            `${tieInfo.tiedItems.length} fiches sont à égalité à ${scoreTxt}. Sélectionnez exactement ${tieInfo.slotsToPick} fiche(s) à retenir pour former un vrai Top 3 distinct.`;

        const lockedEl = document.getElementById('p2-tie-locked-list');
        if (tieInfo.lockedItems.length > 0) {
            lockedEl.innerHTML = `
                <div class="text-xs font-extrabold uppercase tracking-wider text-emerald-800">Déjà qualifiée(s) d’office :</div>
                ${tieInfo.lockedItems.map((p, idx) => `
                    <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
                        <span class="font-bold text-slate-900">#${idx + 1} · ${escapeHtml(p.intitule)}</span>
                        <span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-bold">${p.nb_adhesions} adh.</span>
                    </div>
                `).join('')}
            `;
        } else {
            lockedEl.innerHTML = '';
        }

        state.tieSelection = new Set(
            tieInfo.tiedItems.filter(x => x.retenue_top3).slice(0, tieInfo.slotsToPick).map(x => x.id)
        );

        const renderTieCandidates = () => {
            const candEl = document.getElementById('p2-tie-candidates-list');
            candEl.innerHTML = `
                <div class="text-xs font-extrabold uppercase tracking-wider text-slate-700">Fiches à égalité (${scoreTxt}) — choisissez-en ${tieInfo.slotsToPick} :</div>
                ${tieInfo.tiedItems.map(p => {
                    const checked = state.tieSelection.has(p.id);
                    return `
                        <label class="flex items-start gap-3 p-3.5 rounded-2xl border-2 cursor-pointer transition-all ${checked ? 'border-ccmvr_indigo bg-indigo-50/70' : 'border-slate-200 bg-white hover:border-indigo-300'}">
                            <input type="checkbox" data-tie-pick="${escapeHtml(p.id)}" ${checked ? 'checked' : ''} class="mt-1 w-4 h-4 accent-indigo-900 cursor-pointer shrink-0">
                            <div class="min-w-0 flex-1">
                                <div class="font-bold text-sm text-slate-900">${escapeHtml(p.intitule)}</div>
                                <div class="text-xs text-slate-600 line-clamp-2 mt-0.5">${escapeHtml(p.description)}</div>
                                ${(p.communes_list && p.communes_list.length) ? `<div class="text-[11px] text-indigo-800 font-semibold mt-1">Origine : ${escapeHtml(p.communes_list.join(', '))}</div>` : ''}
                            </div>
                        </label>
                    `;
                }).join('')}
            `;

            candEl.querySelectorAll('[data-tie-pick]').forEach(cb => {
                cb.addEventListener('change', () => {
                    const pid = cb.getAttribute('data-tie-pick');
                    if (cb.checked) {
                        if (state.tieSelection.size >= tieInfo.slotsToPick) {
                            cb.checked = false;
                            showToast(`Vous ne pouvez sélectionner que ${tieInfo.slotsToPick} fiche(s) parmi les ex-æquo.`, 'warning');
                            return;
                        }
                        state.tieSelection.add(pid);
                    } else {
                        state.tieSelection.delete(pid);
                    }
                    renderTieCandidates();
                });
            });

            document.getElementById('p2-tie-counter').textContent =
                `Sélectionnées : ${state.tieSelection.size} / ${tieInfo.slotsToPick}`;
            document.getElementById('btn-p2-tie-confirm').disabled =
                state.tieSelection.size !== tieInfo.slotsToPick;
        };

        renderTieCandidates();
        document.getElementById('p2-tie-modal').classList.add('active');
    }

    async function loadPhase2View(silent = false) {
        const listEl = document.getElementById('p2-catalog-list');
        if (!silent) listEl.innerHTML = '<div class="text-sm text-slate-600 py-8 text-center">Chargement des fiches de la commission...</div>';
        try {
            const data = await API.getCommissionSessionV2(state.currentTheme, state.commissionGlobalCode);
            state.commissionData = {
                date_commission: data.date_commission || null,
                nb_presents: data.nb_presents ? Number(data.nb_presents) : null,
                top3_tie_resolved: Boolean(data.top3_tie_resolved),
                items: data.items || []
            };
            renderPhase2View();
        } catch (err) {
            listEl.innerHTML = `<div class="text-sm text-rose-600 py-6 text-center">${escapeHtml(err.message)}</div>`;
            if (!silent) showToast(err.message, 'error');
        }
    }

    function renderPhase2View() {
        const dateComm = state.commissionData.date_commission;
        const nbPresents = state.commissionData.nb_presents;
        const sessionReady = Boolean(dateComm && nbPresents && nbPresents >= 1);

        const sessSummaryEl = document.getElementById('p2-session-summary-bar');
        if (sessSummaryEl) {
            if (sessionReady) {
                const dateFmt = new Date(`${dateComm}T00:00:00`).toLocaleDateString('fr-FR');
                sessSummaryEl.textContent = `📅 Séance du ${dateFmt} · ${nbPresents} personne(s) présente(s)`;
            } else {
                sessSummaryEl.textContent = '⚠️ Date et nombre de présents non renseignés';
            }
        }

        const items = state.commissionData.items || [];
        const tieInfo = computeTop3TieInfo(items);
        const tieAlertEl = document.getElementById('p2-tie-alert');
        if (tieAlertEl) {
            if (tieInfo.hasTie && !state.commissionData.top3_tie_resolved) {
                const pct = (nbPresents && nbPresents > 0) ? Math.round((tieInfo.threshold / nbPresents) * 100) : null;
                const scoreTxt = pct !== null ? `${pct} % (${tieInfo.threshold}/${nbPresents} présents)` : `${tieInfo.threshold} adhésion(s)`;
                tieAlertEl.classList.remove('hidden');
                tieAlertEl.innerHTML = `
                    <div class="tie-alert-box p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div class="text-xs sm:text-sm text-rose-950 space-y-0.5">
                            <div class="font-extrabold text-rose-800">🚨 Égalité détectée sur le Top 3 (${tieInfo.tiedItems.length} fiches à ${scoreTxt})</div>
                            <div>Plusieurs actions ont obtenu le même nombre d’adhésions, ce qui fausse le Top 3 automatique. Veuillez départager les ex-æquo pour choisir un vrai Top 3 distinct.</div>
                        </div>
                        <button type="button" id="btn-p2-open-tie-modal" class="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shrink-0 shadow-sm">
                            ⚖️ Départager et choisir le Top 3
                        </button>
                    </div>
                `;
                document.getElementById('btn-p2-open-tie-modal')?.addEventListener('click', openTop3TieModal);
            } else if (tieInfo.hasTie && state.commissionData.top3_tie_resolved) {
                tieAlertEl.classList.remove('hidden');
                tieAlertEl.innerHTML = `
                    <div class="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span class="font-bold text-emerald-900">✓ Égalité arbitrée en commission : Top 3 distinct validé parmi les ex-æquo.</span>
                        <button type="button" id="btn-p2-open-tie-modal" class="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-900 font-bold hover:bg-emerald-100">
                            ✏️ Modifier le choix du Top 3
                        </button>
                    </div>
                `;
                document.getElementById('btn-p2-open-tie-modal')?.addEventListener('click', openTop3TieModal);
            } else {
                tieAlertEl.classList.add('hidden');
                tieAlertEl.innerHTML = '';
            }
        }

        const top3Items = items
            .filter(x => x.retenue_top3)
            .sort((a, b) => Number(a.rang_commission || 99) - Number(b.rang_commission || 99));
        document.getElementById('p2-top3-count').textContent = `${top3Items.length} / 3`;

        const top3ListEl = document.getElementById('p2-top3-list');
        if (top3Items.length === 0) {
            top3ListEl.innerHTML = '<div class="text-xs text-slate-600 italic py-2">Aucune fiche avec adhésion pour le moment (0 à 3 actions seront retenues automatiquement).</div>';
        } else {
            top3ListEl.innerHTML = top3Items.map((p, idx) => {
                const adh = p.nb_adhesions ?? 0;
                const pct = (p.pct_adhesion !== null && p.pct_adhesion !== undefined) ? `${p.pct_adhesion}%` : '—';
                return `
                    <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-white border border-amber-300 shadow-sm">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="w-7 h-7 rounded-full bg-ccmvr_orange text-white text-xs font-extrabold flex items-center justify-center shrink-0">#${idx + 1}</span>
                            <div class="min-w-0">
                                <div class="font-bold text-sm text-slate-900 truncate">${escapeHtml(p.intitule)}</div>
                                <div class="text-xs text-slate-600">${p.communes_count} commune(s) · <strong>${pct} d’adhésion</strong> (${adh} / ${nbPresents || '?'} présents)</div>
                            </div>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            ${idx > 0 ? `<button type="button" data-p2-up="${idx}" class="px-2 py-1 rounded bg-slate-50 border border-slate-200 text-xs font-bold" title="Monter (ex-æquo)">↑</button>` : ''}
                            ${idx < top3Items.length - 1 ? `<button type="button" data-p2-down="${idx}" class="px-2 py-1 rounded bg-slate-50 border border-slate-200 text-xs font-bold" title="Descendre (ex-æquo)">↓</button>` : ''}
                        </div>
                    </div>
                `;
            }).join('');

            const reorderTop3 = async (orderedIds) => {
                try {
                    await API.commissionReorderTop3V2(state.currentTheme, state.commissionGlobalCode, orderedIds);
                    await loadPhase2View(true);
                } catch (err) {
                    showToast(err.message, 'error');
                }
            };
            top3ListEl.querySelectorAll('[data-p2-up]').forEach(btn => btn.addEventListener('click', () => {
                const i = Number(btn.getAttribute('data-p2-up'));
                const ids = top3Items.map(x => x.id);
                [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
                reorderTop3(ids);
            }));
            top3ListEl.querySelectorAll('[data-p2-down]').forEach(btn => btn.addEventListener('click', () => {
                const i = Number(btn.getAttribute('data-p2-down'));
                const ids = top3Items.map(x => x.id);
                [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]];
                reorderTop3(ids);
            }));
        }

        const q = (document.getElementById('p2-search-input').value || '').trim().toLowerCase();
        const inv = document.getElementById('p2-filter-invest').value;
        const filtered = items.filter(p => {
            if (inv && p.cout_investissement !== inv) return false;
            if (q && !`${p.intitule} ${p.description} ${p.besoin_publics}`.toLowerCase().includes(q)) return false;
            return true;
        });

        const listEl = document.getElementById('p2-catalog-list');
        if (filtered.length === 0) {
            listEl.innerHTML = '<div class="p-6 rounded-2xl bg-white border border-dashed border-slate-300 text-center text-sm text-slate-600">Aucune fiche action sur cette commission pour cette sélection. Vous pouvez créer une fiche avec <strong>+ Créer une fiche action</strong>.</div>';
            return;
        }

        listEl.innerHTML = filtered.map((p, idx) => {
            const adhVal = (p.nb_adhesions !== null && p.nb_adhesions !== undefined) ? p.nb_adhesions : '';
            const adhNum = Number(p.nb_adhesions || 0);
            const pct = (sessionReady && p.nb_adhesions !== null && p.nb_adhesions !== undefined)
                ? Math.round((adhNum / nbPresents) * 100)
                : null;
            const top3Idx = p.retenue_top3 ? top3Items.findIndex(x => x.id === p.id) + 1 : null;

            const isValidated = p.nb_adhesions !== null && p.nb_adhesions !== undefined;
            const cardColorCls = isValidated
                ? (p.retenue_top3 ? 'p2-fiche-validee-top3' : 'p2-fiche-validee')
                : 'bg-white border-slate-200';

            return `
                <div class="p-4 sm:p-5 rounded-2xl border-2 ${cardColorCls} space-y-3 transition-all">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                        <div class="flex items-start gap-2.5 min-w-0 flex-1">
                            <div class="min-w-0 cursor-pointer" data-p2-detail="${escapeHtml(p.id)}">
                                <div class="flex flex-wrap items-center gap-1.5 mb-1">
                                    <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-indigo-900 text-white">#${idx + 1}</span>
                                    ${top3Idx ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-slate-900">⭐ Retenue #${top3Idx}</span>` : ''}
                                    ${Number(p.origine_phase) === 2 ? '<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900">Créée en commission</span>' : ''}
                                    <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">${escapeHtml(p.cout_investissement)}</span>
                                    <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">${escapeHtml(p.echeance)}</span>
                                </div>
                                <h4 class="font-extrabold text-base text-slate-900">${escapeHtml(p.intitule)}</h4>
                            </div>
                        </div>
                        <button type="button" data-p2-detail="${escapeHtml(p.id)}" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 shrink-0">Fiche complète</button>
                    </div>

                    <p class="text-xs text-slate-600 line-clamp-2">${escapeHtml(p.description)}</p>
                    ${(p.communes_list && p.communes_list.length) ? `
                        <div class="flex flex-wrap items-center gap-1">
                            <span class="text-xs font-semibold text-slate-500 mr-1">Origine :</span>
                            ${p.communes_list.map(c => `<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-900">${escapeHtml(c)}</span>`).join('')}
                        </div>
                    ` : ''}

                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                        <div class="lg:col-span-6 space-y-1.5">
                            <div class="flex items-center justify-between text-xs font-bold">
                                <span class="text-ccmvr_indigo">Taux d’adhésion</span>
                                <span class="${pct !== null ? 'text-emerald-700 text-sm font-extrabold' : 'text-slate-500'}">
                                    ${pct !== null ? `${pct} % (${adhNum} / ${nbPresents} présents)` : 'En attente de saisie'}
                                </span>
                            </div>
                            <div class="adhesion-bar-track">
                                <div class="adhesion-bar-fill" style="width:${pct !== null ? Math.min(100, Math.max(0, pct)) : 0}%; height:100%; background-color:#10b981;"></div>
                            </div>
                        </div>
                        <div class="lg:col-span-6 flex flex-wrap items-center justify-end gap-2 text-xs">
                            <span class="font-bold text-slate-700">Nb d’adhésions :</span>
                            <div class="inline-flex items-center gap-1">
                                <button type="button" data-p2-step-pid="${escapeHtml(p.id)}" data-p2-step-delta="-1" ${!sessionReady ? 'disabled' : ''}
                                    class="w-7 h-7 rounded-md bg-white border border-slate-300 hover:bg-slate-100 font-extrabold disabled:opacity-40">-</button>
                                <input type="number" min="0" max="${nbPresents || 999}" data-p2-adh="${escapeHtml(p.id)}" value="${escapeHtml(adhVal)}" placeholder="0" ${!sessionReady ? 'disabled' : ''}
                                    class="w-16 text-center font-extrabold bg-white border border-slate-300 rounded-md py-1 disabled:opacity-40">
                                <button type="button" data-p2-step-pid="${escapeHtml(p.id)}" data-p2-step-delta="1" ${!sessionReady ? 'disabled' : ''}
                                    class="w-7 h-7 rounded-md bg-white border border-slate-300 hover:bg-slate-100 font-extrabold disabled:opacity-40">+</button>
                            </div>
                            <button type="button" data-p2-save-adh="${escapeHtml(p.id)}" ${!sessionReady ? 'disabled' : ''}
                                class="px-3 py-1.5 rounded-lg bg-indigo-900 hover:bg-indigo-800 text-white font-bold disabled:opacity-40">
                                Enregistrer
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('[data-p2-detail]').forEach(el => {
            el.addEventListener('click', () => {
                const prop = items.find(x => x.id === el.getAttribute('data-p2-detail'));
                if (prop) openPropDetailModal(prop, 'p2_commission');
            });
        });

        const persistAdhesion = (pid, delayMs = 0) => {
            const inp = listEl.querySelector(`[data-p2-adh="${CSS.escape(pid)}"]`);
            if (!inp) return;
            const val = inp.value === '' ? null : Math.max(0, parseInt(inp.value, 10) || 0);
            if (val !== null && nbPresents && val > nbPresents) {
                showToast(`Le nombre d’adhésions (${val}) ne peut pas dépasser le nombre de présents (${nbPresents}).`, 'warning');
                return;
            }
            if (state.p2AdhesionTimers[pid]) clearTimeout(state.p2AdhesionTimers[pid]);
            state.p2AdhesionTimers[pid] = setTimeout(async () => {
                delete state.p2AdhesionTimers[pid];
                try {
                    await API.commissionSetAdhesion(state.currentTheme, state.commissionGlobalCode, pid, val);
                    await Promise.all([loadPhase2View(true), refreshOverview()]);
                    if (delayMs === 0) showToast('Adhésion enregistrée.', 'success');
                } catch (err) {
                    showToast(err.message, 'error');
                }
            }, delayMs);
        };

        listEl.querySelectorAll('[data-p2-save-adh]').forEach(btn => {
            btn.addEventListener('click', () => {
                const pid = btn.getAttribute('data-p2-save-adh');
                if (pid) persistAdhesion(pid, 0);
            });
        });

        listEl.querySelectorAll('[data-p2-step-pid]').forEach(btn => {
            btn.addEventListener('click', () => {
                const pid = btn.getAttribute('data-p2-step-pid');
                const delta = parseInt(btn.getAttribute('data-p2-step-delta'), 10) || 0;
                const inp = listEl.querySelector(`[data-p2-adh="${CSS.escape(pid)}"]`);
                if (!inp) return;
                const cur = inp.value === '' ? 0 : (parseInt(inp.value, 10) || 0);
                const next = Math.max(0, Math.min(nbPresents || 999, cur + delta));
                inp.value = String(next);
                persistAdhesion(pid, 400);
            });
        });
    }

    // --- HUB PHASE 4 : Plan de mandat définitif (lecture seule libre) ---
    async function loadPhase4View() {
        const banner = document.getElementById('p4-banner');
        const listEl = document.getElementById('p4-items-list');
        if (!banner || !listEl) return;

        banner.innerHTML = `
            <div class="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-rose-50 to-amber-50/70 border border-rose-200 flex items-start gap-3">
                <div class="text-2xl shrink-0">🎯</div>
                <div>
                    <div class="text-xs font-extrabold uppercase tracking-wider text-rose-800">Étape 4 · Plan de mandat définitif 2026–2032 (à partir du 15/05)</div>
                    <div class="text-sm font-bold text-slate-900 mt-0.5">Les 0 à 3 axes définitifs retenus sur cette thématique après analyse de faisabilité.</div>
                </div>
            </div>
        `;

        listEl.innerHTML = '<div class="py-8 text-center text-sm text-slate-600">Chargement des axes retenus...</div>';
        try {
            const data = await API.getCommissionPublicTop3(state.currentTheme);
            const items = (data && data.items) ? data.items : [];
            const nonRetenues = (data && data.non_retenues) ? data.non_retenues : [];

            const itemsHtml = items.length === 0
                ? '<div class="p-6 rounded-2xl bg-white border border-dashed border-slate-300 text-center text-sm text-slate-600">Aucun axe retenu sur cette thématique pour le moment.</div>'
                : items.map((p, idx) => {
                    const commElu = p.commentaire_elu || p.commentaire || '';
                    const hasTech = p.decision || p.est_competence || p.coherent_financier || p.avis_technicien || p.commentaire_technicien || commElu;
                    const adhPill = (p.pct_adhesion !== null && p.pct_adhesion !== undefined)
                        ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800">${p.pct_adhesion}% adhésion</span>`
                        : '';
                    return `
                        <div class="p-5 rounded-2xl bg-white border-2 border-rose-200 shadow-sm space-y-3">
                            <div class="flex flex-wrap items-start justify-between gap-3">
                                <div class="space-y-1 flex-1 min-w-0">
                                    <div class="flex flex-wrap items-center gap-1.5">
                                        <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-slate-900">⭐ Axe #${p.rang_commission || (idx + 1)}</span>
                                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-900">${p.communes_count || 0} commune(s)</span>
                                        ${adhPill}
                                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">Invest. : ${escapeHtml(p.cout_investissement)}</span>
                                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">Fonct. : ${escapeHtml(p.cout_fonctionnement)}</span>
                                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800">${escapeHtml(p.echeance)}</span>
                                    </div>
                                    <h4 class="text-base sm:text-lg font-extrabold text-slate-900">${escapeHtml(p.intitule)}</h4>
                                    <p class="text-xs sm:text-sm text-slate-600">${escapeHtml(p.description)}</p>
                                </div>
                                <button type="button" data-p4-detail="${escapeHtml(p.id)}" class="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 shrink-0">Fiche complète</button>
                            </div>
                            ${hasTech ? `
                                <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                                    <div><span class="text-slate-500">Compétence EPCI :</span> <strong>${escapeHtml(p.est_competence || '—')}</strong></div>
                                    <div><span class="text-slate-500">Faisabilité fin. :</span> <strong>${escapeHtml(p.coherent_financier || '—')}</strong></div>
                                    <div><span class="text-slate-500">Avis technicien :</span> <strong>${escapeHtml(p.avis_technicien || '—')}</strong></div>
                                    <div><span class="text-slate-500">Avis final élu :</span> <strong class="text-emerald-700">${escapeHtml(p.decision || '—')}</strong></div>
                                    ${p.indicateurs_valides ? `<div class="sm:col-span-2 lg:col-span-4"><span class="text-slate-500">Indicateurs validés :</span> <strong>${escapeHtml(p.indicateurs_valides)}</strong></div>` : ''}
                                    ${p.commentaire_technicien ? `<div class="sm:col-span-2 lg:col-span-4 text-slate-700"><span class="text-slate-500">Commentaire technicien :</span> ${escapeHtml(p.commentaire_technicien)}</div>` : ''}
                                    ${commElu ? `<div class="sm:col-span-2 lg:col-span-4 text-slate-700"><span class="text-slate-500">Commentaire élu :</span> ${escapeHtml(commElu)}</div>` : ''}
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('');

            const nonRetenuesHtml = nonRetenues.length > 0 ? `
                <details class="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                    <summary class="cursor-pointer text-xs sm:text-sm font-extrabold text-slate-700 select-none">
                        📋 Propositions non retenues à l’analyse de faisabilité (${nonRetenues.length}) — voir les motifs
                    </summary>
                    <div class="mt-3 space-y-2.5">
                        ${nonRetenues.map(nr => {
                            const nrCommElu = nr.commentaire_elu || nr.commentaire || '';
                            return `
                            <div class="p-3.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1.5">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <strong class="text-sm text-slate-900">${escapeHtml(nr.intitule)}</strong>
                                    ${nr.decision ? `<span class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 font-bold border border-rose-200">${escapeHtml(nr.decision)}</span>` : ''}
                                </div>
                                <div class="flex flex-wrap gap-3 text-slate-600">
                                    ${nr.est_competence ? `<span>Compétence EPCI : <strong>${escapeHtml(nr.est_competence)}</strong></span>` : ''}
                                    ${nr.coherent_financier ? `<span>Faisabilité financière : <strong>${escapeHtml(nr.coherent_financier)}</strong></span>` : ''}
                                    ${nr.avis_technicien ? `<span>Avis technicien : <strong>${escapeHtml(nr.avis_technicien)}</strong></span>` : ''}
                                </div>
                                ${nr.commentaire_technicien ? `<div class="text-slate-700">Commentaire technicien : ${escapeHtml(nr.commentaire_technicien)}</div>` : ''}
                                ${nrCommElu ? `<div class="text-slate-700">Commentaire élu : ${escapeHtml(nrCommElu)}</div>` : ''}
                            </div>
                        `;
                        }).join('')}
                    </div>
                </details>
            ` : '';

            listEl.innerHTML = itemsHtml + nonRetenuesHtml;

            listEl.querySelectorAll('[data-p4-detail]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const prop = items.find(x => x.id === btn.getAttribute('data-p4-detail'));
                    if (prop) openPropDetailModal(prop, 'p4_plan');
                });
            });
        } catch (err) {
            listEl.innerHTML = `<div class="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center text-sm text-rose-700">${escapeHtml(err.message)}</div>`;
        }
    }

    // --- Modal Détail Fiche Action ---
    function openPropDetailModal(p, context) {
        document.getElementById('detail-intitule').textContent = p.intitule;
        document.getElementById('detail-badges').innerHTML = `
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900">${escapeHtml(p.echeance)}</span>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900">Invest. : ${escapeHtml(p.cout_investissement)}</span>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">Fonct. : ${escapeHtml(p.cout_fonctionnement)}</span>
            ${p.pct_adhesion !== null && p.pct_adhesion !== undefined ? `<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">${p.pct_adhesion}% adhésion</span>` : ''}
            ${context === 'p1_commune' && p.rapporteur ? `<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">${escapeHtml(p.rapporteur)}</span>` : ''}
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
        const detailCommElu = p.commentaire_elu || p.commentaire || '';
        if (context === 'p4_plan' && (p.decision || p.est_competence || p.coherent_financier || p.avis_technicien || p.commentaire_technicien || detailCommElu)) {
            bar.classList.remove('hidden');
            bar.innerHTML = `
                <div class="w-full space-y-1.5 text-xs">
                    <div class="font-extrabold uppercase tracking-wider text-sky-900">🛠️ Analyse de faisabilité (techniciens &amp; élus)</div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <div>Compétence EPCI : <strong>${escapeHtml(p.est_competence || '—')}</strong></div>
                        <div>Faisabilité financière : <strong>${escapeHtml(p.coherent_financier || '—')}</strong></div>
                        <div>Avis technicien : <strong>${escapeHtml(p.avis_technicien || '—')}</strong></div>
                        <div>Avis final élu : <strong class="text-emerald-700">${escapeHtml(p.decision || '—')}</strong></div>
                    </div>
                    ${p.indicateurs_valides ? `<div>Indicateurs validés : <strong>${escapeHtml(p.indicateurs_valides)}</strong></div>` : ''}
                    ${p.commentaire_technicien ? `<div>Commentaire technicien : ${escapeHtml(p.commentaire_technicien)}</div>` : ''}
                    ${detailCommElu ? `<div>Commentaire élu : ${escapeHtml(detailCommElu)}</div>` : ''}
                </div>
            `;
        } else {
            bar.classList.add('hidden');
            bar.innerHTML = '';
        }

        document.getElementById('prop-detail-modal').classList.add('active');
    }

    // --- Brouillon local du formulaire complet ---
    function getDraftStorageKey() {
        if (!state.currentTheme) return '';
        const scope = state.accessMode === 'commune' ? `comm_${state.commune}` : `epci`;
        return `ccmvr_v5_draft_${scope}_${state.currentTheme}`;
    }

    function saveFormDraftLocal() {
        if (state.propModalMode !== 'commune_add') return;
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
        document.getElementById('prop-merge-sources-wrap').classList.add('hidden');
        document.getElementById('prop-merge-sources-list').innerHTML = '';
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

    function fillPropFormFromExisting(prop, sourcesForMerge = []) {
        document.getElementById('prop-intitule').value = (prop.intitule || '').slice(0, 80);
        document.getElementById('prop-intitule-count').textContent = `${Math.min(80, (prop.intitule || '').length)}/80`;
        document.getElementById('prop-description').value = sourcesForMerge.length >= 2
            ? sourcesForMerge.map(s => s.description).join('\n\n')
            : (prop.description || '');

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
    }

    // --- Ouverture du Formulaire Complet (Étape 1 & Étape 2) ---
    function openAddPropositionModal() {
        if (state.p1Fiches.length >= CFG.MAX_FICHES_PAR_COMMUNE) {
            showToast('Vous avez atteint le maximum de 3 fiches action sur cette thématique.', 'warning');
            return;
        }
        state.propModalMode = 'commune_add';
        state.propModalSourceIds = [];
        state.editingPropId = null;
        document.getElementById('prop-modal-title').textContent = 'Créer une fiche action';
        document.getElementById('btn-prop-submit').textContent = 'Enregistrer la fiche ✓';
        const theme = CFG.getThemeById(state.currentTheme);
        document.getElementById('prop-modal-theme-label').textContent = `${theme.icon} ${theme.label} · ${state.commune}`;
        resetPropModalFields();
        restoreFormDraftIfPresent();
        renderPropFormControls();
        showPropStep(state.propStep);
        document.getElementById('prop-modal').classList.add('active');
    }

    function openEditPropositionModal(prop) {
        state.propModalMode = 'commune_edit';
        state.propModalSourceIds = [];
        state.editingPropId = prop.id;
        const theme = CFG.getThemeById(state.currentTheme);
        document.getElementById('prop-modal-theme-label').textContent = `${theme.icon} ${theme.label} · ${state.commune}`;
        document.getElementById('prop-modal-title').textContent = 'Modifier la fiche action';
        document.getElementById('btn-prop-submit').textContent = 'Enregistrer les modifications ✓';
        resetPropModalFields();
        document.getElementById('prop-draft-banner').classList.add('hidden');
        fillPropFormFromExisting(prop);
        renderPropFormControls();
        showPropStep(1);
        document.getElementById('prop-modal').classList.add('active');
    }

    function openCommissionPropModal(sourceIds = []) {
        const theme = CFG.getThemeById(state.currentTheme);
        const isMerge = sourceIds.length >= 2;
        state.propModalMode = isMerge ? 'commission_merge' : 'commission_create';
        state.propModalSourceIds = [...sourceIds];
        state.editingPropId = null;

        document.getElementById('prop-modal-theme-label').textContent = `${theme.icon} ${theme.label} · Commission EPCI`;
        document.getElementById('prop-modal-title').textContent = isMerge
            ? 'Regrouper des fiches en 1 fiche action'
            : 'Créer une nouvelle fiche action';
        document.getElementById('btn-prop-submit').textContent = isMerge
            ? 'Regrouper et enregistrer ✓'
            : 'Créer la fiche action ✓';

        resetPropModalFields();
        document.getElementById('prop-draft-banner').classList.add('hidden');

        if (isMerge) {
            const pool = state.commissionData.items || [];
            const sources = sourceIds.map(id => pool.find(x => x.id === id)).filter(Boolean);
            if (sources.length >= 2) {
                document.getElementById('prop-merge-sources-wrap').classList.remove('hidden');
                document.getElementById('prop-merge-sources-list').innerHTML = sources.map(s => `<li><strong>${escapeHtml(s.intitule)}</strong></li>`).join('');
                fillPropFormFromExisting(sources[0], sources);
            }
        } else {
            state.propDraft.portee_communes = 'toutes_communes';
        }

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
            <button type="button" data-echeance="${escapeHtml(e.value)}" class="choice-card text-center ${state.propDraft.echeance === e.value ? 'selected' : ''}">
                <div class="text-base font-extrabold text-ccmvr_indigo">${escapeHtml(e.label)}</div>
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
        document.getElementById('prop-step-indicator').textContent = `Écran ${n} / 3`;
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
                showToast('Veuillez sélectionner une échéance.', 'warning');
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
            if (state.propDraft.portee_communes === 'notre_commune') communesList = state.commune ? [state.commune] : [];
            else if (state.propDraft.portee_communes === 'plusieurs_communes') communesList = state.propDraft.communes_concernees;
            else communesList = [...CFG.COMMUNES];

            const basePayload = {
                thematique: state.currentTheme,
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

            if (state.propModalMode === 'commune_edit') {
                await API.communeUpdateFiche({
                    ...basePayload,
                    commune: state.commune,
                    code: state.communeCode,
                    proposition_id: state.editingPropId,
                    rapporteur: state.rapporteur
                });
                state.editingPropId = null;
                document.getElementById('prop-modal').classList.remove('active');
                showToast('Fiche action mise à jour !', 'success');
                await Promise.all([loadPhase1View(), refreshOverview()]);
            } else if (state.propModalMode === 'commune_add') {
                await API.communeAddFiche({
                    ...basePayload,
                    commune: state.commune,
                    code: state.communeCode,
                    rapporteur: state.rapporteur
                });
                document.getElementById('prop-modal').classList.remove('active');
                clearFormDraftLocal();
                if (typeof window.confetti === 'function') {
                    window.confetti({ particleCount: 70, spread: 65, origin: { y: 0.65 } });
                }
                showToast('Fiche action enregistrée pour votre commune !', 'success');
                await Promise.all([loadPhase1View(), refreshOverview()]);
            } else {
                await API.commissionCreateOrMergeV2({
                    ...basePayload,
                    code: state.commissionGlobalCode,
                    nb_adhesions: null,
                    source_ids: state.propModalSourceIds
                });
                document.getElementById('prop-modal').classList.remove('active');
                showToast(state.propModalSourceIds.length >= 2
                    ? 'Fiches regroupées en 1 fiche action !'
                    : 'Nouvelle fiche action créée en commission !', 'success');
                await Promise.all([loadPhase2View(), refreshOverview()]);
            }
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = prev;
        }
    }

    function openMerciScreen() {
        const themes = Object.values(state.overviewByTheme);
        const totalFiches = themes.reduce((s, t) => s + (t.commune_fiches_count || 0), 0);
        const themesCount = themes.filter(t => t.commune_fiches_count > 0).length;
        document.getElementById('merci-stats').innerHTML = `
            <span class="px-3 py-1 rounded-full bg-indigo-50 text-indigo-900 font-bold text-sm">${escapeHtml(state.commune)}</span>
            <span class="px-3 py-1 rounded-full bg-amber-50 text-amber-800 font-bold text-sm">${totalFiches} fiche(s) créée(s)</span>
            <span class="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-bold text-sm">${themesCount} / 12 thématiques</span>
        `;
        goToStep('step-merci');
    }

    function init() {
        parseHashDeepLink();
        initQRCode();
        loadPublicPhasesState().then(() => {
            if (state.deepLinkCommissionTheme) {
                openCommissionAuthForTheme(state.deepLinkCommissionTheme);
            }
        });

        const p2Inv = document.getElementById('p2-filter-invest');
        if (p2Inv) {
            p2Inv.innerHTML = '<option value="">Tous coûts invest.</option>' +
                CFG.COUT_INVESTISSEMENT.map(i => `<option value="${escapeHtml(i.value)}">${escapeHtml(i.label)}</option>`).join('');
            p2Inv.addEventListener('change', renderPhase2View);
        }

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

        document.getElementById('btn-zoom-qr').addEventListener('click', openQrModal);
        document.getElementById('btn-close-qr').addEventListener('click', () => document.getElementById('qr-modal').classList.remove('active'));
        document.getElementById('btn-download-qr').addEventListener('click', downloadQrPng);
        document.getElementById('btn-download-qr-modal').addEventListener('click', downloadQrPng);

        document.getElementById('btn-back-to-accueil').addEventListener('click', () => goToStep('step-accueil'));
        document.getElementById('btn-back-to-themes-from-auth').addEventListener('click', async () => {
            if (state.accessMode === 'commission') {
                await refreshOverview();
                goToStep('step-themes');
                renderConstellation();
            } else {
                goToStep('step-accueil');
            }
        });
        document.getElementById('btn-back-to-themes-from-session').addEventListener('click', async () => {
            await refreshOverview();
            goToStep('step-themes');
            renderConstellation();
        });
        document.getElementById('commune-auth-form').addEventListener('submit', submitCommuneAuthForm);
        document.getElementById('commission-auth-form').addEventListener('submit', submitCommissionAuthForm);
        document.getElementById('commission-session-form').addEventListener('submit', submitCommissionSessionForm);

        document.getElementById('btn-change-profile').addEventListener('click', () => {
            state.accessMode = '';
            state.communeCode = '';
            state.commissionGlobalCode = '';
            goToStep('step-accueil');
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
            const inPhase2 = !document.getElementById('hub-phase-2').classList.contains('hidden');
            if (inPhase2) {
                const tieInfo = computeTop3TieInfo(state.commissionData.items || []);
                if (tieInfo.hasTie && !state.commissionData.top3_tie_resolved) {
                    if (!confirm('Attention : plusieurs fiches sont à égalité sur le Top 3 et n’ont pas encore été départagées.\n\nVoulez-vous vraiment quitter sans choisir un Top 3 distinct ?')) {
                        return;
                    }
                }
            }
            await refreshOverview();
            goToStep('step-themes');
            renderConstellation();
        });

        // Phase 1
        document.getElementById('btn-open-add-prop').addEventListener('click', openAddPropositionModal);

        // Phase 2 (Commission EPCI)
        document.getElementById('btn-p2-edit-session').addEventListener('click', () => {
            if (state.currentTheme) openCommissionSessionStep(state.currentTheme);
        });
        document.getElementById('btn-p2-lock').addEventListener('click', () => {
            exitAllProjectorFullscreen();
            state.commissionGlobalCode = '';
            state.pendingCommissionTheme = null;
            enterCommissionThemesView();
        });
        document.getElementById('btn-p2-fullscreen').addEventListener('click', () => {
            toggleProjectorFullscreen('p2-workspace', 'btn-p2-fullscreen', '🖥️ Plein écran');
        });
        document.getElementById('btn-p2-refresh').addEventListener('click', () => loadPhase2View(false));
        document.getElementById('btn-p2-create-action').addEventListener('click', () => openCommissionPropModal([]));
        document.getElementById('btn-close-tie-modal').addEventListener('click', () => document.getElementById('p2-tie-modal').classList.remove('active'));
        document.getElementById('btn-p2-tie-confirm').addEventListener('click', async () => {
            const tieInfo = computeTop3TieInfo(state.commissionData.items || []);
            if (!tieInfo.hasTie || state.tieSelection.size !== tieInfo.slotsToPick) return;
            const chosenIds = [...tieInfo.lockedItems.map(x => x.id), ...Array.from(state.tieSelection)];
            const btn = document.getElementById('btn-p2-tie-confirm');
            btn.disabled = true;
            try {
                await API.commissionChooseTop3(state.currentTheme, state.commissionGlobalCode, chosenIds);
                document.getElementById('p2-tie-modal').classList.remove('active');
                showToast('Top 3 définitif enregistré !', 'success');
                await Promise.all([loadPhase2View(true), refreshOverview()]);
            } catch (err) {
                showToast(err.message, 'error');
            } finally {
                btn.disabled = false;
            }
        });
        document.getElementById('p2-search-input').addEventListener('input', renderPhase2View);

        // Détail proposition
        document.getElementById('btn-close-detail').addEventListener('click', () => document.getElementById('prop-detail-modal').classList.remove('active'));

        // Formulaire complet 3 écrans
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
            await refreshOverview();
            goToStep('step-themes');
            renderConstellation();
        });
        document.getElementById('btn-merci-home').addEventListener('click', () => goToStep('step-accueil'));

        // Fermeture modales (clic fond sombre + Échap)
        const backdropClosableIds = [
            'qr-modal', 'summary-modal', 'prop-detail-modal', 'p2-tie-modal', 'prop-modal',
            'admin-login-modal', 'admin-merge-modal', 'admin-edit-modal', 'admin-reset-modal'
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
                'admin-reset-modal', 'admin-edit-modal', 'admin-merge-modal',
                'prop-modal', 'p2-tie-modal', 'prop-detail-modal', 'summary-modal', 'qr-modal', 'admin-login-modal'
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
