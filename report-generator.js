/* js/report-generator.js — 3-Sector Surveillance, Time-Wise & Re-Entry PDF/XLS/CSV */

function scanSatPassesForSlice(satsSlice, nowMs, totalMin, historical) {
      const out = [];
      const stepMin = 1.5;
      for (let i = 0; i < satsSlice.length; i++) {
        const sat = satsSlice[i];
        let inPass = false, startMin = 0, minDist = 99999, nearestSite = 'Dhaka Central';
        for (let m = 0; m <= totalMin; m += stepMin) {
          const offsetMin = historical ? -(totalMin - m) : m;
          const tMs = nowMs + offsetMin * 60000;
          const pos = getSatPositionAt(sat, tMs, true, false);
          if (!pos) continue;
          if (pos.insideBD) {
            if (!inPass) {
              inPass = true; startMin = offsetMin; minDist = pos.distToBDKm;
              const full = getSatPositionAt(sat, tMs, false, false);
              nearestSite = (full && full.closestTarget) ? full.closestTarget.name : 'Bangladesh Perimeter';
            } else if (pos.distToBDKm < minDist) {
              minDist = pos.distToBDKm;
              const full = getSatPositionAt(sat, tMs, false, false);
              nearestSite = (full && full.closestTarget) ? full.closestTarget.name : nearestSite;
            }
          } else if (inPass) {
            inPass = false;
            const entryMs = nowMs + startMin * 60000, exitMs = tMs;
            const startBSTFull = formatBST(new Date(entryMs)), exitBSTFull = formatBST(new Date(exitMs));
            const entryUTCStr = formatUTC(new Date(entryMs)), exitUTCStr = formatUTC(new Date(exitMs));
            out.push({
              sat: sanitizeOperationalText(sat.name), norad: sat.id, country: sat.country, orbit: sat.orbit,
              satType: getDataBadgeMeta(sat).tag, isMilitary: Boolean(sat.isMilitary), milRole: sat.milRole || '',
              sensor: sanitizeOperationalText(sat.sensor), dataGathered: sanitizeOperationalText(sat.dataGathered),
              startMs: entryMs, endMs: exitMs, dateStr: startBSTFull.slice(0, 10),
              entryTimeStr: `${startBSTFull.slice(11, 19)} BST (${entryUTCStr.slice(0, 8)} UTC)`,
              exitTimeStr: `${exitBSTFull.slice(11, 19)} BST (${exitUTCStr.slice(0, 8)} UTC)`,
              startBST: startBSTFull, endBST: exitBSTFull,
              durMin: Math.max(1, Math.round(offsetMin - startMin)), minDistKm: Math.max(0, Math.round(minDist)),
              nearestSite, risk: sat.risk || 'MEDIUM'
            });
          }
        }
        if (inPass) {
          const entryMs = nowMs + startMin * 60000, exitMs = nowMs + (historical ? 0 : totalMin * 60000);
          const startBSTFull = formatBST(new Date(entryMs)), exitBSTFull = formatBST(new Date(exitMs));
          const entryUTCStr = formatUTC(new Date(entryMs)), exitUTCStr = formatUTC(new Date(exitMs));
          out.push({
            sat: sanitizeOperationalText(sat.name), norad: sat.id, country: sat.country, orbit: sat.orbit,
            satType: getDataBadgeMeta(sat).tag, isMilitary: Boolean(sat.isMilitary), milRole: sat.milRole || '',
            sensor: sanitizeOperationalText(sat.sensor), dataGathered: sanitizeOperationalText(sat.dataGathered),
            startMs: entryMs, endMs: exitMs, dateStr: startBSTFull.slice(0, 10),
            entryTimeStr: `${startBSTFull.slice(11, 19)} BST (${entryUTCStr.slice(0, 8)} UTC)`,
            exitTimeStr: `${exitBSTFull.slice(11, 19)} BST (${exitUTCStr.slice(0, 8)} UTC)`,
            startBST: startBSTFull, endBST: exitBSTFull,
            durMin: Math.max(1, Math.round((exitMs - entryMs) / 60000)), minDistKm: Math.max(0, Math.round(minDist)),
            nearestSite, risk: sat.risk || 'MEDIUM'
          });
        }
      }
      return out;
    }

function computePasses(hours, historical = true) {
      const candidateSats = SATELLITES.filter(s => s.status === 'ACTIVE' && s.satrec && (s.incDeg || 0) >= 16.5);
      const rows = scanSatPassesForSlice(candidateSats, state.simTimeMs, hours * 60, historical);
      rows.sort((a, b) => (historical ? b.startMs - a.startMs : a.startMs - b.startMs));
      return rows;
    }

