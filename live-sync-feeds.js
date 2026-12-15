/* js/live-sync-feeds.js — CelesTrak GP, SatNOGS, TLE-API & NOAA SWPC Sync */

function inferSatMetaFromOMM(rec) {
      const norad = String(rec.NORAD_CAT_ID || Date.now()).trim();
      const verified = VERIFIED_META_BY_ID.get(norad);
      const name = sanitizeOperationalText(String(rec.OBJECT_NAME || (verified && verified.name) || 'UNKNOWN SAT').trim().toUpperCase());
      const mm = Number(rec.MEAN_MOTION) || 15.0;
      const inc = Number(rec.INCLINATION) || 53.0;
      const ecc = Number(rec.ECCENTRICITY) || 0;
      const periodMin = mm > 0 ? (1440 / mm) : 96;
      const mu = 398600.4418;
      const aKm = Math.cbrt(mu * Math.pow((periodMin * 60) / (2 * Math.PI), 2));
      const altKm = Math.max(120, Math.round(aKm - 6371));
      const apogeeKm = Math.max(120, Math.round(aKm * (1 + ecc) - 6371));
      const perigeeKm = Math.max(110, Math.round(aKm * (1 - ecc) - 6371));

      let orbit = 'LEO';
      if (altKm > 32000) orbit = inc > 4 ? 'IGSO' : 'GEO';
      else if (altKm > 8000) orbit = 'MEO';
      else if (inc >= 95 && inc <= 103) orbit = 'SSO';

      if (verified) {
        return {
          id: norad, name: sanitizeOperationalText(String(rec.OBJECT_NAME || verified.name).trim()),
          cosparId: String(rec.OBJECT_ID || '').trim(), tleEpoch: String(rec.EPOCH || '').trim(),
          tleSource: rec._srcLabel || 'CelesTrak GP', cc: verified.cc, country: verified.country, operator: verified.operator,
          orbit, altKm, initialAltKm: verified.initialAltKm || altKm, apogeeKm, perigeeKm,
          ecc: Number(ecc.toFixed(6)), incDeg: Number(inc.toFixed(2)), raanDeg: Number(rec.RA_OF_ASC_NODE || 0),
          phaseDeg: Number(rec.MEAN_ANOMALY || 0), mmDot: Number(rec.MEAN_MOTION_DOT || 0), bstar: Number(rec.BSTAR || 0),
          meanMotion: mm, isLowOrbitFeed: Boolean(rec._isLowOrbitFeed), isMilitary: verified.isMilitary,
          milBranch: verified.milBranch || '', milRole: verified.milRole || '', status: verified.status, risk: verified.risk,
          sensor: verified.sensor, dataGathered: verified.dataGathered, launch: verified.launch, mission: verified.mission
        };
      }

      let cc = 'INTL', country = 'International', operator = 'Orbital Operator';
      if (name.includes('STARLINK')) { cc = 'US'; country = 'USA'; operator = 'SpaceX'; }
      else if (name.includes('KUIPER') || name.includes('AMAZON LEO')) { cc = 'US'; country = 'USA'; operator = 'Amazon Kuiper'; }
      else if (name.includes('PLANET') || name.includes('FLOCK') || name.includes('DOVE') || name.includes('SKYSAT') || name.includes('PELICAN') || name.includes('TANAGER')) { cc = 'US'; country = 'USA'; operator = 'Planet Labs'; }
      else if (name.includes('SPIRE') || name.includes('LEMUR')) { cc = 'US'; country = 'USA'; operator = 'Spire Global'; }
      else if (name.includes('IRIDIUM') || name.includes('GLOBALSTAR') || name.includes('ORBCOMM') || name.includes('BLUEWALKER') || name.includes('BLUEBIRD') || name.includes('LYNK') || name.includes('SWARM') || name.includes('SPACEBEE') || name.includes('ECHOSTAR') || name.includes('VIASAT') || name.includes('DIRECTV') || name.includes('SIRIUS') || name.includes('XM-') || name.includes('HUGHES') || name.includes('JUPITER')) { cc = 'US'; country = 'USA'; operator = 'US Satcom'; }
      else if (name.includes('NOAA') || name.includes('GOES') || name.includes('LANDSAT') || name.includes('GPS') || name.includes('CAPELLA') || name.includes('HAWK') || name.includes('BLACKSKY') || name.includes('WORLDVIEW') || name.includes('GEOEYE') || name.includes('QUICKBIRD') || name.includes('UMBRA') || name.includes('INTELSAT') || name.includes('TDRSS') || name.includes('USA ') || name.includes('NROL') || name.includes('WGS') || name.includes('SBIRS') || name.includes('AEHF') || name.includes('MILSTAR') || name.includes('MUOS') || name.includes('DMSP') || name.includes('GSSAP')) { cc = 'US'; country = 'USA'; operator = name.includes('NOAA') || name.includes('GOES') ? 'NOAA' : (name.includes('USA ') || name.includes('NROL') || name.includes('WGS') || name.includes('SBIRS') ? 'USSF / NRO' : 'US Operator'); }
      else if (name.includes('YAOGAN') || name.includes('GAOFEN') || name.includes('FENGYUN') || name.includes('BEIDOU') || name.includes('JILIN') || name.includes('CZ-') || name.includes('SHIYAN') || name.includes('TIANHUI') || name.includes('QIANFAN') || name.includes('HULIANWANG') || name.includes('GUOWANG') || name.includes('GEESPACE') || name.includes('TIANQI') || name.includes('GALAXYSPACE') || name.includes('TIANGONG') || name.includes('LUDI TANCE') || name.includes('TIANTONG') || name.includes('YUNHAI') || name.includes('TIANLIAN') || name.includes('CHUANGXIN') || name.includes('FENGHUO') || name.includes('SHENTONG') || name.includes('TONGXIN') || name.includes('CHINASAT') || name.includes('ZX-') || name.includes('APSTAR') || name.includes('ASIASAT') || name.includes('GECAM')) { cc = 'CN'; country = 'China'; operator = 'CNSA / China'; }
      else if (name.includes('CARTOSAT') || name.includes('RISAT') || name.includes('INSAT') || name.includes('GSAT') || name.includes('EOS-') || name.includes('IRNSS') || name.includes('NAVIC') || name.includes('RESOURCESAT') || name.includes('OCEANSAT') || name.includes('EMISAT') || name.includes('CMS-') || name.includes('ADITYA') || name.includes('ASTROSAT') || name.includes('SARAL') || name.includes('SCATSAT') || name.includes('MEGHA-TROPIQUES')) { cc = 'IN'; country = 'India'; operator = 'ISRO'; }
      else if (name.includes('SENTINEL') || name.includes('METOP') || name.includes('GALILEO') || name.includes('METEOSAT') || name.includes('EUTELSAT') || name.includes('SES') || name.includes('CRYOSAT') || name.includes('EARTHCARE') || name.includes('AEOLUS') || name.includes('BIOMASS') || name.includes('ASTRA') || name.includes('HISPASAT') || name.includes('PAZ') || name.includes('COSMO-SKYMED') || name.includes('TERRASAR') || name.includes('TANDEM-X') || name.includes('ENMAP') || name.includes('SAR-LUPE') || name.includes('SARAH')) { cc = 'EU'; country = 'ESA / EU'; operator = 'ESA / European Operator'; }
      else if (name.includes('COSMOS') || name.includes('KOSMOS') || name.includes('KONDOR') || name.includes('RESURS') || name.includes('METEOR') || name.includes('GLONASS') || name.includes('STRELA') || name.includes('ELEKTRO') || name.includes('RASSVET') || name.includes('PROGRESS') || name.includes('SOYUZ') || name.includes('EXPRESS') || name.includes('EKSPRESS') || name.includes('YAMAL') || name.includes('GONETS') || name.includes('LIANA') || name.includes('BARS-M') || name.includes('TUNDRA') || name.includes('MERIDIAN')) { cc = 'RU'; country = 'Russia'; operator = 'Roscosmos'; }
      else if (name.includes('ONEWEB') || name.includes('SKYNET') || name.includes('INMARSAT') || name.includes('CARBONITE') || name.includes('NOVASAR')) { cc = 'UK'; country = 'UK'; operator = name.includes('ONEWEB') ? 'Eutelsat OneWeb' : 'UK Space'; }
      else if (name.includes('ICEYE')) { cc = 'FI'; country = 'Finland'; operator = 'ICEYE'; }
      else if (name.includes('HIMAWARI') || name.includes('ALOS') || name.includes('QZS') || name.includes('IGS') || name.includes('GOSAT') || name.includes('GCOM') || name.includes('JCSAT') || name.includes('SUPERBIRD') || name.includes('ASNARO') || name.includes('STRIX')) { cc = 'JP'; country = 'Japan'; operator = 'JAXA / Japan'; }
      else if (name.includes('PLEIADES') || name.includes('SPOT') || name.includes('CSO') || name.includes('SWOT') || name.includes('HELIOS') || name.includes('CERES') || name.includes('SYRACUSE') || name.includes('KINEIS')) { cc = 'FR'; country = 'France'; operator = 'Airbus / CNES'; }
      else if (name.includes('OFEQ') || name.includes('EROS') || name.includes('AMOS') || name.includes('TECSAR')) { cc = 'INTL'; country = 'Israel'; operator = 'Israel MoD / IAI'; }
      else if (name.includes('KOMPSAT') || name.includes('KOREASAT') || name.includes('ARIRANG') || name.includes('CAS500') || name.includes('ANASIS')) { cc = 'INTL'; country = 'South Korea'; operator = 'KARI / RoK'; }
      else if (name.includes('RADARSAT') || name.includes('SCISAT') || name.includes('NEOSSAT') || name.includes('SAPPHIRE') || name.includes('TELESAT') || name.includes('ANIK') || name.includes('GHGSAT')) { cc = 'INTL'; country = 'Canada'; operator = 'CSA / Telesat'; }
      else if (name.includes('BANGLADESH') || name.includes('BRAC')) { cc = 'BD'; country = 'Bangladesh'; operator = 'Bangladesh'; }

      let sensor = 'Multi-Mission Orbital Payload', dataGathered = 'Live SGP4 Telemetry & Regional Sensor Pass', risk = 'MEDIUM';
      if (name.includes('STARLINK')) { sensor = 'Ka/Ku Phased-Array Broadband'; dataGathered = 'LEO Broadband Beam & Direct-to-Cell Link'; risk = 'MEDIUM'; }
      else if (name.includes('ONEWEB') || name.includes('QIANFAN') || name.includes('HULIANWANG') || name.includes('GUOWANG') || name.includes('KUIPER') || name.includes('IRIDIUM') || name.includes('GLOBALSTAR') || name.includes('INTELSAT') || name.includes('SES') || name.includes('EUTELSAT')) { sensor = 'Ku/Ka/L-Band Broadband Satcom'; dataGathered = 'Global Satellite Broadband & Communications Relay'; risk = 'LOW'; }
      else if (name.includes('SAR') || name.includes('ICEYE') || name.includes('CAPELLA') || name.includes('UMBRA') || name.includes('RISAT') || name.includes('KONDOR') || name.includes('SENTINEL-1') || name.includes('ALOS') || name.includes('RADARSAT')) { sensor = 'All-Weather SAR Radar'; dataGathered = 'Cloud-Penetrating Radar Surface & Maritime Imaging'; risk = 'HIGH'; }
      else if (name.includes('YAOGAN') || name.includes('HAWK') || name.includes('EMISAT') || name.includes('COSMOS') || name.includes('STRELA') || name.includes('USA ')) { sensor = 'SIGINT / Recon Payload'; dataGathered = 'RF Emitter Geolocation & Tactical Reconnaissance'; risk = 'HIGH'; }
      else if (name.includes('CARTOSAT') || name.includes('GAOFEN') || name.includes('JILIN') || name.includes('WORLDVIEW') || name.includes('BLACKSKY') || name.includes('SKYSAT') || name.includes('FLOCK') || name.includes('PLANET') || name.includes('PLEIADES') || name.includes('SENTINEL-2') || name.includes('LANDSAT')) { sensor = 'High-Res Optical EO'; dataGathered = 'Electro-Optical Terrain, Border & Infrastructure Imagery'; risk = 'HIGH'; }
      else if (name.includes('NOAA') || name.includes('GOES') || name.includes('FENGYUN') || name.includes('METEOR') || name.includes('METOP') || name.includes('METEOSAT') || name.includes('HIMAWARI') || name.includes('SPIRE') || name.includes('LEMUR')) { sensor = 'Weather / GNSS-RO / IR'; dataGathered = 'Atmospheric, Cyclone & Thermal Infrared Telemetry'; risk = 'LOW'; }
      else if (name.includes('GPS') || name.includes('BEIDOU') || name.includes('GALILEO') || name.includes('GLONASS') || name.includes('IRNSS') || name.includes('QZS') || name.includes('SBAS')) { sensor = 'GNSS / PNT Navigation'; dataGathered = 'Precision Global Positioning & Timing Signal'; risk = 'LOW'; }

      const milInfo = classifyMilitaryStatus(name, operator);
      return {
        id: norad, name, cosparId: String(rec.OBJECT_ID || '').trim(), tleEpoch: String(rec.EPOCH || '').trim(),
        tleSource: rec._srcLabel || 'CelesTrak GP', cc, country, operator, orbit, altKm, apogeeKm, perigeeKm,
        ecc: Number(ecc.toFixed(6)), incDeg: Number(inc.toFixed(2)), raanDeg: Number(rec.RA_OF_ASC_NODE || 0),
        phaseDeg: Number(rec.MEAN_ANOMALY || 0), mmDot: Number(rec.MEAN_MOTION_DOT || 0), bstar: Number(rec.BSTAR || 0),
        meanMotion: mm, isLowOrbitFeed: Boolean(rec._isLowOrbitFeed), isMilitary: milInfo.isMilitary,
        milBranch: milInfo.milBranch, milRole: milInfo.milRole, status: 'ACTIVE', risk: milInfo.isMilitary ? 'HIGH' : risk,
        sensor, dataGathered, launch: String(rec.OBJECT_ID || '2026').slice(0, 4),
        mission: `Authentic live SGP4 spacecraft (#${norad}, ${orbit} @ ${altKm} km, ${inc.toFixed(1)}° inc) synced from ${rec._srcLabel || 'CelesTrak GP'}.`
      };
    }

