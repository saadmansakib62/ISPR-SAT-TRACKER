/* js/map-2d-leaflet.js — 2D Satellite Hybrid Map & 60 FPS Canvas Overlay */

function createOfflineTacticalGridLayer() {
      const GridLayer = L.GridLayer.extend({
        createTile: function (coords) {
          const tile = document.createElement('canvas');
          const size = this.getTileSize();
          tile.width = size.x;
          tile.height = size.y;
          const ctx = tile.getContext('2d');
          ctx.fillStyle = '#050d1e';
          ctx.fillRect(0, 0, size.x, size.y);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.strokeRect(0, 0, size.x, size.y);
          ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
          ctx.font = '10px JetBrains Mono, monospace';
          ctx.fillText(`Z${coords.z} ${coords.x},${coords.y}`, 8, 18);
          return tile;
        }
      });
      return new GridLayer({ zIndex: 1 });
    }

function renderConstellationCanvas2D() {
      const canvas = document.getElementById('sat-constellation-canvas');
      if (!canvas) return;
      if (!is2DMapVisible()) {
        canvas.style.display = 'none';
        return;
      }
      canvas.style.display = 'block';
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const zoom = map.getZoom();
      const scale = 256 * Math.pow(2, zoom);
      const refPt = map.latLngToContainerPoint([0, 0]);
      const refMx = 0.5 * scale;
      const refMy = 0.5 * scale;
      const dotR = zoom <= 3 ? 1.8 : (zoom <= 5 ? 2.4 : 3.2);
      const inv2Pi = 1 / (2 * Math.PI);
      const plotMode = state.globalPlotMode;
      const selId = state.selectedId;
      const positions = state.positions;
      const showMilTicks = zoom >= 4 || plotMode === 'military';
      let lastAlpha = 1.0;

      for (let i = 0; i < SATELLITES.length; i++) {
        const sat = SATELLITES[i];
        if (sat.status === 'INACTIVE') continue;
        const p = positions[sat.id];
        if (!p) continue;

        const mx = ((p.lon + 180) / 360) * scale;
        const sinLat = Math.sin(p.lat * DEG2RAD);
        const clampedSin = sinLat > 0.9999 ? 0.9999 : (sinLat < -0.9999 ? -0.9999 : sinLat);
        const my = (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) * 0.5 * inv2Pi) * scale;
        const y = refPt.y + (my - refMy);
        if (y < -12 || y > h + 12) continue;

        let baseX = refPt.x + (mx - refMx);
        while (baseX > -12) baseX -= scale;
        while (baseX < -12 - scale) baseX += scale;

        const isSel = sat.id === selId;
        const isMil = sat._isMil === true;
        const isReentry = sat._isReentering === true;

        const targetAlpha = plotMode
          ? (((plotMode === 'military' && isMil) || (plotMode === 'reentry' && isReentry) || isSel) ? 1.0 : 0.14)
          : 1.0;
        if (targetAlpha !== lastAlpha) {
          ctx.globalAlpha = targetAlpha;
          lastAlpha = targetAlpha;
        }

        for (let x = baseX; x <= w + 12; x += scale) {
          if (x < -12) continue;
          if (isSel) {
            ctx.beginPath();
            ctx.arc(x, y, dotR + 5, 0, Math.PI * 2);
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          if (isMil) {
            const r = plotMode === 'military' ? dotR + 2.6 : dotR + 1.3;
            if (plotMode === 'military') {
              ctx.beginPath();
              ctx.arc(x, y, r + 3.2, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
              ctx.lineWidth = 1.1;
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.moveTo(x, y - r);
            ctx.lineTo(x + r, y);
            ctx.lineTo(x, y + r);
            ctx.lineTo(x - r, y);
            ctx.closePath();
            ctx.fillStyle = isSel ? '#fde047' : (p.insideBD ? '#f43f5e' : '#f59e0b');
            ctx.fill();
            ctx.strokeStyle = p.insideBD ? '#fecdd3' : '#fef08a';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            if (showMilTicks) {
              ctx.beginPath();
              ctx.moveTo(x - r - 2.6, y); ctx.lineTo(x - r + 0.5, y);
              ctx.moveTo(x + r - 0.5, y); ctx.lineTo(x + r + 2.6, y);
              ctx.stroke();
            }
          } else if (isReentry) {
            const r = plotMode === 'reentry' ? dotR + 2.6 : dotR + 1.1;
            if (plotMode === 'reentry') {
              ctx.beginPath();
              ctx.arc(x, y, r + 3.2, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)';
              ctx.lineWidth = 1.2;
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.moveTo(x - r, y - r * 0.75);
            ctx.lineTo(x + r, y - r * 0.75);
            ctx.lineTo(x, y + r * 1.15);
            ctx.closePath();
            ctx.fillStyle = isSel ? '#fde047' : '#fb923c';
            ctx.fill();
            ctx.strokeStyle = '#ffedd5';
            ctx.lineWidth = 1.0;
            ctx.stroke();
          } else {
            ctx.fillStyle = isSel ? '#fde047' : (p.insideBD ? '#fb7185' : (sat._colorHex || '#22d3ee'));
            ctx.fillRect(x - dotR, y - dotR, dotR * 2, dotR * 2);
          }
        }
      }
      if (lastAlpha !== 1.0) ctx.globalAlpha = 1.0;
    }

function init2DMap() {
      if (map) return;
      map = L.map('map', {
        center: [23.75, 90.38],
        zoom: 6,
        maxZoom: 20,
        zoomControl: true,
        worldCopyJump: true
      });

      mapLayers.offlineGrid = createOfflineTacticalGridLayer();
      mapLayers.satBase = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 20,
        maxNativeZoom: 18,
        zIndex: 2,
        attribution: 'Esri World Imagery'
      });
      mapLayers.satLabels = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 20,
        maxNativeZoom: 18,
        zIndex: 3,
        opacity: 0.92
      });
      mapLayers.darkBase = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 20,
        maxNativeZoom: 18,
        zIndex: 2,
        attribution: 'CARTO Dark'
      });

      mapLayers.offlineGrid.addTo(map);
      mapLayers.satBase.addTo(map);
      mapLayers.satLabels.addTo(map);
      mapLayers.satBase.bringToFront();
      mapLayers.satLabels.bringToFront();

      bdBorderLayer = L.geoJSON(BD_GEOJSON, {
        style: { color: '#34d399', weight: 2.6, fillColor: '#10b981', fillOpacity: 0.14 }
      }).addTo(map);

      buildBdGeofenceBuffer();

      footprintLayerGroup = L.layerGroup().addTo(map);
      siteLayerGroup = L.layerGroup().addTo(map);
      beamLayerGroup = L.layerGroup().addTo(map);
      globalPlotLayerGroup = L.layerGroup().addTo(map);
      captureFootprintLayerGroup = L.layerGroup().addTo(map);
      routeLayerGroup = L.layerGroup().addTo(map);
      renderGroundSites2D();

      map.on('moveend zoomend', () => {
        if (!is2DMapVisible()) return;
        const c = map.getCenter();
        const z = map.getZoom();
        if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng) && Number.isFinite(z)) {
          state.lastMapView = { lat: c.lat, lon: c.lng, zoom: z };
          const rd = document.getElementById('img-viewport-readout');
          if (rd) {
            rd.textContent = `Map Center: ${c.lat.toFixed(5)}°N, ${c.lng.toFixed(5)}°E · Zoom z${z}`;
          }
        }
        renderConstellationCanvas2D();
      });

      map.on('move', () => {
        if (is2DMapVisible()) renderConstellationCanvas2D();
      });

      map.on('click', e => {
        if (!is2DMapVisible() || !e || !e.containerPoint) return;
        const cx = e.containerPoint.x, cy = e.containerPoint.y;
        const zoom = map.getZoom();
        const scale = 256 * Math.pow(2, zoom);
        const refPt = map.latLngToContainerPoint([0, 0]);
        const refMx = 0.5 * scale;
        const refMy = 0.5 * scale;
        const inv2Pi = 1 / (2 * Math.PI);

        let bestId = null, bestD2 = 144;
        for (let i = 0; i < SATELLITES.length; i++) {
          const s = SATELLITES[i];
          if (s.status === 'INACTIVE') continue;
          const p = state.positions[s.id];
          if (!p) continue;
          const mx = ((p.lon + 180) / 360) * scale;
          const sinLat = Math.sin(p.lat * DEG2RAD);
          const clampedSin = sinLat > 0.9999 ? 0.9999 : (sinLat < -0.9999 ? -0.9999 : sinLat);
          const my = (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) * 0.5 * inv2Pi) * scale;
          const py = refPt.y + (my - refMy);
          let px = refPt.x + (mx - refMx);
          while (px < -16) px += scale;
          while (px > map.getSize().x + 16) px -= scale;

          const dx = px - cx, dy = py - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestId = s.id;
          }
        }
        if (bestId) {
          selectSatellite(bestId, true);
        }
      });
    }

