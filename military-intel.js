/* js/military-intel.js — Global Military Satellites Classification & Filter Engine */

function classifyMilitaryStatus(name, operator = '') {
      const u = ((name || '') + ' ' + (operator || '')).toUpperCase();
      const milPatterns = [
        'USA ', 'USA-', 'NROL', 'SBIRS', 'DSP ', 'WGS-', 'WGS ', 'AEHF', 'MILSTAR', 'MUOS', 'GSSAP',
        'DMSP', 'NOSS', 'ORION ', 'MENTOR', 'TRUMPET', 'MERCURY', 'ONYX', 'LACROSSE', 'TOPAZ', 'MISTY',
        'YAOGAN', 'SHIYAN', 'TIANHUI', 'CHUANGXIN', 'FENGHUO', 'SHENTONG', 'TONGXIN', 'LUDI TANCE', 'GAOFEN-4', 'GAOFEN-3', 'GAOFEN-9', 'GAOFEN-12',
        'COSMOS ', 'KOSMOS ', 'STRELA', 'LIANA', 'LOTOS', 'PION', 'BARS-M', 'PERSONA', 'KONDOR', 'TUNDRA', 'EKS ', 'GLONASS', 'BLAGOVEST', 'MERIDIAN', 'RADUGA',
        'GSAT-7', 'EMISAT', 'RISAT', 'CARTOSAT', 'EOS-04', 'MICRO-SAT', 'ANVESH', 'KAUTILYA',
        'CSO-', 'HELIOS', 'CERES ', 'SYRACUSE', 'SAR-LUPE', 'SARAH ', 'MUSIS', 'PLEIADES NEO',
        'SKYNET ', 'OFEQ', 'EROS-', 'IGS-', 'IGS ', 'ANASIS', '425 ', 'KORSAT', 'PAZ ', 'WORLDVIEW-3', 'HAWK-', 'CAPELLA', 'ICEYE'
      ];
      const isMil = milPatterns.some(p => u.includes(p));
      if (!isMil) return { isMilitary: false, milBranch: '', milRole: '' };

      let milRole = 'RECON / IMINT';
      if (u.includes('SAR') || u.includes('RISAT') || u.includes('ICEYE') || u.includes('CAPELLA') || u.includes('KONDOR') || u.includes('PAZ') || u.includes('LACROSSE') || u.includes('ONYX') || u.includes('TOPAZ') || u.includes('LUDI TANCE') || u.includes('GAOFEN-3') || u.includes('GAOFEN-12')) {
        milRole = 'SAR RADAR';
      } else if (u.includes('ELINT') || u.includes('SIGINT') || u.includes('YAOGAN') || u.includes('EMISAT') || u.includes('HAWK') || u.includes('LIANA') || u.includes('LOTOS') || u.includes('PION') || u.includes('CERES') || u.includes('NOSS') || u.includes('ORION') || u.includes('MENTOR') || u.includes('TRUMPET') || u.includes('GSSAP')) {
        milRole = 'SIGINT / ELINT';
      } else if (u.includes('WGS') || u.includes('AEHF') || u.includes('MILSTAR') || u.includes('MUOS') || u.includes('GSAT-7') || u.includes('SKYNET') || u.includes('SYRACUSE') || u.includes('STRELA') || u.includes('BLAGOVEST') || u.includes('MERIDIAN') || u.includes('RADUGA') || u.includes('FENGHUO') || u.includes('SHENTONG') || u.includes('TONGXIN') || u.includes('ANASIS') || u.includes('TIANTONG')) {
        milRole = 'MIL-COMMS';
      } else if (u.includes('SBIRS') || u.includes('DSP') || u.includes('TUNDRA') || u.includes('EKS ')) {
        milRole = 'EARLY WARNING';
      } else if (u.includes('GPS') || u.includes('GLONASS') || u.includes('BEIDOU') || u.includes('GALILEO') || u.includes('IRNSS')) {
        milRole = 'MIL-PNT';
      }

      let milBranch = 'Defense Space Command';
      if (u.includes('USA') || u.includes('NROL') || u.includes('WGS') || u.includes('SBIRS') || u.includes('AEHF') || u.includes('MUOS') || u.includes('GSSAP') || u.includes('DMSP')) milBranch = 'USSF / NRO';
      else if (u.includes('YAOGAN') || u.includes('SHIYAN') || u.includes('TIANHUI') || u.includes('GAOFEN') || u.includes('BEIDOU') || u.includes('LUDI TANCE') || u.includes('TIANGONG')) milBranch = 'PLA Strategic Support';
      else if (u.includes('COSMOS') || u.includes('KOSMOS') || u.includes('KONDOR') || u.includes('LIANA') || u.includes('PION') || u.includes('BARS') || u.includes('TUNDRA') || u.includes('GLONASS') || u.includes('STRELA')) milBranch = 'VKS Aerospace Forces';
      else if (u.includes('GSAT-7') || u.includes('EMISAT') || u.includes('RISAT') || u.includes('CARTOSAT') || u.includes('EOS-04')) milBranch = 'Indian Defense / DRDO';
      else if (u.includes('CSO') || u.includes('HELIOS') || u.includes('CERES') || u.includes('SYRACUSE') || u.includes('SAR-LUPE') || u.includes('SARAH') || u.includes('SKYNET')) milBranch = 'European / NATO Defense';
      else if (u.includes('OFEQ') || u.includes('EROS')) milBranch = 'IDF / Israel MoD';
      else if (u.includes('IGS')) milBranch = 'Japan CSICE';

      return { isMilitary: true, milBranch, milRole };
    }

