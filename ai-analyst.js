/* js/ai-analyst.js — Embedded Orbital Intelligence & Internet Search Analyst */

function toggleAiAnalyst(forceOpen = null) {
      const panel = document.getElementById('ai-analyst-panel');
      if (!panel) return;
      const shouldOpen = forceOpen === null ? panel.classList.contains('hidden') : Boolean(forceOpen);
      if (shouldOpen) {
        panel.classList.remove('hidden');
        panel.classList.add('flex');
        updateAiAnalystTargetBanner();
        renderAiChatMessages();
      } else {
        panel.classList.add('hidden');
        panel.classList.remove('flex');
      }
    }

function updateAiAnalystTargetBanner() {
      const nameEl = document.getElementById('ai-target-name');
      const metaEl = document.getElementById('ai-target-meta');
      const clrBtn = document.getElementById('ai-clear-target-btn');
      const sat = state.selectedId ? SATELLITE_BY_ID.get(String(state.selectedId)) : null;
      if (nameEl) nameEl.textContent = sat ? `${sat.name} (#${sat.id})` : '🌐 Global Internet + Live SGP4 Search';
      if (metaEl) metaEl.textContent = sat ? `${sat.orbit} · ${sat.altKm}km` : 'WEB + SGP4';
      if (clrBtn) clrBtn.classList.toggle('hidden', !sat);
    }

function renderAiChatMessages() {
      const box = document.getElementById('ai-chat-messages');
      if (!box) return;
      const sat = state.selectedId ? SATELLITE_BY_ID.get(String(state.selectedId)) : null;
      const intro = sat
        ? `Ready for queries on <strong>${escapeHtmlSafe(sat.name)}</strong> (#${escapeHtmlSafe(sat.id)}, ${sat.orbit}, ${sat.altKm} km) and live orbital/internet intelligence.`
        : `Ready to answer any satellite, orbital, defense, or open-internet query using live SGP4 telemetry (${CONSTELLATION_STATS.liveSgp4Count.toLocaleString()} spacecraft).`;
      const histHtml = (state.aiChatHistory || []).map(m => {
        const linksHtml = Array.isArray(m.links) && m.links.length
          ? `<div class="mt-1.5 pt-1 border-t border-slate-700/80 flex flex-wrap gap-1">${m.links.map(l => `<a href="${escapeHtmlSafe(l.url)}" target="_blank" rel="noopener noreferrer" class="px-1.5 py-0.5 rounded bg-[#040a16] hover:bg-cyan-950 border border-cyan-500/40 text-[9px] font-mono text-cyan-300 truncate max-w-[160px]">🔗 ${escapeHtmlSafe(l.title)}</a>`).join('')}</div>`
          : '';
        return `
          <div class="rounded-xl px-2.5 py-2 ${m.role === 'user' ? 'bg-cyan-950/80 border border-cyan-500/40 text-cyan-100 ml-6' : 'bg-[#08152b] border border-slate-700 text-slate-200 mr-2'}">
            <div class="font-mono text-[8.5px] text-slate-400 mb-0.5">${m.role === 'user' ? 'OPERATOR' : 'AI ANALYST'} · ${escapeHtmlSafe(m.timeBST || '')}</div>
            <div class="whitespace-pre-line leading-relaxed">${escapeHtmlSafe(m.text)}</div>
            ${linksHtml}
          </div>`;
      }).join('');
      const busyHtml = state.aiIsLoading
        ? `<div class="rounded-xl px-2.5 py-2 bg-[#08152b] border border-cyan-500/40 text-cyan-300 font-mono text-[10px] c2-radar-shimmer">Querying live SGP4 &amp; internet sources...</div>`
        : '';
      box.innerHTML = `<div class="rounded-xl px-2.5 py-2 bg-[#051022] border border-cyan-500/30 text-[10.5px] text-cyan-200">${intro}</div>` + histHtml + busyHtml;
      box.scrollTop = box.scrollHeight;
    }