function scanForNewSatellitesOverBDAsync(manualTrigger = false) {
      return new Promise(resolve => {
        const pool = state.celestrakLivePool;
        const maxTotalSats = MAX_AUTHENTIC_SATS;
        if (!Array.isArray(pool) || pool.length === 0 || !window.satellite) {
          refreshConstellationCounters();
          updateDiscoveryPill();
          resolve(0);
          return;
        }

        const jobId = ++state._ingestJobId;
        state.isIngestingPool = true;
        state.lastScanPoolSize = pool.length;
        const nowDate = new Date(state.simTimeMs);
        const gmst = satellite.gstime(nowDate);
        let idx = 0;
        let newlyAdded = 0;
        const total = pool.length;

        function processSlice() {
          if (state._ingestJobId !== jobId) { resolve(newlyAdded); return; }
          const sliceStart = performance.now();
          let processedInSlice = 0;

          while (idx < total && SATELLITES.length < maxTotalSats && processedInSlice < 650) {
            if ((processedInSlice & 63) === 63 && (performance.now() - sliceStart) > 8.5) break;
            const rec = pool[idx++];
            processedInSlice++;
            if (!isValidOMMRecord(rec)) continue;
            const id = String(rec.NORAD_CAT_ID).trim();
            const existing = SATELLITE_BY_ID.get(id);
            if (existing) {
              if (applyOMMRecordToSat(existing, rec, rec._srcLabel || state.liveFeedSource)) {
                const updatedPos = getSatPositionAt(existing, state.simTimeMs, existing.status !== 'CONSTANT', true, true, gmst, nowDate);
                if (updatedPos) state.positions[id] = updatedPos;
              }
              continue;
            }
            try {
              const satrec = rec._satrec || (rec._satrec = ommRecordToSatrec(rec));
              if (!satrec) continue;
              const pv = satellite.propagate(satrec, nowDate);
              if (!pv || !pv.position || satrec.error) continue;
              const geo = satellite.eciToGeodetic(pv.position, gmst);
              const lat = satellite.degreesLat(geo.latitude);
              const lon = satellite.degreesLong(geo.longitude);
              const altH = geo.height;
              if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(altH) || altH < 80 || altH > 450000) continue;

              const distKm = Math.round(haversineKm(lat, lon, 23.75, 90.38));
              const insideBD = isPointInsideBDWatch(lat, lon);
              const isOverBD = insideBD || distKm <= 1050;

              const newSat = inferSatMetaFromOMM(rec);
              newSat.satrec = satrec;
              newSat._tleEpochMs = parseOmmEpochMs(rec.EPOCH);
              newSat.tleSource = rec._srcLabel || state.liveFeedSource || 'CelesTrak GP';

              if (isOverBD) {
                if (ingestNewSatelliteOverBD(newSat, { lat, lon, distToBDKm: distKm, insideBD }, newSat.tleSource)) {
                  newlyAdded++;
                }
              } else {
                initSingleSatSGP4(newSat);
                SATELLITES.push(newSat);
                SATELLITE_BY_ID.set(id, newSat);
              }

              const initPos = getSatPositionAt(newSat, state.simTimeMs, !isOverBD, true, true, gmst, nowDate);
              if (initPos) state.positions[id] = initPos;
            } catch {}
          }

          if (idx < total && SATELLITES.length < maxTotalSats) {
            updateDiscoveryPill(`🛰️ VERIFYING SGP4: ${Math.min(idx, total).toLocaleString()} / ${total.toLocaleString()}...`);
            setTimeout(processSlice, 0);
          } else {
            state.isIngestingPool = false;
            refreshConstellationCounters();
            updateDiscoveryPill();
            updateLiveSatellites(true);
            renderCWStrip();
            renderSidebarBody(false);
            if (manualTrigger) {
              showPopupNotification({
                type: 'info',
                badge: 'SGP4 SCAN',
                title: '🔍 Authentic Orbital Verification Complete',
                message: `Verified ${CONSTELLATION_STATS.liveSgp4Count.toLocaleString()} live SGP4 spacecraft (${CONSTELLATION_STATS.starlinkCount.toLocaleString()} Starlink).`
              });
            }
            resolve(newlyAdded);
          }
        }
        setTimeout(processSlice, 0);
      });
    }