function getCountryLogoSvg(cc, size = 15) {
      const w = Math.round(size * 1.45);
      const h = size;
      const flags = {
        BD: `<rect width="24" height="16" fill="#006a4e"/><circle cx="10.5" cy="8" r="4.6" fill="#f42a41"/>`,
        US: `<rect width="24" height="16" fill="#b22234"/><path d="M0 2.5h24M0 5.5h24M0 8.5h24M0 11.5h24M0 14.5h24" stroke="#fff" stroke-width="1.3"/><rect width="10.5" height="8.5" fill="#3c3b6e"/>`,
        CN: `<rect width="24" height="16" fill="#de2910"/><circle cx="5.2" cy="4.8" r="2" fill="#ffde00"/><circle cx="9.2" cy="2.6" r="0.7" fill="#ffde00"/><circle cx="10.5" cy="4.4" r="0.7" fill="#ffde00"/><circle cx="10.3" cy="6.6" r="0.7" fill="#ffde00"/><circle cx="8.8" cy="8" r="0.7" fill="#ffde00"/>`,
        IN: `<rect width="24" height="5.4" fill="#ff9933"/><rect y="5.3" width="24" height="5.4" fill="#fff"/><rect y="10.6" width="24" height="5.4" fill="#138808"/><circle cx="12" cy="8" r="2" fill="none" stroke="#000080" stroke-width="0.9"/>`,
        EU: `<rect width="24" height="16" fill="#003399"/><circle cx="12" cy="8" r="4.6" fill="none" stroke="#ffcc00" stroke-width="1.4" stroke-dasharray="1.4 2.1"/>`,
        RU: `<rect width="24" height="5.4" fill="#fff"/><rect y="5.3" width="24" height="5.4" fill="#0039a6"/><rect y="10.6" width="24" height="5.4" fill="#d52b1e"/>`,
        JP: `<rect width="24" height="16" fill="#fff"/><circle cx="12" cy="8" r="4.5" fill="#bc002d"/>`,
        FR: `<rect width="8" height="16" fill="#002395"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" fill="#ed2939"/>`,
        FI: `<rect width="24" height="16" fill="#fff"/><rect x="6" width="4" height="16" fill="#003580"/><rect y="6" width="24" height="4" fill="#003580"/>`,
        UK: `<rect width="24" height="16" fill="#012169"/><path d="M0 0L24 16M24 0L0 16" stroke="#fff" stroke-width="2.5"/><path d="M12 0v16M0 8h24" stroke="#fff" stroke-width="4"/><path d="M12 0v16M0 8h24" stroke="#c8102e" stroke-width="2.2"/>`,
        IT: `<rect width="8" height="16" fill="#009246"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" fill="#ce2b37"/>`,
        'US/IN': `<rect width="12" height="16" fill="#3c3b6e"/><rect x="12" width="12" height="5.4" fill="#ff9933"/><rect x="12" y="5.3" width="12" height="5.4" fill="#fff"/><rect x="12" y="10.6" width="12" height="5.4" fill="#138808"/>`,
        INTL: `<rect width="24" height="16" fill="#0ea5e9"/><circle cx="12" cy="8" r="5" fill="none" stroke="#fff" stroke-width="1.2"/><path d="M7 8h10M12 3v10" stroke="#fff" stroke-width="1"/>`
      };
      return `<svg viewBox="0 0 24 16" width="${w}" height="${h}" class="inline-block rounded-[2px] border border-white/25 shrink-0">${flags[cc] || flags.INTL}</svg>`;
    }

