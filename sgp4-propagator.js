/* js/sgp4-propagator.js — 64-Bit SGP4 Orbital Propagation & CCSDS OMM Parser */

function initSingleSatSGP4(sat) {
      const mu = 398600.4418;
      const a = 6371 + (sat.altKm || 550);
      sat.periodMin = (2 * Math.PI * Math.sqrt((a * a * a) / mu)) / 60;
      sat.speedKms = Number(Math.sqrt(mu / a).toFixed(2));
      sat._raan0 = sat.raanDeg ?? ((parseInt(sat.id, 10) * 37) % 360);
      sat._u0 = sat.phaseDeg ?? ((parseInt(sat.id, 10) * 53) % 360);
      sat._cacheTtlMs = 900 + ((parseInt(sat.id, 10) || 0) % 16) * 55;
      cacheSatVisualProps(sat);
    }

function computeTleChecksum(line68) {
      let sum = 0;
      for (let i = 0; i < 68; i++) {
        const ch = line68.charCodeAt(i);
        if (ch >= 48 && ch <= 57) sum += (ch - 48);
        else if (ch === 45) sum += 1;
      }
      return String(sum % 10);
    }

function parseOmmEpochMs(epochStr) {
      if (!epochStr) return 0;
      const s = String(epochStr).trim();
      const ms = Date.parse(s.endsWith('Z') ? s : s + 'Z');
      return Number.isFinite(ms) ? ms : 0;
    }

function isValidOMMRecord(rec) {
      if (!rec || !rec.NORAD_CAT_ID) return false;
      const mm = Number(rec.MEAN_MOTION);
      const inc = Number(rec.INCLINATION);
      const ecc = Number(rec.ECCENTRICITY);
      if (!Number.isFinite(mm) || mm < 0.05 || mm > 22) return false;
      if (!Number.isFinite(inc) || inc < 0 || inc > 180) return false;
      if (!Number.isFinite(ecc) || ecc < 0 || ecc >= 0.99) return false;
      if (!parseOmmEpochMs(rec.EPOCH)) return false;
      return true;
    }

function formatEpochAgeLabel(epochStr) {
      const ms = parseOmmEpochMs(epochStr);
      if (!ms) return 'LIVE';
      const diffHrs = Math.max(0, (getTrueLiveNowMs() - ms) / 3600000);
      if (diffHrs < 1) return `${Math.max(1, Math.round(diffHrs * 60))}m ago`;
      if (diffHrs < 48) return `${diffHrs.toFixed(1)}h ago`;
      return `${(diffHrs / 24).toFixed(1)}d ago`;
    }

function parseTleExpValue(str) {
      const s = String(str || '').trim();
      if (!s) return 0;
      const m = s.match(/^([+-]?)(\d+)([+-]\d+)$/);
      if (m) return Number(`${m[1]}0.${m[2]}e${m[3]}`);
      return Number(s) || 0;
    }