async function syncLiveNetworkTime(resetSpeed = false) {
      if (state.isTimeSyncing) return 'Syncing...';
      state.isTimeSyncing = true;
      let syncedSource = 'System Atomic Clock';

      const timeProbes = [
        (async () => {
          const t0 = Date.now();
          const ctrl = new AbortController();
          const tm = setTimeout(() => ctrl.abort(), 4000);
          try {
            const res = await fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', { method: 'HEAD', cache: 'no-store', signal: ctrl.signal });
            clearTimeout(tm);
            const t1 = Date.now();
            const dateHdr = res.headers && res.headers.get('date');
            if (dateHdr) {
              const serverMs = Date.parse(dateHdr);
              if (Number.isFinite(serverMs)) return { offset: Math.round((serverMs + (t1 - t0) / 2) - t1), src: 'NOAA UTC Network Clock' };
            }
          } catch { clearTimeout(tm); }
          throw new Error('NOAA time fail');
        })(),
        (async () => {
          const t0 = Date.now();
          const ctrl = new AbortController();
          const tm = setTimeout(() => ctrl.abort(), 4000);
          try {
            const res = await fetch('https://worldtimeapi.org/api/timezone/Etc/UTC', { cache: 'no-store', signal: ctrl.signal });
            clearTimeout(tm);
            if (res.ok) {
              const data = await res.json();
              const t1 = Date.now();
              const serverMs = data && data.unixtime ? data.unixtime * 1000 : Date.parse(data?.utc_datetime || '');
              if (Number.isFinite(serverMs)) return { offset: Math.round((serverMs + (t1 - t0) / 2) - t1), src: 'WorldTimeAPI UTC' };
            }
          } catch { clearTimeout(tm); }
          throw new Error('WorldTimeAPI fail');
        })(),
        (async () => {
          const t0 = Date.now();
          const ctrl = new AbortController();
          const tm = setTimeout(() => ctrl.abort(), 4000);
          try {
            const res = await fetch('https://timeapi.io/api/time/current/zone?timeZone=UTC', { cache: 'no-store', signal: ctrl.signal });
            clearTimeout(tm);
            if (res.ok) {
              const data = await res.json();
              const t1 = Date.now();
              const serverMs = Date.parse((data?.dateTime || '') + 'Z');
              if (Number.isFinite(serverMs)) return { offset: Math.round((serverMs + (t1 - t0) / 2) - t1), src: 'TimeAPI.io UTC' };
            }
          } catch { clearTimeout(tm); }
          throw new Error('TimeAPI fail');
        })()
      ];

      try {
        const winner = await Promise.any(timeProbes);
        if (winner && Number.isFinite(winner.offset)) {
          state.ntpOffsetMs = winner.offset;
          syncedSource = winner.src;
        }
      } catch {} finally { state.isTimeSyncing = false; }

      if (resetSpeed || state.simSpeed === 1) {
        state.simSpeed = 1;
        state.simTimeMs = getTrueLiveNowMs();
        const sel = document.getElementById('sim-speed-select');
        if (sel) sel.value = '1';
      }
      state.lastTimeSyncBST = formatBST(new Date(state.simTimeMs));
      updateClockDisplay();
      return syncedSource;
    }

