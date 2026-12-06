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

---

## 6. Production Cutover & Rollback Checklist

### A. Readiness and change record

- [ ] Assign a release owner and a second operator; record the release commit, deployment window, maintenance contact, and rollback decision owner.
- [ ] Confirm VM-01/02/03 health, free disk, CPU/RAM headroom, chrony synchronization, and WireGuard administrator access before the change.
- [ ] Verify the release artifact and database schema against a staging restore. Do not run `prisma db push --force-reset` in production. Apply reviewed additive migrations with `npx prisma migrate deploy` where migrations are maintained, or use the separately approved production schema procedure.
- [ ] Confirm the previous image/tag and database backup identifiers are recorded before deploying.

### B. DNS, TLS, and VPN

- [ ] Set `erp.ptssa.co.id` and `vendor.ptssa.co.id` DNS records to the approved public edge address. Verify authoritative answers and TTL; keep the old target available until acceptance finishes.
- [ ] Provision and validate certificates covering both hostnames at the public TLS terminator. The bundled Nginx configuration listens on HTTP port 80; TLS termination must be supplied by the approved external edge/reverse proxy or a separately configured Nginx TLS listener. Forward `X-Forwarded-Proto: https` and verify secure cookies.
- [ ] Verify HTTPS certificate chain, hostname, renewal automation, HTTP-to-HTTPS redirect, HSTS policy at the edge, and routing to the correct internal and vendor surfaces.
- [ ] Connect through WireGuard from an authorized admin device. Confirm PostgreSQL, MinIO console, Stirling-PDF, n8n, SSH, and Proxmox are reachable only over internal/VPN routes and are not publicly exposed.
- [ ] Confirm public ingress exposes only TCP 80/443 at the edge; database/object-storage/operations services remain private.

### C. 3-2-1 backup verification

- [ ] Run `/opt/erp-ssa/infra/scripts/backup-postgres.sh`; verify the encrypted dump completed, has a nonzero size, and its checksum is recorded.
- [ ] Confirm three copies exist: live database, encrypted local dump, and offsite copy. Confirm two independent media and one offsite location outside the Proxmox rack.
- [ ] Verify the backup object is readable from its destination and access is restricted to backup operators.
- [ ] Run `/opt/erp-ssa/infra/scripts/restore-test.sh <backup>` against an isolated scratch database. Record restore duration, schema/table counts, and checksum; never restore over production for this check.
- [ ] Capture the latest verified backup time and restore-test result in the change record. Stop cutover if either is missing.

### D. Deploy and smoke test

- [ ] Validate required environment values without printing secrets: `POSTGRES_PASSWORD`, `JWT_SECRET` (at least 32 random characters), `WEBHOOK_HMAC_SECRET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `ERP_DOMAIN`, and `VENDOR_DOMAIN`. Confirm storage bucket, SMTP behavior, and `COOKIE_SECURE=true`.
- [ ] On the deployment host, run `docker compose -f docker-compose.prod.yml config --quiet`, then `docker compose -f docker-compose.prod.yml up -d --build`. Inspect service health and logs for startup, migration, storage, and proxy errors.
- [ ] Confirm `https://erp.ptssa.co.id/api/health` reports healthy database status; confirm `/attendance/` loads and `https://vendor.ptssa.co.id` receives the vendor surface routing header.
- [ ] Smoke-test login and logout for internal and vendor accounts, role isolation, tender/RFQ read, document upload/download, and one non-production invoice/delivery workflow using designated test records.
- [ ] Verify no sensitive internal route or administration service is available through the vendor hostname; verify no private service port is reachable from the public internet.
- [ ] Monitor error rate, resource use, database connections, storage errors, and authentication failures for at least 30 minutes. Record results before declaring cutover complete.
- [ ] Switch DNS/edge traffic to the new release only after health and smoke checks pass. Keep the previous release available for rollback through the agreed observation window.

### E. Rollback decision and procedure

Trigger rollback for persistent health-check failure, failed login/vendor isolation, data-integrity issues, unrecoverable storage failures, or sustained elevated 5xx rates.

1. Announce the rollback and freeze writes if integrity is uncertain; preserve logs and the current database snapshot for investigation.
2. Route DNS/load-balancer traffic back to the previous healthy VM/image and restore the previous Nginx/edge configuration. Verify both hostnames and TLS before reopening access.
3. If the release changed schema, first determine compatibility. Prefer rolling back the application image while retaining backward-compatible additive schema. Restore the database only when data corruption is confirmed, with explicit incident-owner approval and a recorded recovery point; communicate potential data loss.
4. Re-run `/api/health`, attendance, internal login, vendor login/isolation, and storage smoke checks against the restored release.
5. Keep the failed release, logs, backups, timestamps, and checksums intact. Record cause, recovery point, data loss (if any), and corrective actions before scheduling another cutover.

### Compose validation environment prerequisites

Run Compose validation on a host with Docker Engine and the Compose v2 plugin installed. Provide a deployment `.env` or exported values for `POSTGRES_PASSWORD`, `JWT_SECRET`, `WEBHOOK_HMAC_SECRET`, `S3_ACCESS_KEY`, and `S3_SECRET_KEY`; set production values for the remaining domain/storage settings. `docker compose config --quiet` checks interpolation and YAML but does not prove that images start, services are healthy, DNS resolves, certificates work, or secrets are strong. Keep secret values out of command output and source control.
