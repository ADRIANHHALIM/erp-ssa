'use client';

import React, { useState } from 'react';
import { useERP } from '@/lib/erpContext';
import { Alert, Button, Field, Input, Modal, Select, Textarea } from '@/components/ui';

interface CorrectionRequestModalProps {
  open: boolean;
  onClose: () => void;
  activeProjectId?: string;
  onSubmitted: () => void;
}

export function CorrectionRequestModal({
  open,
  onClose,
  activeProjectId,
  onSubmitted,
}: CorrectionRequestModalProps) {
  const { wibDate } = useERP();
  const [workDate, setWorkDate] = useState(wibDate);
  const [correctionType, setCorrectionType] = useState<
    'MISSED_CLOCK_OUT' | 'MISSED_CLOCK_IN' | 'OVERTIME_CLAIM' | 'SITE_OVERRIDE'
  >('MISSED_CLOCK_OUT');
  const [overtimeMinutes, setOvertimeMinutes] = useState('0');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/attendance/corrections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          workDate,
          correctionType,
          projectId: activeProjectId || null,
          requestedOvertimeMinutes: Number(overtimeMinutes) || 0,
          reason: reason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal mengirim pengajuan koreksi.');
        return;
      }
      setReason('');
      setOvertimeMinutes('0');
      onSubmitted();
      onClose();
    } catch {
      setErrorMsg('Koneksi terputus saat mengirim pengajuan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ajukan Koreksi Absensi / Klaim Lembur"
      subtitle="Pengajuan akan ditinjau oleh HR Admin sebelum masuk rekap payroll."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field id="corr-date" label="Tanggal Kerja">
            <Input
              id="corr-date"
              type="date"
              value={workDate}
              onChange={(e) => setWorkDate(e.target.value)}
              required
            />
          </Field>

          <Field id="corr-type" label="Jenis Pengajuan">
            <Select
              id="corr-type"
              value={correctionType}
              onChange={(e) =>
                setCorrectionType(
                  e.target.value as
                    | 'MISSED_CLOCK_OUT'
                    | 'MISSED_CLOCK_IN'
                    | 'OVERTIME_CLAIM'
                    | 'SITE_OVERRIDE'
                )
              }
            >
              <option value="MISSED_CLOCK_OUT">Lupa Clock-Out</option>
              <option value="MISSED_CLOCK_IN">Lupa Clock-In / HP Mati</option>
              <option value="OVERTIME_CLAIM">Klaim Lembur Lapangan</option>
              <option value="SITE_OVERRIDE">Penugasan Site Lain</option>
            </Select>
          </Field>
        </div>

        <Field id="corr-ot" label="Menit Lembur Diminta (Jika Klaim Lembur)">
          <Input
            id="corr-ot"
            type="number"
            min={0}
            max={720}
            value={overtimeMinutes}
            onChange={(e) => setOvertimeMinutes(e.target.value)}
          />
        </Field>

        <Field id="corr-reason" label="Alasan & Nomor SPK / Referensi">
          <Textarea
            id="corr-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Contoh: Baterai HP habis saat lembur pengelasan pipa 6G di Site Batang."
            required
          />
        </Field>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            Kirim Pengajuan
          </Button>
        </div>
      </form>
    </Modal>
  );
}
