// Rendu interactif de la carte SVG des 14 communes de la CCMVR
window.CCMVR_MAP_UI = (function () {
    const { escapeHtml } = window.CCMVR_CONFIG;

    function getChoroplethColor(value, maxVal) {
        if (!value || value <= 0) return '#f1f5f9';
        const ratio = Math.min(1, value / Math.max(maxVal, 1));
        if (ratio < 0.25) return '#ddd6fe';
        if (ratio < 0.5) return '#a78bfa';
        if (ratio < 0.75) return '#6d5cae';
        return '#42396B';
    }

    /**
     * Génère la carte SVG dans un conteneur donné.
     * options = {
     *   mode: 'select' | 'admin',
     *   selectedCommune: string | null,
     *   statsByCommune: { [commune]: { count: number, points: number, elus: number } },
     *   onSelect: (communeName) => void
     * }
     */
    function render(containerEl, options = {}) {
        const mapData = window.CCMVR_MAP_DATA;
        if (!containerEl || !mapData) return;

        const mode = options.mode || 'select';
        const selected = options.selectedCommune || '';
        const statsByCommune = options.statsByCommune || {};
        const maxCount = Math.max(
            1,
            ...Object.values(statsByCommune).map(s => s.count || 0)
        );

        const pathsHtml = mapData.communes.map(c => {
            const isSelected = c.nom === selected;
            const st = statsByCommune[c.nom] || { count: 0, points: 0, elus: 0 };
            let inlineFill = '';
            if (mode === 'admin' && !isSelected) {
                inlineFill = `style="fill: ${getChoroplethColor(st.count, maxCount)};"`;
            }
            return `<path
                class="commune-shape ${isSelected ? 'selected' : ''}"
                d="${c.path}"
                data-commune="${escapeHtml(c.nom)}"
                ${inlineFill}
                role="button"
                tabindex="0"
                aria-label="${escapeHtml(c.nom)}"
            ></path>`;
        }).join('');

        const labelsHtml = mapData.communes.map(c => {
            const isSelected = c.nom === selected;
            const st = statsByCommune[c.nom] || { count: 0, points: 0, elus: 0 };
            const darkBg = isSelected || (mode === 'admin' && st.count / maxCount >= 0.5);
            return `<g class="pointer-events-none">
                <text
                    class="commune-label ${darkBg ? 'selected' : ''}"
                    x="${c.cx}"
                    y="${mode === 'admin' ? c.cy - 5 : c.cy}"
                >${escapeHtml(c.shortLabel)}</text>
                ${mode === 'admin' ? `
                <text
                    class="commune-label ${darkBg ? 'selected' : ''}"
                    style="font-size:8.5px; opacity:0.9;"
                    x="${c.cx}"
                    y="${c.cy + 8}"
                >${st.count} prop. · ${st.points} pts</text>` : ''}
            </g>`;
        }).join('');

        containerEl.innerHTML = `
            <div class="ccmvr-map-wrap relative">
                <div class="map-tooltip" data-map-tooltip></div>
                <svg class="ccmvr-map-svg" viewBox="${mapData.viewBox}" xmlns="http://www.w3.org/2000/svg">
                    <g>${pathsHtml}</g>
                    <g>${labelsHtml}</g>
                </svg>
            </div>
        `;

        const wrap = containerEl.querySelector('.ccmvr-map-wrap');
        const tooltip = containerEl.querySelector('[data-map-tooltip]');

        containerEl.querySelectorAll('.commune-shape').forEach(shape => {
            const communeName = shape.getAttribute('data-commune');
            const st = statsByCommune[communeName] || { count: 0, points: 0, elus: 0 };

            const showTip = (clientX, clientY) => {
                const rect = wrap.getBoundingClientRect();
                const x = clientX - rect.left;
                const y = clientY - rect.top;
                if (mode === 'admin') {
                    tooltip.innerHTML = `${escapeHtml(communeName)} · ${st.count} prop. · ${st.points} pts · ${st.elus} élu(s)`;
                } else {
                    tooltip.innerHTML = `Cliquer pour choisir <strong>${escapeHtml(communeName)}</strong>`;
                }
                tooltip.style.left = `${x}px`;
                tooltip.style.top = `${y}px`;
                tooltip.classList.add('visible');
            };

            shape.addEventListener('mousemove', e => showTip(e.clientX, e.clientY));
            shape.addEventListener('mouseenter', e => showTip(e.clientX, e.clientY));
            shape.addEventListener('mouseleave', () => tooltip.classList.remove('visible'));

            shape.addEventListener('click', () => {
                if (typeof options.onSelect === 'function') {
                    options.onSelect(communeName);
                }
            });

            shape.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (typeof options.onSelect === 'function') {
                        options.onSelect(communeName);
                    }
                }
            });
        });
    }

    return { render };
})();