function renderGroundSites2D() {
      if (!siteLayerGroup) return;
      siteLayerGroup.clearLayers();
      if (!state.settings.showSites) return;
      BD_BORDER_SITES.forEach(s => {
        L.circleMarker([s.lat, s.lon], { radius: 4, color: '#fbbf24', fillColor: '#f59e0b', fillOpacity: 0.9, weight: 1 })
          .bindTooltip(`🚧 ${s.name} (${s.sector})`).addTo(siteLayerGroup);
      });
      BD_INFRA_SITES.forEach(s => {
        L.circleMarker([s.lat, s.lon], { radius: 4, color: '#38bdf8', fillColor: '#0ea5e9', fillOpacity: 0.9, weight: 1 })
          .bindTooltip(`🏗️ ${s.name} (${s.type})`).addTo(siteLayerGroup);
      });
    }

function buildSatMarker2DHtml(sat, pos) {
      const badge = getDataBadgeMeta(sat);
      const isSelected = sat.id === state.selectedId;
      const isInside = !!(pos && pos.insideBD);
      const isNew = !!sat.isNewDiscovery;
      const isMil = Boolean(sat.isMilitary);
      const cls = ['sat-marker-anchor'];
      if (isInside) cls.push('inside-bd');
      if (isSelected) cls.push('selected');
      if (isMil) cls.push('mil-sat');

      const distKm = pos ? pos.distToBDKm : 99999;
      const showFullDetails = state.settings.showFullHud !== false;
      const headingSvg = sat.orbit !== 'GEO'
        ? `<svg class="sat-heading-needle" style="transform:translate(-50%,-50%) rotate(${pos?.headingDeg || 0}deg)" viewBox="0 0 34 34"><polygon points="17,1 21,8 13,8" fill="${isInside ? '#fb7185' : (isSelected ? '#fde047' : (isMil ? '#fbbf24' : badge.color))}"/></svg>`
        : '';

      const lookTxt = pos && pos.look ? `AZ ${pos.look.azDeg}° · EL ${pos.look.elevDeg}°` : '';
      const proxTxt = isInside ? 'OVER BD ZONE' : `${distKm} km`;
      const targetTxt = pos && pos.closestTarget ? `${pos.closestTarget.name} (${pos.closestTarget.distKm}km)` : 'Bangladesh';

      return `
        <div class="${cls.join(' ')}" style="--sat-color:${isMil ? '#fbbf24' : badge.color}" onclick="event.stopPropagation();selectSatellite('${sat.id}', true)">
          ${isInside ? '<div class="sat-pulse-ring"></div>' : ''}
          ${headingSvg}
          <div class="sat-node-dot">${getSatTypeIconSvg(sat, 12)}</div>
          ${showFullDetails ? `
            <div class="sat-tag-callout ${isNew ? 'new-sat' : ''}">
              <div class="flex items-center justify-between gap-1">
                <div class="flex items-center gap-1 min-w-0">
                  ${getCountryLogoSvg(sat.cc || 'INTL', 12)}
                  <span class="font-extrabold text-[10px] text-white truncate">${sat.name}</span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  ${isMil ? '<span class="px-1 rounded border font-mono text-[7.5px] font-extrabold bg-amber-950/90 border-amber-400/80 text-amber-200">◆ MIL</span>' : ''}
                  <span class="px-1 rounded border font-mono text-[7.5px] font-bold ${badge.cls}">${badge.tag}</span>
                  ${isInside ? '<span class="px-1 rounded bg-rose-600 text-white font-mono text-[7.5px] font-extrabold">IN BD</span>' : ''}
                </div>
              </div>
              <div class="font-mono text-[8.5px] text-slate-300 flex items-center justify-between gap-1.5">
                <span class="truncate">#${sat.id} · ${sat.country} (${sat.orbit})</span>
                <span class="text-cyan-300 shrink-0">${pos.altKm}km · ${pos.speedKms}km/s</span>
              </div>
              <div class="font-mono text-[8.5px] text-sky-200 flex items-center justify-between gap-1.5">
                <span class="truncate">${sat.sensor}</span>
                <span class="${isInside ? 'text-rose-300 font-bold' : 'text-emerald-300'} shrink-0">${proxTxt} · ${lookTxt}</span>
              </div>
              <div class="text-[8.5px] text-amber-200 font-semibold leading-tight">📥 ${sat.dataGathered || sat.sensor}</div>
              <div class="font-mono text-[8px] text-slate-300 truncate">🎯 ${targetTxt}${sat.orbit !== 'GEO' ? ' · HDG ' + (pos.headingDeg || 0) + '°' : ' · 24/7 LOCK'}</div>
            </div>` : `
            <div class="sat-tag-callout compact-tag">
              <div class="flex items-center gap-1">
                ${getCountryLogoSvg(sat.cc || 'INTL', 11)}
                ${isMil ? '<span class="text-amber-300 font-mono text-[8px] font-extrabold">◆</span>' : ''}
                <span class="font-bold text-[9px] text-white">${sat.name}</span>
                <span class="font-mono text-[8px] text-cyan-300">${sat.orbit} ${pos.altKm}km</span>
              </div>
            </div>`}
        </div>`;
    }

