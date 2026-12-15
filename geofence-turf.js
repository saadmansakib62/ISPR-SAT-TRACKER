/* js/geofence-turf.js — Bangladesh ADM0 + 100 km Geodesic Buffer Engine */

function buildFallbackBufferFeature(km) {
      const cLat = 22.85, cLon = 90.45;
      const dLatPerKm = 1 / 111.0;
      const dLonPerKm = 1 / (111.0 * Math.cos((cLat * Math.PI) / 180));
      const ring = BD_COMBINED_GEOFENCE_BASE.geometry.coordinates[0].map(([lon, lat]) => {
        const vx = lon - cLon;
        const vy = lat - cLat;
        const len = Math.hypot(vx, vy) || 1;
        return [
          Number((lon + (vx / len) * km * dLonPerKm).toFixed(4)),
          Number((lat + (vy / len) * km * dLatPerKm).toFixed(4))
        ];
      });
      return { type: 'Feature', properties: { name: `BD + Bay of Bengal +${km} km Buffer` }, geometry: { type: 'Polygon', coordinates: [ring] } };
    }

function buildBdGeofenceBuffer() {
      const km = Math.max(50, Math.min(200, Number(state.settings.bufferKm) || 100));
      state.settings.bufferKm = km;
      bdBufferFeature = null;
      if (window.turf && typeof turf.buffer === 'function') {
        try {
          let baseZone = BD_COMBINED_GEOFENCE_BASE;
          if (typeof turf.union === 'function') {
            const unified = turf.union(BD_GEOJSON, BD_MARITIME_EEZ_GEOJSON);
            if (unified && unified.geometry) baseZone = unified;
          }
          bdBufferFeature = turf.buffer(baseZone, km, { units: 'kilometers', steps: 32 });
          state.geofenceStats.areaKm2 = Math.round(turf.area(bdBufferFeature) / 1e6);
        } catch {
          bdBufferFeature = null;
        }
      }
      if (!bdBufferFeature) {
        bdBufferFeature = buildFallbackBufferFeature(km);
        state.geofenceStats.areaKm2 = Math.round(267300 + km * 1680);
      }

      _bdBufferRings = [];
      let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
      const geom = bdBufferFeature && bdBufferFeature.geometry;
      if (geom && geom.coordinates) {
        const polys = geom.type === 'MultiPolygon' ? geom.coordinates : [geom.coordinates];
        for (let p = 0; p < polys.length; p++) {
          const outerRing = polys[p] && polys[p][0];
          if (!Array.isArray(outerRing) || outerRing.length < 3) continue;
          _bdBufferRings.push(outerRing);
          for (let k = 0; k < outerRing.length; k++) {
            const ptLon = outerRing[k][0], ptLat = outerRing[k][1];
            if (ptLat < minLat) minLat = ptLat;
            if (ptLat > maxLat) maxLat = ptLat;
            if (ptLon < minLon) minLon = ptLon;
            if (ptLon > maxLon) maxLon = ptLon;
          }
        }
      }
      _bdBufferBBox = { minLat, maxLat, minLon, maxLon };

      if (map) {
        if (bdBufferLayer) { map.removeLayer(bdBufferLayer); bdBufferLayer = null; }
        if (bdBufferLabelMarker) { map.removeLayer(bdBufferLabelMarker); bdBufferLabelMarker = null; }
        bdBufferLayer = L.geoJSON(bdBufferFeature, {
          style: {
            color: '#facc15',
            weight: 3.5,
            dashArray: '10 6',
            fillColor: '#facc15',
            fillOpacity: 0.08,
            opacity: 1
          }
        }).addTo(map);
        bdBufferLayer.bindTooltip(`🛡️ Bangladesh ADM0 + ${km} km Geofence Watch Perimeter (${state.geofenceStats.areaKm2.toLocaleString()} km²)`);
      }
      if (globe3D.ready) rebuild3DGeofenceRing();
    }

function isPointInsideBDWatch(lat, lon) {
      if (lat < _bdBufferBBox.minLat || lat > _bdBufferBBox.maxLat || lon < _bdBufferBBox.minLon || lon > _bdBufferBBox.maxLon) {
        return false;
      }
      if (_bdBufferRings.length > 0) {
        for (let r = 0; r < _bdBufferRings.length; r++) {
          const ring = _bdBufferRings[r];
          let inside = false;
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const xi = ring[i][0], yi = ring[i][1];
            const xj = ring[j][0], yj = ring[j][1];
            const intersect = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi);
            if (intersect) inside = !inside;
          }
          if (inside) return true;
        }
        return false;
      }
      return haversineKm(lat, lon, 23.75, 90.38) <= (240 + (state.settings.bufferKm || 100));
    }

function isSatWatchingBD(sat, pos) {
      if (!sat || sat.status !== 'CONSTANT' || !pos) return false;
      const elev = pos.look ? pos.look.elevDeg : computeLookAnglesFromBD(pos.lat, pos.lon, pos.altKm || sat.altKm || 35786).elevDeg;
      const dist = pos.distToBDKm ?? Math.round(haversineKm(pos.lat, pos.lon, 23.75, 90.38));
      const inRegionLon = pos.lon >= 30 && pos.lon <= 155;
      return elev > 10 && dist <= 6800 && inRegionLon;
    }

function haversineKm(lat1, lon1, lat2, lon2) {
      const dLat = (lat2 - lat1) * DEG2RAD;
      const dLon = (lon2 - lon1) * DEG2RAD;
      const sLat = Math.sin(dLat * 0.5);
      const sLon = Math.sin(dLon * 0.5);
      const a = sLat * sLat + Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * sLon * sLon;
      return 12742 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
    }

function computeLookAnglesFromBD(satLat, satLon, altKm) {
      const dKm = haversineKm(23.75, 90.38, satLat, satLon);
      const R = 6371;
      const gamma = dKm / R;
      const rSat = R + altKm;
      const elevRad = Math.atan2(rSat * Math.cos(gamma) - R, rSat * Math.sin(gamma) || 0.0001);
      const elevDeg = Math.round(elevRad * RAD2DEG);
      const dLon = (satLon - 90.38) * DEG2RAD;
      const satLatRad = satLat * DEG2RAD;
      const cosSatLat = Math.cos(satLatRad);
      const y = Math.sin(dLon) * cosSatLat;
      const x = COS_BD_LAT * Math.sin(satLatRad) - Math.sin(BD_LAT_RAD) * cosSatLat * Math.cos(dLon);
      const azDeg = Math.round(((Math.atan2(y, x) * RAD2DEG) + 360) % 360);
      return { azDeg, elevDeg };
    }

function computeSphericalHeading(lat1, lon1, lat2, lon2) {
      const p1 = (lat1 * Math.PI) / 180, p2 = (lat2 * Math.PI) / 180;
      const dl = ((lon2 - lon1 + 540) % 360 - 180) * Math.PI / 180;
      const y = Math.sin(dl) * Math.cos(p2);
      const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
      return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    }
