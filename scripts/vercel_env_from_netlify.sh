#!/usr/bin/env bash
# Copies the app's settings (database address, Supabase keys, owner email...) from the Netlify site
# to the Vercel project, without anyone having to see or paste the values.
# Run inside the project folder after `npx vercel link`:   bash scripts/vercel_env_from_netlify.sh
set -euo pipefail
names="DATABASE_URL NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY OWNER_EMAIL SUPABASE_SERVICE_ROLE_KEY REPORT_TOKEN"
dump="$(npx -y netlify-cli env:list --plain --context production)"
for n in $names; do
  line="$(printf '%s\n' "$dump" | grep -E "^${n}=" || true)"
  if [ -z "$line" ]; then echo "  skip  $n (not set on Netlify)"; continue; fi
  value="${line#*=}"
  npx -y vercel env rm "$n" production -y >/dev/null 2>&1 || true
  printf '%s' "$value" | npx -y vercel env add "$n" production >/dev/null
  echo "  copied $n"
done
echo "Done. Now run: npx vercel deploy --prod"
