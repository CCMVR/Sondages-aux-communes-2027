// Logique principale côté Élus — Plan-guide CCMVR 2026-2032
window.CCMVR_APP = (function () {
    const CFG = window.CCMVR_CONFIG;
    const API = window.CCMVR_API;
    const MAP_UI = window.CCMVR_MAP_UI;
    const { escapeHtml } = CFG;

    const STORAGE_KEY = 'ccmvr_mandat2027_session_v1';

    const state = {
        commune: '',
        elu: null, // { id, commune, prenom, nom }
        overviewByTheme: {}, // { [thematique]: { total_propositions, total_points, my_propositions_count, my_points_used } }
        currentTheme: null,
        themeProps: [], // propositions de la commune pour la thématique active
        detailPropId: null,
        qrInstanceMain: null,
        qrInstanceModal: null,
        propDraft: resetDraftObject(),
        propStep: 1,
        isVoting: false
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
        }, 3600);
    }

    function goToStep(stepId) {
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
                return st && (st.my_propositions_count > 0 || st.my_points_used > 0);
            }).length;
            progPill.classList.remove('hidden');
            progPill.classList.add('flex');
            document.getElementById('header-progress-count').textContent = `${activeThemes}/12`;
        } else if (state.commune) {
            badge.classList.remove('hidden');
            badge.classList.add('flex');
            document.getElementById('header-commune-name').textContent = state.commune;
            document.getElementById('header-elu-name').textContent = 'Élu non identifié';
            progPill.classList.add('hidden');
        } else {
            badge.classList.add('hidden');
            badge.classList.remove('flex');
            progPill.classList.add('hidden');
        }
    }

    function saveSessionLocal() {
        if (state.commune && state.elu) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                commune: state.commune,
                elu: state.elu
            }));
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

    // --- QR Code ---
    function initQRCode() {
        const url = window.location.href.split('#')[0];
        const urlDisplay = document.getElementById('accueil-url-display');
        if (urlDisplay) urlDisplay.textContent = url;

        const container = document.getElementById('accueil-qrcode');
        if (container && window.QRCode) {
            container.innerHTML = '';
            state.qrInstanceMain = new window.QRCode(container, {
                text: url,
                width: 132,
                height: 132,
                colorDark: '#42396B',
                colorLight: '#ffffff',
                correctLevel: window.QRCode.CorrectLevel.M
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
                text: url,
                width: 240,
                height: 240,
                colorDark: '#42396B',
                colorLight: '#ffffff',
                correctLevel: window.QRCode.CorrectLevel.H
            });
        }
        modal.classList.add('active');
    }

    function downloadQrPng() {
        const container = document.getElementById('qr-modal-box').querySelector('canvas, img')
            || document.getElementById('accueil-qrcode').querySelector('canvas, img');
        if (!container) return;
        let dataUrl = '';
        if (container.tagName === 'CANVAS') {
            dataUrl = container.toDataURL('image/png');
        } else if (container.src) {
            dataUrl = container.src;
        }
        if (!dataUrl) return;
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = 'QR_Enquete_Communes_CCMVR_2027.png';
        a.click();
    }

    // --- Étape 1 : Sélection de commune sur la carte ---
    function renderCommuneSelector() {
        const mapEl = document.getElementById('commune-map-container');
        MAP_UI.render(mapEl, {
            mode: 'select',
            selectedCommune: state.commune,
            onSelect: (communeName) => selectCommune(communeName)
        });

        const gridEl = document.getElementById('commune-pills-grid');
        gridEl.innerHTML = CFG.COMMUNES.map(c => {
            const active = c === state.commune;
            return `<button type="button" data-pick-commune="${escapeHtml(c)}"
                class="pill-toggle ${active ? 'selected' : ''} justify-center text-xs sm:text-sm py-2">
                ${escapeHtml(c)}
            </button>`;
        }).join('');

        gridEl.querySelectorAll('[data-pick-commune]').forEach(btn => {
            btn.addEventListener('click', () => selectCommune(btn.getAttribute('data-pick-commune')));
        });

        const bar = document.getElementById('selected-commune-bar');
        if (state.commune) {
            bar.classList.remove('hidden');
            document.getElementById('selected-commune-label').textContent = state.commune;
        } else {
            bar.classList.add('hidden');
        }
    }

    function selectCommune(communeName) {
        state.commune = communeName;
        renderCommuneSelector();
        updateHeader();
    }

    // --- Étape 2 : Identification Élu (A1 sans mot de passe) ---
    async function loadElusForCommune() {
        document.getElementById('elu-commune-badge').textContent = state.commune;
        const listWrap = document.getElementById('existing-elus-section');
        const listEl = document.getElementById('existing-elus-list');
        listEl.innerHTML = '<div class="text-sm text-slate-400 italic py-2">Chargement des profils de la commune...</div>';
        listWrap.classList.remove('hidden');

        try {
            const elus = await API.getElusCommune(state.commune);
            if (!elus || elus.length === 0) {
                listWrap.classList.add('hidden');
            } else {
                listEl.innerHTML = elus.map(e => `
                    <button type="button"
                        data-elu-id="${escapeHtml(e.id)}"
                        data-elu-prenom="${escapeHtml(e.prenom)}"
                        data-elu-nom="${escapeHtml(e.nom)}"
                        class="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white hover:border-indigo-700 hover:bg-indigo-50/50 transition-all text-left group">
                        <div class="flex items-center gap-3 min-w-0">
                            <span class="w-9 h-9 rounded-full bg-indigo-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                ${escapeHtml((e.prenom[0] || '') + (e.nom[0] || '')).toUpperCase()}
                            </span>
                            <div class="truncate">
                                <div class="font-semibold text-slate-800 truncate">${escapeHtml(e.prenom)} ${escapeHtml(e.nom)}</div>
                                <div class="text-[11px] text-slate-400">Retrouver ma sauvegarde</div>
                            </div>
                        </div>
                        <span class="text-xs font-semibold text-indigo-800 opacity-70 group-hover:opacity-100">Reprendre →</span>
                    </button>
                `).join('');

                listEl.querySelectorAll('[data-elu-id]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        enterAsElu({
                            id: btn.getAttribute('data-elu-id'),
                            commune: state.commune,
                            prenom: btn.getAttribute('data-elu-prenom'),
                            nom: btn.getAttribute('data-elu-nom')
                        });
                    });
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
        await refreshCommuneOverview();
        goToStep('step-themes');
        renderConstellation();
    }

    async function refreshCommuneOverview() {
        if (!state.commune || !state.elu) return;
        try {
            const rows = await API.getCommuneOverview(state.commune, state.elu.id);
            const map = {};
            (rows || []).forEach(r => {
                map[r.thematique] = {
                    total_propositions: Number(r.total_propositions || 0),
                    total_points: Number(r.total_points || 0),
                    my_propositions_count: Number(r.my_propositions_count || 0),
                    my_points_used: Number(r.my_points_used || 0)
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

        let totalMyProps = 0;
        let totalMyPts = 0;
        let activeCount = 0;
        themes.forEach(t => {
            const st = state.overviewByTheme[t.id] || { my_propositions_count: 0, my_points_used: 0 };
            totalMyProps += st.my_propositions_count;
            totalMyPts += st.my_points_used;
            if (st.my_propositions_count > 0 || st.my_points_used > 0) activeCount++;
        });

        let spokesHtml = `<circle class="constellation-orbit" cx="${cx}" cy="${cy}" r="${radius}" />`;
        themes.forEach((t, i) => {
            const angle = (-90 + i * (360 / total)) * (Math.PI / 180);
            const x = cx + radius * Math.cos(angle);
            const y = cy + radius * Math.sin(angle);
            const st = state.overviewByTheme[t.id];
            const contributed = st && (st.my_propositions_count > 0 || st.my_points_used > 0);
            spokesHtml += `<line class="constellation-spoke ${contributed ? 'active-theme' : ''}" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" />`;
        });

        const nodesHtml = themes.map((t, i) => {
            const angle = (-90 + i * (360 / total)) * (Math.PI / 180);
            const leftPct = 50 + (radius / 680) * 100 * Math.cos(angle);
            const topPct = 50 + (radius / 680) * 100 * Math.sin(angle);
            const st = state.overviewByTheme[t.id] || {
                total_propositions: 0,
                total_points: 0,
                my_propositions_count: 0,
                my_points_used: 0
            };
            const contributed = st.my_propositions_count > 0 || st.my_points_used > 0;

            return `
                <button type="button"
                    data-open-theme="${escapeHtml(t.id)}"
                    style="left:${leftPct.toFixed(2)}%; top:${topPct.toFixed(2)}%; --node-color:${t.color};"
                    class="constellation-node ${contributed ? 'contributed' : ''}">
                    ${st.total_propositions > 0 ? `<span class="absolute -top-2 -right-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-900 text-white shadow-sm">${st.total_propositions} idée${st.total_propositions > 1 ? 's' : ''}</span>` : ''}
                    <div class="text-2xl leading-none mb-1">${t.icon}</div>
                    <div class="text-[11px] font-bold text-slate-800 leading-tight line-clamp-2">${escapeHtml(t.shortLabel)}</div>
                    <div class="mt-1 text-[10px] font-semibold ${contributed ? 'text-amber-700' : 'text-slate-400'}">
                        ${st.my_propositions_count}/3 prop · ${st.my_points_used}/10 pts
                    </div>
                </button>
            `;
        }).join('');

        stage.innerHTML = `
            <svg class="constellation-lines" viewBox="0 0 680 680">${spokesHtml}</svg>
            <button type="button" id="constellation-center-btn" class="constellation-center">
                <div class="text-[10px] uppercase tracking-widest text-amber-300 font-bold">Plan-guide</div>
                <div class="text-lg font-extrabold leading-tight my-0.5">2026–2032</div>
                <div class="text-[11px] text-indigo-100">${activeCount}/12 thèmes actifs</div>
                <div class="mt-1.5 text-[10px] px-2.5 py-0.5 rounded-full bg-white/15 font-semibold">
                    ${totalMyProps} prop · ${totalMyPts} pts
                </div>
            </button>
            ${nodesHtml}
        `;

        document.getElementById('constellation-center-btn').addEventListener('click', openMySummaryModal);
        stage.querySelectorAll('[data-open-theme]').forEach(btn => {
            btn.addEventListener('click', () => openThemeHub(btn.getAttribute('data-open-theme')));
        });
    }

    // --- Synthèse personnelle de l'élu ---
    async function openMySummaryModal() {
        const modal = document.getElementById('summary-modal');
        const body = document.getElementById('summary-modal-content');
        body.innerHTML = '<div class="py-10 text-center text-slate-400">Chargement de votre synthèse...</div>';
        modal.classList.add('active');

        try {
            const data = await API.getMySummary(state.commune, state.elu.id);
            const props = data.propositions || [];
            const votes = data.votes || [];
            const totalPts = votes.reduce((s, v) => s + Number(v.points || 0), 0);

            body.innerHTML = `
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
                    <div class="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-100">
                        <div class="text-xs text-indigo-700 font-semibold">Mes propositions</div>
                        <div class="text-2xl font-extrabold text-indigo-950">${props.length}</div>
                    </div>
                    <div class="p-3.5 rounded-2xl bg-amber-50 border border-amber-100">
                        <div class="text-xs text-amber-700 font-semibold">Points répartis</div>
                        <div class="text-2xl font-extrabold text-amber-900">${totalPts}</div>
                    </div>
                    <div class="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-100 col-span-2 sm:col-span-1">
                        <div class="text-xs text-emerald-700 font-semibold">Commune</div>
                        <div class="text-sm font-bold text-emerald-950 truncate mt-1">${escapeHtml(state.commune)}</div>
                    </div>
                </div>

                <h4 class="font-bold text-slate-800 mb-2">Mes propositions soumises</h4>
                ${props.length === 0
                    ? '<p class="text-sm text-slate-500 italic mb-6">Vous n’avez pas encore créé de proposition (vous pouvez aussi uniquement voter).</p>'
                    : `<div class="space-y-2 mb-6">${props.map(p => {
                        const th = CFG.getThemeById(p.thematique);
                        return `<div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                            <div class="min-w-0">
                                <div class="text-[11px] font-bold text-indigo-800">${th.icon} ${escapeHtml(th.label)}</div>
                                <div class="font-semibold text-slate-800 truncate">${escapeHtml(p.intitule)}</div>
                            </div>
                            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-900 text-white shrink-0">${p.total_points} pts commune</span>
                        </div>`;
                    }).join('')}</div>`
                }

                <h4 class="font-bold text-slate-800 mb-2">Mes points attribués dans la commune</h4>
                ${votes.length === 0
                    ? '<p class="text-sm text-slate-500 italic">Aucun point attribué pour le moment.</p>'
                    : `<div class="space-y-2">${votes.map(v => {
                        const th = CFG.getThemeById(v.thematique);
                        return `<div class="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white border border-slate-200">
                            <div class="min-w-0">
                                <span class="text-[11px] font-semibold text-slate-500">${th.icon} ${escapeHtml(th.shortLabel)} · </span>
                                <span class="font-medium text-slate-800">${escapeHtml(v.intitule)}</span>
                            </div>
                            <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 shrink-0">+${v.points} pt${v.points > 1 ? 's' : ''}</span>
                        </div>`;
                    }).join('')}</div>`
                }
            `;
        } catch (err) {
            body.innerHTML = `<div class="text-rose-600 text-sm py-4">${escapeHtml(err.message)}</div>`;
        }
    }

    // --- Étape 4 : Hub Thématique (Nuage collaboratif 10 pts + 0-3 propositions) ---
    async function openThemeHub(thematiqueId) {
        state.currentTheme = thematiqueId;
        const theme = CFG.getThemeById(thematiqueId);
        document.getElementById('hub-theme-icon').textContent = theme.icon;
        document.getElementById('hub-theme-title').textContent = theme.label;
        document.getElementById('hub-commune-label').textContent = state.commune;

        goToStep('step-theme-hub');
        await reloadThemeData();
    }

    async function reloadThemeData() {
        const cloudEl = document.getElementById('hub-cloud-stage');
        cloudEl.innerHTML = '<div class="text-slate-400 text-sm py-8">Chargement des propositions de la commune...</div>';
        try {
            const rows = await API.getThemeData(state.commune, state.currentTheme, state.elu.id);
            state.themeProps = rows || [];
            renderThemeHub();
        } catch (err) {
            cloudEl.innerHTML = `<div class="text-rose-600 text-sm py-6">${escapeHtml(err.message)}</div>`;
        }
    }

    function renderThemeHub() {
        const props = state.themeProps;
        const myPropsCount = props.filter(p => p.is_mine).length;
        const myPointsUsed = props.reduce((sum, p) => sum + Number(p.my_points || 0), 0);
        const remaining = Math.max(0, CFG.MAX_POINTS_PAR_THEME - myPointsUsed);

        // Mise à jour jauge des 10 points
        const pipsWrap = document.getElementById('hub-points-pips');
        pipsWrap.innerHTML = Array.from({ length: CFG.MAX_POINTS_PAR_THEME }, (_, idx) => {
            const isAvailable = idx < remaining;
            return `<span class="point-pip ${isAvailable ? 'available' : 'spent'}" title="${isAvailable ? 'Point disponible' : 'Point déjà distribué'}"></span>`;
        }).join('');
        document.getElementById('hub-points-remaining').textContent = remaining;

        const resetBtn = document.getElementById('btn-reset-votes');
        resetBtn.disabled = myPointsUsed === 0;
        resetBtn.classList.toggle('opacity-40', myPointsUsed === 0);

        // Bouton création 0-3 propositions
        document.getElementById('hub-prop-count').textContent = `${myPropsCount} / ${CFG.MAX_PROPOSITIONS_PAR_ELU}`;
        const addBtn = document.getElementById('btn-open-add-prop');
        const reachedMax = myPropsCount >= CFG.MAX_PROPOSITIONS_PAR_ELU;
        addBtn.disabled = reachedMax;
        addBtn.classList.toggle('opacity-50', reachedMax);
        addBtn.classList.toggle('cursor-not-allowed', reachedMax);

        // Nuage collaboratif
        const cloudEl = document.getElementById('hub-cloud-stage');
        if (props.length === 0) {
            cloudEl.innerHTML = `
                <div class="text-center py-8 max-w-md mx-auto">
                    <div class="text-4xl mb-2">💡</div>
                    <p class="font-semibold text-slate-700">Aucune proposition pour ${escapeHtml(state.commune)} sur cette thématique.</p>
                    <p class="text-sm text-slate-500 mt-1">Soyez le premier élu de votre commune à proposer une action !</p>
                </div>
            `;
            document.getElementById('hub-list-cards').innerHTML = '';
            return;
        }

        const maxTotalPts = Math.max(1, ...props.map(p => Number(p.total_points || 0)));

        // Mélange visuel doux tout en gardant un ordre déterministe stable ou trié par points
        cloudEl.innerHTML = props.map((p, idx) => {
            const pts = Number(p.total_points || 0);
            const myPts = Number(p.my_points || 0);
            const ratio = pts / maxTotalPts;
            const fontSize = (0.88 + ratio * 0.42).toFixed(2);
            const hasMine = myPts > 0;

            return `
                <div class="cloud-bubble ${hasMine ? 'has-my-votes' : ''} ${p.is_mine ? 'is-mine' : ''}"
                    style="--bubble-idx:${idx}; font-size:${fontSize}rem;"
                    data-bubble-id="${escapeHtml(p.id)}">
                    <button type="button"
                        data-vote-delta="-1"
                        data-prop-id="${escapeHtml(p.id)}"
                        ${myPts <= 0 ? 'disabled' : ''}
                        class="vote-quick-btn ${hasMine ? 'bg-white/20 text-white hover:bg-white/30' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'} ${myPts <= 0 ? 'opacity-30 cursor-not-allowed' : ''}"
                        title="Retirer 1 point">−</button>

                    <span class="font-bold leading-snug text-center px-1" data-open-detail="${escapeHtml(p.id)}">
                        ${escapeHtml(p.intitule)}
                        ${p.is_mine ? `<span class="ml-1 inline-block text-[10px] px-1.5 py-0.5 rounded-full ${hasMine ? 'bg-amber-400 text-slate-900' : 'bg-amber-100 text-amber-800'} font-bold align-middle">Moi</span>` : ''}
                    </span>

                    <span class="text-xs font-extrabold px-2 py-0.5 rounded-full ${hasMine ? 'bg-amber-400 text-slate-900' : 'bg-indigo-50 text-indigo-900'}" title="Total des points de la commune">
                        ${pts} pt${pts > 1 ? 's' : ''}
                    </span>

                    <button type="button"
                        data-vote-delta="1"
                        data-prop-id="${escapeHtml(p.id)}"
                        ${remaining <= 0 ? 'disabled' : ''}
                        class="vote-quick-btn ${hasMine ? 'bg-amber-400 text-slate-900 hover:bg-amber-300' : 'bg-indigo-900 text-white hover:bg-indigo-800'} ${remaining <= 0 ? 'opacity-30 cursor-not-allowed' : ''}"
                        title="Attribuer +1 point">+</button>
                </div>
            `;
        }).join('');

        // Cartes synthétiques rapides en dessous pour lecture directe
        const listEl = document.getElementById('hub-list-cards');
        listEl.innerHTML = props.map((p, idx) => {
            const pts = Number(p.total_points || 0);
            const myPts = Number(p.my_points || 0);
            return `
                <div class="p-4 rounded-2xl bg-white/90 border border-slate-200/90 shadow-sm hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="min-w-0 cursor-pointer flex-1" data-open-detail="${escapeHtml(p.id)}">
                        <div class="flex flex-wrap items-center gap-2 mb-1">
                            <span class="text-xs font-extrabold px-2 py-0.5 rounded-full bg-indigo-900 text-white">#${idx + 1} · ${pts} pt${pts > 1 ? 's' : ''}</span>
                            ${myPts > 0 ? `<span class="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Mes points : +${myPts}</span>` : ''}
                            ${p.is_mine ? `<span class="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">Ma proposition</span>` : ''}
                            <span class="text-xs text-slate-400">${escapeHtml(p.echeance)} · ${escapeHtml(p.cout_investissement)}</span>
                        </div>
                        <div class="font-bold text-slate-800 hover:text-indigo-800 transition-colors">${escapeHtml(p.intitule)}</div>
                        <div class="text-xs text-slate-500 line-clamp-1 mt-0.5">${escapeHtml(p.description)}</div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button type="button" data-open-detail="${escapeHtml(p.id)}"
                            class="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-50">
                            Détails
                        </button>
                        <div class="flex items-center bg-slate-100 rounded-xl p-1 gap-1">
                            <button type="button" data-vote-delta="-1" data-prop-id="${escapeHtml(p.id)}"
                                ${myPts <= 0 ? 'disabled' : ''}
                                class="w-7 h-7 rounded-lg bg-white text-slate-700 font-bold shadow-sm disabled:opacity-30">−</button>
                            <span class="w-7 text-center text-xs font-extrabold text-indigo-900">${myPts}</span>
                            <button type="button" data-vote-delta="1" data-prop-id="${escapeHtml(p.id)}"
                                ${remaining <= 0 ? 'disabled' : ''}
                                class="w-7 h-7 rounded-lg bg-indigo-900 text-white font-bold shadow-sm disabled:opacity-30">+</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        // Bind événements (délégation propre)
        document.querySelectorAll('#step-theme-hub [data-vote-delta]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const propId = btn.getAttribute('data-prop-id');
                const delta = parseInt(btn.getAttribute('data-vote-delta'), 10);
                handleVoteAdjust(propId, delta, btn);
            });
        });

        document.querySelectorAll('#step-theme-hub [data-open-detail]').forEach(el => {
            el.addEventListener('click', () => openPropDetailModal(el.getAttribute('data-open-detail')));
        });
    }

    function spawnVotePop(anchorEl, delta) {
        const bubble = anchorEl ? anchorEl.closest('.cloud-bubble') : null;
        if (!bubble) return;
        const pop = document.createElement('span');
        pop.className = 'vote-pop';
        pop.textContent = delta > 0 ? `+${delta}` : `${delta}`;
        bubble.appendChild(pop);
        setTimeout(() => pop.remove(), 750);
    }

    async function handleVoteAdjust(propId, delta, anchorEl = null) {
        if (state.isVoting) return;
        state.isVoting = true;
        try {
            const res = await API.adjustVote(state.elu.id, propId, delta);
            const prop = state.themeProps.find(p => p.id === propId);
            if (prop) {
                prop.my_points = Number(res.my_points);
                prop.total_points = Number(res.total_points);
                prop.voters_count = Number(res.voters_count);
            }
            // Mettre à jour aussi overviewByTheme localement
            if (!state.overviewByTheme[state.currentTheme]) {
                state.overviewByTheme[state.currentTheme] = { total_propositions: state.themeProps.length, total_points: 0, my_propositions_count: 0, my_points_used: 0 };
            }
            state.overviewByTheme[state.currentTheme].my_points_used = Number(res.my_theme_points_used);
            state.overviewByTheme[state.currentTheme].total_points = state.themeProps.reduce((s, p) => s + Number(p.total_points || 0), 0);

            if (anchorEl) spawnVotePop(anchorEl, delta);
            renderThemeHub();
            if (state.detailPropId === propId) {
                updateDetailModalContent(propId);
            }
            updateHeader();
        } catch (err) {
            showToast(err.message, 'warning');
        } finally {
            state.isVoting = false;
        }
    }

    async function handleResetThemeVotes() {
        try {
            await API.resetThemeVotes(state.elu.id, state.currentTheme);
            state.themeProps.forEach(p => {
                p.total_points = Math.max(0, Number(p.total_points || 0) - Number(p.my_points || 0));
                p.my_points = 0;
            });
            if (state.overviewByTheme[state.currentTheme]) {
                state.overviewByTheme[state.currentTheme].my_points_used = 0;
            }
            renderThemeHub();
            updateHeader();
            showToast('Vos 10 points ont été réinitialisés sur cette thématique.', 'info');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    // --- Modal Détail d'une proposition (anonyme entre collègues) ---
    function openPropDetailModal(propId) {
        state.detailPropId = propId;
        updateDetailModalContent(propId);
        document.getElementById('prop-detail-modal').classList.add('active');
    }

    function updateDetailModalContent(propId) {
        const p = state.themeProps.find(item => item.id === propId);
        if (!p) return;
        const myPointsUsed = state.themeProps.reduce((s, x) => s + Number(x.my_points || 0), 0);
        const remaining = Math.max(0, CFG.MAX_POINTS_PAR_THEME - myPointsUsed);

        document.getElementById('detail-intitule').textContent = p.intitule;
        document.getElementById('detail-badges').innerHTML = `
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900">${escapeHtml(p.echeance)}</span>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900">Invest. : ${escapeHtml(p.cout_investissement)}</span>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">Fonct. : ${escapeHtml(p.cout_fonctionnement)}</span>
            ${p.is_mine ? '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Ma proposition</span>' : '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-500">Proposition anonyme de la commune</span>'}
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

        document.getElementById('detail-my-points').textContent = p.my_points || 0;
        document.getElementById('detail-total-points').textContent = p.total_points || 0;
        document.getElementById('detail-remaining-points').textContent = remaining;

        document.getElementById('btn-detail-minus').disabled = (p.my_points || 0) <= 0;
        document.getElementById('btn-detail-plus').disabled = remaining <= 0;
    }

    // --- Modal Parcours guidé en 3 étapes (Nouvelle Proposition) ---
    function openAddPropositionModal() {
        const myCount = state.themeProps.filter(p => p.is_mine).length;
        if (myCount >= CFG.MAX_PROPOSITIONS_PAR_ELU) {
            showToast('Vous avez atteint le maximum de 3 propositions sur cette thématique.', 'warning');
            return;
        }
        state.propDraft = resetDraftObject();
        state.propStep = 1;
        const theme = CFG.getThemeById(state.currentTheme);
        document.getElementById('prop-modal-theme-label').textContent = `${theme.icon} ${theme.label}`;

        document.getElementById('prop-intitule').value = '';
        document.getElementById('prop-intitule-count').textContent = '0/80';
        document.getElementById('prop-description').value = '';
        document.getElementById('prop-besoin').value = '';
        document.getElementById('prop-financements').value = '';
        document.getElementById('prop-acteurs-autres').value = '';
        document.getElementById('prop-indicateurs').value = '';

        renderPropFormControls();
        showPropStep(1);
        document.getElementById('prop-modal').classList.add('active');
    }

    function renderPropFormControls() {
        // Q4 Portée
        const porteeWrap = document.getElementById('prop-portee-cards');
        porteeWrap.innerHTML = CFG.PORTEE_OPTIONS.map(opt => `
            <button type="button" data-portee="${opt.value}"
                class="choice-card ${state.propDraft.portee_communes === opt.value ? 'selected' : ''}">
                <div class="font-bold text-sm text-slate-800">${escapeHtml(opt.label)}</div>
                <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(opt.desc)}</div>
            </button>
        `).join('');
        porteeWrap.querySelectorAll('[data-portee]').forEach(btn => {
            btn.addEventListener('click', () => {
                state.propDraft.portee_communes = btn.getAttribute('data-portee');
                renderPropFormControls();
            });
        });

        const plusieursWrap = document.getElementById('prop-plusieurs-wrap');
        plusieursWrap.classList.toggle('hidden', state.propDraft.portee_communes !== 'plusieurs_communes');

        const pillsWrap = document.getElementById('prop-communes-pills');
        pillsWrap.innerHTML = CFG.COMMUNES.map(c => {
            const active = state.propDraft.communes_concernees.includes(c);
            return `<button type="button" data-toggle-commune="${escapeHtml(c)}" class="pill-toggle text-xs ${active ? 'selected' : ''}">${escapeHtml(c)}</button>`;
        }).join('');
        pillsWrap.querySelectorAll('[data-toggle-commune]').forEach(btn => {
            btn.addEventListener('click', () => {
                const c = btn.getAttribute('data-toggle-commune');
                const list = state.propDraft.communes_concernees;
                if (list.includes(c)) state.propDraft.communes_concernees = list.filter(x => x !== c);
                else state.propDraft.communes_concernees = [...list, c];
                renderPropFormControls();
            });
        });

        // Q5 Investissement
        const investWrap = document.getElementById('prop-invest-cards');
        investWrap.innerHTML = CFG.COUT_INVESTISSEMENT.map(opt => `
            <button type="button" data-invest="${escapeHtml(opt.value)}"
                class="choice-card ${state.propDraft.cout_investissement === opt.value ? 'selected' : ''}">
                <div class="font-bold text-sm text-slate-800">${escapeHtml(opt.label)}</div>
                <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(opt.hint)}</div>
            </button>
        `).join('');
        investWrap.querySelectorAll('[data-invest]').forEach(btn => {
            btn.addEventListener('click', () => {
                state.propDraft.cout_investissement = btn.getAttribute('data-invest');
                renderPropFormControls();
            });
        });

        // Q6 Fonctionnement
        const fonctWrap = document.getElementById('prop-fonct-cards');
        fonctWrap.innerHTML = CFG.COUT_FONCTIONNEMENT.map(opt => `
            <button type="button" data-fonct="${escapeHtml(opt.value)}"
                class="choice-card ${state.propDraft.cout_fonctionnement === opt.value ? 'selected' : ''}">
                <div class="font-bold text-sm text-slate-800">${escapeHtml(opt.label)}</div>
                <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(opt.hint)}</div>
            </button>
        `).join('');
        fonctWrap.querySelectorAll('[data-fonct]').forEach(btn => {
            btn.addEventListener('click', () => {
                state.propDraft.cout_fonctionnement = btn.getAttribute('data-fonct');
                renderPropFormControls();
            });
        });

        // Q7 Financements suggestions
        const finChips = document.getElementById('prop-financements-chips');
        finChips.innerHTML = CFG.FINANCEMENTS_SUGGESTIONS.map(s => `
            <button type="button" data-add-fin="${escapeHtml(s)}" class="pill-toggle text-xs">+ ${escapeHtml(s)}</button>
        `).join('');
        finChips.querySelectorAll('[data-add-fin]').forEach(btn => {
            btn.addEventListener('click', () => {
                const val = btn.getAttribute('data-add-fin');
                const input = document.getElementById('prop-financements');
                const current = input.value.trim();
                if (!current) input.value = val;
                else if (!current.toLowerCase().includes(val.toLowerCase())) input.value = `${current}, ${val}`;
            });
        });

        // Q8 Acteurs
        const actChips = document.getElementById('prop-acteurs-chips');
        actChips.innerHTML = CFG.ACTEURS_OPTIONS.map(a => {
            const active = state.propDraft.acteurs_associer.includes(a);
            return `<button type="button" data-toggle-acteur="${escapeHtml(a)}" class="pill-toggle ${active ? 'selected' : ''}">${escapeHtml(a)}</button>`;
        }).join('');
        actChips.querySelectorAll('[data-toggle-acteur]').forEach(btn => {
            btn.addEventListener('click', () => {
                const a = btn.getAttribute('data-toggle-acteur');
                const list = state.propDraft.acteurs_associer;
                if (list.includes(a)) state.propDraft.acteurs_associer = list.filter(x => x !== a);
                else state.propDraft.acteurs_associer = [...list, a];
                renderPropFormControls();
            });
        });
        document.getElementById('prop-acteurs-autres-wrap').classList.toggle(
            'hidden',
            !state.propDraft.acteurs_associer.includes('Autres')
        );

        // Q9 Échéances
        const echWrap = document.getElementById('prop-echeance-cards');
        echWrap.innerHTML = CFG.ECHEANCES.map(e => `
            <button type="button" data-echeance="${escapeHtml(e.value)}"
                class="choice-card ${state.propDraft.echeance === e.value ? 'selected' : ''}">
                <div class="text-[11px] font-bold uppercase tracking-wider text-amber-600">${escapeHtml(e.short)}</div>
                <div class="font-bold text-sm text-slate-800 mt-0.5">${escapeHtml(e.label)}</div>
                <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(e.badge)}</div>
            </button>
        `).join('');
        echWrap.querySelectorAll('[data-echeance]').forEach(btn => {
            btn.addEventListener('click', () => {
                state.propDraft.echeance = btn.getAttribute('data-echeance');
                renderPropFormControls();
            });
        });
    }

    function showPropStep(n) {
        state.propStep = n;
        [1, 2, 3].forEach(i => {
            document.getElementById(`prop-step-${i}`).classList.toggle('hidden', i !== n);
        });
        document.getElementById('prop-step-indicator').textContent = `Étape ${n} / 3`;
        document.getElementById('btn-prop-prev').classList.toggle('hidden', n === 1);
        document.getElementById('btn-prop-next').classList.toggle('hidden', n === 3);
        document.getElementById('btn-prop-submit').classList.toggle('hidden', n !== 3);
    }

    function validatePropStep(n) {
        if (n === 1) {
            state.propDraft.intitule = document.getElementById('prop-intitule').value.trim();
            state.propDraft.description = document.getElementById('prop-description').value.trim();
            state.propDraft.besoin_publics = document.getElementById('prop-besoin').value.trim();
            if (!state.propDraft.intitule || !state.propDraft.description || !state.propDraft.besoin_publics) {
                showToast('Veuillez renseigner l’intitulé, le contenu concret et le besoin.', 'warning');
                return false;
            }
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
            if (typeof window.confetti === 'function') {
                window.confetti({ particleCount: 70, spread: 65, origin: { y: 0.65 } });
            }
            showToast('Proposition ajoutée au nuage de votre commune !', 'success');
            await Promise.all([reloadThemeData(), refreshCommuneOverview()]);
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = prev;
        }
    }

    // --- Écran Merci ---
    function openMerciScreen() {
        const themes = Object.values(state.overviewByTheme);
        const myProps = themes.reduce((s, t) => s + t.my_propositions_count, 0);
        const myPts = themes.reduce((s, t) => s + t.my_points_used, 0);
        document.getElementById('merci-stats').innerHTML = `
            <span class="px-3 py-1 rounded-full bg-indigo-50 text-indigo-900 font-bold text-sm">${escapeHtml(state.commune)}</span>
            <span class="px-3 py-1 rounded-full bg-amber-50 text-amber-800 font-bold text-sm">${myProps} proposition${myProps > 1 ? 's' : ''}</span>
            <span class="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-bold text-sm">${myPts} point${myPts > 1 ? 's' : ''} distribué${myPts > 1 ? 's' : ''}</span>
        `;
        goToStep('step-merci');
    }

    // --- Initialisation & écouteurs ---
    function init() {
        initQRCode();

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
        document.getElementById('btn-confirm-commune').addEventListener('click', () => {
            if (!state.commune) {
                showToast('Sélectionnez d’abord votre commune sur la carte.', 'warning');
                return;
            }
            goToStep('step-elu');
            loadElusForCommune();
        });

        document.getElementById('btn-back-to-commune').addEventListener('click', () => {
            goToStep('step-commune');
            renderCommuneSelector();
        });
        document.getElementById('elu-form').addEventListener('submit', submitEluForm);

        document.getElementById('btn-change-profile').addEventListener('click', () => {
            goToStep('step-commune');
            renderCommuneSelector();
        });

        document.getElementById('btn-open-my-summary').addEventListener('click', openMySummaryModal);
        document.getElementById('btn-close-summary').addEventListener('click', () => document.getElementById('summary-modal').classList.remove('active'));
        document.getElementById('btn-finish-survey').addEventListener('click', openMerciScreen);

        document.getElementById('btn-back-to-themes').addEventListener('click', async () => {
            await refreshCommuneOverview();
            goToStep('step-themes');
            renderConstellation();
        });

        document.getElementById('btn-reset-votes').addEventListener('click', handleResetThemeVotes);
        document.getElementById('btn-open-add-prop').addEventListener('click', openAddPropositionModal);

        // Détail proposition
        document.getElementById('btn-close-detail').addEventListener('click', () => {
            state.detailPropId = null;
            document.getElementById('prop-detail-modal').classList.remove('active');
        });
        document.getElementById('btn-detail-minus').addEventListener('click', () => {
            if (state.detailPropId) handleVoteAdjust(state.detailPropId, -1);
        });
        document.getElementById('btn-detail-plus').addEventListener('click', () => {
            if (state.detailPropId) handleVoteAdjust(state.detailPropId, 1);
        });

        // Formulaire 3 étapes
        document.getElementById('prop-intitule').addEventListener('input', e => {
            document.getElementById('prop-intitule-count').textContent = `${e.target.value.length}/80`;
        });
        document.getElementById('btn-close-prop-modal').addEventListener('click', () => document.getElementById('prop-modal').classList.remove('active'));
        document.getElementById('btn-prop-prev').addEventListener('click', () => {
            if (state.propStep > 1) showPropStep(state.propStep - 1);
        });
        document.getElementById('btn-prop-next').addEventListener('click', () => {
            if (validatePropStep(state.propStep) && state.propStep < 3) {
                showPropStep(state.propStep + 1);
            }
        });
        document.getElementById('btn-prop-submit').addEventListener('click', submitPropositionModal);

        // Merci
        document.getElementById('btn-merci-back-themes').addEventListener('click', async () => {
            await refreshCommuneOverview();
            goToStep('step-themes');
            renderConstellation();
        });
        document.getElementById('btn-merci-home').addEventListener('click', () => goToStep('step-accueil'));
    }

    return { init, showToast };
})();
