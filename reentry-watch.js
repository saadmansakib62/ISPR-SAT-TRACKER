/* js/reentry-watch.js — Satellite Reentry Watch & Altitude Descent Profiler */

function incrementObservedReentryPass(satId) {
      const id = String(satId);
      const now = state.simTimeMs || Date.now();
      const rec = REENTRY_OBSERVED_MAP[id] || { count: 0, lastDate: formatBST(new Date(now)).slice(0, 10), lastTs: 0 };
      if ((now - (rec.lastTs || 0)) >= 1200000) {
        rec.count = (rec.count || 0) + 1;
        rec.lastDate = formatBST(new Date(now)).slice(0, 10);
        rec.lastTs = now;
        REENTRY_OBSERVED_MAP[id] = rec;
        try { safeSetStorage(STORAGE_KEYS.REENTRY_LOG, JSON.stringify(REENTRY_OBSERVED_MAP)); } catch {}
      }
      return rec;
    }

function recordSatelliteAltitudeHistory(sat, currentAltKm) {
      if (!sat || !Number.isFinite(currentAltKm) || currentAltKm <= 0) return;
      const id = String(sat.id);
      const now = Date.now();
      const prev = ALT_HISTORY_MAP[id];
      if (!prev) {
        ALT_HISTORY_MAP[id] = {
          firstAltKm: sat.initialAltKm || currentAltKm,
          firstTs: now,
          prevAltKm: currentAltKm,
          prevTs: now
        };
      } else {
        if (sat.initialAltKm && sat.initialAltKm > prev.firstAltKm) prev.firstAltKm = sat.initialAltKm;
        if ((now - prev.prevTs) >= 3600000) {
          prev.prevAltKm = currentAltKm;
          prev.prevTs = now;
        }
      }
    }

function persistAltitudeHistory() {
      try {
        const keys = Object.keys(ALT_HISTORY_MAP);
        if (keys.length > 4000) {
          const trimmed = {};
          keys.slice(-3000).forEach(k => { trimmed[k] = ALT_HISTORY_MAP[k]; });
          ALT_HISTORY_MAP = trimmed;
        }
        safeSetStorage(STORAGE_KEYS.ALT_HISTORY, JSON.stringify(ALT_HISTORY_MAP));
      } catch {}
    }

function computeSatOverBdProfile(sat) {
      const curAlt = Number(sat.altKm) || 550;
      const perigee = Number.isFinite(sat.perigeeKm) ? sat.perigeeKm : curAlt;
      const apogee = Number.isFinite(sat.apogeeKm) ? sat.apogeeKm : curAlt;
      const hist = ALT_HISTORY_MAP[String(sat.id)];
      const refOldAlt = sat.initialAltKm
        ? Math.max(sat.initialAltKm, hist ? hist.firstAltKm : curAlt)
        : (hist ? Math.max(hist.firstAltKm, curAlt) : curAlt);
      const kmDown = Math.max(0, Number((refOldAlt - curAlt).toFixed(1)));

      if (sat._profileCache && sat._profileAlt === curAlt && sat._profileOldAlt === refOldAlt && sat._profilePerigee === perigee) {
        return sat._profileCache;
      }

      const mm = Number(sat.meanMotion) || (sat.periodMin ? 1440 / sat.periodMin : 15.0);
      const mmDot = Math.abs(Number(sat.mmDot) || 0);
      const bstar = Math.abs(Number(sat.bstar) || 0);
      const aKm = 6371 + curAlt;
      let descentKmPerDay = 0;
      if (mm > 0 && mmDot > 0) descentKmPerDay = (2 * aKm * (2 * mmDot)) / (3 * mm);
      if (bstar > 0 && perigee < 450) {
        const dragBoost = bstar * Math.max(1, (460 - perigee) * 18);
        descentKmPerDay = Math.max(descentKmPerDay, dragBoost);
      }
      if (sat.descentRateKmDay && sat.descentRateKmDay > descentKmPerDay) descentKmPerDay = sat.descentRateKmDay;
      descentKmPerDay = Number(descentKmPerDay.toFixed(2));

      const isReentering = Boolean(sat.isLowOrbitFeed === true || perigee <= 315 || curAlt <= 325 || descentKmPerDay >= 0.65);

      let pattern = 'ACTIVE STATION-KEEPING (WORKING)';
      if (isReentering && descentKmPerDay >= 1.5) pattern = 'HIGH-RATE ATMOSPHERIC RE-ENTRY DESCENT';
      else if (isReentering) pattern = 'LOW-ALTITUDE RE-ENTRY TRAJECTORY';
      else if (perigee < 395 || descentKmPerDay >= 0.12 || kmDown >= 8) pattern = 'GRADUAL ORBITAL ALTITUDE DESCENT';
      else if (sat.orbit === 'GEO' || sat.orbit === 'IGSO' || sat.orbit === 'MEO') pattern = 'ORBITAL SLOT MAINTAINED (WORKING)';

      let estDaysToReentry = null;
      if (isReentering || perigee < 365) {
        const remKm = Math.max(5, perigee - 120);
        const effRate = Math.max(0.45, descentKmPerDay);
        estDaysToReentry = Math.max(1, Math.round(remKm / effRate));
      }

      const profile = {
        oldAltKm: Math.round(refOldAlt),
        curAltKm: Math.round(curAlt),
        perigeeKm: Math.round(perigee),
        apogeeKm: Math.round(apogee),
        kmDown,
        descentKmPerDay,
        pattern,
        isReentering,
        estDaysToReentry
      };
      sat._profileCache = profile;
      sat._profileAlt = curAlt;
      sat._profileOldAlt = refOldAlt;
      sat._profilePerigee = perigee;
      return profile;
    }