function parse3LineTLEToOMM(text) {
      const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const out = [];
      let pendingName = '';
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.startsWith('1 ') && line.length >= 68 && i + 1 < lines.length && lines[i + 1].startsWith('2 ')) {
          const l1 = line;
          const l2 = lines[i + 1];
          i++;
          const norad = l1.slice(2, 7).trim();
          const intlRaw = l1.slice(9, 17).trim();
          const yr2 = parseInt(l1.slice(18, 20), 10);
          const dayOfYr = parseFloat(l1.slice(20, 32));
          const fullYr = yr2 >= 57 ? 1900 + yr2 : 2000 + yr2;
          const epochDate = new Date(Date.UTC(fullYr, 0, 1) + (dayOfYr - 1) * 86400000);
          const mmDot = parseFloat(l1.slice(33, 43)) || 0;
          const mmDdot = parseTleExpValue(l1.slice(44, 52));
          const bstar = parseTleExpValue(l1.slice(53, 61));
          const elSet = parseInt(l1.slice(64, 68), 10) || 999;

          const inc = parseFloat(l2.slice(8, 16)) || 0;
          const raan = parseFloat(l2.slice(17, 25)) || 0;
          const ecc = parseFloat('0.' + l2.slice(26, 33).trim()) || 0;
          const argp = parseFloat(l2.slice(34, 42)) || 0;
          const ma = parseFloat(l2.slice(43, 51)) || 0;
          const mm = parseFloat(l2.slice(52, 63)) || 15.0;
          const rev = parseInt(l2.slice(63, 68), 10) || 0;

          const launchYr = intlRaw ? (parseInt(intlRaw.slice(0, 2), 10) >= 57 ? '19' + intlRaw.slice(0, 2) : '20' + intlRaw.slice(0, 2)) : String(fullYr);
          const objectId = intlRaw ? `${launchYr}-${intlRaw.slice(2)}` : `${fullYr}-000A`;

          out.push({
            OBJECT_NAME: sanitizeOperationalText(pendingName) || `NORAD-${norad}`,
            OBJECT_ID: objectId,
            EPOCH: Number.isFinite(epochDate.getTime()) ? epochDate.toISOString().replace('Z', '') : new Date().toISOString().replace('Z', ''),
            MEAN_MOTION: mm,
            ECCENTRICITY: ecc,
            INCLINATION: inc,
            RA_OF_ASC_NODE: raan,
            ARG_OF_PERICENTER: argp,
            MEAN_ANOMALY: ma,
            EPHEMERIS_TYPE: 0,
            CLASSIFICATION_TYPE: l1[7] || 'U',
            NORAD_CAT_ID: norad,
            ELEMENT_SET_NO: elSet,
            REV_AT_EPOCH: rev,
            BSTAR: bstar,
            MEAN_MOTION_DOT: mmDot,
            MEAN_MOTION_DDOT: mmDdot,
            _tle1: l1,
            _tle2: l2
          });
          pendingName = '';
        } else if (!line.startsWith('1 ') && !line.startsWith('2 ')) {
          pendingName = sanitizeOperationalText(line.replace(/^0\s+/, ''));
        }
      }
      return out;
    }

