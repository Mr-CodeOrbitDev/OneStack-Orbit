#!/data/data/com.termux/files/usr/bin/bash
# OneStack Orbit launcher. Idempotent: safe to run on every app start.
# First run installs everything (10-20 min). Later runs start in seconds.

export PATH="/data/data/com.termux/files/usr/bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1

REPO_URL="https://github.com/Mr-CodeOrbitDev/OneStack-Orbit.git"
DIR="$HOME/OneStack-Orbit"
PORT=3000
APP="http://127.0.0.1:$PORT"
LOCK="$HOME/.onestack-launcher.pid"

say()  { printf '\n\033[1;36m== %s ==\033[0m\n' "$*"; }
fail() {
  printf '\n\033[1;31mFAILED: %s\033[0m\n' "$*"
  rm -f "$LOCK"
  echo "Press ENTER to close this session."
  read -r _
  exit 1
}

# Only one launcher at a time (the PID is kept by `exec` below while the server runs).
if [ -f "$LOCK" ] && kill -0 "$(cat "$LOCK" 2>/dev/null)" 2>/dev/null; then
  echo "Launcher already running (pid $(cat "$LOCK")). Nothing to do."
  exit 0
fi
echo $$ > "$LOCK"

termux-wake-lock 2>/dev/null || true

say "1/6 Packages"
command -v node >/dev/null 2>&1 || pkg install -y nodejs || fail "could not install nodejs"
command -v git  >/dev/null 2>&1 || pkg install -y git    || fail "could not install git"

# Something already listening on the port? Then there is nothing to start.
if node -e "require('net').connect($PORT,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))"; then
  echo "Server is already running on $APP"
  rm -f "$LOCK"
  exit 0
fi

say "2/6 Source code"
if [ ! -d "$DIR/.git" ]; then
  git clone "$REPO_URL" "$DIR" || fail "git clone failed (check internet)"
fi
cd "$DIR" || fail "cannot enter $DIR"
if git pull --ff-only >/dev/null 2>&1; then
  echo "Code is up to date."
else
  echo "(Skipping update: offline or local changes present.)"
fi

say "3/6 Configuration"
[ -f .env.local ] || fail ".env.local is missing. In Termux run: cd ~/OneStack-Orbit && cp .env.example .env.local && nano .env.local"
for key in SESSION_SECRET ONESTACK_KEYRING DATABASE_URL; do
  grep -Eq "^${key}=.+" .env.local || fail "$key is empty in .env.local"
done
if ! grep -qx "APP_URL=$APP" .env.local; then
  if grep -q '^APP_URL=' .env.local; then
    sed -i "s|^APP_URL=.*|APP_URL=$APP|" .env.local
  else
    echo "APP_URL=$APP" >> .env.local
  fi
  echo "APP_URL set to $APP"
fi

say "4/6 Dependencies"
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules ]; then
  npm install --no-audit --no-fund || fail "npm install failed"
  touch node_modules
else
  echo "Already installed."
fi

say "5/6 Build"
HEAD_NOW="$(git rev-parse HEAD)"
if [ ! -f .next/BUILD_ID ] || [ "$(cat .next/.built-commit 2>/dev/null)" != "$HEAD_NOW" ]; then
  NODE_OPTIONS="--max-old-space-size=1536" npm run build || fail "npm run build failed"
  echo "$HEAD_NOW" > .next/.built-commit
else
  echo "Build is current."
fi

say "6/6 Starting server on $APP"
echo "Leave this session running. Go back to the OneStack Orbit app."
exec ./node_modules/.bin/next start -H 127.0.0.1 -p "$PORT"
