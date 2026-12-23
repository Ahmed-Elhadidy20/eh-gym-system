#!/usr/bin/env bash
# نشر آمن: لو البناء فشل أو مخرجاته ناقصة، مفيش نشر خالص.
set -euo pipefail

cd "$(dirname "$0")/.."
OUT=dist/eh-gym/browser
PROJECT=eh-gym-system
LIVE=https://eh-gym-system.pages.dev

echo "== بناء =="
if ! npx ng build > /tmp/eh-gym-build.log 2>&1; then
  echo "البناء فشل — مفيش نشر. آخر سطور اللوج:"
  tail -25 /tmp/eh-gym-build.log
  exit 1
fi
if grep -qE '^\s*\[?ERROR' /tmp/eh-gym-build.log; then
  echo "البناء طلع أخطاء — مفيش نشر:"
  grep -E 'ERROR' /tmp/eh-gym-build.log | head -10
  exit 1
fi

echo "== التحقق من مخرجات البناء =="
[[ -f "$OUT/index.html" ]] || { echo "مفيش index.html في $OUT — مفيش نشر"; exit 1; }
MAIN=$(grep -o 'main-[A-Za-z0-9_-]*\.js' "$OUT/index.html" | head -1)
[[ -n "$MAIN" ]] || { echo "مفيش ملف main في index.html — مفيش نشر"; exit 1; }
[[ -f "$OUT/$MAIN" ]] || { echo "الملف $MAIN مش موجود في المخرجات — مفيش نشر"; exit 1; }
LOCAL_HASH=$(sha256sum "$OUT/$MAIN" | cut -d' ' -f1)
echo "الملف: $MAIN — الهاش: $LOCAL_HASH"

printf '/* /index.html 200\n' > "$OUT/_redirects"

echo "== نشر =="
TOK="$(cat ~/.vault/cloudflare-api-token-pages-deploy-f6bf95/password)"
CLOUDFLARE_API_TOKEN="$TOK" CLOUDFLARE_ACCOUNT_ID=08869133ad86e795cbbff180b4daabbc \
  npx wrangler pages deploy "$OUT" --project-name "$PROJECT" --branch main --commit-dirty=true 2>&1 | tail -3

echo "== التحقق من اللايف =="
for i in $(seq 1 10); do
  sleep 2
  LIVE_MAIN=$(curl -s -H 'Cache-Control: no-cache' "$LIVE/?x=$RANDOM$i" | grep -o 'main-[A-Za-z0-9_-]*\.js' | head -1)
  LIVE_HASH=$(curl -s "$LIVE/$LIVE_MAIN" | sha256sum | cut -d' ' -f1)
  if [[ "$LIVE_HASH" == "$LOCAL_HASH" ]]; then
    echo "لايف: $LIVE_MAIN — الهاش: $LIVE_HASH"
    echo "تم — اللايف مطابق للمحلي (محاولة $i)"
    exit 0
  fi
done
echo "لايف: $LIVE_MAIN — الهاش: $LIVE_HASH (المحلي: $LOCAL_HASH)"
echo "تحذير: هاش اللايف مش مطابق للمحلي بعد 20 ثانية — راجع النشر"
exit 2