function ommRecordToSatrec(rec) {
      if (!window.satellite || !isValidOMMRecord(rec)) return null;
      if (rec._tle1 && rec._tle2 && typeof satellite.twoline2satrec === 'function') {
        try {
          const srDirect = satellite.twoline2satrec(rec._tle1, rec._tle2);
          if (validateSatrecPropagation(srDirect)) return srDirect;
        } catch {}
      }
      if (typeof satellite.json2satrec === 'function') {
        try {
          const sr = satellite.json2satrec(rec);
          if (validateSatrecPropagation(sr)) return sr;
        } catch {}
      }
      if (typeof satellite.twoline2satrec !== 'function') return null;
      try {
        const epochMs = parseOmmEpochMs(rec.EPOCH);
        if (!epochMs) return null;
        const d = new Date(epochMs);
        const yr2 = String(d.getUTCFullYear()).slice(-2);
        const startOfYear = Date.UTC(d.getUTCFullYear(), 0, 1);
        const doy = ((d.getTime() - startOfYear) / 86400000) + 1;
        const doyStr = doy.toFixed(8).padStart(12, '0');

        const fmtExp = v => {
          const n = Number(v) || 0;
          if (!Number.isFinite(n) || Math.abs(n) < 1e-12) return ' 00000-0';
          const sign = n < 0 ? '-' : ' ';
          const abs = Math.abs(n);
          let exp = Math.floor(Math.log10(abs)) + 1;
          let mant = Math.round(abs * Math.pow(10, 5 - exp));
          if (mant >= 100000) { mant = Math.round(mant / 10); exp += 1; }
          if (exp < -9) return ' 00000-0';
          if (exp > 9) { exp = 9; mant = 99999; }
          const expSign = exp < 0 ? '-' : '+';
          return `${sign}${String(mant).padStart(5, '0').slice(0, 5)}${expSign}${Math.abs(exp)}`;
        };

        const mmDot = Math.max(-0.99999999, Math.min(0.99999999, Number(rec.MEAN_MOTION_DOT) || 0));
        const mmDotStr = (mmDot < 0 ? '-' : ' ') + Math.abs(mmDot).toFixed(8).slice(1);
        const rawNum = parseInt(String(rec.NORAD_CAT_ID || '0').replace(/\D/g, ''), 10) || 0;
        const cat5 = String(rawNum % 100000).padStart(5, '0');
        const rawObjId = String(rec.OBJECT_ID || '2024-001A').trim().toUpperCase();
        const intlMatch = rawObjId.match(/^\d{2}(\d{2})-?([0-9A-Z]+)$/);
        const intlClean = intlMatch ? (intlMatch[1] + intlMatch[2]) : rawObjId.replace(/[^0-9A-Z]/g, '');
        const intl = intlClean.slice(0, 8).padEnd(8, ' ');
        const elSet = String(Math.min(9999, Math.max(0, parseInt(rec.ELEMENT_SET_NO, 10) || 999))).padStart(4, ' ');
        const l1Base = `1 ${cat5}U ${intl} ${yr2}${doyStr} ${mmDotStr} ${fmtExp(rec.MEAN_MOTION_DDOT)} ${fmtExp(rec.BSTAR)} 0 ${elSet}`.slice(0, 68).padEnd(68, ' ');
        const l1 = l1Base + computeTleChecksum(l1Base);

        const inc = Math.max(0, Math.min(180, Number(rec.INCLINATION) || 0)).toFixed(4).padStart(8, ' ');
        const raan = (((Number(rec.RA_OF_ASC_NODE) || 0) % 360 + 360) % 360).toFixed(4).padStart(8, ' ');
        const ecc = Math.max(0, Math.min(0.9999999, Number(rec.ECCENTRICITY) || 0)).toFixed(7).slice(2).padEnd(7, '0');
        const argp = (((Number(rec.ARG_OF_PERICENTER) || 0) % 360 + 360) % 360).toFixed(4).padStart(8, ' ');
        const ma = (((Number(rec.MEAN_ANOMALY) || 0) % 360 + 360) % 360).toFixed(4).padStart(8, ' ');
        const mm = Math.max(0.05, Math.min(22, Number(rec.MEAN_MOTION) || 15.0)).toFixed(8).padStart(11, ' ');
        const rev = String(Math.min(99999, Math.max(0, parseInt(rec.REV_AT_EPOCH, 10) || 0))).padStart(5, '0').slice(0, 5);
        const l2Base = `2 ${cat5} ${inc} ${raan} ${ecc} ${argp} ${ma} ${mm}${rev}`.slice(0, 68).padEnd(68, ' ');
        const l2 = l2Base + computeTleChecksum(l2Base);

        const satrec = satellite.twoline2satrec(l1, l2);
        if (!validateSatrecPropagation(satrec)) return null;
        satrec.satnum = String(rawNum);
        return satrec;
      } catch {
        return null;
      }
    }