function computePassesAsync(hours, historical = true, onProgress = null) {
      return new Promise(resolve => {
        const candidateSats = SATELLITES.filter(s => s.status === 'ACTIVE' && s.satrec && (s.incDeg || 0) >= 16.5);
        const nowMs = state.simTimeMs, totalMin = hours * 60, allRows = [], chunkSize = 180;
        let idx = 0;

        function runChunk() {
          if (idx >= candidateSats.length) {
            allRows.sort((a, b) => (historical ? b.startMs - a.startMs : a.startMs - b.startMs));
            resolve(allRows);
            return;
          }
          const slice = candidateSats.slice(idx, idx + chunkSize);
          idx += chunkSize;
          const chunkRows = scanSatPassesForSlice(slice, nowMs, totalMin, historical);
          for (let j = 0; j < chunkRows.length; j++) allRows.push(chunkRows[j]);
          if (typeof onProgress === 'function') onProgress(Math.min(100, Math.round((idx / Math.max(1, candidateSats.length)) * 100)));
          setTimeout(runChunk, 0);
        }
        runChunk();
      });
    }

function buildReportTypeClusters(rows) {
      const mapClusters = new Map();
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const typeKey = r.isMilitary ? `MILITARY (${r.milRole || r.satType || 'RECON'})` : (r.satType || 'OPTICAL / EO');
        let c = mapClusters.get(typeKey);
        if (!c) { c = { type: typeKey, passCount: 0, satSet: new Set(), satNames: [], infoSet: new Set() }; mapClusters.set(typeKey, c); }
        c.passCount++;
        if (!c.satSet.has(r.norad)) {
          c.satSet.add(r.norad);
          if (c.satNames.length < 10) c.satNames.push(`${r.sat} (#${r.norad})`);
        }
        if (r.dataGathered) c.infoSet.add(sanitizeOperationalText(r.dataGathered));
      }
      return Array.from(mapClusters.values())
        .map(c => ({
          type: c.type, uniqueSats: c.satSet.size, passCount: c.passCount,
          satList: c.satNames.join(', ') + (c.satSet.size > 10 ? ` (+${c.satSet.size - 10} more)` : ''),
          infoGathered: Array.from(c.infoSet).slice(0, 4).join(' | ')
        }))
        .sort((a, b) => b.passCount - a.passCount);
    }

function filterDaytimePasses(rows) {
      return (rows || []).map(r => {
        const bstDate = new Date((r.startMs || Date.now()) + 6 * 3600000);
        const hr = bstDate.getUTCHours();
        const timeSlot = hr < 6 ? '00:00–06:00 BST' : (hr < 12 ? '06:00–12:00 BST' : (hr < 18 ? '12:00–18:00 BST' : '18:00–24:00 BST'));
        return Object.assign({}, r, { daylightWindow: timeSlot });
      });
    }

