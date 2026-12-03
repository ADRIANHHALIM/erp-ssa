'use client';

import React, { useEffect, useRef, useState } from 'react';

interface LeafletCircle {
  setLatLng(latlng: [number, number]): void;
  setRadius(radius: number): void;
}

interface LeafletMarker {
  setLatLng(latlng: [number, number]): void;
  getLatLng(): { lat: number; lng: number };
  on(event: string, cb: () => void): void;
}

interface LeafletMap {
  setView(latlng: [number, number], zoom?: number): void;
  on(event: string, cb: (e: { latlng: { lat: number; lng: number } }) => void): void;
  remove(): void;
}

interface LeafletStatic {
  map(el: HTMLElement): LeafletMap;
  tileLayer(url: string, opts: Record<string, unknown>): { addTo(map: LeafletMap): void };
  marker(latlng: [number, number], opts: Record<string, unknown>): LeafletMarker & {
    addTo(map: LeafletMap): LeafletMarker;
  };
  circle(latlng: [number, number], opts: Record<string, unknown>): LeafletCircle & {
    addTo(map: LeafletMap): LeafletCircle;
  };
}

declare global {
  interface Window {
    L?: LeafletStatic;
  }
}

function loadLeafletAssets(): Promise<LeafletStatic> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.L) return Promise.resolve(window.L);

  if (!document.getElementById('ssa-leaflet-css')) {
    const link = document.createElement('link');
    link.id = 'ssa-leaflet-css';
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);
  }

  return new Promise((resolve, reject) => {
    const existing = document.getElementById('ssa-leaflet-js') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => (window.L ? resolve(window.L) : reject()));
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.id = 'ssa-leaflet-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => (window.L ? resolve(window.L) : reject(new Error('Leaflet missing')));
    script.onerror = () => reject(new Error('Failed to load Leaflet'));
    document.head.appendChild(script);
  });
}

interface LocationMapPickerProps {
  latitude: number;
  longitude: number;
  radiusM: number;
  onChangeCoords: (lat: number, lng: number) => void;
}

export function LocationMapPicker({
  latitude,
  longitude,
  radiusM,
  onChangeCoords,
}: LocationMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<LeafletMarker | null>(null);
  const circleRef = useRef<LeafletCircle | null>(null);
  const onChangeRef = useRef(onChangeCoords);
  useEffect(() => {
    onChangeRef.current = onChangeCoords;
  }, [onChangeCoords]);

  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let mounted = true;

    loadLeafletAssets()
      .then((L) => {
        if (!mounted || !containerRef.current || mapRef.current) return;
        const map = L.map(containerRef.current);
        map.setView([latitude, longitude], 15);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap',
        }).addTo(map);

        const marker = L.marker([latitude, longitude], { draggable: true }).addTo(map);
        const circle = L.circle([latitude, longitude], {
          radius: Math.max(100, radiusM),
          color: '#FF5A22',
          fillColor: '#FF9A00',
          fillOpacity: 0.22,
          weight: 2,
        }).addTo(map);

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          circle.setLatLng([pos.lat, pos.lng]);
          onChangeRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
        });

        map.on('click', (e) => {
          marker.setLatLng([e.latlng.lat, e.latlng.lng]);
          circle.setLatLng([e.latlng.lat, e.latlng.lng]);
          onChangeRef.current(
            Number(e.latlng.lat.toFixed(6)),
            Number(e.latlng.lng.toFixed(6))
          );
        });

        mapRef.current = map;
        markerRef.current = marker;
        circleRef.current = circle;
      })
      .catch(() => {
        if (mounted) setLoadFailed(true);
      });

    return () => {
      mounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
        circleRef.current = null;
      }
    };
    // Initialize map once when modal mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current || !circleRef.current) return;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    markerRef.current.setLatLng([latitude, longitude]);
    circleRef.current.setLatLng([latitude, longitude]);
    circleRef.current.setRadius(Math.max(100, radiusM || 100));
  }, [latitude, longitude, radiusM]);

  if (loadFailed) {
    return (
      <div className="rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] p-3 text-xs text-[var(--ssa-ink-muted)]">
        Peta interaktif offline; silakan isi Latitude &amp; Longitude secara manual di bawah.
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div
        ref={containerRef}
        className="w-full h-56 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] overflow-hidden z-0"
      />
      <p className="text-[11px] text-[var(--ssa-ink-muted)]">
        Klik peta atau geser pin untuk menentukan titik koordinat &amp; lingkaran geofence.
      </p>
    </div>
  );
}