function updateLiveSatellites(forceHeavyDom = false) {
      const nowMs = state.simTimeMs;
      const perfStart = performance.now();
      const doHeavyDom = forceHeavyDom || (perfStart - state._lastHudDomMs) >= 650;
      if (doHeavyDom) state._lastHudDomMs = perfStart;

      const totalSats = SATELLITES.length;
      if (totalSats === 0) return;

      const nowDate = new Date(nowMs);
      const gmst = window.satellite ? satellite.gstime(nowDate) : null;
      const is3DActive = Boolean(globe3D.ready && state.mapMode === '3d');
      const is2DActive = Boolean(map && state.mapMode !== '3d');
      const newlyInside = new Set();
      const bdCenterVec = is3DActive ? latLonAltToVec3(23.75, 90.38, GLOBE_R + 0.04) : null;

      const sgp4TimeLimitMs = forceHeavyDom ? 14 : 4.2;
      const batchStart = state._sgp4Cursor % totalSats;
      let sgp4DoneCount = 0;

      if (doHeavyDom) {
        if (footprintLayerGroup) footprintLayerGroup.clearLayers();
        if (beamLayerGroup) beamLayerGroup.clearLayers();
        if (is3DActive && globe3D.beamGroup) {
          while (globe3D.beamGroup.children.length) globe3D.beamGroup.remove(globe3D.beamGroup.children[0]);
        }
      }

      const labelWrap = is3DActive ? document.getElementById('globe-3d-labels') : null;
      const activeHudIds = new Set();
      const selId = state.selectedId;
      const plotMode = state.globalPlotMode;
      const positions = state.positions;
      let ptIdx = 0;

      const effectiveBudgetMs = state.simSpeed > 1 ? Math.min(18, sgp4TimeLimitMs * 2.2) : Math.max(6.5, sgp4TimeLimitMs);
      const effectiveBatch = state.simSpeed > 1 ? Math.min(totalSats, 2400) : Math.min(totalSats, 1100);
      for (let k = 0; k < effectiveBatch; k++) {
        if ((k & 31) === 31 && (performance.now() - perfStart) >= effectiveBudgetMs) break;
        const idx = (batchStart + k) % totalSats;
        const sat = SATELLITES[idx];
        sgp4DoneCount = k + 1;
        if (!sat || sat.status === 'INACTIVE' || !sat.satrec) continue;
        const isPriority = sat.status === 'CONSTANT' || sat.id === selId || state.insideBDSet.has(sat.id) || (sat._posCache && sat._posCache.distToBDKm < 1600);
        const ageMs = sat._posCache ? Math.abs(nowMs - sat._posCacheMs) : 999999;
        const maxAge = state.simSpeed > 1 ? Math.max(200, Math.round(800 / Math.min(30, state.simSpeed))) : (sat._cacheTtlMs || 950);
        if (isPriority || ageMs >= maxAge) {
          getSatPositionAt(sat, nowMs, !isPriority, true, true, gmst, nowDate);
        }
      }
      state._sgp4Cursor = (batchStart + sgp4DoneCount) % totalSats;

      for (let i = 0; i < totalSats; i++) {
        const sat = SATELLITES[i];
        if (sat.status === 'INACTIVE' || !sat.satrec) continue;
        const isConstantCandidate = sat.status === 'CONSTANT';
        const isSelected = sat.id === selId;
        const isPriority = isConstantCandidate || isSelected || state.insideBDSet.has(sat.id) || (sat._posCache && sat._posCache.distToBDKm < 1600);

        const pos = getSatPositionAt(sat, nowMs, !isPriority, true, isPriority, gmst, nowDate);
        if (!pos || !Number.isFinite(pos.lat) || !Number.isFinite(pos.lon)) continue;

        let fullPos = pos;
        if ((pos.insideBD || isSelected) && (!pos.look || !pos.closestTarget)) {
          fullPos = getSatPositionAt(sat, nowMs, false, true, true, gmst, nowDate) || pos;
        }
        const pSlot = positions[sat.id];
        if (pSlot) {
          pSlot.lat = fullPos.lat;
          pSlot.lon = fullPos.lon;
          pSlot.altKm = fullPos.altKm;
          pSlot.speedKms = fullPos.speedKms;
          pSlot.headingDeg = fullPos.headingDeg;
          pSlot.distToBDKm = fullPos.distToBDKm;
          pSlot.insideBD = fullPos.insideBD;
          pSlot.look = fullPos.look;
          pSlot.closestTarget = fullPos.closestTarget;
        } else {
          positions[sat.id] = fullPos;
        }

        const isWatchingBD = isConstantCandidate && isSatWatchingBD(sat, fullPos);

        if (fullPos.insideBD) {
          newlyInside.add(sat.id);
          if (!state.insideBDSet.has(sat.id)) {
            if (sat._isReentering) incrementObservedReentryPass(sat.id);
            const srcTag = sat.satrec ? `${sat.tleSource || 'SGP4'} (${formatEpochAgeLabel(sat.tleEpoch)})` : 'VERIFIED NORAD';
            const alertTitle = `BD +${state.settings.bufferKm}KM ZONE ENTRY: ${sat.name}`;
            const alertDetail = `NORAD #${sat.id} · ${sat.country} (${sat.orbit}) · [${srcTag}] · Gathering: ${sat.dataGathered} · Nearest: ${fullPos.closestTarget?.name || 'BD'}`;
            state.alerts.unshift({
              id: 'GEO-' + Date.now() + '-' + sat.id,
              satId: sat.id,
              severity: sat.risk === 'HIGH' ? 'HIGH' : 'MEDIUM',
              title: alertTitle,
              detail: alertDetail,
              timeBST: formatBST(nowDate)
            });
            if (state.alerts.length > 100) state.alerts.pop();
          }
        }

        const showHudMarker = isWatchingBD || fullPos.insideBD;

        if (is2DActive) {
          if (doHeavyDom && state.settings.showFootprints && footprintLayerGroup && sat.orbit !== 'GEO' && (fullPos.insideBD || isSelected)) {
            const cat = getSatCategory(sat);
            const swathKm = cat === 'STARLINK' ? 380 : (cat === 'SAR' ? 240 : (cat === 'SIGINT' ? 520 : (sat.orbit === 'MEO' ? 1200 : 280)));
            L.circle([fullPos.lat, fullPos.lon], {
              radius: swathKm * 1000,
              color: fullPos.insideBD ? '#f43f5e' : '#fde047',
              weight: 1.5,
              dashArray: fullPos.insideBD ? null : '4 5',
              fillColor: fullPos.insideBD ? '#f43f5e' : (sat._colorHex || '#22d3ee'),
              fillOpacity: fullPos.insideBD ? 0.14 : 0.10,
              interactive: false
            }).addTo(footprintLayerGroup);
          }

          if (showHudMarker) {
            activeHudIds.add(sat.id);
            const zOffset = isSelected ? 1000 : (fullPos.insideBD ? 800 : 300);

            if (!satMarkers2D[sat.id]) {
              const html = buildSatMarker2DHtml(sat, fullPos);
              satMarker2DHtmlCache[sat.id] = html;
              satMarkers2D[sat.id] = L.marker([fullPos.lat, fullPos.lon], {
                icon: L.divIcon({ className: 'sat-div-icon', html, iconSize: [0, 0] }),
                zIndexOffset: zOffset
              }).addTo(map);
            } else {
              satMarkers2D[sat.id].setLatLng([fullPos.lat, fullPos.lon]);
              if (doHeavyDom) {
                const nextHtml = buildSatMarker2DHtml(sat, fullPos);
                if (satMarker2DHtmlCache[sat.id] !== nextHtml) {
                  satMarker2DHtmlCache[sat.id] = nextHtml;
                  satMarkers2D[sat.id].setIcon(L.divIcon({ className: 'sat-div-icon', html: nextHtml, iconSize: [0, 0] }));
                }
                satMarkers2D[sat.id].setZIndexOffset(zOffset);
              }
            }
          }

          if (doHeavyDom && state.settings.showBeams) {
            const targetLat = fullPos.closestTarget && Number.isFinite(fullPos.closestTarget.lat) ? fullPos.closestTarget.lat : 23.75;
            const targetLon = fullPos.closestTarget && Number.isFinite(fullPos.closestTarget.lon) ? fullPos.closestTarget.lon : 90.38;

            if (fullPos.insideBD) {
              L.polyline([[fullPos.lat, fullPos.lon], [targetLat, targetLon]], { color: '#f43f5e', weight: 6, opacity: 0.30, interactive: false }).addTo(beamLayerGroup);
              L.polyline([[fullPos.lat, fullPos.lon], [targetLat, targetLon]], { color: '#fb7185', weight: 2.4, opacity: 0.98, interactive: false }).addTo(beamLayerGroup);
              L.circleMarker([targetLat, targetLon], { radius: 6, color: '#fb7185', fillColor: '#f43f5e', fillOpacity: 0.45, weight: 2, interactive: false }).addTo(beamLayerGroup);
            } else if (isWatchingBD) {
              L.polyline([[fullPos.lat, fullPos.lon], [23.75, 90.38]], { color: '#0ea5e9', weight: 4.2, opacity: 0.22, interactive: false }).addTo(beamLayerGroup);
              L.polyline([[fullPos.lat, fullPos.lon], [23.75, 90.38]], { color: '#38bdf8', weight: 1.7, dashArray: '8 6', opacity: 0.82, interactive: false }).addTo(beamLayerGroup);
            } else if (isSelected && fullPos.closestTarget && Number.isFinite(fullPos.closestTarget.lat)) {
              L.polyline([[fullPos.lat, fullPos.lon], [fullPos.closestTarget.lat, fullPos.closestTarget.lon]], { color: '#fde047', weight: 5, opacity: 0.25, interactive: false }).addTo(beamLayerGroup);
              L.polyline([[fullPos.lat, fullPos.lon], [fullPos.closestTarget.lat, fullPos.closestTarget.lon]], { color: '#fde047', weight: 2.2, dashArray: '6 4', opacity: 0.96, interactive: false }).addTo(beamLayerGroup);
              L.circleMarker([fullPos.closestTarget.lat, fullPos.closestTarget.lon], { radius: 7, color: '#fde047', fillColor: '#facc15', fillOpacity: 0.3, weight: 2, interactive: false }).addTo(beamLayerGroup);
            }
          }
        }

        if (is3DActive) {
          const r3 = satAltTo3DRadius(sat);
          fillLatLonAltVec3(fullPos.lat, fullPos.lon, r3, _v3Scratch);

          if (globePointsPositions && ptIdx < MAX_3D_POINTS) {
            globePointsPositions[ptIdx * 3] = _v3Scratch.x;
            globePointsPositions[ptIdx * 3 + 1] = _v3Scratch.y;
            globePointsPositions[ptIdx * 3 + 2] = _v3Scratch.z;
            globePointIndexToSatId[ptIdx] = sat.id;

            let cr = sat._colorR ?? 0.13;
            let cg = sat._colorG ?? 0.83;
            let cb = sat._colorB ?? 0.93;
            if (isSelected) { cr = 0.99; cg = 0.88; cb = 0.28; }
            else if (fullPos.insideBD) { cr = 0.96; cg = 0.25; cb = 0.37; }
            else if (sat._isMil) { cr = 0.96; cg = 0.62; cb = 0.04; }
            else if (sat._isReentering) { cr = 0.98; cg = 0.57; cb = 0.24; }
            if (plotMode && !isSelected && !((plotMode === 'military' && sat._isMil) || (plotMode === 'reentry' && sat._isReentering))) {
              cr *= 0.22; cg *= 0.22; cb *= 0.22;
            }
            globePointsColors[ptIdx * 3] = cr;
            globePointsColors[ptIdx * 3 + 1] = cg;
            globePointsColors[ptIdx * 3 + 2] = cb;
            ptIdx++;
          }

          if (showHudMarker) {
            activeHudIds.add(sat.id);
            const nodeHex = isSelected ? 0xfde047 : (fullPos.insideBD ? 0xf43f5e : (sat._isMil ? 0xf59e0b : (sat._colorInt || 0x22d3ee)));
            if (!globe3D.satMeshes[sat.id]) {
              const mesh = new THREE.Mesh(
                new THREE.SphereGeometry(isWatchingBD ? 0.15 : 0.12, 12, 12),
                new THREE.MeshBasicMaterial({ color: nodeHex })
              );
              mesh.userData = { satId: sat.id };
              globe3D.satGroup.add(mesh);
              globe3D.satMeshes[sat.id] = mesh;

              if (labelWrap) {
                const el = document.createElement('div');
                el.className = 'globe-label-3d';
                el.innerHTML = buildSatHudHtml(sat, fullPos);
                labelWrap.appendChild(el);
                globe3D.labelEls[sat.id] = el;
              }
            } else if (doHeavyDom) {
              globe3D.satMeshes[sat.id].material.color.setHex(nodeHex);
              if (globe3D.labelEls[sat.id]) {
                globe3D.labelEls[sat.id].innerHTML = buildSatHudHtml(sat, fullPos);
              }
            }
            globe3D.satMeshes[sat.id].position.copy(_v3Scratch);

            if (doHeavyDom && state.settings.showBeams && (isWatchingBD || fullPos.insideBD || isSelected)) {
              const tgt3D = (fullPos.closestTarget && Number.isFinite(fullPos.closestTarget.lat))
                ? latLonAltToVec3(fullPos.closestTarget.lat, fullPos.closestTarget.lon, GLOBE_R + 0.05)
                : bdCenterVec;
              const bGeo = new THREE.BufferGeometry().setFromPoints([_v3Scratch.clone(), isWatchingBD ? bdCenterVec : tgt3D]);
              const bMat = new THREE.LineBasicMaterial({
                color: fullPos.insideBD ? 0xf43f5e : (isSelected ? 0xfde047 : 0x38bdf8),
                transparent: true,
                opacity: fullPos.insideBD || isSelected ? 0.95 : 0.62
              });
              globe3D.beamGroup.add(new THREE.Line(bGeo, bMat));
            }
          }
        }
      }

      if (is2DActive) {
        Object.keys(satMarkers2D).forEach(id => {
          if (!activeHudIds.has(id)) {
            map.removeLayer(satMarkers2D[id]);
            delete satMarkers2D[id];
            delete satMarker2DHtmlCache[id];
          }
        });
        renderConstellationCanvas2D();
      }

      if (is3DActive) {
        Object.keys(globe3D.satMeshes).forEach(id => {
          if (!activeHudIds.has(id)) {
            globe3D.satGroup.remove(globe3D.satMeshes[id]);
            delete globe3D.satMeshes[id];
            if (globe3D.labelEls[id]) {
              globe3D.labelEls[id].remove();
              delete globe3D.labelEls[id];
            }
          }
        });
        if (globePoints3D) {
          globePoints3D.geometry.setDrawRange(0, ptIdx);
          globePoints3D.geometry.attributes.position.needsUpdate = true;
          globePoints3D.geometry.attributes.color.needsUpdate = true;
        }
      }

      const prevInsideCount = state.insideBDSet.size;
      state.insideBDSet = newlyInside;
      if (newlyInside.size > 0) startBdZoneAlertAudio();
      else {
        stopBdZoneAlertAudio(false);
        if (prevInsideCount > 0) {
          showPopupNotification({
            type: 'success',
            badge: 'PERIMETER',
            title: 'BD Geofence Perimeter Clear',
            message: `All tracked overflight spacecraft have exited the BD +${state.settings.bufferKm} km watch zone.`
          });
        }
      }

      if (doHeavyDom && !document.getElementById('sat-inspector').classList.contains('hidden')) {
        refreshInspector();
      }
    }

