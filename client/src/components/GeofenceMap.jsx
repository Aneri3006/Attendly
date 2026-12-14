import React, { useState } from 'react';
import { MapPin, Navigation, Building2 } from 'lucide-react';

/**
 * Interactive Geofence Radar Map plotting office coordinates, allowed radius,
 * and live student location pins relative to the office headquarters.
 */
export default function GeofenceMap({ office, markers = [], height = 300 }) {
  const [selected, setSelected] = useState(null);

  const officeLat = Number(office?.latitude || 23.0225);
  const officeLng = Number(office?.longitude || 72.5714);
  const radiusM = Number(office?.radiusMeters || office?.radius_meters || 250);

  // Map view radius = 1.6x office geofence radius (minimum 350m)
  const viewRadiusM = Math.max(radiusM * 1.6, 350);
  const svgSize = 400;
  const center = svgSize / 2;
  const maxPxRadius = 155;
  const geofencePxRadius = Math.min(maxPxRadius, (radiusM / viewRadiusM) * maxPxRadius);

  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((officeLat * Math.PI) / 180);

  const plotted = markers
    .filter((m) => m.latitude != null && m.longitude != null)
    .map((m) => {
      const dLatM = (Number(m.latitude) - officeLat) * metersPerDegLat;
      const dLngM = (Number(m.longitude) - officeLng) * metersPerDegLng;
      const dist = Math.sqrt(dLatM * dLatM + dLngM * dLngM);
      const scale = maxPxRadius / viewRadiusM;
      // Clamp extreme outliers to outer ring edge so all pins remain visible
      const clampedScale = dist > viewRadiusM ? maxPxRadius / dist : scale;
      const x = center + dLngM * clampedScale;
      const y = center - dLatM * clampedScale;
      return { ...m, x, y };
    });

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <Navigation className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Live Office Geofence & Location Tracker</h3>
            <p className="text-xs text-slate-500">
              Center: {officeLat.toFixed(4)}, {officeLng.toFixed(4)} • Allowed Radius: {radiusM}m
            </p>
          </div>
        </div>
        <a
          href={`https://www.openstreetmap.org/?mlat=${officeLat}&mlon=${officeLng}#map=17/${officeLat}/${officeLng}`}
          target="_blank"
          rel="noreferrer"
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
        >
          Open in Map ↗
        </a>
      </div>

      <div className="relative rounded-2xl bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/30 border border-slate-200/70 overflow-hidden flex items-center justify-center">
        <svg
          viewBox={`0 0 ${svgSize} ${svgSize}`}
          style={{ height }}
          className="w-full max-w-[440px]"
        >
          {/* Subtle coordinate grid */}
          <defs>
            <pattern id="geoGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e2e8f0" strokeWidth="0.8" />
            </pattern>
          </defs>
          <rect width={svgSize} height={svgSize} fill="url(#geoGrid)" />

          {/* Outer reference ring */}
          <circle
            cx={center}
            cy={center}
            r={maxPxRadius}
            fill="none"
            stroke="#cbd5e1"
            strokeDasharray="4 4"
            strokeWidth="1"
          />

          {/* Allowed company geofence circle */}
          <circle
            cx={center}
            cy={center}
            r={geofencePxRadius}
            fill="rgba(59, 130, 246, 0.10)"
            stroke="#3b82f6"
            strokeWidth="2"
            strokeDasharray="6 3"
          />
          <text
            x={center}
            y={center - geofencePxRadius + 14}
            textAnchor="middle"
            className="fill-blue-600 text-[10px] font-semibold"
          >
            {radiusM}m Office Zone
          </text>

          {/* Office HQ Marker */}
          <g transform={`translate(${center}, ${center})`}>
            <circle r="16" fill="rgba(139, 92, 246, 0.18)" />
            <circle r="8" fill="#7c3aed" stroke="#ffffff" strokeWidth="2.5" />
            <text y="22" textAnchor="middle" className="fill-slate-700 text-[10px] font-bold">
              Company HQ
            </text>
          </g>

          {/* Student / Tracked Pins */}
          {plotted.map((p, idx) => {
            const inside = p.inside_geofence !== false;
            const fill = !inside ? '#ef4444' : p.punctuality === 'Late' ? '#f59e0b' : '#10b981';
            return (
              <g
                key={p.student_id || idx}
                transform={`translate(${p.x}, ${p.y})`}
                onClick={() => setSelected(p)}
                className="cursor-pointer"
              >
                <circle r="11" fill={fill} opacity="0.22" />
                <circle r="6" fill={fill} stroke="#ffffff" strokeWidth="2" />
                <text
                  y="-10"
                  textAnchor="middle"
                  className="fill-slate-800 text-[10px] font-semibold"
                >
                  {p.student_code || p.label || 'Pin'}
                </text>
              </g>
            );
          })}
        </svg>

        {selected && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-72 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200 p-3 shadow-lg text-xs">
            <div className="flex items-center justify-between mb-1">
              <span className="font-bold text-slate-900">
                {selected.full_name || selected.label} ({selected.student_code})
              </span>
              <button
                onClick={() => setSelected(null)}
                className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="text-slate-600 space-y-0.5">
              <div>
                Distance: <span className="font-semibold">{selected.distance_m ?? '—'}m</span> from HQ
              </div>
              <div>
                Status:{' '}
                <span className="font-semibold">
                  {selected.inside_geofence !== false ? 'Inside Geofence' : 'Outside Geofence'}
                </span>
              </div>
              <div>
                Coords: {Number(selected.latitude).toFixed(5)}, {Number(selected.longitude).toFixed(5)}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 text-purple-600" /> Office HQ
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-emerald-600" /> Inside Zone
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-rose-600" /> Outside Zone
          </span>
        </div>
        <span>{plotted.length} active tracked location(s)</span>
      </div>
    </div>
  );
}
