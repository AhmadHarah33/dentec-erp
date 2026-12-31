# Deploying the ERP

Production runs on the ZimaOS box (`10.240.0.1`) as two Docker containers:

- `dentec-erp` — the Next.js app plus Chromium for PDFs. Joins Supabase's
  network (`supabase_default`) to reach the database container `db`, and a
  private network `dentec-erp-edge`.
- `dentec-erp-tunnel` — `cloudflared`, on the private network only. Public
  hostname `erp.dentec.cloud` → `http://app:3000`. Supabase is never public.

Everything lives in `/DATA/AppData/dentec-erp/` on the box: `src/` (copy of the
repo), `deploy.sh`, `.env.app` (database URL), `.env.tunnel` (tunnel token),
`secrets/`, `backups/`, `migrations/`. Env files are mode 600; never commit them.
The box has no `docker compose` and no Node; `deploy.sh` uses plain docker.

SSH: `ssh -i ~/.ssh/dentec_deploy Ahmed-Arslan@10.240.0.1` (docker works without sudo).

That address is on ZeroTier. Over Tailscale the same box is `100.109.43.122`.

## Update to a new version

1. From the repo root on your PC, copy the source. The excludes are anchored
   with `./` on purpose: a bare `data` would also drop `src/lib/data`.
   ```bash
   tar --exclude=./node_modules --exclude=./.next --exclude=./.next-build --exclude=./.git \
       --exclude=./.claude --exclude=./docs --exclude=./data --exclude='./.env*' \
       --exclude='*.tsbuildinfo' --exclude=./.check-out -czf - . \
     | ssh -i ~/.ssh/dentec_deploy Ahmed-Arslan@10.240.0.1 \
       'cd /DATA/AppData/dentec-erp && rm -rf src && mkdir src && tar xzf - -C src'
   ```
2. If the release adds a migration, apply it first (see below).
3. On the box: `cd /DATA/AppData/dentec-erp && ./deploy.sh`. It rebuilds the image,
   recreates both containers and leaves Supabase untouched. A few seconds of
   downtime while the app restarts.

## Migrations

New files in `supabase/migrations/` only; applied ones are never edited. Take a
backup first (`./backup.sh`), then run `scripts/migrate.ts` as the database
owner (see its header for `DATABASE_ADMIN_URL`). Record applied files with
`migrations/_record-migrations.sql`.

## Logs, restart, status

```bash
docker ps --filter name=dentec-erp
docker logs -f dentec-erp          # app
docker logs -f dentec-erp-tunnel   # tunnel
docker restart dentec-erp
```

## Backup and restore

`backup.sh` dumps only the `erp` schema (custom format, verified readable) every
night at 02:30, keeps 30 days, in `backups/`.

Schedule it with the systemd timer, not a user crontab: ZimaOS keeps crontabs in
memory and loses them on restart. Install once, on the box, from
`/DATA/AppData/dentec-erp/` with the two files from `deploy/`:

```bash
sudo cp dentec-backup.service dentec-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now dentec-backup.timer
```

Each dump is also copied to `/media/Disk 1/dentec-erp-backups` on the box's hard
disk. Both disks are in the same machine; still copy backups off it periodically.

- Take one now: `/DATA/AppData/dentec-erp/backup.sh`
- Prove a backup restores: `/DATA/AppData/dentec-erp/restore-test.sh` (restores
  into a scratch database, compares row counts, drops it).
- Real restore: stop the app (`docker stop dentec-erp`), restore the dump with
  `pg_restore` into `erp` as the database owner, start the app. Take a fresh
  backup of the current state first. Never reset, recreate or restart Supabase.

## Undo a release

`deploy.sh` tags the image it replaces as `dentec-erp:previous`; a second
deploy overwrites that tag, so give the version you trust its own name first.
The app before the redesign also runs on the database after migrations
0008–0010 (they only add), so going back does not need a restore:

```bash
cd /DATA/AppData/dentec-erp
docker rm -f dentec-erp
docker run -d --name dentec-erp --restart unless-stopped \
  --network dentec-erp-edge --network-alias app \
  --env-file .env.app -e APP_URL=https://erp.dentec.cloud dentec-erp:before-redesign
docker network connect supabase_default dentec-erp
```

## Moving the server to the redesign

Everything up to step 4 leaves the running app as it is. Stop at any step whose
result is not the one described.

1. Look, change nothing: `docker ps`, `df -h`, which migrations are in
   (`select name from erp.schema_migrations order by 1` must end at 0007), who
   has a login, and this list, which should be empty. Its rows are repair parts
   an issued invoice already took from stock; taking them on the repair as well
   would count them twice:
   ```sql
   select j.number, p.item_id, p.qty
   from erp.service_jobs j
   join erp.sales_invoices i on i.id = j.invoice_id and i.status not in ('draft', 'void')
   join erp.service_job_parts p on p.job_id = j.id and not p.consumed
   where exists (select 1 from erp.sales_invoice_lines l where l.invoice_id = i.id and l.item_id = p.item_id);
   ```
2. `./backup.sh`, then `./restore-test.sh` must print "restore verified". Copy the
   dump to another computer. Name the running version:
   `docker tag dentec-erp:latest dentec-erp:before-redesign`.
3. On that copy of the data, on a PC, never on the live database: apply
   0008–0010, sign in, and compare the profit of each month in the old and the
   new version. The owner agrees to the difference before going on.
4. Send the source as above, but keep the old one: `mv src src.before-redesign`
   instead of `rm -rf src`.
5. Apply 0008, 0009 and 0010, in order, one at a time. Each is one transaction:
   it goes in whole or not at all.
   ```bash
   f=0008_job_custom_fields.sql
   docker exec -i supabase-db psql -U postgres -v ON_ERROR_STOP=1 < src/supabase/migrations/$f \
     && docker exec supabase-db psql -U postgres -c "insert into erp.schema_migrations (name) values ('$f')"
   ```
6. `./deploy.sh`. If the build fails, the old app keeps running.
7. Check at https://erp.dentec.cloud: sign in, open an invoice and its PDF, a
   repair, the reports; then `docker logs dentec-erp`. If anything is wrong,
   undo as above.

## First owner / invite links

People are invited from Settings → Users in the app. The very first owner link
is minted by `scripts/create-owner.ts`, which forces role `owner`: use it only
for owners. The box has no Node, so run it in a throwaway container:

```bash
cd /DATA/AppData/dentec-erp && tar czf - -C src . | docker run --rm -i \
  --network supabase_default --env-file .env.app -e APP_URL=https://erp.dentec.cloud \
  node:22-bookworm-slim sh -c 'mkdir /app && tar xzf - -C /app && cd /app \
  && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --silent >/dev/null 2>&1 \
  && npx tsx scripts/create-owner.ts --email someone@example.com'
```

## Configuration

| Variable | Where | Meaning |
|---|---|---|
| `DATABASE_URL` | `.env.app` | `dentec_app` role, host `db` on Supabase's network |
| `APP_URL` | `deploy.sh` | public origin used in invite/reset links |
| `INTERNAL_ORIGIN` | image | `http://localhost:3000`, the PDF renderer's loopback |
| `CHROMIUM_PATH` | image | `/usr/bin/chromium` |
| `SMTP_*`, `MAIL_FROM` | `.env.app` (optional) | without them, links are shown in the app instead of emailed |
| `CLOUDFLARE_TUNNEL_TOKEN` | `.env.tunnel` | read by `deploy.sh`, handed to cloudflared as `TUNNEL_TOKEN` |