async function pollRealtimeTelemetryVerification() {
      if (state.isVerifyPolling) return;
      state.isVerifyPolling = true;
      try {
        const ctrl = new AbortController();
        setTimeout(() => ctrl.abort(), 4500);
        const res = await fetch('https://api.wheretheiss.at/v1/satellites/25544', { cache: 'no-store', signal: ctrl.signal });
        if (res.ok) {
          const data = await res.json();
          if (data && Number.isFinite(data.latitude) && Number.isFinite(data.longitude)) {
            const issSat = SATELLITE_BY_ID.get('25544');
            let deltaTxt = '';
            if (issSat && issSat.satrec) {
              const sgp4Pos = getSatPositionAt(issSat, getTrueLiveNowMs(), true, false);
              if (sgp4Pos) {
                const errKm = Number(haversineKm(sgp4Pos.lat, sgp4Pos.lon, data.latitude, data.longitude).toFixed(2));
                state.liveIssErrorKm = errKm;
                deltaTxt = ` · SGP4 Δ ${errKm} km`;
              }
            }
            state.liveIssVerifyText = `ISS #25544 Live Verify: ${data.latitude.toFixed(3)}°, ${data.longitude.toFixed(3)}° @ ${Math.round(data.altitude || 418)} km${deltaTxt}`;
          }
        }
      } catch {} finally { state.isVerifyPolling = false; }
    }