function getSatCategory(sat) {
      if (sat._catCache) return sat._catCache;
      const txt = ((sat.name || '') + ' ' + (sat.sensor || '') + ' ' + (sat.dataGathered || '')).toUpperCase();
      let res = 'OPTICAL';
      if (txt.includes('STARLINK')) res = 'STARLINK';
      else if (txt.includes('SAR') || txt.includes('RADAR') || txt.includes('ICEYE') || txt.includes('CAPELLA') || txt.includes('UMBRA') || txt.includes('RISAT') || txt.includes('NISAR')) res = 'SAR';
      else if (txt.includes('ELINT') || txt.includes('RF ') || txt.includes('AIS') || txt.includes('SIGINT') || txt.includes('YAOGAN') || txt.includes('HAWK') || txt.includes('STRELA') || txt.includes('COSMOS')) res = 'SIGINT';
      else if (txt.includes('HYPERSPECTRAL') || txt.includes('PRISMA') || txt.includes('ENMAP')) res = 'HYPERSPECTRAL';
      else if (txt.includes('GNSS') || txt.includes('PNT') || txt.includes('GPS') || txt.includes('BEIDOU') || txt.includes('GALILEO') || txt.includes('GLONASS') || txt.includes('NAVIC') || txt.includes('IRNSS') || txt.includes('SBAS')) res = 'GNSS';
      else if (txt.includes('WEATHER') || txt.includes('CYCLONE') || txt.includes('VIIRS') || txt.includes('AGRI') || txt.includes('AHI') || txt.includes('NOAA') || txt.includes('GOES') || txt.includes('METEOSAT') || txt.includes('METOP') || txt.includes('SPIRE') || txt.includes('FENGYUN') || txt.includes('HIMAWARI')) res = 'WEATHER';
      else if (txt.includes('COMMS') || txt.includes('RELAY') || txt.includes('BROADBAND') || txt.includes('ONEWEB') || txt.includes('SATCOM') || txt.includes('KUIPER') || txt.includes('QIANFAN') || txt.includes('HULIANWANG') || txt.includes('GUOWANG') || txt.includes('IRIDIUM') || txt.includes('GLOBALSTAR') || txt.includes('ORBCOMM') || txt.includes('INTELSAT') || txt.includes('SES') || txt.includes('EUTELSAT') || txt.includes('TELESAT') || txt.includes('BLUEWALKER') || txt.includes('LYNK')) res = 'COMMS';
      sat._catCache = res;
      return res;
    }

function getDataBadgeMeta(sat) {
      const cat = getSatCategory(sat);
      const mapMeta = {
        STARLINK: { tag: 'STARLINK', cls: 'bg-purple-950/80 border-purple-400/60 text-purple-200', color: '#c084fc' },
        SAR: { tag: 'SAR', cls: 'bg-rose-950/80 border-rose-400/60 text-rose-200', color: '#fb7185' },
        SIGINT: { tag: 'SIGINT', cls: 'bg-amber-950/80 border-amber-400/60 text-amber-200', color: '#fbbf24' },
        HYPERSPECTRAL: { tag: 'HYP', cls: 'bg-fuchsia-950/80 border-fuchsia-400/60 text-fuchsia-200', color: '#e879f9' },
        GNSS: { tag: 'PNT', cls: 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200', color: '#34d399' },
        WEATHER: { tag: 'WX/IR', cls: 'bg-sky-950/80 border-sky-400/60 text-sky-200', color: '#38bdf8' },
        COMMS: { tag: 'COMMS', cls: 'bg-indigo-950/80 border-indigo-400/60 text-indigo-200', color: '#818cf8' },
        OPTICAL: { tag: 'EO', cls: 'bg-cyan-950/80 border-cyan-400/60 text-cyan-200', color: '#22d3ee' }
      };
      return mapMeta[cat] || mapMeta.OPTICAL;
    }

function getSatTypeIconSvg(sat, size = 14) {
      if (sat && sat.isMilitary) {
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 22 12 12 22 2 12 12 2"/><polygon points="12 6.5 13.6 10.3 17.7 10.6 14.5 13.3 15.5 17.3 12 15.1 8.5 17.3 9.5 13.3 6.3 10.6 10.4 10.3 12 6.5" fill="currentColor" stroke="none"/></svg>`;
      }
      const cat = getSatCategory(sat);
      if (cat === 'STARLINK') {
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7 8v8M12 8v8M17 8v8M12 4v4M12 16v4"/></svg>`;
      }
      if (cat === 'SAR') {
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12a8 8 0 0 1 8-8M7 12a5 5 0 0 1 5-5"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 14v6M9 20h6"/></svg>`;
      }
      if (cat === 'SIGINT') {
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v18M5 8l7-5 7 5M6 16c2-2 10-2 12 0"/></svg>`;
      }
      if (cat === 'WEATHER') {
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2"><path d="M6.5 17h11a4 4 0 0 0 .5-7.95A5.5 5.5 0 0 0 7.2 7.5 3.8 3.8 0 0 0 6.5 17z"/></svg>`;
      }
      if (cat === 'COMMS' || cat === 'GNSS') {
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 19L19 5M7 5h12v12"/><circle cx="8" cy="16" r="2.5"/></svg>`;
      }
      return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/></svg>`;
    }
