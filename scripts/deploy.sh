#!/bin/bash
# DataBard — local build, rsync deploy
# Builds on your local machine, sends only the standalone artifact to the server.
# Server is space-constrained, so we keep the build local and rsync minimal artefacts.
#
# Usage: ./scripts/deploy.sh [--dry-run] [--rollback]
# Requires: npm, ssh <host> configured

set -e

REMOTE="${DEPLOY_HOST:-snel-bot}"
APP_PORT=42100
DEPLOY_DIR="/opt/databard"
LOCAL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DRY_RUN=false
ROLLBACK=false

for arg in "$@"; do
  case "$arg" in
    --dry-run)  DRY_RUN=true ;;
    --rollback) ROLLBACK=true ;;
  esac
done

cd "$LOCAL_DIR"

# ── Rollback mode ───────────────────────────────────────────────
if $ROLLBACK; then
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo " ↩️  Rolling back $REMOTE to previous release"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

  ssh "$REMOTE" bash <<'ROLLBACK_EOF'
    set -e
    DEPLOY_DIR="/opt/databard"
    CURRENT=$(readlink "$DEPLOY_DIR/current" 2>/dev/null || echo "")

    if [ -z "$CURRENT" ]; then
      echo "❌ No current symlink found at $DEPLOY_DIR/current"
      exit 1
    fi

    CURRENT_TS=$(basename "$CURRENT")
    echo "   Current release: $CURRENT_TS"

    PREV=$(ls -dtr "$DEPLOY_DIR/releases"/*/ 2>/dev/null \
      | sort -r \
      | grep -v "$CURRENT_TS" \
      | head -1 \
      | sed 's|/$||')

    if [ -z "$PREV" ]; then
      echo "❌ No previous release found to roll back to"
      exit 1
    fi

    PREV_TS=$(basename "$PREV")
    echo "   Rolling back to: $PREV_TS"

    ln -sfn "$PREV" "$DEPLOY_DIR/current"

    cd "$DEPLOY_DIR/current"
    /usr/local/bin/pm2 startOrReload ecosystem.config.cjs --update-env
    /usr/local/bin/pm2 save

    sleep 2
    echo ""
    echo "   Health check..."
    curl -s -o /dev/null -w "   HTTP %{http_code}" http://127.0.0.1:42100/ || echo " (not responding yet — check pm2 logs)"
    echo ""
    echo "   ✓ Rollback complete — now serving $PREV_TS"
ROLLBACK_EOF

  echo ""
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  echo " ↩️  Rollback done"
  echo "   Status: ssh $REMOTE 'pm2 status'"
  echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  exit 0
fi

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " 🎙️  Deploying DataBard to $REMOTE:$APP_PORT"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# ── 0. Record what we're deploying ──────────────────────────────
GIT_SHA=$(git rev-parse HEAD 2>/dev/null || echo "unknown")
if [ -n "$(git status --porcelain 2>/dev/null)" ]; then
  echo ""
  echo "⚠️  Working tree has uncommitted changes — deploying them anyway."
  GIT_SHA="${GIT_SHA}-dirty"
fi
echo "   Commit: $GIT_SHA"

# ── 1. Test + local build ───────────────────────────────────────
echo ""
echo "→ Running unit tests..."
npm run test:unit

echo ""
echo "→ Building locally..."
# npm run build already runs prepare-standalone.mjs + check-bundle-size.mjs
# DATABARD_DATA_DIR is required in production — set a dummy path for the
# build step so static page generation doesn't throw. The real path is
# set in ecosystem.config.cjs at runtime.
DATABARD_DATA_DIR=/tmp/databard-build NEXT_DISABLE_ESLINT=1 NEXT_PUBLIC_URL=https://databard.persidian.com npm run build

# ── 2. Package the release (minimal footprint for space-constrained server) ──
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
RELEASE_DIR="$DEPLOY_DIR/releases/$TIMESTAMP"

echo ""
echo "→ Packaging release $TIMESTAMP..."

# Collect exactly what the server needs
TARFILE="/tmp/databard-$TIMESTAMP.tar.gz"

# Bundle the latency monitor self-contained: the standalone build inlines the
# x402 SDKs into webpack chunks, so scripts/ has no node_modules to resolve on
# the box. esbuild produces one file that runs with plain `node`.
MONITOR_STAGING="$(mktemp -d)/scripts"
mkdir -p "$MONITOR_STAGING"
"$LOCAL_DIR/node_modules/.bin/esbuild" "$LOCAL_DIR/scripts/briefing-latency-check.mjs" \
  --bundle --format=esm --platform=node --target=node20 \
  --outfile="$MONITOR_STAGING/briefing-latency-check.mjs" >/dev/null
echo "   Monitor bundle: $(du -h "$MONITOR_STAGING/briefing-latency-check.mjs" | cut -f1)"

tar czf "$TARFILE" \
  -C "$LOCAL_DIR" \
  .next/standalone/.next \
  .next/standalone/server.js \
  .next/standalone/package.json \
  .next/standalone/node_modules \
  .next/standalone/public \
  ecosystem.config.cjs \
  scripts/coral-bridge.mjs \
  scripts/ensure-running.sh \
  -C "$(dirname "$MONITOR_STAGING")" \
  scripts/briefing-latency-check.mjs \
  -C "$LOCAL_DIR" \
  package.json \
  2>/dev/null

SIZE=$(du -h "$TARFILE" | cut -f1)
echo "   Release tarball: $SIZE"

# ── 3. Sync to server ───────────────────────────────────────────
if $DRY_RUN; then
  echo ""
  echo "→ DRY RUN — skipping rsync. Tarball at $TARFILE"
  exit 0
fi

echo ""
echo "→ Sending tarball to $REMOTE..."
scp "$TARFILE" "$REMOTE:/tmp/databard-$TIMESTAMP.tar.gz"

rm "$TARFILE"

# ── 4. Server-side unpack, symlink, restart ─────────────────────
echo ""
echo "→ Unpacking and restarting on server..."
ssh "$REMOTE" bash <<EOF
  set -e

  DEPLOY_DIR="$DEPLOY_DIR"
  TIMESTAMP="$TIMESTAMP"
  RELEASE_DIR="$DEPLOY_DIR/releases/\$TIMESTAMP"

  # Create release dir and unpack
  mkdir -p "\$RELEASE_DIR"
  tar xzf "/tmp/databard-\$TIMESTAMP.tar.gz" -C "\$RELEASE_DIR"
  rm "/tmp/databard-\$TIMESTAMP.tar.gz"

  # Move standalone contents to release root (flatten the .next/standalone path)
  if [ -d "\$RELEASE_DIR/.next/standalone" ]; then
    for item in "\$RELEASE_DIR/.next/standalone"/*; do
      mv "\$item" "\$RELEASE_DIR/" 2>/dev/null || true
    done
    # Merge .next subdirs
    if [ -d "\$RELEASE_DIR/.next/standalone/.next" ]; then
      mkdir -p "\$RELEASE_DIR/.next"
      cp -r "\$RELEASE_DIR/.next/standalone/.next/"* "\$RELEASE_DIR/.next/" 2>/dev/null || true
    fi
    rm -rf "\$RELEASE_DIR/.next/standalone"
  fi

  # Ensure logs dir exists (shared across releases)
  mkdir -p "$DEPLOY_DIR/logs"

  # Data directory — persists across deploys via DATABARD_DATA_DIR (ecosystem.config.cjs):
  # JSON ledgers (mint-stats, coral-graduation, leads) AND the KV store under data/cache
  # (schema snapshots, sessions, caches — see src/lib/store.ts).
  mkdir -p "$DEPLOY_DIR/data"

  # One-time migration: carry the KV cache out of the old release dir into the
  # persistent data dir. No-op once data/cache exists.
  OLD_CACHE="$DEPLOY_DIR/current/.databard/cache"
  if [ -d "\$OLD_CACHE" ] && [ ! -d "$DEPLOY_DIR/data/cache" ]; then
    echo "   Migrating KV cache from old release to $DEPLOY_DIR/data/cache..."
    mkdir -p "$DEPLOY_DIR/data/cache"
    cp -rn "\$OLD_CACHE/." "$DEPLOY_DIR/data/cache/" 2>/dev/null || true
  fi

  # Symlink persistent .env if it exists (API keys, secrets — not in git)
  if [ -f "$DEPLOY_DIR/.env" ] && [ ! -f "$RELEASE_DIR/.env" ]; then
    ln -sf "$DEPLOY_DIR/.env" "$RELEASE_DIR/.env"
  fi

  # Record the deployed commit for prod↔git correlation
  echo "$GIT_SHA" > "\$RELEASE_DIR/COMMIT"

  # Snapshot the previous release's bridge BEFORE flipping the symlink, so we
  # only bounce coral-bridge when its code actually changed (it is a stable
  # bridge; reloading it on every web deploy is pure PM2 restart churn).
  OLD_CORAL_SHA=""
  OLD_CURRENT=\$(readlink "$DEPLOY_DIR/current" 2>/dev/null || echo "")
  if [ -n "\$OLD_CURRENT" ] && [ -f "\$OLD_CURRENT/scripts/coral-bridge.mjs" ]; then
    OLD_CORAL_SHA=\$(sha256sum "\$OLD_CURRENT/scripts/coral-bridge.mjs" | cut -d' ' -f1)
  fi

  # Update current symlink
  ln -sfn "\$RELEASE_DIR" "$DEPLOY_DIR/current"

  # Restart via PM2 — databard always; coral-bridge only on bridge change
  # (or if it is somehow missing from PM2, so a fresh box still converges).
  echo "   Reloading PM2..."
  cd "$DEPLOY_DIR/current"
  chmod +x "$DEPLOY_DIR/current/scripts/ensure-running.sh" 2>/dev/null || true
  /usr/local/bin/pm2 startOrReload ecosystem.config.cjs --only databard --update-env
  NEW_CORAL_SHA=\$(sha256sum "\$RELEASE_DIR/scripts/coral-bridge.mjs" | cut -d' ' -f1)
  if [ "\$NEW_CORAL_SHA" != "\$OLD_CORAL_SHA" ]; then
    echo "   coral-bridge.mjs changed — reloading coral-bridge..."
    /usr/local/bin/pm2 startOrReload ecosystem.config.cjs --only coral-bridge --update-env
  elif ! /usr/local/bin/pm2 describe coral-bridge >/dev/null 2>&1; then
    echo "   coral-bridge missing from PM2 — starting it..."
    /usr/local/bin/pm2 startOrReload ecosystem.config.cjs --only coral-bridge --update-env
  else
    echo "   coral-bridge.mjs unchanged — leaving coral-bridge running."
  fi
  /usr/local/bin/pm2 save

  # Keep DataBard in the shared PM2 dump even if another app later `pm2 save`s
  # while we are down. Matches OnPoint's every-2-min watchdog pattern.
  # Dollars are escaped so this unquoted heredoc does not expand them locally.
  echo "   Installing ensure-running cron..."
  # No backslash before the star: inside this unquoted heredoc `*` is already
  # literal, and crontab rejects `\*/2` as a bad minute field.
  CRON_LINE='*/2 * * * * /opt/databard/current/scripts/ensure-running.sh'
  EXISTING=\$(crontab -l 2>/dev/null || true)
  FILTERED=\$(printf '%s\n' "\$EXISTING" | grep -v '/opt/databard/current/scripts/ensure-running.sh' || true)
  # Non-fatal: a crontab hiccup must not abort the deploy before the health gate.
  { printf '%s\n' "\$FILTERED"; printf '%s\n' "\$CRON_LINE"; } | grep -v '^\$' | crontab - \
    || echo "   ⚠️  crontab install failed — existing crontab left untouched"

  # Marketplace health index refresh, split cadence (Sep 2026: paid verify
  # every 48h is plenty pre-demand — the 72h re-verify cooldown paces spend,
  # not the cron; unpaid gate checks are free and stay 6-hourly):
  #   - unpaid listing checks + attest + daily briefing, every 6h at :17
  #   - paid verification pass (+attest), every 2 days at 05:37
  # Idempotent like the watchdog cron above.
  echo "   Installing marketplace-index crons..."
  # Don't source .env — unquoted values like EMAIL_FROM break `.`; extract just
  # CRON_SECRET via grep/cut. The cron line is base64'd through the heredoc so
  # its quotes and $ survive both shells untouched.
  IDX_CRON=\$(echo 'Q1JPTl9TRUNSRVQ9JChncmVwICdeQ1JPTl9TRUNSRVQ9JyAvb3B0L2RhdGFiYXJkLy5lbnYgfCBjdXQgLWQ9IC1mMi0gfCB0ciAtZCAnXDA0MlwwNDcnKSAmJiBjdXJsIC1zIC1tIDI4MCAtWCBQT1NUIC1IICJ4LWNyb24tc2VjcmV0OiAkQ1JPTl9TRUNSRVQiICJodHRwOi8vMTI3LjAuMC4xOjQyMTAwL2FwaS9wcm9iZS9tYXJrZXRwbGFjZS9yZWZyZXNoP2F0dGVzdD0xJmJyaWVmPTEiID4+IC9vcHQvZGF0YWJhcmQvbG9ncy9jcm9uLW1hcmtldHBsYWNlLWluZGV4LmxvZyAyPiYx' | base64 -d)
  IDX_CRON="17 */6 * * * \$IDX_CRON"
  IDX_VERIFY_CRON=\$(echo 'Q1JPTl9TRUNSRVQ9JChncmVwICdeQ1JPTl9TRUNSRVQ9JyAvb3B0L2RhdGFiYXJkLy5lbnYgfCBjdXQgLWQ9IC1mMi0gfCB0ciAtZCAnXDA0MlwwNDcnKSAmJiBjdXJsIC1zIC1tIDI4MCAtWCBQT1NUIC1IICJ4LWNyb24tc2VjcmV0OiAkQ1JPTl9TRUNSRVQiICJodHRwOi8vMTI3LjAuMC4xOjQyMTAwL2FwaS9wcm9iZS9tYXJrZXRwbGFjZS9yZWZyZXNoP2F0dGVzdD0xJnZlcmlmeT0xJmJyaWVmPTEiID4+IC9vcHQvZGF0YWJhcmQvbG9ncy9jcm9uLW1hcmtldHBsYWNlLWluZGV4LmxvZyAyPiYx' | base64 -d)
  IDX_VERIFY_CRON="37 5 */2 * * \$IDX_VERIFY_CRON"
  EXISTING=\$(crontab -l 2>/dev/null || true)
  FILTERED=\$(printf '%s\n' "\$EXISTING" | grep -v 'probe/marketplace/refresh' || true)
  mkdir -p /opt/databard/logs 2>/dev/null || true
  { printf '%s\n' "\$FILTERED"; printf '%s\n' "\$IDX_CRON"; printf '%s\n' "\$IDX_VERIFY_CRON"; } | grep -v '^\$' | crontab - \
    || echo "   ⚠️  crontab install failed — existing crontab left untouched"

  # Paid-endpoint synthetic check: pays a real /api/mcp/briefing call weekly
  # and times it — the paid route is what OKX's reviewer hits, and two of the
  # three delistings were paid-endpoint timeouts found *after* review. Pays to
  # our own PAY_TO_ADDRESS so the cost is gas only. Breaches append to the
  # cron log and POST to BRIEFING_ALERT_WEBHOOK when set.
  echo "   Installing briefing-latency cron..."
  LAT_CRON=\$(echo 'Y2QgL29wdC9kYXRhYmFyZC9jdXJyZW50ICYmIFBBVEg9IiRIT01FLy5sb2NhbC9iaW46L3Vzci9sb2NhbC9iaW46JFBBVEgiIG5vZGUgc2NyaXB0cy9icmllZmluZy1sYXRlbmN5LWNoZWNrLm1qcyA+PiAvb3B0L2RhdGFiYXJkL2xvZ3MvYnJpZWZpbmctbGF0ZW5jeS5sb2cgMj4mMQo=' | base64 -d)
  LAT_CRON="23 5 * * 1 \$LAT_CRON"
  EXISTING=\$(crontab -l 2>/dev/null || true)
  FILTERED=\$(printf '%s\n' "\$EXISTING" | grep -v 'briefing-latency-check' || true)
  { printf '%s\n' "\$FILTERED"; printf '%s\n' "\$LAT_CRON"; } | grep -v '^\$' | crontab - \
    || echo "   ⚠️  crontab install failed — existing crontab left untouched"

  # Weekly Probe verdict publish (the "Wirecutter for agent services" content
  # engine): probes the curated default set unpaid and publishes to
  # /probe/verdicts only when the run is clean. Mondays 06:41.
  echo "   Installing verdict-publish cron..."
  VRD_CRON=\$(echo 'Q1JPTl9TRUNSRVQ9JChncmVwICdeQ1JPTl9TRUNSRVQ9JyAvb3B0L2RhdGFiYXJkLy5lbnYgfCBjdXQgLWQ9IC1mMi0gfCB0ciAtZCAnXDA0MlwwNDcnKSAmJiBjdXJsIC1zIC1tIDI4MCAtWCBQT1NUIC1IICJ4LWNyb24tc2VjcmV0OiAkQ1JPTl9TRUNSRVQiICJodHRwOi8vMTI3LjAuMC4xOjQyMTAwL2FwaS9wcm9iZS92ZXJkaWN0cy9yZWZyZXNoIiA+PiAvb3B0L2RhdGFiYXJkL2xvZ3MvY3Jvbi12ZXJkaWN0cy5sb2cgMj4mMQo=' | base64 -d)
  VRD_CRON="41 6 * * 1 \$VRD_CRON"
  EXISTING=\$(crontab -l 2>/dev/null || true)
  FILTERED=\$(printf '%s\n' "\$EXISTING" | grep -v 'probe/verdicts/refresh' || true)
  { printf '%s\n' "\$FILTERED"; printf '%s\n' "\$VRD_CRON"; } | grep -v '^\$' | crontab - \
    || echo "   ⚠️  crontab install failed — existing crontab left untouched"

  # Agent ID Probe request loop: scan new zero-value requestProbe events and
  # close at most one valid public MCP measurement per run. The route performs
  # validation/measurement; publication happens only when the publisher key is
  # present in the persistent server environment. Every 7 minutes.
  echo "   Installing probe-request-loop cron..."
  PRL_CRON=\$(echo 'Q1JPTl9TRUNSRVQ9JChncmVwICdeQ1JPTl9TRUNSRVQ9JyAvb3B0L2RhdGFiYXJkLy5lbnYgfCBjdXQgLWQ9IC1mMi0gfCB0ciAtZCAnXDA0MlwwNDcnKSAmJiBjdXJsIC1zIC1tIDI4MCAtWCBQT1NUIC1IICJ4LWNyb24tc2VjcmV0OiAkQ1JPTl9TRUNSRVQiICJodHRwOi8vMTI3LjAuMC4xOjQyMTAwL2FwaS9wcm9iZS9hZ2VudC1pZC9wcm9jZXNzIiA+PiAvb3B0L2RhdGFiYXJkL2xvZ3MvY3Jvbi1wcm9iZS1yZXF1ZXN0LWxvb3AubG9nIDI+JjEK' | base64 -d)
  PRL_CRON="*/7 * * * * \$PRL_CRON"
  EXISTING=\$(crontab -l 2>/dev/null || true)
  FILTERED=\$(printf '%s\n' "\$EXISTING" | grep -v 'probe/agent-id/process' || true)
  { printf '%s\n' "\$FILTERED"; printf '%s\n' "\$PRL_CRON"; } | grep -v '^\$' | crontab - \
    || echo "   ⚠️  crontab install failed — existing crontab left untouched"

  # Cleanup old releases (keep last 5)
  echo "   Cleaning up old releases..."
  ls -dt "$DEPLOY_DIR/releases/"* 2>/dev/null | tail -n +6 | xargs rm -rf || true

  # Health check — /api/insights exercises the server AND the KV store
  # (fails if DATABARD_DATA_DIR/cache is unwritable). Gate the deploy on it.
  echo ""
  echo "   Health check..."
  HEALTH=""
  for i in \$(seq 1 10); do
    sleep 2
    HEALTH=\$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$APP_PORT/api/insights" || echo "000")
    if [ "\$HEALTH" = "200" ]; then break; fi
  done
  if [ "\$HEALTH" != "200" ]; then
    echo "   ❌ Health check failed (HTTP \$HEALTH) — recent logs:"
    /usr/local/bin/pm2 logs databard --lines 20 --nostream || true
    echo ""
    echo "   Release \$TIMESTAMP is live but unhealthy. Roll back with: ./scripts/rollback.sh"
    exit 1
  fi
  echo "   ✓ HTTP 200 from /api/insights"
EOF

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " ✓ Deploy complete"
echo "   App:    http://$REMOTE:$APP_PORT"
echo "   Logs:   ssh $REMOTE 'pm2 logs databard'"
echo "   Status: ssh $REMOTE 'pm2 status'"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