function parsePayloadToOMMRecords(rawText, format = 'json') {
      if (!rawText) return [];
      const trimmed = String(rawText).trim();
      if (format === 'csv' || (trimmed.startsWith('OBJECT_NAME,') && trimmed.includes('NORAD_CAT_ID'))) {
        return parseCelesTrakCsvToOMM(trimmed);
      }
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        const data = JSON.parse(trimmed);
        if (Array.isArray(data)) {
          if (data.length > 0 && data[0].tle0 && data[0].tle1 && data[0].tle2) {
            const tleStr = data.map(item => `${item.tle0}\n${item.tle1}\n${item.tle2}`).join('\n');
            return parse3LineTLEToOMM(tleStr);
          }
          if (data.length > 0 && Array.isArray(data[0]) && data[0].length >= 4) {
            return data.map(row => {
              const name = String(row[0] || '').trim();
              const l1 = String(row[1] || '').trim();
              const l2 = String(row[2] || '').trim();
              if (l1.startsWith('1 ') && l2.startsWith('2 ')) {
                return parse3LineTLEToOMM(`${name}\n${l1}\n${l2}`)[0];
              }
              return null;
            }).filter(Boolean);
          }
          return data;
        }
        if (data && Array.isArray(data.member)) {
          const tleStr = data.member.map(m => `${m.name || ''}\n${m.line1 || ''}\n${m.line2 || ''}`).join('\n');
          return parse3LineTLEToOMM(tleStr);
        }
        if (data && data.line1 && data.line2) {
          return parse3LineTLEToOMM(`${data.name || ''}\n${data.line1}\n${data.line2}`);
        }
        if (data && Array.isArray(data.satellites)) {
          return parsePayloadToOMMRecords(JSON.stringify(data.satellites), 'json');
        }
      }
      return parse3LineTLEToOMM(trimmed);
    }