function renderReportTableAndSummary(rows, hours, reportType = 'surveillance') {
      const summaryEl = document.getElementById('report-summary');
      const clusterEl = document.getElementById('report-cluster-wrap');
      const headEl = document.getElementById('report-table-head');
      const bodyEl = document.getElementById('report-table-body');
      const titleEl = document.getElementById('report-modal-title');
      const subEl = document.getElementById('report-modal-sub');
      if (!bodyEl) return;

      updateReportSectorButtons(reportType);
      const genStamp = `${formatBST(new Date(state.simTimeMs))} (${formatUTC(new Date(state.simTimeMs))})`;

      if (reportType === 'reentry') {
        const reRows = buildInstantReentryWatchList(false).map(item => ({
          sat: sanitizeOperationalText(item.sat.name), norad: item.sat.id, country: item.sat.country, orbit: item.sat.orbit,
          timesCount: item.timesCount, dateStr: item.dateStr, oldAltKm: item.rp.oldAltKm, curAltKm: item.rp.curAltKm,
          kmDown: item.rp.kmDown, descentRate: item.rp.descentKmPerDay, pattern: item.rp.pattern, nearestSite: item.nearestSite
        }));
        state.lastReentryReportRows = reRows;
        const totalTimes = reRows.reduce((acc, r) => acc + r.timesCount, 0);
        const maxDrop = reRows.reduce((m, r) => Math.max(m, r.kmDown), 0);

        if (titleEl) titleEl.textContent = 'ISPR SECTOR 3 — SATELLITE RE-ENTRY WATCH REPORT';
        if (subEl) subEl.textContent = `Bangladesh ADM0 + ${state.settings.bufferKm} km Watch · Generated: ${genStamp}`;

        if (summaryEl) {
          summaryEl.innerHTML = `
            <div class="p-2.5 rounded-xl bg-[#071020] border border-rose-500/40"><div class="text-[9.5px] text-slate-400 uppercase font-bold">Re-Entering Satellites</div><div class="font-mono text-lg font-extrabold text-rose-300">${reRows.length}</div></div>
            <div class="p-2.5 rounded-xl bg-[#071020] border border-amber-500/40"><div class="text-[9.5px] text-slate-400 uppercase font-bold">Total Re-Entry Times</div><div class="font-mono text-lg font-extrabold text-amber-300">${totalTimes}x</div></div>
            <div class="p-2.5 rounded-xl bg-[#071020] border border-cyan-500/40"><div class="text-[9.5px] text-slate-400 uppercase font-bold">Max Altitude Drop</div><div class="font-mono text-lg font-extrabold text-cyan-300">▼ ${maxDrop} km</div></div>
            <div class="p-2.5 rounded-xl bg-[#071020] border border-slate-800"><div class="text-[9.5px] text-slate-400 uppercase font-bold">Report Date</div><div class="font-mono text-xs font-extrabold text-emerald-300 mt-1">${formatBST(new Date(state.simTimeMs)).slice(0, 10)}</div></div>`;
        }
        if (clusterEl) clusterEl.innerHTML = '';
        if (headEl) {
          headEl.innerHTML = `
            <tr class="bg-[#0b1830] text-slate-300 uppercase text-[9.5px] border-b border-slate-700">
              <th class="py-2 px-2.5">Satellite</th><th class="py-2 px-2.5">Re-Entered</th><th class="py-2 px-2.5">Date</th>
              <th class="py-2 px-2.5">Old → Current Alt</th><th class="py-2 px-2.5">Altitude Gone Down</th>
              <th class="py-2 px-2.5">Trajectory Pattern</th><th class="py-2 px-2.5">Nearest BD Site</th>
            </tr>`;
        }
        bodyEl.innerHTML = reRows.length ? reRows.map(r => `
          <tr class="border-b border-slate-800/80 hover:bg-[#0c1a33]">
            <td class="py-1.5 px-2.5 font-bold text-white">${r.sat} <span class="font-mono text-[9.5px] text-slate-400">#${r.norad}</span></td>
            <td class="py-1.5 px-2.5 font-mono font-extrabold text-amber-300">🔁 ${r.timesCount} ${r.timesCount === 1 ? 'Time' : 'Times'}</td>
            <td class="py-1.5 px-2.5 font-mono text-cyan-300 whitespace-nowrap">${r.dateStr}</td>
            <td class="py-1.5 px-2.5 font-mono text-sky-300 whitespace-nowrap">${r.oldAltKm} km → ${r.curAltKm} km</td>
            <td class="py-1.5 px-2.5 font-mono font-extrabold text-amber-300 whitespace-nowrap">▼ ${r.kmDown} km (${r.descentRate} km/d)</td>
            <td class="py-1.5 px-2.5 font-mono text-slate-200">${r.pattern}</td>
            <td class="py-1.5 px-2.5 text-slate-200">${r.nearestSite}</td>
          </tr>`).join('') : `<tr><td colspan="7" class="py-4 px-3 text-center text-slate-400">No re-entering satellites recorded.</td></tr>`;
        return;
      }

      if (reportType === 'daytime') {
        const dayRows = filterDaytimePasses(rows);
        const uniqueSats = new Set(dayRows.map(r => r.norad)).size;
        const highPriorityPasses = dayRows.filter(r => r.risk === 'HIGH').length;

        if (titleEl) titleEl.textContent = `ISPR SECTOR 2 — TIME WISE REPORT (${hours}H WINDOW)`;
        if (subEl) subEl.textContent = `Bangladesh ADM0 + ${state.settings.bufferKm} km Time-Wise Watch · Generated: ${genStamp}`;

        if (summaryEl) {
          summaryEl.innerHTML = `
            <div class="p-2.5 rounded-xl bg-[#071020] border border-amber-500/40"><div class="text-[9.5px] text-slate-400 uppercase font-bold">Total Time-Wise Passes</div><div class="font-mono text-lg font-extrabold text-amber-300">${dayRows.length}</div></div>
            <div class="p-2.5 rounded-xl bg-[#071020] border border-slate-800"><div class="text-[9.5px] text-slate-400 uppercase font-bold">Unique Satellites</div><div class="font-mono text-lg font-extrabold text-white">${uniqueSats}</div></div>
            <div class="p-2.5 rounded-xl bg-[#071020] border border-cyan-500/40"><div class="text-[9.5px] text-slate-400 uppercase font-bold">High-Priority Passes</div><div class="font-mono text-lg font-extrabold text-cyan-300">${highPriorityPasses}</div></div>
            <div class="p-2.5 rounded-xl bg-[#071020] border border-emerald-500/40"><div class="text-[9.5px] text-slate-400 uppercase font-bold">Report Date &amp; Time</div><div class="font-mono text-[10.5px] font-extrabold text-emerald-300 mt-1">${formatBST(new Date(state.simTimeMs))}</div></div>`;
        }
        if (clusterEl) clusterEl.innerHTML = '';
        if (headEl) {
          headEl.innerHTML = `
            <tr class="bg-[#0b1830] text-slate-300 uppercase text-[9.5px] border-b border-slate-700">
              <th class="py-2 px-2.5">Satellite</th><th class="py-2 px-2.5">Time Slot (BST)</th><th class="py-2 px-2.5">Date</th>
              <th class="py-2 px-2.5">Entry Time</th><th class="py-2 px-2.5">Exit Time</th><th class="py-2 px-2.5">Dur</th>
              <th class="py-2 px-2.5">Sensor / Info Gathered</th><th class="py-2 px-2.5">Nearest BD Site</th>
            </tr>`;
        }
        bodyEl.innerHTML = dayRows.length ? dayRows.map(r => `
          <tr class="border-b border-slate-800/80 hover:bg-[#0c1a33]">
            <td class="py-1.5 px-2.5 font-bold text-white">${r.sat} <span class="font-mono text-[9.5px] text-slate-400">#${r.norad}</span></td>
            <td class="py-1.5 px-2.5 font-mono text-[10px] text-amber-300">${r.daylightWindow}</td>
            <td class="py-1.5 px-2.5 font-mono text-slate-200 whitespace-nowrap">${r.dateStr}</td>
            <td class="py-1.5 px-2.5 font-mono text-cyan-300 whitespace-nowrap">${r.entryTimeStr}</td>
            <td class="py-1.5 px-2.5 font-mono text-sky-300 whitespace-nowrap">${r.exitTimeStr}</td>
            <td class="py-1.5 px-2.5 font-mono text-slate-200 whitespace-nowrap">${r.durMin} min</td>
            <td class="py-1.5 px-2.5 text-amber-200">${r.dataGathered}</td>
            <td class="py-1.5 px-2.5 text-slate-200">${r.nearestSite} (${r.minDistKm} km)</td>
          </tr>`).join('') : `<tr><td colspan="8" class="py-4 px-3 text-center text-slate-400">No crossings detected in this ${hours}H window.</td></tr>`;
        return;
      }

      const cwCount = SATELLITES.filter(s => s.status === 'CONSTANT' && isSatWatchingBD(s, state.positions[s.id])).length;
      const highCount = rows.filter(r => r.risk === 'HIGH').length;
      const uniqueSats = new Set(rows.map(r => r.norad)).size;
      const clusters = buildReportTypeClusters(rows);

      if (titleEl) titleEl.textContent = `ISPR SECTOR 1 — SURVEILLANCE REPORT & SATELLITE INTEL CLUSTER (${hours}H WINDOW)`;
      if (subEl) subEl.textContent = `Bangladesh ADM0 + ${state.settings.bufferKm} km Border Watch (${state.geofenceStats.areaKm2.toLocaleString()} km²) · Generated: ${genStamp}`;

      if (summaryEl) {
        summaryEl.innerHTML = `
          <div class="p-2.5 rounded-xl bg-[#071020] border border-slate-800"><div class="text-[9.5px] text-slate-400 uppercase font-bold">Total BD Passes</div><div class="font-mono text-lg font-extrabold text-cyan-300">${rows.length}</div></div>
          <div class="p-2.5 rounded-xl bg-[#071020] border border-slate-800"><div class="text-[9.5px] text-slate-400 uppercase font-bold">Unique Satellites</div><div class="font-mono text-lg font-extrabold text-white">${uniqueSats}</div></div>
          <div class="p-2.5 rounded-xl bg-[#071020] border border-rose-500/40"><div class="text-[9.5px] text-slate-400 uppercase font-bold">High-Priority Passes</div><div class="font-mono text-lg font-extrabold text-rose-400">${highCount}</div></div>
          <div class="p-2.5 rounded-xl bg-[#071020] border border-amber-500/40"><div class="text-[9.5px] text-slate-400 uppercase font-bold">24/7 Constant Watch</div><div class="font-mono text-lg font-extrabold text-amber-300">${cwCount} GEO/IGSO</div></div>`;
      }

      if (clusterEl) {
        clusterEl.innerHTML = clusters.length ? `
          <div class="p-2.5 rounded-xl bg-[#061224] border border-cyan-500/40 space-y-1.5">
            <div class="text-[10.5px] font-extrabold text-cyan-300 uppercase">🛰️ Satellite Type &amp; Intelligence Gathering Cluster Over BD</div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-1.5">
              ${clusters.map(c => `
                <div class="p-2 rounded-lg bg-[#040a16] border border-slate-800 space-y-0.5">
                  <div class="flex items-center justify-between gap-1">
                    <span class="font-mono text-[10.5px] font-extrabold text-amber-300">${c.type}</span>
                    <span class="font-mono text-[9.5px] text-cyan-300">${c.uniqueSats} Sats · ${c.passCount} Passes</span>
                  </div>
                  <div class="text-[10px] text-emerald-200 font-semibold">📥 Info Gathered: ${c.infoGathered}</div>
                  <div class="font-mono text-[9px] text-slate-400 truncate">Satellites: ${c.satList}</div>
                </div>
              `).join('')}
            </div>
          </div>` : '';
      }

      if (headEl) {
        headEl.innerHTML = `
          <tr class="bg-[#0b1830] text-slate-300 uppercase text-[9.5px] border-b border-slate-700">
            <th class="py-2 px-2.5">Satellite</th><th class="py-2 px-2.5">Country / Orbit</th><th class="py-2 px-2.5">Data Gathered from BD</th>
            <th class="py-2 px-2.5">Date</th><th class="py-2 px-2.5">Entry Time</th><th class="py-2 px-2.5">Exit Time</th>
            <th class="py-2 px-2.5">Dur</th><th class="py-2 px-2.5">Nearest BD Site</th><th class="py-2 px-2.5">Risk</th>
          </tr>`;
      }

      bodyEl.innerHTML = rows.length ? rows.map(r => `
        <tr class="border-b border-slate-800/80 hover:bg-[#0c1a33]">
          <td class="py-1.5 px-2.5 font-bold text-white">${r.sat} <span class="font-mono text-[9.5px] text-slate-400">#${r.norad}</span></td>
          <td class="py-1.5 px-2.5 text-slate-300">${r.country} · ${r.orbit}</td>
          <td class="py-1.5 px-2.5 text-amber-200">${r.dataGathered}</td>
          <td class="py-1.5 px-2.5 font-mono text-slate-200 whitespace-nowrap">${r.dateStr}</td>
          <td class="py-1.5 px-2.5 font-mono text-cyan-300 whitespace-nowrap">${r.entryTimeStr}</td>
          <td class="py-1.5 px-2.5 font-mono text-sky-300 whitespace-nowrap">${r.exitTimeStr}</td>
          <td class="py-1.5 px-2.5 font-mono text-slate-200 whitespace-nowrap">${r.durMin} min</td>
          <td class="py-1.5 px-2.5 text-slate-200">${r.nearestSite} (${r.minDistKm} km)</td>
          <td class="py-1.5 px-2.5"><span class="px-1.5 py-0.5 rounded text-[9.5px] font-bold ${r.risk === 'HIGH' ? 'bg-rose-950 text-rose-300 border border-rose-500/50' : 'bg-slate-800 text-slate-300'}">${r.risk}</span></td>
        </tr>`).join('') : `<tr><td colspan="9" class="py-4 px-3 text-center text-slate-400">No LEO/SSO crossings detected in this ${hours}H window.</td></tr>`;
    }

