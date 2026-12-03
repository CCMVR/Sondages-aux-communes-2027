// Tableau de bord Administrateur — Analyses, Top 3, Graphiques, Comparateur, Modération & Exports
window.CCMVR_ADMIN = (function () {
    const CFG = window.CCMVR_CONFIG;
    const API = window.CCMVR_API;
    const MAP_UI = window.CCMVR_MAP_UI;
    const { escapeHtml } = CFG;

    const adm = {
        email: '',
        raw: { elus: [], propositions: [], votes: [] },
        enriched: [], // propositions enrichies avec totalPoints, votersCount, investBounds, etc.
        filtered: [],
        activeTab: 'overview',
        top3Mode: 'commune', // 'commune' | 'theme'
        dbSubtab: 'props',   // 'props' | 'elus'
        filters: {
            commune: '',
            thematique: '',
            echeance: '',
            invest: '',
            portee: '',
            search: ''
        },
        charts: {}
    };

    function getInvestBounds(val) {
        const found = CFG.COUT_INVESTISSEMENT.find(x => x.value === val);
        return found || { minK: 0, maxK: 0, midK: 0 };
    }

    function enrichData() {
        const votesByProp = {};
        adm.raw.votes.forEach(v => {
            if (!votesByProp[v.proposition_id]) {
                votesByProp[v.proposition_id] = { totalPoints: 0, votersCount: 0 };
            }
            votesByProp[v.proposition_id].totalPoints += Number(v.points || 0);
            votesByProp[v.proposition_id].votersCount += 1;
        });

        adm.enriched = adm.raw.propositions.map(p => {
            const vInfo = votesByProp[p.id] || { totalPoints: 0, votersCount: 0 };
            return {
                ...p,
                totalPoints: vInfo.totalPoints,
                votersCount: vInfo.votersCount,
                investBounds: getInvestBounds(p.cout_investissement)
            };
        });
    }

    function applyFilters() {
        const f = adm.filters;
        const q = (f.search || '').toLowerCase();
        adm.filtered = adm.enriched.filter(p => {
            if (f.commune && p.commune !== f.commune) return false;
            if (f.thematique && p.thematique !== f.thematique) return false;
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

    // Calcule le Top 3 pour chaque couple (commune, thematique)
    function computeRankings(items) {
        const groups = {};
        items.forEach(p => {
            const key = `${p.commune}|||${p.thematique}`;
            if (!groups[key]) groups[key] = [];
            groups[key].push(p);
        });

        const rankings = {};
        Object.entries(groups).forEach(([key, list]) => {
            const sorted = [...list].sort((a, b) => {
                if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
                if (b.votersCount !== a.votersCount) return b.votersCount - a.votersCount;
                return new Date(a.created_at) - new Date(b.created_at);
            });
            const groupTotalPts = sorted.reduce((s, x) => s + x.totalPoints, 0);
            rankings[key] = sorted.map((item, idx) => {
                const isTie = sorted.some((other, oIdx) => oIdx !== idx && other.totalPoints === item.totalPoints && item.totalPoints > 0);
                return {
                    ...item,
                    rank: idx + 1,
                    isTop3: idx < 3,
                    isTie,
                    sharePct: groupTotalPts > 0 ? Math.round((item.totalPoints / groupTotalPts) * 100) : 0
                };
            });
        });
        return rankings;
    }

    // --- Connexion / Déconnexion ---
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
            document.getElementById('admin-user-email').textContent = email;
            document.getElementById('admin-login-modal').classList.remove('active');
            userEl.value = '';
            pwdEl.value = '';
            document.getElementById('admin-dashboard').classList.add('active');
            await loadData();
        } catch (err) {
            window.CCMVR_APP.showToast(`Connexion refusée : ${err.message}`, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Déverrouiller';
        }
    }

    async function loadData() {
        try {
            adm.raw = await API.fetchAllAdminData();
            enrichData();
            populateFilterSelects();
            applyFilters();
        } catch (err) {
            window.CCMVR_APP.showToast(err.message, 'error');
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

        fill('adm-filter-commune', CFG.COMMUNES.map(c => ({ v: c, l: c })), 'Toutes les communes (14)');
        fill('adm-filter-theme', CFG.THEMATIQUES.map(t => ({ v: t.id, l: `${t.icon} ${t.label}` })), 'Toutes les thématiques (12)');
        fill('adm-filter-echeance', CFG.ECHEANCES.map(e => ({ v: e.value, l: e.value })), 'Toutes échéances');
        fill('adm-filter-invest', CFG.COUT_INVESTISSEMENT.map(i => ({ v: i.value, l: i.label })), 'Tous coûts invest.');
        fill('adm-filter-portee', CFG.PORTEE_OPTIONS.map(p => ({ v: p.value, l: p.label })), 'Toutes portées');

        // Sélecteurs Nuages & Comparateur
        const cloudC = document.getElementById('adm-cloud-commune');
        const cloudT = document.getElementById('adm-cloud-theme');
        if (cloudC && !cloudC.options.length) {
            cloudC.innerHTML = CFG.COMMUNES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        }
        if (cloudT && !cloudT.options.length) {
            cloudT.innerHTML = CFG.THEMATIQUES.map(t => `<option value="${escapeHtml(t.id)}">${t.icon} ${escapeHtml(t.label)}</option>`).join('');
        }
        const compT = document.getElementById('adm-comp-theme');
        if (compT && !compT.options.length) {
            compT.innerHTML = CFG.THEMATIQUES.map(t => `<option value="${escapeHtml(t.id)}">${t.icon} ${escapeHtml(t.label)}</option>`).join('');
        }
        ['adm-comp-c1', 'adm-comp-c2', 'adm-comp-c3'].forEach((id, idx) => {
            const sel = document.getElementById(id);
            if (sel && !sel.options.length) {
                sel.innerHTML = (idx === 2 ? '<option value="">(Aucune)</option>' : '') +
                    CFG.COMMUNES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
                if (idx === 0) sel.value = 'Monistrol-sur-Loire';
                if (idx === 1) sel.value = 'Bas-en-Basset';
                if (idx === 2) sel.value = 'Sainte-Sigolène';
            }
        });
        const radarSel = document.getElementById('adm-radar-commune');
        if (radarSel && !radarSel.options.length) {
            radarSel.innerHTML = CFG.COMMUNES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        }
    }

    function switchTab(tabId) {
        adm.activeTab = tabId;
        document.querySelectorAll('[data-admin-tab]').forEach(btn => {
            const active = btn.getAttribute('data-admin-tab') === tabId;
            btn.className = active
                ? 'px-4 py-2.5 rounded-xl bg-indigo-900 text-white text-xs sm:text-sm font-bold shadow-sm transition-all whitespace-nowrap'
                : 'px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-200/70 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap';
        });
        document.querySelectorAll('.adm-tab-panel').forEach(panel => {
            panel.classList.toggle('hidden', panel.id !== `adm-panel-${tabId}`);
        });
        renderActiveTab();
    }

    function renderActiveTab() {
        switch (adm.activeTab) {
            case 'overview': renderOverview(); break;
            case 'top3': renderTop3(); break;
            case 'charts': renderCharts(); break;
            case 'clouds': renderCloudsAndComparator(); break;
            case 'database': renderDatabase(); break;
            default: break;
        }
    }

    // --- 1. Vue d'ensemble : KPIs + Carte Choroplèthe + Matrice 14×12 ---
    function renderOverview() {
        const items = adm.filtered;
        const totalProps = items.length;
        const totalPts = items.reduce((s, p) => s + p.totalPoints, 0);
        const communesActives = new Set(items.map(p => p.commune)).size;
        const elusActifs = new Set(adm.raw.elus.filter(e => !adm.filters.commune || e.commune === adm.filters.commune).map(e => e.id)).size;

        const minPPI = items.reduce((s, p) => s + p.investBounds.minK, 0);
        const maxPPI = items.reduce((s, p) => s + p.investBounds.maxK, 0);
        const intercoPct = totalProps > 0
            ? Math.round((items.filter(p => p.portee_communes !== 'notre_commune').length / totalProps) * 100)
            : 0;

        // Thème leader
        const byTheme = {};
        items.forEach(p => { byTheme[p.thematique] = (byTheme[p.thematique] || 0) + 1; });
        const topThemeId = Object.entries(byTheme).sort((a, b) => b[1] - a[1])[0]?.[0];
        const topTheme = topThemeId ? CFG.getThemeById(topThemeId) : null;

        const kpis = [
            { label: 'Propositions filtrées', val: totalProps, sub: `sur ${adm.enriched.length} au total`, accent: 'text-indigo-900 bg-indigo-50 border-indigo-100' },
            { label: 'Points distribués', val: totalPts, sub: `moy. ${totalProps ? (totalPts / totalProps).toFixed(1) : '0'} pts/prop`, accent: 'text-amber-800 bg-amber-50 border-amber-100' },
            { label: 'Communes mobilisées', val: `${communesActives}/14`, sub: `${elusActifs} élu(s) inscrit(s)`, accent: 'text-emerald-800 bg-emerald-50 border-emerald-100' },
            { label: 'Enveloppe PPI indicative', val: `${(minPPI / 1000).toFixed(2)} – ${(maxPPI / 1000).toFixed(2)} M€`, sub: `${intercoPct}% à portée intercommunale`, accent: 'text-rose-800 bg-rose-50 border-rose-100' }
        ];

        document.getElementById('adm-kpi-grid').innerHTML = kpis.map(k => `
            <div class="p-4 rounded-2xl border ${k.accent}">
                <div class="text-xs font-bold uppercase tracking-wider opacity-80">${escapeHtml(k.label)}</div>
                <div class="text-2xl font-extrabold mt-1">${escapeHtml(k.val)}</div>
                <div class="text-xs opacity-75 mt-1">${escapeHtml(k.sub)}${k.label === 'Propositions filtrées' && topTheme ? ` · Top : ${topTheme.icon} ${escapeHtml(topTheme.shortLabel)}` : ''}</div>
            </div>
        `).join('');

        // Carte Choroplèthe
        const statsByCommune = {};
        CFG.COMMUNES.forEach(c => { statsByCommune[c] = { count: 0, points: 0, elus: 0 }; });
        items.forEach(p => {
            if (!statsByCommune[p.commune]) statsByCommune[p.commune] = { count: 0, points: 0, elus: 0 };
            statsByCommune[p.commune].count += 1;
            statsByCommune[p.commune].points += p.totalPoints;
        });
        adm.raw.elus.forEach(e => {
            if (statsByCommune[e.commune]) statsByCommune[e.commune].elus += 1;
        });

        MAP_UI.render(document.getElementById('adm-map-container'), {
            mode: 'admin',
            selectedCommune: adm.filters.commune,
            statsByCommune,
            onSelect: (communeName) => {
                const sel = document.getElementById('adm-filter-commune');
                adm.filters.commune = adm.filters.commune === communeName ? '' : communeName;
                sel.value = adm.filters.commune;
                applyFilters();
            }
        });

        // Matrice 14 Communes × 12 Thématiques
        const matrixEl = document.getElementById('adm-matrix-container');
        const cellCounts = {};
        items.forEach(p => {
            const k = `${p.commune}|||${p.thematique}`;
            if (!cellCounts[k]) cellCounts[k] = { count: 0, pts: 0 };
            cellCounts[k].count += 1;
            cellCounts[k].pts += p.totalPoints;
        });

        const headerCells = CFG.THEMATIQUES.map(t =>
            `<th class="p-1.5 text-center text-[10px] font-bold text-slate-600" title="${escapeHtml(t.label)}">${t.icon}<div class="truncate max-w-[54px]">${escapeHtml(t.shortLabel)}</div></th>`
        ).join('');

        const bodyRows = CFG.COMMUNES.map(c => {
            const cells = CFG.THEMATIQUES.map(t => {
                const info = cellCounts[`${c}|||${t.id}`] || { count: 0, pts: 0 };
                let bg = 'bg-slate-100 text-slate-400';
                if (info.count === 1) bg = 'bg-indigo-100 text-indigo-800';
                else if (info.count === 2) bg = 'bg-indigo-300 text-indigo-950';
                else if (info.count >= 3) bg = 'bg-indigo-900 text-white';
                return `<td class="p-1">
                    <button type="button" data-matrix-c="${escapeHtml(c)}" data-matrix-t="${escapeHtml(t.id)}"
                        class="matrix-cell w-full ${bg}" title="${escapeHtml(c)} · ${escapeHtml(t.label)} : ${info.count} prop., ${info.pts} pts">
                        ${info.count > 0 ? `${info.count}` : '·'}
                    </button>
                </td>`;
            }).join('');
            return `<tr class="border-b border-slate-100">
                <td class="py-1.5 pr-3 text-xs font-bold text-slate-700 whitespace-nowrap">${escapeHtml(c)}</td>
                ${cells}
            </tr>`;
        }).join('');

        matrixEl.innerHTML = `
            <table class="w-full border-collapse">
                <thead><tr class="border-b border-slate-200"><th class="text-left text-xs font-bold text-slate-500 pb-2">Commune</th>${headerCells}</tr></thead>
                <tbody>${bodyRows}</tbody>
            </table>
        `;

        matrixEl.querySelectorAll('[data-matrix-c]').forEach(btn => {
            btn.addEventListener('click', () => {
                adm.filters.commune = btn.getAttribute('data-matrix-c');
                adm.filters.thematique = btn.getAttribute('data-matrix-t');
                document.getElementById('adm-filter-commune').value = adm.filters.commune;
                document.getElementById('adm-filter-theme').value = adm.filters.thematique;
                applyFilters();
                switchTab('top3');
            });
        });
    }

    // --- 2. Top 3 automatique par Commune / Thématique ---
    function renderTop3() {
        const rankings = computeRankings(adm.filtered);
        const container = document.getElementById('adm-top3-container');
        const medalColors = [
            'border-amber-400 bg-gradient-to-br from-amber-50 to-white',
            'border-slate-300 bg-gradient-to-br from-slate-50 to-white',
            'border-orange-300 bg-gradient-to-br from-orange-50/70 to-white'
        ];
        const medals = ['🥇 1er', '🥈 2e', '🥉 3e'];

        if (adm.filtered.length === 0) {
            container.innerHTML = '<div class="text-center py-12 text-slate-400">Aucune proposition ne correspond aux filtres sélectionnés.</div>';
            return;
        }

        if (adm.top3Mode === 'commune') {
            const communes = adm.filters.commune ? [adm.filters.commune] : CFG.COMMUNES;
            container.innerHTML = communes.map(c => {
                const themesHtml = CFG.THEMATIQUES.map(t => {
                    const list = rankings[`${c}|||${t.id}`];
                    if (!list || list.length === 0) return '';
                    const top3 = list.slice(0, 3);
                    return `
                        <div class="p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
                            <div class="flex items-center justify-between mb-3">
                                <span class="font-bold text-sm text-slate-800">${t.icon} ${escapeHtml(t.label)}</span>
                                <span class="text-xs text-slate-500">${list.length} proposition(s)</span>
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                                ${top3.map((p, idx) => `
                                    <div class="p-3.5 rounded-xl border-2 ${medalColors[idx]} shadow-sm">
                                        <div class="flex items-center justify-between gap-2 mb-1.5">
                                            <span class="text-xs font-extrabold text-slate-800">${medals[idx]} ${p.isTie ? '<span class="text-[10px] text-rose-600">(Ex-æquo)</span>' : ''}</span>
                                            <span class="px-2 py-0.5 rounded-full text-xs font-extrabold bg-indigo-900 text-white">${p.totalPoints} pts (${p.sharePct}%)</span>
                                        </div>
                                        <div class="font-bold text-sm text-slate-900 mb-1">${escapeHtml(p.intitule)}</div>
                                        <div class="text-xs text-slate-600 line-clamp-2 mb-2">${escapeHtml(p.description)}</div>
                                        <div class="text-[11px] text-slate-500 flex flex-wrap gap-1.5">
                                            <span>👤 ${escapeHtml(p.auteur_nom)}</span>
                                            <span>· ${escapeHtml(p.cout_investissement)}</span>
                                            <span>· ${escapeHtml(p.echeance.split(' ')[0])}</span>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    `;
                }).filter(Boolean).join('');

                if (!themesHtml) return '';
                return `
                    <div class="mb-6">
                        <h3 class="text-lg font-extrabold text-indigo-950 mb-3 flex items-center gap-2">
                            <span class="w-2.5 h-2.5 rounded-full bg-amber-500"></span> ${escapeHtml(c)}
                        </h3>
                        <div class="space-y-3">${themesHtml}</div>
                    </div>
                `;
            }).filter(Boolean).join('') || '<div class="text-center py-10 text-slate-400">Aucun classement disponible.</div>';
        } else {
            // Vue par Thématique (comparaison des Top 14 communes)
            const themes = adm.filters.thematique ? [CFG.getThemeById(adm.filters.thematique)] : CFG.THEMATIQUES;
            container.innerHTML = themes.map(t => {
                const communesRows = CFG.COMMUNES.map(c => {
                    const list = rankings[`${c}|||${t.id}`];
                    if (!list || list.length === 0) return '';
                    const top3 = list.slice(0, 3);
                    return `
                        <div class="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col lg:flex-row lg:items-center gap-3">
                            <div class="lg:w-48 shrink-0 font-extrabold text-sm text-indigo-950">${escapeHtml(c)}</div>
                            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
                                ${top3.map((p, idx) => `
                                    <div class="px-3 py-2 rounded-lg border ${medalColors[idx]} text-xs">
                                        <div class="font-bold text-slate-800">${medals[idx]} · ${p.totalPoints} pts</div>
                                        <div class="font-semibold text-slate-900 truncate mt-0.5">${escapeHtml(p.intitule)}</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    `;
                }).filter(Boolean).join('');

                if (!communesRows) return '';
                return `
                    <div class="mb-6">
                        <h3 class="text-lg font-extrabold text-indigo-950 mb-3">${t.icon} ${escapeHtml(t.label)}</h3>
                        <div class="space-y-2">${communesRows}</div>
                    </div>
                `;
            }).filter(Boolean).join('');
        }
    }

    // --- 3. Analyses & Graphiques (Chart.js) ---
    function destroyChart(key) {
        if (adm.charts[key]) {
            adm.charts[key].destroy();
            adm.charts[key] = null;
        }
    }

    function renderCharts() {
        if (!window.Chart) return;
        const items = adm.filtered;

        // 1. Propositions & Points par thématique
        destroyChart('themes');
        const thLabels = CFG.THEMATIQUES.map(t => t.shortLabel);
        const thCounts = CFG.THEMATIQUES.map(t => items.filter(p => p.thematique === t.id).length);
        const thPts = CFG.THEMATIQUES.map(t => items.filter(p => p.thematique === t.id).reduce((s, p) => s + p.totalPoints, 0));
        adm.charts.themes = new window.Chart(document.getElementById('chart-themes'), {
            data: {
                labels: thLabels,
                datasets: [
                    { type: 'bar', label: 'Propositions', data: thCounts, backgroundColor: 'rgba(66, 57, 107, 0.85)', borderRadius: 6, yAxisID: 'y' },
                    { type: 'line', label: 'Points cumulés', data: thPts, borderColor: '#EA8E00', backgroundColor: '#EA8E00', tension: 0.3, yAxisID: 'y1' }
                ]
            },
            options: {
                responsive: true,
                plugins: { legend: { position: 'bottom' } },
                scales: {
                    y: { beginAtZero: true, position: 'left', title: { display: true, text: 'Nb propositions' } },
                    y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, title: { display: true, text: 'Points' } }
                }
            }
        });

        // 2. Projection PPI indicative par thématique et échéance (k€ médian)
        destroyChart('ppi');
        const echColors = ['#42396B', '#EA8E00', '#BDC106'];
        adm.charts.ppi = new window.Chart(document.getElementById('chart-ppi'), {
            type: 'bar',
            data: {
                labels: thLabels,
                datasets: CFG.ECHEANCES.map((e, idx) => ({
                    label: e.short,
                    data: CFG.THEMATIQUES.map(t => items
                        .filter(p => p.thematique === t.id && p.echeance === e.value)
                        .reduce((s, p) => s + p.investBounds.midK, 0)),
                    backgroundColor: echColors[idx],
                    borderRadius: 4
                }))
            },
            options: {
                responsive: true,
                plugins: { legend: { position: 'bottom' } },
                scales: {
                    x: { stacked: true },
                    y: { stacked: true, beginAtZero: true, title: { display: true, text: 'Estimation médiane (k€)' } }
                }
            }
        });

        // 3. Coûts d'investissement
        destroyChart('invest');
        adm.charts.invest = new window.Chart(document.getElementById('chart-invest'), {
            type: 'doughnut',
            data: {
                labels: CFG.COUT_INVESTISSEMENT.map(i => i.label),
                datasets: [{
                    data: CFG.COUT_INVESTISSEMENT.map(i => items.filter(p => p.cout_investissement === i.value).length),
                    backgroundColor: ['#BDC106', '#EA8E00', '#E4093B', '#94a3b8']
                }]
            },
            options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
        });

        // 4. Coûts de fonctionnement
        destroyChart('fonct');
        adm.charts.fonct = new window.Chart(document.getElementById('chart-fonct'), {
            type: 'bar',
            data: {
                labels: CFG.COUT_FONCTIONNEMENT.map(f => f.label),
                datasets: [{
                    label: 'Propositions',
                    data: CFG.COUT_FONCTIONNEMENT.map(f => items.filter(p => p.cout_fonctionnement === f.value).length),
                    backgroundColor: '#42396B',
                    borderRadius: 6
                }]
            },
            options: { indexAxis: 'y', responsive: true, plugins: { legend: { display: false } } }
        });

        // 5. Radar comparatif commune vs moyenne CCMVR
        renderRadarChart();

        // 6. Portée territoriale & Acteurs à associer
        destroyChart('portee');
        const porteeLabels = CFG.PORTEE_OPTIONS.map(p => p.label);
        const porteeCounts = CFG.PORTEE_OPTIONS.map(po => items.filter(p => p.portee_communes === po.value).length);
        adm.charts.portee = new window.Chart(document.getElementById('chart-portee'), {
            type: 'bar',
            data: {
                labels: [...porteeLabels, ...CFG.ACTEURS_OPTIONS.map(a => `Associer : ${a}`)],
                datasets: [{
                    label: 'Occurrences',
                    data: [
                        ...porteeCounts,
                        ...CFG.ACTEURS_OPTIONS.map(a => items.filter(p => (p.acteurs_associer || []).includes(a)).length)
                    ],
                    backgroundColor: ['#42396B', '#EA8E00', '#BDC106', '#0284c7', '#16a34a', '#7c3aed', '#db2777', '#64748b'],
                    borderRadius: 6
                }]
            },
            options: { responsive: true, plugins: { legend: { display: false } } }
        });
    }

    function renderRadarChart() {
        const sel = document.getElementById('adm-radar-commune');
        const targetCommune = sel ? sel.value : CFG.COMMUNES[0];
        destroyChart('radar');

        const all = adm.enriched;
        const activeCommunesCount = Math.max(1, new Set(all.map(p => p.commune)).size);
        const communeData = CFG.THEMATIQUES.map(t => all.filter(p => p.commune === targetCommune && p.thematique === t.id).length);
        const avgData = CFG.THEMATIQUES.map(t => Number((all.filter(p => p.thematique === t.id).length / activeCommunesCount).toFixed(2)));

        adm.charts.radar = new window.Chart(document.getElementById('chart-radar'), {
            type: 'radar',
            data: {
                labels: CFG.THEMATIQUES.map(t => t.shortLabel),
                datasets: [
                    {
                        label: targetCommune,
                        data: communeData,
                        borderColor: '#42396B',
                        backgroundColor: 'rgba(66, 57, 107, 0.22)'
                    },
                    {
                        label: 'Moyenne CCMVR',
                        data: avgData,
                        borderColor: '#EA8E00',
                        backgroundColor: 'rgba(234, 142, 0, 0.16)'
                    }
                ]
            },
            options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
        });
    }

    // --- 4. Nuages & Comparateur multi-communes ---
    function renderCloudsAndComparator() {
        const c = document.getElementById('adm-cloud-commune').value || CFG.COMMUNES[0];
        const t = document.getElementById('adm-cloud-theme').value || CFG.THEMATIQUES[0].id;
        const list = adm.enriched
            .filter(p => p.commune === c && p.thematique === t)
            .sort((a, b) => b.totalPoints - a.totalPoints);

        const preview = document.getElementById('adm-cloud-preview');
        if (list.length === 0) {
            preview.innerHTML = `<div class="text-sm text-slate-400 italic py-6 text-center">Aucune proposition pour ${escapeHtml(c)} sur cette thématique.</div>`;
        } else {
            const maxPts = Math.max(1, ...list.map(p => p.totalPoints));
            preview.innerHTML = `<div class="flex flex-wrap gap-3 justify-center py-4">
                ${list.map((p, idx) => {
                    const size = (0.85 + (p.totalPoints / maxPts) * 0.5).toFixed(2);
                    return `<div class="px-4 py-2 rounded-full border-2 ${idx < 3 ? 'border-indigo-800 bg-indigo-900 text-white' : 'border-slate-200 bg-white text-slate-800'} font-bold shadow-sm" style="font-size:${size}rem">
                        ${escapeHtml(p.intitule)} <span class="ml-1.5 text-xs px-2 py-0.5 rounded-full ${idx < 3 ? 'bg-amber-400 text-slate-900' : 'bg-indigo-50 text-indigo-900'}">${p.totalPoints} pts</span>
                    </div>`;
                }).join('')}
            </div>`;
        }

        const compT = document.getElementById('adm-comp-theme').value || CFG.THEMATIQUES[0].id;
        const chosen = [
            document.getElementById('adm-comp-c1').value,
            document.getElementById('adm-comp-c2').value,
            document.getElementById('adm-comp-c3').value
        ].filter(Boolean);

        const compRes = document.getElementById('adm-comp-result');
        compRes.innerHTML = chosen.map(commune => {
            const rows = adm.enriched
                .filter(p => p.commune === commune && p.thematique === compT)
                .sort((a, b) => b.totalPoints - a.totalPoints);
            return `
                <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                    <div class="font-extrabold text-indigo-950 mb-3 flex items-center justify-between">
                        <span>${escapeHtml(commune)}</span>
                        <span class="text-xs px-2 py-0.5 rounded-full bg-white border border-slate-200">${rows.length} prop.</span>
                    </div>
                    ${rows.length === 0
                        ? '<p class="text-xs text-slate-400 italic">Aucune proposition</p>'
                        : `<div class="space-y-2">${rows.map((r, i) => `
                            <div class="p-3 rounded-xl bg-white border border-slate-200 text-xs">
                                <div class="flex justify-between font-bold text-indigo-900 mb-1">
                                    <span>#${i + 1} · ${r.totalPoints} pts</span>
                                    <span>${escapeHtml(r.cout_investissement)}</span>
                                </div>
                                <div class="font-bold text-slate-800 text-sm">${escapeHtml(r.intitule)}</div>
                                <div class="text-slate-500 mt-1 line-clamp-2">${escapeHtml(r.description)}</div>
                                <div class="text-[11px] text-slate-400 mt-1">👤 ${escapeHtml(r.auteur_nom)} · ${escapeHtml(r.echeance)}</div>
                            </div>
                        `).join('')}</div>`
                    }
                </div>
            `;
        }).join('');
    }

    // --- 5. Base & Modération ---
    function renderDatabase() {
        document.getElementById('adm-props-wrap').classList.toggle('hidden', adm.dbSubtab !== 'props');
        document.getElementById('adm-elus-wrap').classList.toggle('hidden', adm.dbSubtab !== 'elus');

        const rankings = computeRankings(adm.enriched);
        const rankById = {};
        Object.values(rankings).forEach(arr => arr.forEach(item => { rankById[item.id] = item; }));

        const tbodyProps = document.getElementById('adm-tbody-props');
        tbodyProps.innerHTML = adm.filtered.map(p => {
            const th = CFG.getThemeById(p.thematique);
            const r = rankById[p.id];
            return `
                <tr class="border-b border-slate-100 hover:bg-slate-50">
                    <td class="py-2.5 px-2 text-xs font-bold text-indigo-950">${escapeHtml(p.commune)}</td>
                    <td class="py-2.5 px-2 text-xs">${th.icon} ${escapeHtml(th.shortLabel)}</td>
                    <td class="py-2.5 px-2 text-xs font-medium text-slate-700">${escapeHtml(p.auteur_nom)}</td>
                    <td class="py-2.5 px-2 text-sm font-bold text-slate-900 max-w-xs">${escapeHtml(p.intitule)}</td>
                    <td class="py-2.5 px-2 text-xs font-extrabold text-center">
                        <span class="px-2 py-0.5 rounded-full ${r && r.isTop3 ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}">
                            #${r ? r.rank : '-'} · ${p.totalPoints} pts
                        </span>
                    </td>
                    <td class="py-2.5 px-2 text-xs text-slate-600">${escapeHtml(p.cout_investissement)}</td>
                    <td class="py-2.5 px-2 text-xs text-slate-600">${escapeHtml(p.echeance.split(' ')[0])}</td>
                    <td class="py-2.5 px-2 text-right whitespace-nowrap space-x-1">
                        <button type="button" data-print-id="${escapeHtml(p.id)}" class="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-semibold">🖨️ Fiche</button>
                        <button type="button" data-edit-id="${escapeHtml(p.id)}" class="px-2 py-1 rounded bg-indigo-50 text-indigo-800 hover:bg-indigo-100 text-xs font-semibold">Éditer</button>
                        <button type="button" data-del-id="${escapeHtml(p.id)}" class="px-2 py-1 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold">Suppr.</button>
                    </td>
                </tr>
            `;
        }).join('') || '<tr><td colspan="8" class="py-8 text-center text-slate-400">Aucune proposition trouvée.</td></tr>';

        tbodyProps.querySelectorAll('[data-print-id]').forEach(b => b.addEventListener('click', () => printFicheAction(b.getAttribute('data-print-id'))));
        tbodyProps.querySelectorAll('[data-edit-id]').forEach(b => b.addEventListener('click', () => openEditModal(b.getAttribute('data-edit-id'))));
        tbodyProps.querySelectorAll('[data-del-id]').forEach(b => b.addEventListener('click', () => deleteProp(b.getAttribute('data-del-id'))));

        // Table des Élus participants
        const elusFiltered = adm.raw.elus.filter(e => !adm.filters.commune || e.commune === adm.filters.commune);
        const propsByElu = {};
        adm.enriched.forEach(p => { propsByElu[p.elu_id] = (propsByElu[p.elu_id] || 0) + 1; });
        const ptsByElu = {};
        adm.raw.votes.forEach(v => { ptsByElu[v.elu_id] = (ptsByElu[v.elu_id] || 0) + Number(v.points || 0); });

        document.getElementById('adm-tbody-elus').innerHTML = elusFiltered.map(e => `
            <tr class="border-b border-slate-100">
                <td class="py-2.5 px-2 text-xs font-bold text-indigo-950">${escapeHtml(e.commune)}</td>
                <td class="py-2.5 px-2 text-sm font-semibold">${escapeHtml(e.prenom)} ${escapeHtml(e.nom)}</td>
                <td class="py-2.5 px-2 text-xs font-bold">${propsByElu[e.id] || 0}</td>
                <td class="py-2.5 px-2 text-xs font-bold">${ptsByElu[e.id] || 0}</td>
                <td class="py-2.5 px-2 text-xs text-slate-500">${new Date(e.last_seen_at).toLocaleString('fr-FR')}</td>
            </tr>
        `).join('');
    }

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
        if (!confirm('Supprimer définitivement cette proposition et ses votes associés ?')) return;
        try {
            await API.deletePropositionAdmin(id);
            window.CCMVR_APP.showToast('Proposition supprimée.', 'info');
            await loadData();
        } catch (err) {
            window.CCMVR_APP.showToast(err.message, 'error');
        }
    }

    // Impression Fiche Action (Slide 41)
    function printFicheAction(id) {
        const p = adm.enriched.find(x => x.id === id);
        if (!p) return;
        const th = CFG.getThemeById(p.thematique);
        const container = document.getElementById('print-fiche-container');
        container.innerHTML = `
            <div style="font-family: Inter, sans-serif; color: #1e293b; max-width: 780px; margin: 0 auto;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 3px solid #42396B; padding-bottom: 12px; margin-bottom: 20px;">
                    <div>
                        <div style="font-size:11px; text-transform:uppercase; letter-spacing:1px; color:#EA8E00; font-weight:700;">Plan-guide du mandat 2026–2032 · CCMVR</div>
                        <h1 style="font-size:22px; font-weight:800; color:#42396B; margin:4px 0 0;">Fiche Action Projet</h1>
                    </div>
                    <div style="text-align:right; font-size:12px;">
                        <div><strong>Commune :</strong> ${escapeHtml(p.commune)}</div>
                        <div><strong>Score commune :</strong> ${p.totalPoints} pts (${p.votersCount} votant(s))</div>
                    </div>
                </div>
                <table style="width:100%; border-collapse:collapse; font-size:13px;">
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; width:30%; background:#f8fafc;"><strong>1. Intitulé de l’action</strong></td><td style="padding:8px; border:1px solid #cbd5e1;"><strong>${escapeHtml(p.intitule)}</strong></td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Thématique / Commission</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(th.label)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Élu proposant</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.auteur_nom)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Communes concernées</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(CFG.formatPortee(p.portee_communes, p.communes_concernees))}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>2. Contenu concret</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.description)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Besoin & publics</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.besoin_publics)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>3. Partenaires à associer</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml((p.acteurs_associer || []).join(', '))}${p.acteurs_autres ? ` (${escapeHtml(p.acteurs_autres)})` : ''}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Échéance</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.echeance)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>4. Coûts estimés</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">Investissement : ${escapeHtml(p.cout_investissement)} · Fonctionnement : ${escapeHtml(p.cout_fonctionnement)}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>Financements possibles</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.financements || 'À définir')}</td></tr>
                    <tr><td style="padding:8px; border:1px solid #cbd5e1; background:#f8fafc;"><strong>5. Indicateurs de réussite</strong></td><td style="padding:8px; border:1px solid #cbd5e1;">${escapeHtml(p.indicateurs || 'À définir en commission')}</td></tr>
                </table>
            </div>
        `;
        window.print();
    }

    // --- 6. Exports CSV (UTF-8 BOM, séparateur ;) ---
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
        const rankings = computeRankings(adm.filtered);
        const rankById = {};
        Object.values(rankings).forEach(arr => arr.forEach(item => { rankById[item.id] = item; }));

        const headers = [
            'Commune', 'Thematique', 'Rang_Commune', 'Points_Commune', 'Part_Points_%', 'Nb_Votants',
            'Elu_Auteur', 'Intitule', 'Description', 'Besoin_Publics', 'Portee', 'Communes_Concernees',
            'Cout_Investissement', 'Cout_Fonctionnement', 'Financements_Possibles',
            'Acteurs_Associer', 'Acteurs_Autres', 'Echeance', 'Indicateurs_Reussite', 'Date_Creation'
        ];
        const rows = adm.filtered.map(p => {
            const r = rankById[p.id] || {};
            return [
                p.commune,
                CFG.getThemeById(p.thematique).label,
                r.rank || '',
                p.totalPoints,
                r.sharePct || 0,
                p.votersCount,
                p.auteur_nom,
                p.intitule,
                p.description,
                p.besoin_publics,
                p.portee_communes,
                (p.communes_concernees || []).join(', '),
                p.cout_investissement,
                p.cout_fonctionnement,
                p.financements,
                (p.acteurs_associer || []).join(', '),
                p.acteurs_autres,
                p.echeance,
                p.indicateurs,
                new Date(p.created_at).toLocaleDateString('fr-FR')
            ];
        });
        downloadCsv(`Export_Complet_CCMVR_2027_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }

    function exportTop3GrilleCsv() {
        const rankings = computeRankings(adm.filtered);
        const top3Items = [];
        Object.values(rankings).forEach(arr => {
            arr.slice(0, 3).forEach(item => top3Items.push(item));
        });
        const headers = [
            'Commune', 'Thematique', 'Rang_Top3', 'Ex_Aequo', 'Points_Commune', 'Part_%',
            'Intitule', 'Description', 'Cout_Investissement', 'Cout_Fonctionnement', 'Echeance', 'Indicateurs',
            'Grille_1_Competence_CCMVR', 'Grille_2_Enjeux_Servis', 'Grille_3_Coherence_Financiere', 'Grille_Decision_Commission'
        ];
        const rows = top3Items.map(p => [
            p.commune,
            CFG.getThemeById(p.thematique).label,
            p.rank,
            p.isTie ? 'Oui' : 'Non',
            p.totalPoints,
            p.sharePct,
            p.intitule,
            p.description,
            p.cout_investissement,
            p.cout_fonctionnement,
            p.echeance,
            p.indicateurs,
            '', '', '', ''
        ]);
        downloadCsv(`Export_Top3_Grille_Commissions_CCMVR_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }

    function exportMatrixCsv() {
        const headers = ['Commune', ...CFG.THEMATIQUES.map(t => t.label), 'Total_Propositions', 'Total_Points'];
        const rows = CFG.COMMUNES.map(c => {
            let sumC = 0, sumP = 0;
            const cols = CFG.THEMATIQUES.map(t => {
                const sub = adm.filtered.filter(p => p.commune === c && p.thematique === t.id);
                const pts = sub.reduce((s, x) => s + x.totalPoints, 0);
                sumC += sub.length;
                sumP += pts;
                return `${sub.length} (${pts} pts)`;
            });
            return [c, ...cols, sumC, sumP];
        });
        downloadCsv(`Export_Matrice_14x12_CCMVR_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    }

    function init() {
        document.getElementById('btn-open-admin').addEventListener('click', () => {
            document.getElementById('admin-login-modal').classList.add('active');
            document.getElementById('admin-user').focus();
        });
        document.getElementById('btn-close-admin-login').addEventListener('click', () => {
            document.getElementById('admin-login-modal').classList.remove('active');
        });
        document.getElementById('btn-admin-login').addEventListener('click', login);
        document.getElementById('admin-pwd').addEventListener('keydown', e => {
            if (e.key === 'Enter') login();
        });

        document.getElementById('btn-admin-logout').addEventListener('click', () => {
            document.getElementById('admin-dashboard').classList.remove('active');
            API.signOutAdmin();
        });
        document.getElementById('btn-admin-refresh').addEventListener('click', loadData);

        // Filtres
        const bindFilter = (id, key) => {
            document.getElementById(id).addEventListener('change', e => {
                adm.filters[key] = e.target.value;
                applyFilters();
            });
        };
        bindFilter('adm-filter-commune', 'commune');
        bindFilter('adm-filter-theme', 'thematique');
        bindFilter('adm-filter-echeance', 'echeance');
        bindFilter('adm-filter-invest', 'invest');
        bindFilter('adm-filter-portee', 'portee');
        document.getElementById('adm-filter-search').addEventListener('input', e => {
            adm.filters.search = e.target.value;
            applyFilters();
        });
        document.getElementById('btn-adm-reset-filters').addEventListener('click', () => {
            adm.filters = { commune: '', thematique: '', echeance: '', invest: '', portee: '', search: '' };
            ['adm-filter-commune', 'adm-filter-theme', 'adm-filter-echeance', 'adm-filter-invest', 'adm-filter-portee', 'adm-filter-search']
                .forEach(id => { document.getElementById(id).value = ''; });
            applyFilters();
        });

        // Onglets Admin
        document.querySelectorAll('[data-admin-tab]').forEach(btn => {
            btn.addEventListener('click', () => switchTab(btn.getAttribute('data-admin-tab')));
        });

        document.getElementById('adm-top3-mode-commune').addEventListener('click', () => {
            adm.top3Mode = 'commune';
            renderTop3();
        });
        document.getElementById('adm-top3-mode-theme').addEventListener('click', () => {
            adm.top3Mode = 'theme';
            renderTop3();
        });

        document.getElementById('adm-radar-commune').addEventListener('change', renderRadarChart);

        ['adm-cloud-commune', 'adm-cloud-theme', 'adm-comp-theme', 'adm-comp-c1', 'adm-comp-c2', 'adm-comp-c3'].forEach(id => {
            document.getElementById(id).addEventListener('change', renderCloudsAndComparator);
        });

        document.getElementById('adm-subtab-props').addEventListener('click', () => {
            adm.dbSubtab = 'props';
            renderDatabase();
        });
        document.getElementById('adm-subtab-elus').addEventListener('click', () => {
            adm.dbSubtab = 'elus';
            renderDatabase();
        });

        document.getElementById('btn-close-edit-modal').addEventListener('click', () => {
            document.getElementById('admin-edit-modal').classList.remove('active');
        });
        document.getElementById('admin-edit-form').addEventListener('submit', saveEditModal);

        document.getElementById('btn-exp-all').addEventListener('click', exportAllCsv);
        document.getElementById('btn-exp-top3').addEventListener('click', exportTop3GrilleCsv);
        document.getElementById('btn-exp-matrix').addEventListener('click', exportMatrixCsv);
    }

    return { init };
})();
