import 'leaflet/dist/leaflet.css';
import { useEffect } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { Link } from 'react-router';
import { toQuery } from '../services/api.js';

const INDIA = [22.5, 79];

function FitBounds({ points }) {
  const map = useMap();
  const key = JSON.stringify(points);
  useEffect(() => {
    const list = JSON.parse(key);
    if (list.length === 1) map.setView(list[0], 14);
    else if (list.length > 1) map.fitBounds(list, { padding: [36, 36], maxZoom: 15 });
  }, [key, map]);
  return null;
}

// Numbered pins: pin 1 is the first hospital in the list. Loaded only when a map is shown.
export default function HospitalMap({ hospitals, center, label, youLabel, specialty }) {
  const points = hospitals.map((hospital) => [hospital.lat, hospital.lng]);
  if (center) points.push([center.lat, center.lng]);
  const query = toQuery({ specialty });

  return (
    <div role="region" aria-label={label} className="h-72 overflow-hidden rounded-2xl border border-line sm:h-96">
      <MapContainer center={points[0] ?? INDIA} zoom={points.length ? 12 : 4} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} />
        {center && (
          <CircleMarker
            center={[center.lat, center.lng]}
            radius={9}
            pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#1d4ed8', fillOpacity: 1 }}
          >
            <Tooltip>{youLabel}</Tooltip>
          </CircleMarker>
        )}
        {hospitals.map((hospital, index) => (
          <CircleMarker
            key={hospital.id}
            center={[hospital.lat, hospital.lng]}
            radius={15}
            pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#0f766e', fillOpacity: 1 }}
          >
            <Tooltip permanent direction="center" className="map-number">
              {index + 1}
            </Tooltip>
            <Popup>
              <Link to={`/hospitals/${hospital.id}${query}`} className="text-base font-semibold">
                {index + 1}. {hospital.displayName}
              </Link>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