function openReportModal(hours, reportType = 'surveillance') {
      const modal = document.getElementById('report-modal');
      const titleEl = document.getElementById('report-modal-title');
      const subEl = document.getElementById('report-modal-sub');
      const bodyEl = document.getElementById('report-table-body');
      if (!modal || !bodyEl) return;

      const hrs = Number(hours) || 24;
      const rType = reportType || state.lastReportType || 'surveillance';
      state.lastReportHours = hrs;
      state.lastReportType = rType;
      updateReportSectorButtons(rType);

      modal.classList.remove('hidden');
      modal.classList.add('flex');

      if (rType === 'reentry') { renderReportTableAndSummary(state.lastReportRows || [], hrs, 'reentry'); return; }

      const jobId = ++state._reportJobId;
      if (titleEl) titleEl.textContent = rType === 'daytime'
        ? `ISPR SECTOR 2 — TIME WISE REPORT (${hrs}H WINDOW)`
        : `ISPR SECTOR 1 — SURVEILLANCE & INTEL CLUSTER REPORT (${hrs}H WINDOW)`;
      if (subEl) subEl.textContent = `Computing SGP4 overflights across Bangladesh ADM0 + ${state.settings.bufferKm} km perimeter...`;
      bodyEl.innerHTML = `<tr><td colspan="9" class="py-5 px-4 text-center">
        <div class="max-w-md mx-auto space-y-2">
          <div class="text-xs font-bold text-cyan-300">Scanning Live SGP4 Passes... <span id="rep-prog-pct" class="font-mono">0%</span></div>
          <div class="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden c2-radar-shimmer">
            <div id="rep-prog-bar" class="h-full bg-cyan-400 transition-all duration-150" style="width: 8%"></div>
          </div>
        </div>
      </td></tr>`;

      computePassesAsync(hrs, true, pct => {
        if (state._reportJobId !== jobId) return;
        const pEl = document.getElementById('rep-prog-pct');
        const bEl = document.getElementById('rep-prog-bar');
        if (pEl) pEl.textContent = `${pct}%`;
        if (bEl) bEl.style.width = `${pct}%`;
      }).then(rows => {
        if (state._reportJobId !== jobId) return;
        state.lastReportRows = rows;
        state.lastReportHours = hrs;
        renderReportTableAndSummary(rows, hrs, rType);
        showPopupNotification({
          type: 'info',
          badge: rType === 'daytime' ? 'TIME WISE REPORT' : 'SURVEILLANCE',
          title: rType === 'daytime' ? `⏱️ Time wise Report Ready (${hrs}H)` : `📄 Surveillance & Intel Report Ready (${hrs}H)`,
          message: 'Report generated with full Date, Time & Intel Clusters.'
        });
      });
    }