function parseCelesTrakCsvToOMM(csvText) {
      const lines = String(csvText || '').split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 2) return [];
      const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
      const idxOf = col => headers.indexOf(col);
      const iName = idxOf('OBJECT_NAME');
      const iId = idxOf('OBJECT_ID');
      const iEpoch = idxOf('EPOCH');
      const iMm = idxOf('MEAN_MOTION');
      const iEcc = idxOf('ECCENTRICITY');
      const iInc = idxOf('INCLINATION');
      const iRaan = idxOf('RA_OF_ASC_NODE');
      const iArgp = idxOf('ARG_OF_PERICENTER');
      const iMa = idxOf('MEAN_ANOMALY');
      const iNorad = idxOf('NORAD_CAT_ID');
      const iBstar = idxOf('BSTAR');
      const iDot = idxOf('MEAN_MOTION_DOT');
      const iDdot = idxOf('MEAN_MOTION_DDOT');
      const iRev = idxOf('REV_AT_EPOCH');
      const iElSet = idxOf('ELEMENT_SET_NO');
      if (iNorad < 0 || iMm < 0) return [];

      const out = [];
      for (let r = 1; r < lines.length; r++) {
        const cols = lines[r].split(',');
        if (cols.length <= iNorad) continue;
        const norad = String(cols[iNorad] || '').trim().replace(/^"|"$/g, '');
        if (!norad) continue;
        out.push({
          OBJECT_NAME: iName >= 0 ? sanitizeOperationalText(String(cols[iName] || '').replace(/^"|"$/g, '')) : `NORAD-${norad}`,
          OBJECT_ID: iId >= 0 ? String(cols[iId] || '').replace(/^"|"$/g, '') : '',
          EPOCH: iEpoch >= 0 ? String(cols[iEpoch] || '').replace(/^"|"$/g, '') : '',
          MEAN_MOTION: parseFloat(cols[iMm]) || 15.0,
          ECCENTRICITY: iEcc >= 0 ? parseFloat(cols[iEcc]) || 0 : 0,
          INCLINATION: iInc >= 0 ? parseFloat(cols[iInc]) || 0 : 0,
          RA_OF_ASC_NODE: iRaan >= 0 ? parseFloat(cols[iRaan]) || 0 : 0,
          ARG_OF_PERICENTER: iArgp >= 0 ? parseFloat(cols[iArgp]) || 0 : 0,
          MEAN_ANOMALY: iMa >= 0 ? parseFloat(cols[iMa]) || 0 : 0,
          EPHEMERIS_TYPE: 0,
          CLASSIFICATION_TYPE: 'U',
          NORAD_CAT_ID: norad,
          ELEMENT_SET_NO: iElSet >= 0 ? parseInt(cols[iElSet], 10) || 999 : 999,
          REV_AT_EPOCH: iRev >= 0 ? parseInt(cols[iRev], 10) || 0 : 0,
          BSTAR: iBstar >= 0 ? parseFloat(cols[iBstar]) || 0 : 0,
          MEAN_MOTION_DOT: iDot >= 0 ? parseFloat(cols[iDot]) || 0 : 0,
          MEAN_MOTION_DDOT: iDdot >= 0 ? parseFloat(cols[iDdot]) || 0 : 0
        });
      }
      return out;
    }

