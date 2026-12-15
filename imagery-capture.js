/* js/imagery-capture.js — Ultra-HD z5–z20 Multi-Spectral Tile Stitcher */

function latLonToWorldPixel(lat, lon, z) {
      const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
      const scale = 256 * Math.pow(2, z);
      const x = ((lon + 180) / 360) * scale;
      const sinLat = Math.sin(clampedLat * DEG2RAD);
      const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
      return { x, y };
    }

function worldPixelToLatLon(x, y, z) {
      const scale = 256 * Math.pow(2, z);
      const lon = ((x / scale) * 360 - 180 + 540) % 360 - 180;
      const n = Math.PI - (2 * Math.PI * y) / scale;
      const lat = Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))) * RAD2DEG;
      return { lat: Math.max(-85, Math.min(85, lat)), lon };
    }

function formatDMS(deg, isLat) {
      const abs = Math.abs(deg);
      const d = Math.floor(abs);
      const mFloat = (abs - d) * 60;
      const m = Math.floor(mFloat);
      const s = ((mFloat - m) * 60).toFixed(2);
      const hemi = isLat ? (deg >= 0 ? 'N' : 'S') : (deg >= 0 ? 'E' : 'W');
      return `${d}°${String(m).padStart(2, '0')}'${String(s).padStart(5, '0')}"${hemi}`;
    }

