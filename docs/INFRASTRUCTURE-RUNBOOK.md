# PT SSA Infrastructure Runbook (Proxmox VE + Docker)

**Scope:** CPU-only baseline production stack for `erp.ptssa.co.id`, `vendor.ptssa.co.id`, and `/attendance/`.

---

## 1. Proxmox VE VM Topology & Sizing

| Node / VM | Role | vCPU | RAM | Disk (ZFS/LVM-Thin) | Network VLAN |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **VM-01 (`ssa-app`)** | Nginx (`ptssa_edge`), Next.js `portal`, `attendance-app`, `stirling-pdf` | 4 vCPU | 8 GB | 60 GB NVMe | `VLAN-10` (Edge + App) |
| **VM-02 (`ssa-data`)** | `postgres:16-alpine` + `minio` Object Storage | 4 vCPU | 16 GB | 250 GB NVMe (RAID-1/ZFS mirror) | `VLAN-20` (Internal Data) |
| **VM-03 (`ssa-ops`)** | `n8n` (`automation` profile), automated `pg_dump` + restore verify cron | 2 vCPU | 4 GB | 100 GB SSD | `VLAN-30` (Ops / WireGuard) |
| **Node-04 (`optional-gpu`)** | Future local LLM / OCR inference node (not required for Gate 1) | 8 vCPU + GPU | 32 GB | 200 GB NVMe | `VLAN-20` (Internal only) |

---

## 2. WireGuard VPN & Admin Lockdown

1. **Zero Public Admin Ports**:
   - PostgreSQL (`5432`), MinIO Console (`9001`), Stirling-PDF (`8080`), n8n (`5678`), SSH (`22`), and Proxmox UI (`8006`) MUST bind only to internal interfaces or WireGuard VPN (`wg0`, e.g. `10.88.0.0/24`).
2. **Public Ingress (`VLAN-10`)**:
   - Expose only TCP `80` / `443` on `nginx` (`ptssa_edge`) for `erp.ptssa.co.id` and `vendor.ptssa.co.id`.
   - Enforce TLS 1.2/1.3 termination at edge proxy or Cloudflare Tunnel, forwarding `X-Forwarded-Proto: https` so `COOKIE_SECURE=true` remains active.
3. **Network Isolation**:
   - `docker-compose.prod.yml` isolates `portal`, `attendance-app`, `postgres`, `minio`, `stirling-pdf`, and `n8n` inside `ptssa_internal` (`internal: true`).

---

## 3. Authoritative Time Sync (NTP `Asia/Jakarta` / WIB)

- Install and enable `chrony` on Proxmox host and all VMs:
  - Set `timedatectl set-timezone Asia/Jakarta`
  - Configure `pool id.pool.ntp.org iburst` in `/etc/chrony/chrony.conf`
  - Verify `chronyc tracking` shows offset `< 50 ms`
- All containers in `docker-compose.prod.yml` set `TZ=Asia/Jakarta` (and `PGTZ=Asia/Jakarta` for PostgreSQL).

---

## 4. Automated 3-2-1 Backup & Restore Verification

- **Schedule** (`cron` on `VM-03` / `VM-02`):
  - `0 2 * * *` (02:00 WIB daily): run `/opt/erp-ssa/infra/scripts/backup-postgres.sh`
  - `0 4 * * 0` (04:00 WIB weekly): run `/opt/erp-ssa/infra/scripts/restore-test.sh <latest-backup>`
- **3-2-1 Rule**:
  - **3 copies**: Live PostgreSQL + local compressed/encrypted dump + MinIO/offsite copy (`S3_BACKUP_TARGET`).
  - **2 media**: Proxmox NVMe mirror + separate NAS/offsite S3 bucket.
  - **1 offsite**: Encrypted `.sql.gz.enc` synced outside primary Proxmox rack.

---

## 5. Gate 1 Deployment Checklist

- [ ] `.env` populated with strong `POSTGRES_PASSWORD`, `JWT_SECRET` (`>= 32` chars), `WEBHOOK_HMAC_SECRET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `ERP_DOMAIN`, `VENDOR_DOMAIN`.
- [ ] `STORAGE_DRIVER="s3"` configured and MinIO bucket `ssa-epc-objects` created.
- [ ] `docker compose -f docker-compose.prod.yml up -d --build` healthy on all services.
- [ ] `npx prisma migrate deploy` (or `db push`) applied against `postgres`.
- [ ] `GET https://erp.ptssa.co.id/api/health` returns HTTP `200` with `"status":"ok"` and `"database":"ok"`.
- [ ] `erp.ptssa.co.id` serves internal portal + `/attendance/`, and `vendor.ptssa.co.id` injects `X-Portal-Surface: vendor`.
- [ ] `backup-postgres.sh` + `restore-test.sh` executed cleanly on scratch DB.
