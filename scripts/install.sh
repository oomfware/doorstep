#!/bin/sh
# install or remove Doorstep
#
# usage: install.sh [--uninstall]
#
# environment:
#   PREFIX    where to install (default: /usr/local)
#   DESTDIR   staging directory for packaging
set -eu

prefix=${PREFIX:-/usr/local}
destdir=${DESTDIR:-}
source=$(dirname "$(dirname "$(readlink -f "$0")")")

id=dev.oomfware.Doorstep
bin="$destdir$prefix/bin/doorstep"
lib="$destdir$prefix/lib/doorstep"
extension="$destdir$prefix/share/gnome-shell/extensions/doorstep@oomfware.dev"
policy="$destdir$prefix/share/polkit-1/actions/$id.policy"
desktop="$destdir$prefix/share/applications/$id.desktop"
icon="$destdir$prefix/share/icons/hicolor/scalable/apps/$id.svg"
symbolic_icon="$destdir$prefix/share/icons/hicolor/symbolic/apps/$id-symbolic.svg"

update_icon_cache() {
	if [ -z "$destdir" ] && command -v gtk-update-icon-cache > /dev/null; then
		gtk-update-icon-cache -qtf "$prefix/share/icons/hicolor" || true
	fi
}

if [ "${1:-}" = --uninstall ]; then
	if [ -z "$destdir" ] && [ -e /etc/doorstep/applied.json ]; then
		echo "the login screen still uses Doorstep; run 'doorstep reset' first" >&2
		exit 1
	fi
	rm -rf "$lib" "$extension"
	rm -f "$bin" "$policy" "$desktop" "$icon" "$symbolic_icon"
	# a stale cache would hide the icon of a copy installed under another prefix
	update_icon_cache
	exit 0
fi

if [ ! -e "$source/dist/helper.js" ]; then
	echo "nothing to install; run 'pnpm run build' first" >&2
	exit 1
fi

umask 022
rm -rf "$lib"
install -d "$lib" "$(dirname "$bin")" "$(dirname "$policy")"
install -m644 "$source"/dist/*.js "$lib"
chmod 755 "$lib/helper.js"
printf '#!/bin/sh\nexec gjs -m %s/lib/doorstep/main.js "$@"\n' "$prefix" > "$bin"
chmod 755 "$bin"
sed "s|@PREFIX@|$prefix|g" "$source/data/$id.policy.in" > "$policy"
chmod 644 "$policy"
install -Dm644 -t "$extension" "$source/extension/extension.js" "$source/extension/metadata.json"
install -Dm644 "$source/data/$id.desktop" "$desktop"
install -Dm644 "$source/data/$id.svg" "$icon"
install -Dm644 "$source/data/$id-symbolic.svg" "$symbolic_icon"

update_icon_cache