function getImageryTileUrl(src, z, ty, wx) {
      if (src === 'esri_clarity') return `https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${wx}`;
      if (src === 'nasa_viirs' && z <= 9) {
        const dStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${dStr}/GoogleMapsCompatible_Level9/${z}/${ty}/${wx}.jpg`;
      }
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${wx}`;
    }

function fetchCorsTileImage(url, isOverlay = false) {
      return new Promise(resolve => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5500);
        fetch(url, { mode: 'cors', signal: ctrl.signal })
          .then(r => { clearTimeout(timer); if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
          .then(blob => {
            if (!blob || blob.size < 250) { resolve(null); return; }
            const objUrl = URL.createObjectURL(blob);
            const img = new Image();
            img.onload = () => {
              URL.revokeObjectURL(objUrl);
              if (isEsriPlaceholderTile(img, isOverlay)) { resolve(null); return; }
              resolve(img);
            };
            img.onerror = () => { URL.revokeObjectURL(objUrl); resolve(null); };
            img.src = objUrl;
          })
          .catch(() => { clearTimeout(timer); resolve(null); });
      });
    }

async function fetchSmartTileWithFallback(src, z, ty, wx, memCache = null) {
      const sourcesToTry = src === 'esri_clarity' ? ['esri_clarity', 'esri_hd'] : [src];
      for (let sIdx = 0; sIdx < sourcesToTry.length; sIdx++) {
        const activeSrc = sourcesToTry[sIdx];
        if (z <= 19) {
          const directImg = await fetchCachedTile(getImageryTileUrl(activeSrc, z, ty, wx), false, memCache);
          if (directImg) return { img: directImg, sx: 0, sy: 0, sw: 256, sh: 256, upscaledFromZ: z };
        }
        for (let dz = 1; dz <= 5; dz++) {
          const pz = z - dz;
          if (pz < 5) break;
          const factor = Math.pow(2, dz);
          const ptx = Math.floor(wx / factor);
          const pty = Math.floor(ty / factor);
          const pImg = await fetchCachedTile(getImageryTileUrl(activeSrc, pz, pty, ptx), false, memCache);
          if (pImg) {
            const subSize = 256 / factor;
            return { img: pImg, sx: (wx % factor) * subSize, sy: (ty % factor) * subSize, sw: subSize, sh: subSize, upscaledFromZ: pz };
          }
        }
      }
      return null;
    }

function triggerSidebarPhotoCapture() {
      const desiredZ = Math.max(5, Math.min(20, Number(state.imgCustomZoom) || 18));
      if (state.imgCaptureMode === 'site') {
        const sel = document.getElementById('img-site-select');
        const siteName = sel ? sel.value : BD_BORDER_SITES[0].name;
        const site = BD_ALL_SITES.find(s => s.name === siteName) || BD_BORDER_SITES[0];
        state.imgCustomLat = site.lat;
        state.imgCustomLon = site.lon;
        safeMapFlyTo(site.lat, site.lon, Math.min(20, desiredZ), true);
        openLivePhotoCapture({ targetName: site.name, lat: site.lat, lon: site.lon, zoom: desiredZ, spectral: 'truecolor' });
      } else if (state.imgCaptureMode === 'coords') {
        const latInp = document.getElementById('img-lat-input');
        const lonInp = document.getElementById('img-lon-input');
        const lat = Math.max(-85, Math.min(85, Number(latInp ? latInp.value : state.imgCustomLat) || 23.8103));
        const lon = ((Number(lonInp ? lonInp.value : state.imgCustomLon) || 90.4125) + 540) % 360 - 180;
        state.imgCustomLat = lat;
        state.imgCustomLon = lon;
        safeMapFlyTo(lat, lon, Math.min(20, desiredZ), true);
        openLivePhotoCapture({ targetName: `Target (${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E)`, lat, lon, zoom: desiredZ, spectral: 'truecolor' });
      } else {
        const v = state.lastMapView || { lat: 23.75, lon: 90.38, zoom: 14 };
        const c = is2DMapVisible() ? map.getCenter() : { lat: v.lat, lng: v.lon };
        const mapZ = is2DMapVisible() ? map.getZoom() : v.zoom;
        const lat = Number.isFinite(c.lat) ? c.lat : 23.75;
        const lon = Number.isFinite(c.lng) ? c.lng : 90.38;
        const useZ = Math.max(desiredZ, Math.min(20, Number.isFinite(mapZ) ? mapZ : 14));
        state.imgCustomLat = lat;
        state.imgCustomLon = lon;
        openLivePhotoCapture({ targetName: `Zoomed Area (${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E)`, lat, lon, zoom: useZ, spectral: 'truecolor' });
      }
    }

function openLivePhotoCapture(ctx) {
      state.photoCaptureCtx = Object.assign({ targetName: 'Bangladesh Precision Target', lat: 23.75, lon: 90.38, zoom: 18, spectral: 'truecolor' }, ctx || {});
      const modal = document.getElementById('photo-capture-modal');
      const titleEl = document.getElementById('photo-modal-title');
      const body = document.getElementById('photo-modal-body');
      if (!modal || !body) return;

      if (titleEl) titleEl.textContent = 'LIVE SATELLITE IMAGERY — ' + state.photoCaptureCtx.targetName;
      body.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 bg-[#071020] p-2 rounded-xl border border-slate-800">
          <div class="flex items-center gap-1.5">
            <button onclick="adjustPhotoZoom(-1)" class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer">－ Zoom</button>
            <span id="photo-zoom-label" class="font-mono text-xs font-extrabold text-cyan-300 px-1.5">z${state.photoCaptureCtx.zoom}</span>
            <button onclick="adjustPhotoZoom(1)" class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer">＋ Zoom</button>
            <button onclick="setPhotoExactZoom(18)" class="px-2 py-1 rounded bg-[#0b1b34] hover:bg-cyan-900 border border-cyan-500/40 text-[10px] font-mono font-bold text-cyan-200 cursor-pointer">z18</button>
            <button onclick="setPhotoExactZoom(20)" class="px-2 py-1 rounded bg-[#0b1b34] hover:bg-amber-900 border border-amber-500/40 text-[10px] font-mono font-bold text-amber-200 cursor-pointer">z20 MAX</button>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <button onclick="nudgePhotoTarget(0.0012, 0)" title="Pan North" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer">▲ N</button>
            <button onclick="nudgePhotoTarget(-0.0012, 0)" title="Pan South" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer">▼ S</button>
            <button onclick="nudgePhotoTarget(0, -0.0012)" title="Pan West" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer">◀ W</button>
            <button onclick="nudgePhotoTarget(0, 0.0012)" title="Pan East" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer">▶ E</button>
          </div>
          <div class="flex flex-wrap gap-1">
            <button onclick="setPhotoSpectral('truecolor')" class="px-2 py-1 rounded text-[10px] font-bold bg-cyan-900/70 border border-cyan-500/50 text-cyan-100 cursor-pointer">True Color</button>
            <button onclick="setPhotoSpectral('sar')" class="px-2 py-1 rounded text-[10px] font-bold bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer">SAR Radar</button>
            <button onclick="setPhotoSpectral('thermal')" class="px-2 py-1 rounded text-[10px] font-bold bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer">Thermal IR</button>
            <button onclick="setPhotoSpectral('nvg')" class="px-2 py-1 rounded text-[10px] font-bold bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer">NVG</button>
          </div>
        </div>
        <div class="relative rounded-xl overflow-hidden border border-cyan-500/45 bg-[#040914]">
          <canvas id="live-photo-canvas" width="1280" height="720" title="Click anywhere on image to lock & center sub-meter reticle · Scroll wheel to zoom" class="w-full h-auto block cursor-crosshair"></canvas>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div id="photo-meta-line" class="font-mono text-[10.5px] text-slate-300">Initializing high-precision satellite imagery stitcher...</div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button id="btn-live-photo-feed" onclick="toggleLivePhotoAutoRefresh()" class="px-2.5 py-1.5 rounded-lg bg-[#0c1b36] hover:bg-emerald-900 border border-emerald-500/50 text-emerald-200 text-[10.5px] font-bold cursor-pointer">● LIVE FEED (5s)</button>
            <button onclick="state.imgShowLabels=!state.imgShowLabels;renderLivePhotoCanvas(state.photoCaptureCtx)" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[10.5px] font-bold cursor-pointer">🏷️ Labels</button>
            <button onclick="state.imgShowGrid=!state.imgShowGrid;renderLivePhotoCanvas(state.photoCaptureCtx)" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[10.5px] font-bold cursor-pointer"># Grid</button>
            <button onclick="renderLivePhotoCanvas(state.photoCaptureCtx)" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[10.5px] font-bold cursor-pointer">🔄 Refresh</button>
            <button onclick="downloadActiveModalPhoto()" class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold shadow-lg cursor-pointer">⬇ Download HD PNG</button>
          </div>
        </div>`;

      modal.classList.remove('hidden');
      modal.classList.add('flex');

      const canvas = document.getElementById('live-photo-canvas');
      if (canvas) {
        canvas.onclick = e => {
          if (!state.photoCaptureCtx) return;
          const rect = canvas.getBoundingClientRect();
          const clickX = ((e.clientX - rect.left) / rect.width) * canvas.width;
          const clickY = ((e.clientY - rect.top) / rect.height) * canvas.height;
          const z = state.photoCaptureCtx.zoom || 18;
          const cPx = latLonToWorldPixel(state.photoCaptureCtx.lat, state.photoCaptureCtx.lon, z);
          const ll = worldPixelToLatLon((cPx.x - canvas.width / 2) + clickX, (cPx.y - canvas.height / 2) + clickY, z);
          state.photoCaptureCtx.lat = ll.lat;
          state.photoCaptureCtx.lon = ll.lon;
          state.imgCustomLat = Number(ll.lat.toFixed(6));
          state.imgCustomLon = Number(ll.lon.toFixed(6));
          renderLivePhotoCanvas(state.photoCaptureCtx);
        };
        canvas.onwheel = e => { e.preventDefault(); adjustPhotoZoom(e.deltaY < 0 ? 1 : -1); };
      }

      renderLivePhotoCanvas(state.photoCaptureCtx);
    }

async function renderLivePhotoCanvas(ctxInfo, saveToGallery = true) {
      const canvas = document.getElementById('live-photo-canvas');
      const metaLine = document.getElementById('photo-meta-line');
      if (!canvas || !ctxInfo) return;
      const jobId = ++state._photoRenderJobId;
      const ctx = canvas.getContext('2d');
      const W = canvas.width, H = canvas.height;
      const z = Math.max(5, Math.min(20, ctxInfo.zoom || 18));
      const lat = ctxInfo.lat || 23.75, lon = ctxInfo.lon || 90.38;
      const spectral = ctxInfo.spectral || 'truecolor';
      const src = state.imgSource || 'esri_hd';

      ctx.fillStyle = '#050c1a';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 15px JetBrains Mono, monospace';
      ctx.fillText(`ACQUIRING HIGH-PRECISION SATELLITE IMAGERY AT z${z} (${lat.toFixed(6)}°N, ${lon.toFixed(6)}°E)...`, 28, 44);

      const centerPx = latLonToWorldPixel(lat, lon, z);
      const topLeftX = centerPx.x - W / 2, topLeftY = centerPx.y - H / 2;
      const minTx = Math.floor(topLeftX / 256), maxTx = Math.floor((topLeftX + W) / 256);
      const minTy = Math.floor(topLeftY / 256), maxTy = Math.floor((topLeftY + H) / 256);
      const maxIdx = Math.pow(2, z);

      const tasks = [];
      const tileMemCache = new Map();
      for (let tx = minTx; tx <= maxTx; tx++) {
        for (let ty = minTy; ty <= maxTy; ty++) {
          if (ty < 0 || ty >= maxIdx) continue;
          const wx = ((tx % maxIdx) + maxIdx) % maxIdx;
          const dx = tx * 256 - topLeftX, dy = ty * 256 - topLeftY;
          const lblZ = Math.min(16, z);
          const lblFactor = Math.pow(2, z - lblZ);
          const lblUrl = `https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/${lblZ}/${Math.floor(ty / lblFactor)}/${Math.floor(wx / lblFactor)}`;
          tasks.push(
            Promise.all([
              fetchSmartTileWithFallback(src, z, ty, wx, tileMemCache),
              state.imgShowLabels ? fetchCachedTile(lblUrl, true, tileMemCache).then(lImg => ({ lImg, sx: (wx % lblFactor) * (256 / lblFactor), sy: (ty % lblFactor) * (256 / lblFactor), sw: 256 / lblFactor, sh: 256 / lblFactor })) : Promise.resolve(null)
            ]).then(([baseRes, lblRes]) => ({ baseRes, lblRes, dx, dy }))
          );
        }
      }

      const tiles = await Promise.all(tasks);
      if (state._photoRenderJobId !== jobId) return;

      let loadedCount = 0, nativeZCount = 0;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (spectral === 'sar') ctx.filter = 'grayscale(100%) contrast(165%) brightness(95%)';
      else if (spectral === 'thermal') ctx.filter = 'invert(90%) hue-rotate(180deg) saturate(230%) contrast(135%)';
      else if (spectral === 'nvg') ctx.filter = 'grayscale(100%) sepia(100%) hue-rotate(75deg) saturate(360%) contrast(140%)';
      else if (z >= 19) ctx.filter = 'contrast(107%) saturate(105%)';

      tiles.forEach(t => {
        if (t.baseRes && t.baseRes.img) {
          const b = t.baseRes;
          ctx.drawImage(b.img, b.sx, b.sy, b.sw, b.sh, t.dx, t.dy, 256, 256);
          loadedCount++;
          if (b.upscaledFromZ === z) nativeZCount++;
        }
      });
      ctx.restore();

      if (loadedCount === 0) {
        ctx.fillStyle = '#071326'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        for (let gx = 0; gx < W; gx += 64) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
        for (let gy = 0; gy < H; gy += 64) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
      } else if (state.imgShowLabels) {
        tiles.forEach(t => {
          if (t.lblRes && t.lblRes.lImg) {
            const l = t.lblRes;
            ctx.drawImage(l.lImg, l.sx, l.sy, l.sw, l.sh, t.dx, t.dy, 256, 256);
          }
        });
      }

      if (state.imgShowGrid) {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)'; ctx.lineWidth = 1;
        for (let gx = 160; gx < W; gx += 160) { ctx.beginPath(); ctx.moveTo(gx, 52); ctx.lineTo(gx, H - 52); ctx.stroke(); }
        for (let gy = 120; gy < H; gy += 120) { ctx.beginPath(); ctx.moveTo(20, gy); ctx.lineTo(W - 20, gy); ctx.stroke(); }
      }

      const cx = W / 2, cy = H / 2;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.92)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(cx - 68, cy - 44, 136, 88);
      ctx.beginPath();
      ctx.moveTo(cx - 92, cy); ctx.lineTo(cx - 52, cy);
      ctx.moveTo(cx + 52, cy); ctx.lineTo(cx + 92, cy);
      ctx.moveTo(cx, cy - 64); ctx.lineTo(cx, cy - 32);
      ctx.moveTo(cx, cy + 32); ctx.lineTo(cx, cy + 64);
      ctx.stroke();
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();

      ctx.save(); ctx.translate(W - 46, 86);
      ctx.fillStyle = 'rgba(4, 10, 22, 0.85)'; ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(6, 2); ctx.lineTo(0, -2); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px JetBrains Mono, monospace'; ctx.textAlign = 'center'; ctx.fillText('N', 0, 15);
      ctx.restore();

      const mPerPx = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, z);
      const gsdStr = mPerPx < 1 ? `${(mPerPx * 100).toFixed(1)} cm/px` : `${mPerPx.toFixed(2)} m/px`;
      const footprintW = Math.round(mPerPx * W), footprintH = Math.round(mPerPx * H);
      const footprintStr = footprintW >= 1000 ? `${(footprintW / 1000).toFixed(2)}km × ${(footprintH / 1000).toFixed(2)}km` : `${footprintW}m × ${footprintH}m`;
      const scaleM = mPerPx * 160;
      const scaleTxt = scaleM >= 1000 ? `${(scaleM / 1000).toFixed(2)} km` : `${Math.round(scaleM)} m`;
      const timeBST = formatBST(new Date(state.simTimeMs));
      const dmsStr = `${formatDMS(lat, true)}  ${formatDMS(lon, false)}`;

      let nearestSatTxt = 'Overhead Constellation', bestSatD = 99999;
      for (let i = 0; i < SATELLITES.length; i++) {
        const s = SATELLITES[i];
        if (s.status !== 'ACTIVE') continue;
        const p = state.positions[s.id];
        if (!p) continue;
        const d = haversineKm(lat, lon, p.lat, p.lon);
        if (d < bestSatD) { bestSatD = d; nearestSatTxt = `${s.name} (#${s.id}, ${Math.round(d)}km)`; }
      }

      ctx.fillStyle = 'rgba(4, 10, 22, 0.88)'; ctx.fillRect(14, 14, W - 28, 38);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'; ctx.strokeRect(14, 14, W - 28, 38);
      ctx.fillStyle = '#22d3ee'; ctx.font = 'bold 13px JetBrains Mono, monospace';
      ctx.fillText('ISPR GEOINT ULTRA-HD · ' + ctxInfo.targetName.toUpperCase(), 26, 37);
      ctx.fillStyle = '#fde047'; ctx.fillText(timeBST, W - 245, 37);

      ctx.fillStyle = 'rgba(4, 10, 22, 0.90)'; ctx.fillRect(14, H - 54, W - 28, 40);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'; ctx.strokeRect(14, H - 54, W - 28, 40);
      ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 11.5px JetBrains Mono, monospace';
      ctx.fillText(`TARGET: ${lat.toFixed(6)}°N, ${lon.toFixed(6)}°E (${dmsStr})`, 26, H - 37);
      ctx.fillStyle = '#94a3b8'; ctx.font = '11px JetBrains Mono, monospace';
      ctx.fillText(`ZOOM: z${z} · GSD: ${gsdStr} · FOOTPRINT: ${footprintStr} · BAND: ${spectral.toUpperCase()} · SAT: ${nearestSatTxt}`, 26, H - 20);

      ctx.strokeStyle = '#34d399'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(W - 190, H - 26); ctx.lineTo(W - 30, H - 26); ctx.stroke();
      ctx.fillStyle = '#34d399'; ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.fillText(scaleTxt, W - 140, H - 33);

      drawCaptureFootprintOnMap(lat, lon, z, W, H, ctxInfo.targetName);

      if (metaLine) {
        const resNote = nativeZCount === loadedCount
          ? `Native z${z} Ultra-HD (${loadedCount} tiles)`
          : `Precision z${z} (${nativeZCount} native + ${loadedCount - nativeZCount} parent-enhanced tiles)`;
        metaLine.textContent = `${resNote} · GSD ${gsdStr} · Footprint ${footprintStr} · Click image to recenter`;
      }

      if (saveToGallery) {
        try {
          const dataUrl = canvas.toDataURL('image/png');
          state.capturedPhotos.unshift({
            targetName: ctxInfo.targetName, lat, lon, zoom: z,
            coords: `${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E (z${z} · ${gsdStr})`,
            mode: spectral.toUpperCase(), timeBST, dataUrl
          });
          if (state.capturedPhotos.length > 20) state.capturedPhotos.pop();
          if (state.activeSection === 'imagery') renderSidebarBody(false);
        } catch {}
      }
    }

function downloadActiveModalPhoto() {
      const canvas = document.getElementById('live-photo-canvas');
      const z = state.photoCaptureCtx?.zoom || 18;
      if (canvas) {
        try {
          canvas.toBlob(blob => {
            if (blob) {
              triggerBlobDownload(blob, `ISPR_SAT_CAPTURE_z${z}_${Date.now()}.png`);
              showPopupNotification({ type: 'success', badge: 'IMAGERY', title: '⬇ HD Satellite Image Saved', message: `Downloaded ISPR_SAT_CAPTURE_z${z}.png` });
            }
          }, 'image/png');
          return;
        } catch {}
      }
      downloadCapturedPhoto(0);
    }