function directExportReport(hours, reportType, fmt) {
      const hrs = Number(hours) || 24;
      state.lastReportHours = hrs;
      state.lastReportType = reportType;
      if (reportType === 'reentry') {
        state.lastReentryReportRows = buildInstantReentryWatchList(false).map(item => ({
          sat: sanitizeOperationalText(item.sat.name), norad: item.sat.id, country: item.sat.country, orbit: item.sat.orbit,
          timesCount: item.timesCount, dateStr: item.dateStr, oldAltKm: item.rp.oldAltKm, curAltKm: item.rp.curAltKm,
          kmDown: item.rp.kmDown, descentRate: item.rp.descentKmPerDay, pattern: item.rp.pattern, nearestSite: item.nearestSite
        }));
        exportReport(fmt, 'reentry');
        return;
      }
      showPopupNotification({ type: 'sync', badge: 'REPORT', title: 'Preparing Report...', message: `Generating ${hrs}H ${reportType.toUpperCase()} ${fmt.toUpperCase()} export...` });
      computePassesAsync(hrs, true).then(rows => { state.lastReportRows = rows; exportReport(fmt, reportType); });
    }

function exportReport(fmt, forcedType = null) {
      const rType = forcedType || state.lastReportType || 'surveillance';
      const hrs = state.lastReportHours || 24;
      const genTimeBST = formatBST(new Date(state.simTimeMs));
      const genTimeUTC = formatUTC(new Date(state.simTimeMs));
      const genDateStr = genTimeBST.slice(0, 10);
      const jsPDFCtor = window.jspdf && window.jspdf.jsPDF;

      if (rType === 'reentry') {
        const reRows = state.lastReentryReportRows && state.lastReentryReportRows.length
          ? state.lastReentryReportRows
          : buildInstantReentryWatchList(false).map(item => ({
              sat: sanitizeOperationalText(item.sat.name), norad: item.sat.id, country: item.sat.country, orbit: item.sat.orbit,
              timesCount: item.timesCount, dateStr: item.dateStr, oldAltKm: item.rp.oldAltKm, curAltKm: item.rp.curAltKm,
              kmDown: item.rp.kmDown, descentRate: item.rp.descentKmPerDay, pattern: item.rp.pattern, nearestSite: item.nearestSite
            }));
        if (fmt === 'pdf' && jsPDFCtor) {
          const doc = new jsPDFCtor({ orientation: 'landscape', unit: 'pt', format: 'a4' });
          const pageW = doc.internal.pageSize.getWidth();
          doc.setFillColor(10, 22, 42); doc.rect(0, 0, pageW, 66, 'F');
          doc.setFillColor(225, 29, 72); doc.rect(0, 66, pageW, 3, 'F');
          doc.setTextColor(253, 164, 175); doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
          doc.text('ISPR — SATELLITE RE-ENTRY WATCH REPORT (BANGLADESH +100 KM)', 34, 28);
          doc.setTextColor(226, 232, 240); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
          doc.text(`Date: ${genDateStr}  |  Generated: ${genTimeBST} (${genTimeUTC})  |  Operator: ${state.currentSession?.email || 'Duty Analyst'}`, 34, 44);
          doc.text(`Re-Entering Satellites: ${reRows.length}  |  Total Re-Entry Times: ${reRows.reduce((a, r) => a + r.timesCount, 0)}x`, 34, 57);
          if (typeof doc.autoTable === 'function') {
            doc.autoTable({
              startY: 82,
              head: [['Satellite', 'NORAD', 'Country', 'Re-Entered', 'Date', 'Old -> Current Alt', 'Km Gone Down', 'Trajectory Pattern', 'Nearest BD Site']],
              body: reRows.length
                ? reRows.map(r => [r.sat, '#' + r.norad, r.country, `${r.timesCount} Times`, r.dateStr, `${r.oldAltKm} -> ${r.curAltKm} km`, `-${r.kmDown} km (${r.descentRate} km/d)`, r.pattern, r.nearestSite])
                : [['No re-entering satellites recorded', '-', '-', '-', '-', '-', '-', '-', '-']],
              theme: 'grid', styles: { fontSize: 7.5, cellPadding: 4, textColor: [15, 23, 42] },
              headStyles: { fillColor: [136, 19, 55], textColor: [255, 255, 255], fontStyle: 'bold' },
              alternateRowStyles: { fillColor: [241, 245, 249] }
            });
          }
          triggerBlobDownload(doc.output('blob'), `ISPR_Reentry_Watch_${genDateStr}.pdf`);
          showPopupNotification({ type: 'success', badge: 'PDF EXPORT', title: '📄 Re-Entry Watch PDF Downloaded', message: `Saved ISPR_Reentry_Watch_${genDateStr}.pdf` });
          return;
        }
        const headers = ['Satellite', 'NORAD', 'Country', 'Re-Entered Times', 'Date', 'Old Alt (km)', 'Current Alt (km)', 'Altitude Gone Down (km)', 'Descent Rate (km/day)', 'Trajectory Pattern', 'Nearest BD Site'];
        const csvLines = [headers.join(',')].concat(
          reRows.map(r => [`"${r.sat}"`, r.norad, `"${r.country}"`, r.timesCount, `"${r.dateStr}"`, r.oldAltKm, r.curAltKm, r.kmDown, r.descentRate, `"${r.pattern}"`, `"${r.nearestSite}"`].join(','))
        );
        const ext = fmt === 'excel' ? 'xls' : 'csv';
        const mime = fmt === 'excel' ? 'application/vnd.ms-excel;charset=utf-8' : 'text/csv;charset=utf-8';
        triggerBlobDownload(new Blob([csvLines.join('\n')], { type: mime }), `ISPR_Reentry_Watch_${genDateStr}.${ext}`);
        showPopupNotification({ type: 'success', badge: ext.toUpperCase() + ' EXPORT', title: '⬇ Re-Entry Report Exported', message: `Saved ISPR_Reentry_Watch_${genDateStr}.${ext}` });
        return;
      }

      if (rType === 'daytime') {
        const dayRows = filterDaytimePasses(state.lastReportRows || []);
        if (fmt === 'pdf' && jsPDFCtor) {
          const doc = new jsPDFCtor({ orientation: 'landscape', unit: 'pt', format: 'a4' });
          const pageW = doc.internal.pageSize.getWidth();
          doc.setFillColor(10, 22, 42); doc.rect(0, 0, pageW, 66, 'F');
          doc.setFillColor(245, 158, 11); doc.rect(0, 66, pageW, 3, 'F');
          doc.setTextColor(253, 224, 71); doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
          doc.text(`ISPR — TIME WISE REPORT (${hrs}H WINDOW)`, 34, 28);
          doc.setTextColor(226, 232, 240); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
          doc.text(`Date: ${genDateStr}  |  Generated: ${genTimeBST} (${genTimeUTC})  |  Operator: ${state.currentSession?.email || 'Duty Analyst'}`, 34, 44);
          doc.text(`Total Time-Wise BD Passes: ${dayRows.length}  |  Unique Satellites: ${new Set(dayRows.map(r => r.norad)).size}`, 34, 57);
          if (typeof doc.autoTable === 'function') {
            doc.autoTable({
              startY: 82,
              head: [['Satellite', 'NORAD', 'Time Slot (BST)', 'Date', 'Entry Time', 'Exit Time', 'Dur', 'Sensor / Info Gathered', 'Nearest BD Site']],
              body: dayRows.length
                ? dayRows.map(r => [r.sat, '#' + r.norad, r.daylightWindow, r.dateStr, r.entryTimeStr, r.exitTimeStr, r.durMin + 'm', r.dataGathered, `${r.nearestSite} (${r.minDistKm}km)`])
                : [[`No passes in ${hrs}H window`, '-', '-', '-', '-', '-', '-', '-', '-']],
              theme: 'grid', styles: { fontSize: 7.5, cellPadding: 4, textColor: [15, 23, 42] },
              headStyles: { fillColor: [120, 53, 15], textColor: [255, 255, 255], fontStyle: 'bold' },
              alternateRowStyles: { fillColor: [241, 245, 249] }
            });
          }
          triggerBlobDownload(doc.output('blob'), `ISPR_Time_Wise_Report_${hrs}H_${genDateStr}.pdf`);
          showPopupNotification({ type: 'success', badge: 'PDF EXPORT', title: '📄 Time wise Report PDF Downloaded', message: `Saved ISPR_Time_Wise_Report_${hrs}H_${genDateStr}.pdf` });
          return;
        }
        const headers = ['Satellite', 'NORAD', 'Country', 'Time Slot (BST)', 'Date', 'Entry Time (BST/UTC)', 'Exit Time (BST/UTC)', 'Duration (min)', 'Data Gathered', 'Nearest BD Site'];
        const csvLines = [headers.join(',')].concat(
          dayRows.map(r => [`"${r.sat}"`, r.norad, `"${r.country}"`, `"${r.daylightWindow}"`, `"${r.dateStr}"`, `"${r.entryTimeStr}"`, `"${r.exitTimeStr}"`, r.durMin, `"${r.dataGathered}"`, `"${r.nearestSite}"`].join(','))
        );
        const ext = fmt === 'excel' ? 'xls' : 'csv';
        const mime = fmt === 'excel' ? 'application/vnd.ms-excel;charset=utf-8' : 'text/csv;charset=utf-8';
        triggerBlobDownload(new Blob([csvLines.join('\n')], { type: mime }), `ISPR_Time_Wise_Report_${hrs}H_${genDateStr}.${ext}`);
        showPopupNotification({ type: 'success', badge: ext.toUpperCase() + ' EXPORT', title: '⬇ Time wise Report Exported', message: `Saved ISPR_Time_Wise_Report_${hrs}H_${genDateStr}.${ext}` });
        return;
      }

      const rows = state.lastReportRows || [];
      const clusters = buildReportTypeClusters(rows);

      if (fmt === 'pdf') {
        const cwCount = SATELLITES.filter(s => s.status === 'CONSTANT' && isSatWatchingBD(s, state.positions[s.id])).length;
        const highCount = rows.filter(r => r.risk === 'HIGH').length;

        if (jsPDFCtor) {
          try {
            const doc = new jsPDFCtor({ orientation: 'landscape', unit: 'pt', format: 'a4' });
            const pageW = doc.internal.pageSize.getWidth();
            doc.setFillColor(10, 22, 42); doc.rect(0, 0, pageW, 66, 'F');
            doc.setFillColor(220, 38, 38); doc.rect(0, 66, pageW, 3, 'F');
            doc.setTextColor(34, 211, 238); doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
            doc.text(`ISPR — SURVEILLANCE REPORT & SATELLITE INTEL CLUSTER (${hrs}H WINDOW)`, 34, 28);
            doc.setTextColor(226, 232, 240); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
            doc.text(`Bangladesh + ${state.settings.bufferKm} km Buffer (${state.geofenceStats.areaKm2.toLocaleString()} km²)  |  Date: ${genDateStr}  |  Operator: ${state.currentSession?.email || 'Duty Analyst'}`, 34, 44);
            doc.text(`Generated: ${genTimeBST} (${genTimeUTC})  |  Passes: ${rows.length}  |  High-Priority: ${highCount}  |  24/7 Watch: ${cwCount} GEO/IGSO`, 34, 57);

            let nextY = 80;
            if (typeof doc.autoTable === 'function' && clusters.length > 0) {
              doc.setTextColor(15, 23, 42); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
              doc.text('1. SATELLITE TYPE & INTELLIGENCE GATHERING CLUSTER OVER BANGLADESH', 34, nextY);
              doc.autoTable({
                startY: nextY + 6,
                head: [['Satellite Type / Role', 'Unique Sats', 'Passes', 'Satellites in Cluster', 'Type of Information Gathered Over BD']],
                body: clusters.map(c => [c.type, String(c.uniqueSats), String(c.passCount), c.satList, c.infoGathered]),
                theme: 'grid', styles: { fontSize: 7.5, cellPadding: 4, textColor: [15, 23, 42] },
                headStyles: { fillColor: [6, 78, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
                alternateRowStyles: { fillColor: [240, 253, 244] },
                columnStyles: { 3: { cellWidth: 220 }, 4: { cellWidth: 260 } }
              });
              nextY = (doc.lastAutoTable && doc.lastAutoTable.finalY ? doc.lastAutoTable.finalY : nextY + 90) + 16;
            }

            if (typeof doc.autoTable === 'function') {
              doc.setTextColor(15, 23, 42); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
              doc.text('2. CHRONOLOGICAL BANGLADESH +100 KM OVERFLIGHT LOG (WITH DATE & TIME)', 34, nextY);
              doc.autoTable({
                startY: nextY + 6,
                head: [['Satellite', 'NORAD', 'Country', 'Orbit', 'Data Gathered from BD', 'Date', 'Entry Time', 'Exit Time', 'Dur', 'Nearest BD Site', 'Risk']],
                body: rows.length
                  ? rows.map(r => [r.sat, '#' + r.norad, r.country, r.orbit, r.dataGathered, r.dateStr, r.entryTimeStr, r.exitTimeStr, r.durMin + 'm', `${r.nearestSite} (${r.minDistKm}km)`, r.risk])
                  : [[`No crossings in ${hrs}H window`, '-', '-', '-', '-', '-', '-', '-', '-', '-', '-']],
                theme: 'grid', styles: { fontSize: 7.2, cellPadding: 3.8, textColor: [15, 23, 42] },
                headStyles: { fillColor: [15, 41, 74], textColor: [255, 255, 255], fontStyle: 'bold' },
                alternateRowStyles: { fillColor: [241, 245, 249] },
                columnStyles: { 4: { cellWidth: 135 }, 6: { cellWidth: 96 }, 7: { cellWidth: 96 } }
              });
            }
            triggerBlobDownload(doc.output('blob'), `ISPR_Surveillance_Intel_${hrs}H_${genDateStr}.pdf`);
            showPopupNotification({ type: 'success', badge: 'PDF EXPORT', title: `📄 ${hrs}H Surveillance PDF Downloaded`, message: `Saved ISPR_Surveillance_Intel_${hrs}H_${genDateStr}.pdf` });
            return;
          } catch (err) { console.warn('jsPDF fallback:', err); }
        }
        window.print();
        return;
      }

      const clusterHeaders = ['Satellite Type / Role', 'Unique Sats', 'Passes', 'Satellites in Cluster', 'Type of Information Gathered Over BD'];
      const clusterCsv = clusters.length
        ? ['"SATELLITE TYPE & INTELLIGENCE CLUSTER"', clusterHeaders.join(',')]
            .concat(clusters.map(c => [`"${c.type}"`, c.uniqueSats, c.passCount, `"${c.satList}"`, `"${c.infoGathered}"`].join(',')))
            .concat([''])
        : [];
      const headers = ['Satellite', 'NORAD', 'Country', 'Orbit', 'Sensor', 'Data Gathered from BD', 'Date', 'Entry Time (BST/UTC)', 'Exit Time (BST/UTC)', 'Duration (min)', 'Min Dist BD (km)', 'Nearest BD Site', 'Risk'];
      const csvLines = clusterCsv.concat([headers.join(',')]).concat(
        rows.map(r => [`"${r.sat}"`, r.norad, `"${r.country}"`, r.orbit, `"${r.sensor}"`, `"${r.dataGathered}"`, `"${r.dateStr}"`, `"${r.entryTimeStr}"`, `"${r.exitTimeStr}"`, r.durMin, r.minDistKm, `"${r.nearestSite}"`, r.risk].join(','))
      );
      const ext = fmt === 'excel' ? 'xls' : 'csv';
      const mime = fmt === 'excel' ? 'application/vnd.ms-excel;charset=utf-8' : 'text/csv;charset=utf-8';
      triggerBlobDownload(new Blob([csvLines.join('\n')], { type: mime }), `ISPR_Surveillance_Intel_${hrs}H_${genDateStr}.${ext}`);
      showPopupNotification({ type: 'success', badge: ext.toUpperCase() + ' EXPORT', title: `⬇ ${hrs}H Report Exported`, message: `Saved ISPR_Surveillance_Intel_${hrs}H_${genDateStr}.${ext}` });
    }