function detectMentionedSatForAi(queryText) {
      const q = String(queryText || '').trim();
      const noradMatch = q.match(/(?:#|norad\s*#?\s*)(\d{4,6})\b/i) || q.match(/\b(\d{5})\b/);
      if (noradMatch) {
        const byId = SATELLITE_BY_ID.get(noradMatch[1]);
        if (byId) return byId;
      }
      const qLow = q.toLowerCase();
      for (let i = 0; i < VERIFIED_SAT_METADATA.length; i++) {
        const v = VERIFIED_SAT_METADATA[i];
        const s = SATELLITE_BY_ID.get(String(v.id)) || v;
        const baseName = s.name.toLowerCase().split('(')[0].trim();
        if (baseName.length >= 5 && qLow.includes(baseName)) return s;
      }
      const tokens = q.match(/[A-Za-z]{3,}[\s-]?\d{1,5}/g);
      if (tokens) {
        for (let t = 0; t < tokens.length; t++) {
          const matches = searchCatalogMatches(tokens[t], 1);
          if (matches.length > 0) return matches[0];
        }
      }
      return state.selectedId ? SATELLITE_BY_ID.get(String(state.selectedId)) : null;
    }

async function handleAiAnalystSubmit(e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const inp = document.getElementById('ai-analyst-input');
      const q = (inp ? inp.value : '').trim();
      if (!q || state.aiIsLoading) return;
      if (inp) inp.value = '';
      const timeBST = formatBST(new Date(state.simTimeMs)).slice(11, 19) + ' BST';
      state.aiChatHistory.push({ role: 'user', text: q, timeBST });
      state.aiIsLoading = true;
      renderAiChatMessages();

      const lines = [], links = [];
      const sat = detectMentionedSatForAi(q);
      const qLow = q.toLowerCase();

      if (qLow.includes('inside') || qLow.includes('over bangladesh') || qLow.includes('over bd') || qLow.includes('sitrep')) {
        const insideList = SATELLITES.filter(s => state.positions[s.id]?.insideBD);
        const watchingList = (CONSTELLATION_STATS.constantSats || []).filter(s => isSatWatchingBD(s, state.positions[s.id]));
        lines.push(`🇧🇩 Live Bangladesh (+${state.settings.bufferKm} km) Airspace Sitrep (${formatBST(new Date(state.simTimeMs))}):`);
        lines.push(`• Active Overflights Inside Perimeter: ${insideList.length} ${insideList.length ? '(' + insideList.slice(0, 6).map(s => `${s.name} #${s.id}`).join(', ') + ')' : '(Perimeter currently clear)'}`);
        lines.push(`• 24/7 Constant Watch GEO/IGSO Coverage: ${watchingList.length} satellites (${watchingList.slice(0, 5).map(s => s.name).join(', ')})`);
        lines.push(`• Global Live SGP4 Fleet: ${CONSTELLATION_STATS.liveSgp4Count.toLocaleString()} active (${CONSTELLATION_STATS.militaryCount.toLocaleString()} military, ${CONSTELLATION_STATS.reenteringCount} re-entering).`);
      }

      if (sat) {
        if (sat.satrec && !state.positions[sat.id]) {
          const pFresh = getSatPositionAt(sat, state.simTimeMs, false);
          if (pFresh) state.positions[sat.id] = pFresh;
        }
        const pos = state.positions[sat.id];
        const rp = computeSatOverBdProfile(sat);
        const look = pos ? (pos.look || computeLookAnglesFromBD(pos.lat, pos.lon, pos.altKm || sat.altKm)) : null;
        const coordTxt = pos ? formatSignedCoordPair(pos.lat, pos.lon) : 'Awaiting live SGP4 fix';
        const distTxt = pos ? (pos.insideBD ? `🚨 INSIDE BD +${state.settings.bufferKm}KM ZONE` : `${pos.distToBDKm} km from Dhaka`) : 'N/A';
        lines.push(`🛰️ ${sat.name} (NORAD #${sat.id} · ${sat.country} · ${sat.orbit}${sat.isMilitary ? ' · ◆ MILITARY ' + sat.milRole : ''})`);
        lines.push(`• Live SGP4 Telemetry: ${pos ? pos.altKm : sat.altKm} km altitude · ${pos ? pos.speedKms : sat.speedKms} km/s · Inclination ${sat.incDeg ?? 0}°`);
        lines.push(`• Subpoint & BD Look: ${coordTxt} · ${distTxt}${look ? ` · AZ ${look.azDeg}° / EL ${look.elevDeg}°` : ''}`);
        lines.push(`• Sensor & Data Gathered: ${sat.sensor} — ${sat.dataGathered}`);
        lines.push(`• Altitude Profile: Old ${rp.oldAltKm} km → Current ${rp.curAltKm} km (▼ ${rp.kmDown} km · ${rp.pattern})`);
        if (sat.mission) lines.push(`• Mission Profile: ${sat.mission}`);
      } else if (lines.length === 0) {
        lines.push(`Live SGP4 catalog has ${CONSTELLATION_STATS.liveSgp4Count.toLocaleString()} authentic spacecraft (${CONSTELLATION_STATS.starlinkCount.toLocaleString()} Starlink, ${CONSTELLATION_STATS.militaryCount.toLocaleString()} military) synced via ${state.liveFeedSource}.`);
      }

      const searchTopic = sat ? sat.name.split('(')[0].trim() : q.slice(0, 80);
      try {
        const ctrl = new AbortController();
        setTimeout(() => ctrl.abort(), 4500);
        const wRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(searchTopic)}`, { signal: ctrl.signal });
        if (wRes.ok) {
          const wData = await wRes.json();
          if (wData && wData.extract && wData.type !== 'disambiguation') {
            lines.push(`\n🌐 Internet Reference (${wData.title}): ${wData.extract}`);
            if (wData.content_urls?.desktop?.page) links.push({ title: wData.title, url: wData.content_urls.desktop.page });
          }
        }
      } catch {}

      try {
        const ctrl2 = new AbortController();
        setTimeout(() => ctrl2.abort(), 4500);
        const ddgRes = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(searchTopic)}&format=json&no_html=1&skip_disambig=1`, { signal: ctrl2.signal });
        if (ddgRes.ok) {
          const ddg = await ddgRes.json();
          if (ddg && ddg.AbstractText && !lines.some(l => l.includes(ddg.AbstractText.slice(0, 40)))) {
            lines.push(`\n🔎 Web Intel: ${ddg.AbstractText}`);
            if (ddg.AbstractURL) links.push({ title: ddg.AbstractSource || 'Reference', url: ddg.AbstractURL });
          }
        }
      } catch {}

      state.aiIsLoading = false;
      state.aiChatHistory.push({
        role: 'assistant', text: lines.join('\n'), links: links.slice(0, 3),
        timeBST: formatBST(new Date(state.simTimeMs)).slice(11, 19) + ' BST'
      });
      renderAiChatMessages();
    }