function plotSatelliteRoute(satId) {
      const sat = SATELLITE_BY_ID.get(String(satId));
      if (!sat || sat.status === 'INACTIVE' || !sat.satrec) {
        showPopupNotification({ type: 'warning', badge: 'ROUTE', title: 'Route Unavailable', message: 'Live SGP4 elements are required to compute an authentic orbital track.' });
        return;
      }
      clearOrbitalRoute(false);
      state.routeSatId = satId;
      const btn = document.getElementById('btn-clear-route');
      if (btn) btn.classList.remove('hidden');

      const spanMin = sat.orbit === 'GEO' || sat.orbit === 'IGSO' ? 1440 : (sat.orbit === 'MEO' ? 720 : Math.round((sat.periodMin || 96) * 1.6));
      const stepMin = sat.orbit === 'GEO' || sat.orbit === 'IGSO' ? 15 : (sat.orbit === 'MEO' ? 10 : 2);
      const nowMs = state.simTimeMs;

      const pastSegments2D = [[]];
      const futureSegments2D = [[]];
      const waypoints2D = [];
      const orbitPts3D = [];
      const groundPts3D = [];
      let prevPastLon = null;
      let prevFutLon = null;
      const r3 = satAltTo3DRadius(sat);
      const startM = -Math.round(spanMin * 0.25);
      const endM = Math.round(spanMin * 0.75);
      const wpInterval = sat.orbit === 'GEO' || sat.orbit === 'IGSO' ? 180 : (sat.orbit === 'MEO' ? 90 : 10);

      for (let m = startM; m <= endM; m += stepMin) {
        const tMs = nowMs + m * 60000;
        const p = getSatPositionAt(sat, tMs, true, false);
        if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;

        if (m <= 0) {
          if (prevPastLon !== null && Math.abs(p.lon - prevPastLon) > 180) pastSegments2D.push([]);
          pastSegments2D[pastSegments2D.length - 1].push([p.lat, p.lon]);
          prevPastLon = p.lon;
        }
        if (m >= 0) {
          if (prevFutLon !== null && Math.abs(p.lon - prevFutLon) > 180) futureSegments2D.push([]);
          futureSegments2D[futureSegments2D.length - 1].push([p.lat, p.lon]);
          prevFutLon = p.lon;
          if (m > 0 && m % wpInterval === 0 && waypoints2D.length < 6) {
            waypoints2D.push({ lat: p.lat, lon: p.lon, label: `+${m}m`, bst: formatBST(new Date(tMs)).slice(11, 16) + ' BST' });
          }
        }
        orbitPts3D.push(latLonAltToVec3(p.lat, p.lon, r3));
        groundPts3D.push(latLonAltToVec3(p.lat, p.lon, GLOBE_R + 0.05));
      }

      if (routeLayerGroup) {
        pastSegments2D.forEach(seg => {
          if (seg.length > 1) L.polyline(seg, { color: '#94a3b8', weight: 2.0, dashArray: '5 6', opacity: 0.72 }).addTo(routeLayerGroup);
        });
        futureSegments2D.forEach(seg => {
          if (seg.length > 1) {
            L.polyline(seg, { color: '#0ea5e9', weight: 6, opacity: 0.22 }).addTo(routeLayerGroup);
            L.polyline(seg, { color: '#22d3ee', weight: 2.4, opacity: 0.95 }).addTo(routeLayerGroup);
          }
        });
        waypoints2D.forEach(wp => {
          L.circleMarker([wp.lat, wp.lon], { radius: 3.5, color: '#fde047', fillColor: '#0ea5e9', fillOpacity: 1, weight: 1.5 })
            .bindTooltip(`${sat.name} ${wp.label} (${wp.bst})`).addTo(routeLayerGroup);
          L.marker([wp.lat, wp.lon], {
            interactive: false,
            icon: L.divIcon({ className: 'sat-div-icon', html: `<div class="route-wp-badge" style="margin-top:-12px">${wp.label}</div>`, iconSize: [0, 0] })
          }).addTo(routeLayerGroup);
        });
      }

      if (globe3D.ready && globe3D.routeGroup && orbitPts3D.length > 1) {
        const oGeo = new THREE.BufferGeometry().setFromPoints(orbitPts3D);
        globe3D.routeGroup.add(new THREE.Line(oGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 })));
        const gGeo = new THREE.BufferGeometry().setFromPoints(groundPts3D);
        globe3D.routeGroup.add(new THREE.Line(gGeo, new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.65 })));
      }

      focusSatelliteOnMap(satId);
      showPopupNotification({ type: 'info', badge: 'ROUTE', title: `🛰️ Track Plotted: ${sat.name}`, message: `Showing past & upcoming ${sat.orbit} SGP4 trajectory.` });
    }