function scanReentrySatTimeWisePasses(sat, nowMs) {
      const candidateSites = BD_ALL_SITES;
      const windowMin = 1440;
      const coarseStepMin = 10;
      let passCount = 0;
      let latestPassMs = null;
      let minDistKm = 99999;
      let nearestSite = 'Dhaka Cantonment / Command HQ';
      let prevIn = false;

      for (let m = 0; m <= windowMin; m += coarseStepMin) {
        const tMs = nowMs - (windowMin - m) * 60000;
        const pos = getSatPositionAt(sat, tMs, true, false);
        if (!pos) continue;
        if (pos.distToBDKm < minDistKm) minDistKm = pos.distToBDKm;
        const nearRegion = pos.insideBD || (pos.lat >= 15.0 && pos.lat <= 32.0 && pos.lon >= 82.0 && pos.lon <= 98.5);
        if (!nearRegion) { prevIn = false; continue; }
        const fineStart = Math.max(0, m - coarseStepMin + 2);
        for (let fm = fineStart; fm <= m; fm += 2) {
          const ftMs = nowMs - (windowMin - fm) * 60000;
          const fpos = getSatPositionAt(sat, ftMs, true, false);
          if (!fpos) continue;
          if (fpos.distToBDKm < minDistKm) minDistKm = fpos.distToBDKm;
          if (fpos.insideBD) {
            if (!prevIn) {
              prevIn = true;
              passCount++;
              latestPassMs = ftMs;
              for (let sIdx = 0; sIdx < candidateSites.length; sIdx++) {
                const st = candidateSites[sIdx];
                const dk = Math.round(haversineKm(fpos.lat, fpos.lon, st.lat, st.lon));
                if (dk < minDistKm || nearestSite === 'Dhaka Cantonment / Command HQ') nearestSite = st.name;
              }
            }
          } else {
            prevIn = false;
          }
        }
      }

      const obs = REENTRY_OBSERVED_MAP[String(sat.id)];
      const totalTimes = Math.max(passCount, obs ? (obs.count || 0) : 0, 1);
      const dateStr = latestPassMs
        ? formatBST(new Date(latestPassMs)).slice(0, 10)
        : (obs && obs.lastDate ? obs.lastDate : formatBST(new Date(nowMs)).slice(0, 10));

      return { timesCount: totalTimes, dateStr, minDistKm: minDistKm < 99999 ? minDistKm : 0, nearestSite };
    }

function buildInstantReentryWatchList(forceRefresh = false) {
      const bucketKey = Math.floor(state.simTimeMs / 300000);
      if (!forceRefresh && state._overBdCache && state._overBdCache.bucketKey === bucketKey) {
        return state._overBdCache.list;
      }
      const reentryCandidates = CONSTELLATION_STATS.reentrySats || [];
      const nowMs = state.simTimeMs;
      const results = [];

      for (let i = 0; i < reentryCandidates.length; i++) {
        const sat = reentryCandidates[i];
        if (!sat || sat.status === 'INACTIVE' || !sat.satrec) continue;
        const rp = computeSatOverBdProfile(sat);
        const passStats = scanReentrySatTimeWisePasses(sat, nowMs);
        results.push({
          sat, rp,
          timesCount: passStats.timesCount,
          dateStr: passStats.dateStr,
          minDistKm: passStats.minDistKm,
          nearestSite: passStats.nearestSite
        });
      }

      results.sort((a, b) => (b.timesCount - a.timesCount) || (b.rp.kmDown - a.rp.kmDown) || (a.rp.perigeeKm - b.rp.perigeeKm));
      state._overBdCache = { bucketKey, list: results };
      return results;
    }