function fetchOrbitalFeed(url, format = 'json', allowCorsProxy = false) {
      return fetchOrbitalFeedStrong(url, format, allowCorsProxy);
    }

async function ensurePriorityVerifiedSatsSynced(addRecordsFn) {
      const missingIds = [];
      for (let i = 0; i < VERIFIED_SAT_METADATA.length; i++) {
        const id = String(VERIFIED_SAT_METADATA[i].id);
        const sat = SATELLITE_BY_ID.get(id);
        if (!sat || !sat.satrec) missingIds.push(id);
      }
      if (!missingIds.length) return;

      const batchCsv = missingIds.slice(0, 35).join(',');
      const [celJson, celTle, issTle] = await Promise.all([
        fetchOrbitalFeedStrong(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${encodeURIComponent(batchCsv)}&FORMAT=json`, 'json', true),
        fetchOrbitalFeedStrong(`https://celestrak.com/NORAD/elements/gp.php?CATNR=${encodeURIComponent(batchCsv)}&FORMAT=tle`, 'tle', true),
        missingIds.includes('25544')
          ? fetchOrbitalFeedStrong('https://api.wheretheiss.at/v1/satellites/25544/tles', 'json', false)
          : Promise.resolve([])
      ]);
      if (celJson.length > 0) addRecordsFn(celJson, 'CELESTRAK GP CATNR');
      if (celTle.length > 0) addRecordsFn(celTle, 'CELESTRAK TLE CATNR');
      if (issTle.length > 0) addRecordsFn(issTle, 'WHERETHEISS TLE');

      const stillMissing = missingIds.filter(id => { const s = SATELLITE_BY_ID.get(id); return !s || !s.satrec; }).slice(0, 20);
      if (stillMissing.length > 0) {
        const tleRes = await Promise.all(stillMissing.map(id => fetchOrbitalFeedStrong(`https://tle.ivanstanojevic.me/api/tle/${encodeURIComponent(id)}`, 'json', false)));
        tleRes.forEach(recs => addRecordsFn(recs, 'TLE-API NORAD'));
      }
    }

async function syncAllLiveEngines(manualClick = false) {
      if (state.isSyncing) {
        if (manualClick) showPopupNotification({ type: 'sync', badge: 'LIVE SYNC', title: 'Sync In Progress', message: 'Live orbital and time synchronization is already running...' });
        return;
      }
      state.isSyncing = true;
      state.lastMirrorRefreshMs = Date.now();
      const btn = document.getElementById('sync-btn');
      if (btn) btn.textContent = '⏳ SYNCING...';

      try {
        const [timeSrc] = await Promise.all([syncLiveNetworkTime(manualClick), pollRealtimeTelemetryVerification()]);

        try {
          const ctrl = new AbortController();
          setTimeout(() => ctrl.abort(), 5500);
          const res = await fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', { cache: 'no-store', signal: ctrl.signal });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data.length > 1) {
              const last = data[data.length - 1];
              const kp = parseFloat(last[1]);
              if (!Number.isNaN(kp)) {
                const prevKp = state.noaaKp;
                state.noaaKp = kp;
                const pill = document.getElementById('noaa-pill');
                if (pill) pill.textContent = `NOAA Kp: ${kp.toFixed(1)} (${kp >= 5 ? 'G1+ Storm' : 'G0 Quiet'})`;
                if (kp >= 5 && (prevKp === null || prevKp < 5)) {
                  showPopupNotification({ type: 'warning', badge: 'SPACE WX', title: `⚠️ Geomagnetic Storm Alert (Kp ${kp.toFixed(1)})`, message: 'NOAA SWPC reports elevated geomagnetic storm conditions affecting LEO drag & RF links.' });
                }
              }
            }
          }
        } catch {}

        const cached = await loadCompactTleCacheAsync();
        const cacheAgeMs = Date.now() - (cached.ts || 0);
        if (cached.records.length > 0 && state.celestrakLivePool.length === 0) {
          state.celestrakLivePool = cached.records;
          state.liveFeedSource = cached.src || 'CACHED CELESTRAK SGP4';
          await scanForNewSatellitesOverBDAsync(false);
        }

        const shouldFetchLive = manualClick || state.celestrakLivePool.length < 15000 || cacheAgeMs >= AUTO_SYNC_INTERVAL_MS || (Date.now() - state.lastCatalogSyncMs) >= AUTO_SYNC_INTERVAL_MS;
        const mergedById = new Map();
        const sourcePriority = label => (label && label.includes('CELESTRAK TLE') ? 5 : (label && label.includes('CELESTRAK GP') ? 4 : (label && label.includes('CELESTRAK') ? 3 : (label && label.includes('SATVISOR') ? 2 : 1))));
        let activeSourceName = '';
        state.syncSourceStats = {};

        const addRecords = (recs, label) => {
          if (!Array.isArray(recs) || recs.length === 0) return;
          const pri = sourcePriority(label);
          state.syncSourceStats[label] = (state.syncSourceStats[label] || 0) + recs.length;
          if (!activeSourceName || pri > sourcePriority(activeSourceName)) activeSourceName = label;
          for (let i = 0; i < recs.length; i++) {
            const r = recs[i];
            if (!isValidOMMRecord(r)) continue;
            const id = String(r.NORAD_CAT_ID).trim();
            const epMs = parseOmmEpochMs(r.EPOCH);
            r._epochMs = epMs; r._srcLabel = label || 'CELESTRAK GP'; r._srcPri = pri;
            const prev = mergedById.get(id);
            if (!prev || epMs > prev._epochMs || (epMs === prev._epochMs && pri > prev._srcPri)) {
              if (prev && prev._isLowOrbitFeed) r._isLowOrbitFeed = true;
              if (prev && prev._tle1 && !r._tle1) { r._tle1 = prev._tle1; r._tle2 = prev._tle2; }
              mergedById.set(id, r);
            } else {
              if (r._isLowOrbitFeed) prev._isLowOrbitFeed = true;
              if (r._tle1 && !prev._tle1) { prev._tle1 = r._tle1; prev._tle2 = r._tle2; }
            }
          }
        };

        if (shouldFetchLive) {
          const primaryJobs = [
            fetchOrbitalFeedStrong('https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=tle', 'tle', true).then(r => ({ r, label: 'CELESTRAK TLE LIVE' })),
            fetchOrbitalFeedStrong('https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json', 'json', true).then(r => ({ r, label: 'CELESTRAK GP LIVE' })),
            fetchOrbitalFeedStrong('https://celestrak.com/NORAD/elements/gp.php?GROUP=starlink&FORMAT=tle', 'tle', true).then(r => ({ r, label: 'CELESTRAK STARLINK TLE' })),
            fetchOrbitalFeedStrong('https://celestrak.org/NORAD/elements/gp.php?GROUP=military&FORMAT=tle', 'tle', true).then(r => ({ r, label: 'CELESTRAK TLE LIVE' })),
            fetchOrbitalFeedStrong('https://celestrak.org/NORAD/elements/gp.php?GROUP=geo&FORMAT=tle', 'tle', true).then(r => ({ r, label: 'CELESTRAK TLE LIVE' })),
            fetchOrbitalFeedStrong('https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle', 'tle', true).then(r => ({ r, label: 'CELESTRAK TLE LIVE' })),
            fetchOrbitalFeedStrong('https://celestrak.org/NORAD/elements/gp.php?GROUP=decaying&FORMAT=tle', 'tle', true).then(r => ({ r: (r || []).map(x => Object.assign({}, x, { _isLowOrbitFeed: true })), label: 'CELESTRAK TLE LIVE' })),
            fetchOrbitalFeedStrong('https://cdn.jsdelivr.net/gh/satvisorcom/satvisor-data@master/celestrak/json/active.json', 'json', false).then(r => ({ r, label: 'CELESTRAK / JSDELIVR OMM' })),
            fetchOrbitalFeedStrong('https://raw.githubusercontent.com/satvisorcom/satvisor-data/master/celestrak/json/active.json', 'json', false).then(r => ({ r, label: 'CELESTRAK / SATVISOR OMM' })),
            fetchOrbitalFeedStrong('https://raw.githubusercontent.com/satvisorcom/satvisor-data/master/celestrak/json/starlink.json', 'json', false).then(r => ({ r, label: 'CELESTRAK / STARLINK OMM' })),
            fetchOrbitalFeedStrong('https://api.wheretheiss.at/v1/satellites/25544/tles', 'json', false).then(r => ({ r, label: 'WHERETHEISS TLE' }))
          ];
          const primaryResults = await Promise.all(primaryJobs);
          primaryResults.forEach(item => addRecords(item.r, item.label));

          if (mergedById.size < 16500) {
            const extraSlugs = [
              'gpz-plus', 'military', 'geo', 'weather', 'resource', 'gnss', 'oneweb', 'kuiper', 'qianfan', 'hulianwang',
              'iridium-NEXT', 'globalstar', 'orbcomm', 'intelsat', 'ses', 'eutelsat', 'telesat',
              'gps-ops', 'glo-ops', 'galileo', 'beidou', 'sbas', 'noaa', 'goes', 'planet', 'spire', 'science', 'radar', 'stations', 'last-30-days'
            ];
            const extraResults = await Promise.all(extraSlugs.map(slug => fetchOrbitalFeedStrong(`https://cdn.jsdelivr.net/gh/satvisorcom/satvisor-data@master/celestrak/json/${slug}.json`, 'json', false)));
            extraResults.forEach(recs => addRecords(recs, 'CELESTRAK / JSDELIVR OMM'));
          }

          if (mergedById.size < 12000) {
            const secondaryFallbacks = await Promise.all([
              fetchOrbitalFeedStrong('https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv', 'csv', true).then(r => ({ r, label: 'CELESTRAK GP CSV' })),
              fetchOrbitalFeedStrong('https://db.satnogs.org/api/tle/?format=json', 'satnogs', true).then(r => ({ r, label: 'SATNOGS ORBITAL DB' })),
              fetchOrbitalFeedStrong('https://tle.ivanstanojevic.me/api/tle/?page-size=100', 'ivan_tle', false).then(r => ({ r, label: 'TLE-API NORAD' }))
            ]);
            secondaryFallbacks.forEach(item => addRecords(item.r, item.label));
          }
        }

        await ensurePriorityVerifiedSatsSynced(addRecords);

        if (mergedById.size > 0) {
          const combinedMap = new Map();
          if (Array.isArray(state.celestrakLivePool)) {
            for (let i = 0; i < state.celestrakLivePool.length; i++) {
              const oldRec = state.celestrakLivePool[i];
              if (oldRec && oldRec.NORAD_CAT_ID) combinedMap.set(String(oldRec.NORAD_CAT_ID).trim(), oldRec);
            }
          }
          mergedById.forEach((newRec, id) => {
            const prev = combinedMap.get(id);
            const prevEp = prev ? (prev._epochMs || parseOmmEpochMs(prev.EPOCH)) : 0;
            const newEp = newRec._epochMs || parseOmmEpochMs(newRec.EPOCH);
            if (!prev || newEp >= prevEp) combinedMap.set(id, newRec);
          });

          const poolArr = Array.from(combinedMap.values());
          state.celestrakLivePool = poolArr;
          state.liveFeedSource = activeSourceName || 'CELESTRAK GP LIVE';
          state.lastCatalogSyncMs = Date.now();
          setTimeout(() => saveCompactTleCache(poolArr, state.liveFeedSource), 120);
        } else if (state.celestrakLivePool.length > 0 && !state.liveFeedSource) {
          state.liveFeedSource = 'CACHED CELESTRAK SGP4';
        }

        await scanForNewSatellitesOverBDAsync(false);
        await hydrateAllSyncedSatPositionsAsync();
        await pollRealtimeTelemetryVerification();
        persistAltitudeHistory();
        refreshConstellationCounters();
        updateLiveSatellites(true);
        renderCWStrip();
        renderSidebarBody(false);

        const kpText = state.noaaKp !== null ? `NOAA Kp ${state.noaaKp.toFixed(1)}` : 'NOAA Pending';
        state.lastSyncText = CONSTELLATION_STATS.liveSgp4Count > 0
          ? `${timeSrc} (${state.lastTimeSyncBST}) · ${state.liveFeedSource || 'CELESTRAK SGP4'} (${CONSTELLATION_STATS.liveSgp4Count.toLocaleString()} live SGP4 · ${CONSTELLATION_STATS.starlinkCount.toLocaleString()} Starlink) · ${kpText}`
          : `${timeSrc} (${state.lastTimeSyncBST}) · Awaiting live internet SGP4 feed (zero imaginary data) · ${kpText}`;

        if (CONSTELLATION_STATS.liveSgp4Count > 0) {
          state.retryAttemptCount = 0;
          showPopupNotification({
            type: 'sync',
            badge: manualClick ? 'LIVE SYNC' : '5M AUTO-SYNC',
            title: manualClick ? '✅ Live Sync Complete' : '🔄 5-Min Auto-Sync Complete',
            message: `${CONSTELLATION_STATS.liveSgp4Count.toLocaleString()} authentic SGP4 satellites synced (${state.liveFeedSource || 'CelesTrak'}) · Next auto-sync in 5 min.`
          });
        } else {
          showPopupNotification({
            type: 'warning',
            badge: 'SYNC NOTICE',
            title: '⚠️ Live Orbital Feed Pending',
            message: 'Unable to reach live SGP4 feeds right now. Zero imaginary data shown — retrying automatically.'
          });
        }
      } finally {
        state.isSyncing = false;
        const btnDone = document.getElementById('sync-btn');
        if (btnDone) btnDone.textContent = 'LIVE SYNC';
      }
    }