function applyOMMRecordToSat(sat, rec, sourceLabel = '') {
      if (!sat || !rec || !isValidOMMRecord(rec)) return false;
      const newEpochMs = parseOmmEpochMs(rec.EPOCH);
      if (sat._tleEpochMs && newEpochMs && newEpochMs < sat._tleEpochMs) return false;
      const sr = rec._satrec || (rec._satrec = ommRecordToSatrec(rec));
      if (!sr) return false;
      sat.satrec = sr;
      sat._posCacheMs = 0;
      sat._posCache = null;
      sat._tleEpochMs = newEpochMs;
      sat.tleSource = sourceLabel || rec._srcLabel || sat.tleSource || 'CelesTrak GP';

      if (rec.OBJECT_NAME) {
        const cleanName = sanitizeOperationalText(String(rec.OBJECT_NAME).trim());
        if (cleanName && !cleanName.startsWith('NORAD-')) sat.name = cleanName;
      }
      if (rec.OBJECT_ID) sat.cosparId = String(rec.OBJECT_ID).trim();
      if (rec.EPOCH) sat.tleEpoch = String(rec.EPOCH).trim();
      if (rec._isLowOrbitFeed) sat.isLowOrbitFeed = true;

      const mm = Number(rec.MEAN_MOTION);
      const inc = Number(rec.INCLINATION);
      const ecc = Number(rec.ECCENTRICITY);
      if (Number.isFinite(rec.MEAN_MOTION_DOT)) sat.mmDot = Number(rec.MEAN_MOTION_DOT);
      if (Number.isFinite(rec.BSTAR)) sat.bstar = Number(rec.BSTAR);
      if (Number.isFinite(mm)) sat.meanMotion = mm;
      if (Number.isFinite(inc)) sat.incDeg = Number(inc.toFixed(2));
      if (Number.isFinite(ecc)) sat.ecc = Number(ecc.toFixed(6));
      if (Number.isFinite(rec.RA_OF_ASC_NODE)) sat.raanDeg = Number(rec.RA_OF_ASC_NODE);
      if (Number.isFinite(rec.MEAN_ANOMALY)) sat.phaseDeg = Number(rec.MEAN_ANOMALY);
      if (Number.isFinite(mm) && mm > 0) {
        const periodMin = 1440 / mm;
        const aKm = Math.cbrt(398600.4418 * Math.pow((periodMin * 60) / (2 * Math.PI), 2));
        const alt = Math.max(120, Math.round(aKm - 6371));
        sat.altKm = alt;
        sat.periodMin = periodMin;
        if (Number.isFinite(ecc)) {
          sat.apogeeKm = Math.max(120, Math.round(aKm * (1 + ecc) - 6371));
          sat.perigeeKm = Math.max(110, Math.round(aKm * (1 - ecc) - 6371));
        }
        recordSatelliteAltitudeHistory(sat, alt);
        if (alt > 32000) sat.orbit = (inc || 0) > 4 ? 'IGSO' : 'GEO';
        else if (alt > 8000) sat.orbit = 'MEO';
        else if ((inc || 0) >= 95 && (inc || 0) <= 103) sat.orbit = 'SSO';
        else sat.orbit = 'LEO';
      }
      if (sat.isMilitary === undefined) {
        const mil = classifyMilitaryStatus(sat.name, sat.operator);
        sat.isMilitary = mil.isMilitary;
        sat.milBranch = mil.milBranch;
        sat.milRole = mil.milRole;
      }
      cacheSatVisualProps(sat);
      return true;
    }

