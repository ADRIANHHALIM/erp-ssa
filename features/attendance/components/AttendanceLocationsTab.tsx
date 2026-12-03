'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Calendar, Crosshair, MapPin, Plus, Trash2 } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
  Table,
  TableContainer,
  Td,
  Th,
  Thead,
} from '@/components/ui';
import type { AttendanceLocationItem } from '../types';
import { LocationMapPicker } from './LocationMapPicker';

interface PublicHolidayItem {
  id: string;
  holidayDate: string;
  name: string;
  isNational: boolean;
}

interface AttendanceLocationsTabProps {
  projects: { id: string; code: string; name: string }[];
}

export function AttendanceLocationsTab({ projects }: AttendanceLocationsTabProps) {
  const [locations, setLocations] = useState<AttendanceLocationItem[]>([]);
  const [holidays, setHolidays] = useState<PublicHolidayItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [projectId, setProjectId] = useState('');
  const [latitude, setLatitude] = useState('-6.2924');
  const [longitude, setLongitude] = useState('106.8122');
  const [radiusM, setRadiusM] = useState('150');
  const [shiftStart, setShiftStart] = useState('08:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [lateToleranceM, setLateToleranceM] = useState('15');
  const [hseGatePolicy, setHseGatePolicy] = useState<'WARN_ONLY' | 'BLOCK_CHECK_IN'>('WARN_ONLY');

  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');
  const [savingHoliday, setSavingHoliday] = useState(false);

  const loadLocations = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [locRes, holRes] = await Promise.all([
        fetch('/api/attendance/locations', { credentials: 'include' }),
        fetch('/api/attendance/holidays', { credentials: 'include' }),
      ]);
      if (locRes.ok) {
        const data = await locRes.json();
        setLocations(data.locations ?? []);
      }
      if (holRes.ok) {
        const hData = await holRes.json();
        setHolidays(hData.holidays ?? []);
      }
    } catch {
      setErrorMsg('Gagal memuat daftar lokasi absensi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLocations();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLocations]);

  const openCreate = () => {
    setEditingId(null);
    setCode('');
    setName('');
    setAddress('');
    setProjectId('');
    setLatitude('-6.2924');
    setLongitude('106.8122');
    setRadiusM('150');
    setShiftStart('08:00');
    setShiftEnd('17:00');
    setLateToleranceM('15');
    setHseGatePolicy('WARN_ONLY');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEdit = (loc: AttendanceLocationItem) => {
    setEditingId(loc.id);
    setCode(loc.code);
    setName(loc.name);
    setAddress(loc.address ?? '');
    setProjectId(loc.projectId ?? '');
    setLatitude(String(loc.latitude));
    setLongitude(String(loc.longitude));
    setRadiusM(String(loc.radiusM));
    setShiftStart(loc.shiftStart);
    setShiftEnd(loc.shiftEnd);
    setLateToleranceM(String(loc.lateToleranceM));
    setHseGatePolicy(loc.hseGatePolicy === 'BLOCK_CHECK_IN' ? 'BLOCK_CHECK_IN' : 'WARN_ONLY');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation tidak tersedia di browser ini.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
      },
      (err) => {
        setErrorMsg(err.message || 'Gagal membaca GPS perangkat.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRadius = Number(radiusM);
    if (!Number.isFinite(parsedRadius) || parsedRadius < 100) {
      setErrorMsg('Radius minimal adalah 100 meter sesuai toleransi drift GPS lapangan.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload = {
        ...(editingId ? {} : { code: code.trim().toUpperCase() }),
        name: name.trim(),
        address: address.trim() || null,
        projectId: projectId || null,
        latitude: Number(latitude),
        longitude: Number(longitude),
        radiusM: Math.round(parsedRadius),
        shiftStart,
        shiftEnd,
        lateToleranceM: Number(lateToleranceM) || 15,
        hseGatePolicy,
      };
      const url = editingId
        ? `/api/attendance/locations/${editingId}`
        : '/api/attendance/locations';
      const method = editingId ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal menyimpan lokasi absensi.');
        return;
      }
      setModalOpen(false);
      await loadLocations();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (loc: AttendanceLocationItem) => {
    await fetch(`/api/attendance/locations/${loc.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ isActive: !loc.isActive }),
    });
    await loadLocations();
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHolidayDate || !newHolidayName.trim()) return;
    setSavingHoliday(true);
    try {
      const res = await fetch('/api/attendance/holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          holidayDate: newHolidayDate,
          name: newHolidayName.trim(),
          isNational: true,
        }),
      });
      if (res.ok) {
        setNewHolidayDate('');
        setNewHolidayName('');
        await loadLocations();
      }
    } finally {
      setSavingHoliday(false);
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    await fetch(`/api/attendance/holidays?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    await loadLocations();
  };

  return (
    <div className="space-y-6">
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--ssa-ink)]">
            Master Lokasi &amp; Geofence Absensi (Min. 100m)
          </h3>
          <p className="text-xs text-[var(--ssa-ink-muted)]">
            Kelola titik koordinat, kebijakan HSE gate, dan jam shift setiap lokasi.
          </p>
        </div>
        <Button variant="primary" onClick={openCreate}>
          <Plus size={15} aria-hidden="true" />
          <span>Tambah Lokasi Absensi</span>
        </Button>
      </Card>

      {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

      <TableContainer label="Daftar Lokasi Absensi">
        <Table>
          <Thead>
            <tr>
              <Th>Kode &amp; Nama Lokasi</Th>
              <Th>Proyek Tertaut</Th>
              <Th>Koordinat &amp; Radius</Th>
              <Th>Kebijakan HSE</Th>
              <Th>Jam Shift (WIB)</Th>
              <Th>Status</Th>
              <Th className="text-right">Aksi</Th>
            </tr>
          </Thead>
          <tbody>
            {loading ? (
              <tr>
                <Td colSpan={7} className="text-center py-8 text-[var(--ssa-ink-muted)]">
                  Memuat lokasi absensi...
                </Td>
              </tr>
            ) : (
              locations.map((loc) => (
                <tr key={loc.id} className="hover:bg-[var(--ssa-amber-soft)]/30">
                  <Td>
                    <div className="font-semibold text-[var(--ssa-ink)] flex items-center gap-1.5">
                      <MapPin size={14} className="text-[var(--ssa-orange-text)]" aria-hidden="true" />
                      <span>{loc.name}</span>
                    </div>
                    <div className="text-xs font-mono text-[var(--ssa-ink-muted)]">{loc.code}</div>
                  </Td>
                  <Td className="font-mono text-xs text-[var(--ssa-ink)]">
                    {loc.project ? loc.project.code : 'HQ / Umum'}
                  </Td>
                  <Td className="font-mono text-xs tabular-nums">
                    <div>
                      {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                    </div>
                    <Badge variant="lemon">Radius {loc.radiusM}m</Badge>
                  </Td>
                  <Td>
                    <Badge variant={loc.hseGatePolicy === 'BLOCK_CHECK_IN' ? 'danger' : 'sage'}>
                      {loc.hseGatePolicy === 'BLOCK_CHECK_IN' ? 'BLOCK_CHECK_IN' : 'WARN_ONLY'}
                    </Badge>
                  </Td>
                  <Td className="font-mono text-xs tabular-nums">
                    {loc.shiftStart} – {loc.shiftEnd} (Tol. {loc.lateToleranceM}m)
                  </Td>
                  <Td>
                    <Badge variant={loc.isActive ? 'success' : 'neutral'}>
                      {loc.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </Badge>
                  </Td>
                  <Td className="text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => openEdit(loc)}>
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleActive(loc)}
                      >
                        {loc.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      </TableContainer>

      {/* Hari Libur Nasional Manager */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Calendar size={16} className="text-[var(--ssa-orange-text)]" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-bold text-[var(--ssa-ink)]">
              Kalender Hari Libur Nasional (Dikecualikan dari Alpha Payroll)
            </h3>
            <p className="text-xs text-[var(--ssa-ink-muted)]">
              Tanggal libur di bawah otomatis dikecualikan dari hitungan hari kerja &amp; potongan Alpha.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddHoliday} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <Field id="hol-date" label="Tanggal">
              <Input
                id="hol-date"
                type="date"
                value={newHolidayDate}
                onChange={(e) => setNewHolidayDate(e.target.value)}
                required
              />
            </Field>
          </div>
          <div className="sm:col-span-6">
            <Field id="hol-name" label="Nama Hari Libur">
              <Input
                id="hol-name"
                value={newHolidayName}
                onChange={(e) => setNewHolidayName(e.target.value)}
                placeholder="Cuti Bersama Tahun Baru"
                required
              />
            </Field>
          </div>
          <div className="sm:col-span-3">
            <Button type="submit" variant="primary" fullWidth loading={savingHoliday}>
              Tambah Libur
            </Button>
          </div>
        </form>

        <div className="flex flex-wrap gap-2">
          {holidays.map((h) => (
            <div
              key={h.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] text-xs"
            >
              <span className="font-mono font-bold text-[var(--ssa-ink)]">{h.holidayDate}</span>
              <span className="text-[var(--ssa-ink-muted)]">{h.name}</span>
              <button
                type="button"
                aria-label={`Hapus libur ${h.name}`}
                onClick={() => handleDeleteHoliday(h.id)}
                className="text-[var(--ssa-ink-muted)] hover:text-[#991B1B] cursor-pointer"
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Lokasi Absensi' : 'Tambah Lokasi Absensi'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {modalOpen && (
            <LocationMapPicker
              latitude={Number(latitude) || -6.2924}
              longitude={Number(longitude) || 106.8122}
              radiusM={Number(radiusM) || 150}
              onChangeCoords={(lat, lng) => {
                setLatitude(String(lat));
                setLongitude(String(lng));
              }}
            />
          )}

          {!editingId && (
            <Field id="loc-code" label="Kode Lokasi">
              <Input
                id="loc-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="LOC-SITE-SUBANG"
                required
              />
            </Field>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="loc-name" label="Nama Lokasi">
              <Input
                id="loc-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Workshop Fabrikasi Subang"
                required
              />
            </Field>

            <Field id="loc-hse-policy" label="Kebijakan HSE Gate">
              <Select
                id="loc-hse-policy"
                value={hseGatePolicy}
                onChange={(e) =>
                  setHseGatePolicy(e.target.value as 'WARN_ONLY' | 'BLOCK_CHECK_IN')
                }
              >
                <option value="WARN_ONLY">WARN_ONLY (Izinkan + Alert HR)</option>
                <option value="BLOCK_CHECK_IN">BLOCK_CHECK_IN (Blokir Jika HSE Expired)</option>
              </Select>
            </Field>
          </div>

          <Field id="loc-project" label="Tautkan ke Proyek (Opsional)">
            <Select
              id="loc-project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="">Kantor Pusat / Lokasi Umum</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.code}] {p.name}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="loc-lat" label="Latitude">
              <Input
                id="loc-lat"
                type="number"
                step="any"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                required
              />
            </Field>
            <Field id="loc-lng" label="Longitude">
              <Input
                id="loc-lng"
                type="number"
                step="any"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                required
              />
            </Field>
          </div>

          <Button type="button" variant="outline" size="sm" onClick={handleUseCurrentGps}>
            <Crosshair size={14} aria-hidden="true" />
            <span>Ambil GPS Saat Ini</span>
          </Button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="loc-radius" label="Radius Geofence (Meter)">
              <Input
                id="loc-radius"
                type="number"
                min={100}
                max={5000}
                value={radiusM}
                onChange={(e) => setRadiusM(e.target.value)}
                required
              />
              <span className="block text-[11px] text-[var(--ssa-ink-muted)] mt-1">
                Minimal 100 meter sesuai toleransi drift GPS lapangan
              </span>
            </Field>
            <Field id="loc-tol" label="Toleransi Telat (Menit)">
              <Input
                id="loc-tol"
                type="number"
                min={0}
                max={120}
                value={lateToleranceM}
                onChange={(e) => setLateToleranceM(e.target.value)}
                required
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field id="loc-start" label="Shift Masuk (WIB)">
              <Input
                id="loc-start"
                type="time"
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
                required
              />
            </Field>
            <Field id="loc-end" label="Shift Pulang (WIB)">
              <Input
                id="loc-end"
                type="time"
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
                required
              />
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Simpan Lokasi
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
