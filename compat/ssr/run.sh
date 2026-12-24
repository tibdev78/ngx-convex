#!/usr/bin/env bash
# Server-rendering half of the compatibility checks.
#
# compat/run.sh generates client-only apps (--ssr=false). This script creates
# real `ng new --ssr` apps instead, one per "<angular>:<zone|zoneless>" row,
# with every framework package pinned to that exact Angular version, installs
# the packed ngx-convex tarball, drops in compat/ssr/template and builds.
# compat/ssr/ssr.spec.ts then starts each server and drives it against a live
# Convex backend.
#
#   npm run build:lib && (cd dist/ngx-convex && npm pack --pack-destination ../../compat)
#   compat/ssr/run.sh                          # default rows
#   compat/ssr/run.sh 22.3.4:zoneless          # one row
#   COMPAT_SSR_APPS=/some/dir compat/ssr/run.sh
#   COMPAT_CONVEX=1.48.0 COMPAT_ZONE_JS=0.16.4 # other versions
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# Outside any Angular workspace: `ng new` refuses to run inside one.
apps="${COMPAT_SSR_APPS:-${TMPDIR:-/tmp}/ngx-convex-compat-ssr}"
convex="${COMPAT_CONVEX:-1.52.0}"
zone_js="${COMPAT_ZONE_JS:-0.16.4}"
tarball="$(ls "$here"/../ngx-convex-*.tgz 2>/dev/null | tail -1)"
[ -n "$tarball" ] || { echo "No ngx-convex-*.tgz in compat/ — pack the library first." >&2; exit 2; }
tarball="$(realpath "$tarball")"

# The first versions with the fixes of the SSR advisories (see the README).
rows=("$@")
[ $# -gt 0 ] || rows=(21.2.28:zone 21.2.28:zoneless 22.3.4:zone 22.3.4:zoneless)

create() { # <app name> <angular version> <zoneless: true|false>
  (cd "$apps" && npx -y "@angular/cli@${2%%.*}" new "$1" --directory "$1" --minimal --skip-git --skip-install \
    --defaults --ssr --style=css --routing=false --zoneless="$3")
}

pin() { # <angular version> <zoneless> — exact versions, so nothing newer is resolved
  ANGULAR="$1" ZONE_JS="$([ "$2" = true ] || echo "$zone_js")" CONVEX="$convex" TARBALL="$tarball" node -e '
    const fs = require("node:fs");
    const { ANGULAR, ZONE_JS, CONVEX, TARBALL } = process.env;
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    for (const name of ["common", "compiler", "core", "forms", "platform-browser", "platform-server", "router"])
      pkg.dependencies[`@angular/${name}`] = ANGULAR;
    pkg.devDependencies["@angular/compiler-cli"] = ANGULAR;
    if (ZONE_JS) pkg.dependencies["zone.js"] = ZONE_JS;
    Object.assign(pkg.dependencies, { convex: CONVEX, "@convex-dev/auth": "2.0.0", "ngx-convex": `file:${TARBALL}` });
    fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2));
  '
}

resolved() { node -p "require('./node_modules/$1/package.json').version" 2>/dev/null || echo none; }

export CI=1 NG_CLI_ANALYTICS=false
mkdir -p "$apps"

app_name() { local ng="${1%%:*}"; echo "ssr-${ng//./-}-${1##*:}"; }

build_row() { # <row> — leaves <app>.log and <app>.row, fails if the build does
  local ng="${1%%:*}" mode="${1##*:}" name dir log zoneless=true build=ok
  name="$(app_name "$1")" dir="$apps/$(app_name "$1")"
  log="$dir.log"
  [ "$mode" = zoneless ] || zoneless=false
  rm -rf "$dir"
  mkdir "$dir"
  {
    create "$name" "$ng" "$zoneless" && cd "$dir" && pin "$ng" "$zoneless" \
      && npm install --no-audit --no-fund \
      && cp -r "$here/template/." src/ && npx ng build
  } > "$log" 2>&1 || { build=FAIL; tail -30 "$log" >&2; }
  cd "$dir" || return 1
  echo "| $name | $(resolved @angular/core) | $(resolved @angular/platform-server) | $(resolved @angular/ssr) | $(resolved zone.js) | $(resolved convex) | $(node -v) | $build |" \
    | tee "$dir.row"
  [ "$build" = ok ]
}

for row in "${rows[@]}"; do
  [[ "$row" =~ ^[0-9.]+:(zone|zoneless)$ ]] || { echo "Bad row: $row" >&2; exit 2; }
done

# npx has no lock: two rows that install the same CLI at once corrupt each other's copy.
for major in $(printf '%s\n' "${rows[@]%%.*}" | sort -u); do
  (cd "$apps" && npx -y "@angular/cli@$major" version) > "$apps/cli-$major.log" 2>&1 \
    || { tail -30 "$apps/cli-$major.log" >&2; exit 1; }
done

# Two rows at a time: each build takes a few cores and about 1 GB.
failed=0
for ((i = 0; i < ${#rows[@]}; i += 2)); do
  pids=()
  for row in "${rows[@]:i:2}"; do build_row "$row" & pids+=($!); done
  for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
done

{
  echo "| App | core | platform-server | @angular/ssr | zone.js | convex | Node | build |"
  echo "|---|---|---|---|---|---|---|---|"
  for row in "${rows[@]}"; do cat "$apps/$(app_name "$row").row"; done
} > "$here/RESULTS.md"
exit "$failed"