function getSatPositionAt(sat, timeMs, fastMode = false, useLiveCache = true, allowPropagate = true, precomputedGmst = null, precomputedDate = null) {
      if (!sat || sat.status === 'INACTIVE' || !sat.satrec || !window.satellite) return null;

      if (useLiveCache && sat._posCache) {
        const ageMs = Math.abs(timeMs - sat._posCacheMs);
        const ttlMs = state.simSpeed > 1 ? Math.max(250, Math.round(900 / Math.min(30, state.simSpeed))) : (sat._cacheTtlMs || 1100);
        if (ageMs < ttlMs || !allowPropagate) {
          const dtSec = Math.max(-3.5, Math.min(3.5, (timeMs - sat._posCacheMs) / 1000));
          const c = sat._posCache;
          const lat = Math.max(-85, Math.min(85, c.lat + (c._vLat || 0) * dtSec));
          const lon = ((c.lon + (c._vLon || 0) * dtSec + 540) % 360) - 180;
          if (!fastMode && (!c.look || !c.closestTarget) && allowPropagate) {
            sat._posCache = null;
          } else {
            return {
              lat, lon, altKm: c.altKm,
              speedKms: c.speedKms,
              headingDeg: c.headingDeg,
              distToBDKm: c.distToBDKm,
              insideBD: c.insideBD,
              look: c.look,
              closestTarget: c.closestTarget
            };
          }
        }
      }

      if (!allowPropagate) return null;

      const d = precomputedDate || new Date(timeMs);
      let lat = 0, lon = 0, altKm = sat.altKm || 550;
      let trueSpeedKms = null;
      let trueHeadingDeg = null;
      let vLatDegSec = 0;
      let vLonDegSec = 0;
      let hasSgp4Fix = false;

      try {
        const pv = satellite.propagate(sat.satrec, d);
        if (pv && pv.position && !sat.satrec.error) {
          const gmst = precomputedGmst !== null ? precomputedGmst : satellite.gstime(d);
          const geo = satellite.eciToGeodetic(pv.position, gmst);
          const sLat = satellite.degreesLat(geo.latitude);
          const sLon = satellite.degreesLong(geo.longitude);
          const sAlt = geo.height;
          if (Number.isFinite(sLat) && Number.isFinite(sLon) && Number.isFinite(sAlt) && sAlt > 80 && sAlt < 450000) {
            lat = sLat;
            lon = sLon;
            altKm = sAlt;
            hasSgp4Fix = true;
            if (pv.velocity && Number.isFinite(pv.velocity.x)) {
              const vx = pv.velocity.x, vy = pv.velocity.y, vz = pv.velocity.z;
              trueSpeedKms = Number(Math.hypot(vx, vy, vz).toFixed(2));
              const px = pv.position.x, py = pv.position.y, pz = pv.position.z;
              const r2 = px * px + py * py + pz * pz;
              const rxy2 = px * px + py * py;
              if (r2 > 1 && rxy2 > 1) {
                const rxy = Math.sqrt(rxy2);
                const dLatRadSec = (vz * r2 - pz * (px * vx + py * vy + pz * vz)) / (r2 * rxy);
                const dLonRadSec = ((px * vy - py * vx) / rxy2) - 7.292115e-5;
                vLatDegSec = Math.max(-0.2, Math.min(0.2, dLatRadSec * RAD2DEG));
                vLonDegSec = Math.max(-0.5, Math.min(0.5, dLonRadSec * RAD2DEG));
              }
            }
            if (!fastMode && sat.orbit !== 'GEO') {
              const d2 = new Date(timeMs + 15000);
              const pv2 = satellite.propagate(sat.satrec, d2);
              if (pv2 && pv2.position) {
                const geo2 = satellite.eciToGeodetic(pv2.position, satellite.gstime(d2));
                const nLat = satellite.degreesLat(geo2.latitude);
                const nLon = satellite.degreesLong(geo2.longitude);
                if (Number.isFinite(nLat) && Number.isFinite(nLon)) {
                  trueHeadingDeg = Math.round(computeSphericalHeading(sLat, sLon, nLat, nLon));
                }
              }
            }
          }
        }
      } catch {}

      if (!hasSgp4Fix || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;

      lat = Math.max(-85, Math.min(85, lat));
      lon = ((lon + 540) % 360) - 180;

      const distToBDKm = Math.round(haversineKm(lat, lon, 23.75, 90.38));
      const insideBD = sat.status === 'ACTIVE' && isPointInsideBDWatch(lat, lon);

      let look = null;
      let headingDeg = trueHeadingDeg !== null ? trueHeadingDeg : 0;
      let closestTarget = null;

      if (!fastMode || insideBD || sat.status === 'CONSTANT') {
        look = computeLookAnglesFromBD(lat, lon, altKm);
        for (let i = 0; i < BD_ALL_SITES.length; i++) {
          const st = BD_ALL_SITES[i];
          const dk = Math.round(haversineKm(lat, lon, st.lat, st.lon));
          if (!closestTarget || dk < closestTarget.distKm) {
            closestTarget = { name: st.name, distKm: dk, lat: st.lat, lon: st.lon };
          }
        }
      }

      const speedKms = trueSpeedKms !== null ? trueSpeedKms : (sat.speedKms || 7.55);
      const res = {
        lat, lon, altKm: Math.round(altKm),
        speedKms,
        headingDeg,
        distToBDKm, insideBD, look, closestTarget,
        _vLat: vLatDegSec,
        _vLon: vLonDegSec
      };

      if (useLiveCache) {
        sat._posCache = res;
        sat._posCacheMs = timeMs;
      }
      return res;
    }