function clearOrbitalRoute(notify = true) {
      const hadRoute = !!state.routeSatId;
      state.routeSatId = null;
      if (routeLayerGroup) routeLayerGroup.clearLayers();
      if (globe3D.routeGroup) {
        while (globe3D.routeGroup.children.length) globe3D.routeGroup.remove(globe3D.routeGroup.children[0]);
      }
      const btn = document.getElementById('btn-clear-route');
      if (btn) btn.classList.add('hidden');
      if (hadRoute && notify) {
        showPopupNotification({ type: 'info', badge: 'ROUTE', title: 'Orbital Route Cleared', message: 'Active satellite ground track removed from map.' });
      }
    }

function plotGlobalCategoryOnMap(mode, notify = true) {
      if (!mode) { clearGlobalPlotMode(false); return; }
      state.globalPlotMode = mode;
      const btn = document.getElementById('btn-clear-global-plot');
      if (btn) btn.classList.remove('hidden');

      if (globalPlotLayerGroup) globalPlotLayerGroup.clearLayers();
      if (globe3D.globalPlotGroup) {
        while (globe3D.globalPlotGroup.children.length) globe3D.globalPlotGroup.remove(globe3D.globalPlotGroup.children[0]);
      }

      const candidates = mode === 'military'
        ? (CONSTELLATION_STATS.militarySats || [])
        : (mode === 'reentry' ? (CONSTELLATION_STATS.reentrySats || []) : []);

      const nowMs = state.simTimeMs;
      const nowDate = new Date(nowMs);
      const gmst = window.satellite ? satellite.gstime(nowDate) : null;

      for (let i = 0; i < candidates.length; i++) {
        const s = candidates[i];
        if (!s || s.status === 'INACTIVE' || !s.satrec) continue;
        if (!state.positions[s.id]) {
          const p = getSatPositionAt(s, nowMs, true, true, true, gmst, nowDate);
          if (p) state.positions[s.id] = p;
        }
      }

      const matchingSats = candidates.filter(s => state.positions[s.id]);
      const trackSlice = matchingSats
        .slice()
        .sort((a, b) => (state.positions[a.id]?.distToBDKm ?? 99999) - (state.positions[b.id]?.distToBDKm ?? 99999))
        .slice(0, mode === 'military' ? 32 : 28);

      const lineColor = mode === 'military' ? '#fbbf24' : '#fb923c';
      const hex3D = mode === 'military' ? 0xfbbf24 : 0xfb923c;

      trackSlice.forEach(sat => {
        if (sat.orbit === 'GEO' || sat.orbit === 'IGSO' || !sat.satrec) return;
        const segs2D = [[]];
        const pts3D = [];
        let prevLon = null;
        const r3 = satAltTo3DRadius(sat);
        for (let m = -20; m <= 50; m += 5) {
          const p = getSatPositionAt(sat, nowMs + m * 60000, true, false);
          if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
          if (prevLon !== null && Math.abs(p.lon - prevLon) > 180) segs2D.push([]);
          segs2D[segs2D.length - 1].push([p.lat, p.lon]);
          prevLon = p.lon;
          pts3D.push(latLonAltToVec3(p.lat, p.lon, r3));
        }
        if (globalPlotLayerGroup) {
          segs2D.forEach(seg => {
            if (seg.length > 1) L.polyline(seg, { color: lineColor, weight: 1.5, dashArray: '4 5', opacity: 0.62, interactive: false }).addTo(globalPlotLayerGroup);
          });
        }
        if (globe3D.ready && globe3D.globalPlotGroup && pts3D.length > 1) {
          const geo = new THREE.BufferGeometry().setFromPoints(pts3D);
          globe3D.globalPlotGroup.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: hex3D, transparent: true, opacity: 0.55 })));
        }
      });

      safeMapFlyTo(20.0, 45.0, 2, true);
      fly3DCameraTo(20.0, 45.0, 24.5);
      updateLiveSatellites(true);

      if (notify) {
        showPopupNotification({
          type: 'info',
          badge: mode === 'military' ? '◆ MIL GLOBAL' : '☄️ RE-ENTRY',
          title: mode === 'military' ? `◆ Plotted ${matchingSats.length.toLocaleString()} Military Satellites Worldwide` : `☄️ Plotted ${matchingSats.length.toLocaleString()} Re-Entering Satellites`,
          message: mode === 'military' ? 'All global military satellites highlighted with diamond crosshairs & tracks.' : 'All re-entering satellites highlighted with descent trajectories.'
        });
      }
    }

function clearGlobalPlotMode(notify = false) {
      const had = Boolean(state.globalPlotMode);
      state.globalPlotMode = null;
      if (globalPlotLayerGroup) globalPlotLayerGroup.clearLayers();
      if (globe3D.globalPlotGroup) {
        while (globe3D.globalPlotGroup.children.length) globe3D.globalPlotGroup.remove(globe3D.globalPlotGroup.children[0]);
      }
      const btn = document.getElementById('btn-clear-global-plot');
      if (btn) btn.classList.add('hidden');
      if (had) {
        updateLiveSatellites(true);
        if (notify) {
          showPopupNotification({ type: 'info', badge: 'GLOBAL PLOT', title: 'Global Plot Cleared', message: 'Returned to standard constellation view.' });
        }
      }
    }
