#!/bin/sh
# render the login screen in an isolated, headless shell and save a screenshot
#
# usage: preview-greeter.sh STAGE_ROOT OUTPUT.png [gnome-shell options, by default --virtual-monitor 1280x720]
#
# STAGE_ROOT is a directory filled by `doorstep apply --root`
set -eu

root=$(readlink -f "$1")
output=$(readlink -f "$2")
shift 2
# a headless shell has no monitors of its own
[ $# -gt 0 ] || set -- --virtual-monitor 1280x720
source=$(dirname "$(dirname "$(readlink -f "$0")")")

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -m 700 "$work/run"
extensions="$work/data/gnome-shell/extensions"
mkdir -p "$work/dconf/db" "$extensions/preview@oomfware.dev"
cp -r "$source/extension" "$extensions/doorstep@oomfware.dev"

# staged paths do not exist on the real system, so point them into the stage
if [ -d "$root/etc/dconf/db/gdm.d" ]; then
	cp -r "$root/etc/dconf/db/gdm.d" "$work/gdm.d"
	sed -i "s|/etc/doorstep/|$root/etc/doorstep/|g" "$work"/gdm.d/*
else
	mkdir "$work/gdm.d"
fi
cat > "$work/gdm.d/zz-preview" <<'CONF'
[org/gnome/shell]
enabled-extensions=['doorstep@oomfware.dev', 'preview@oomfware.dev']
disable-extension-version-validation=true
CONF
dconf compile "$work/dconf/db/gdm" "$work/gdm.d"
printf 'user-db:user\nfile-db:%s\nfile-db:/usr/share/gdm/greeter-dconf-defaults\n' \
	"$work/dconf/db/gdm" > "$work/profile"

cat > "$extensions/preview@oomfware.dev/metadata.json" <<'JSON'
{
	"uuid": "preview@oomfware.dev",
	"name": "Preview",
	"description": "Takes a screenshot of the login screen.",
	"shell-version": ["51"],
	"session-modes": ["gdm"]
}
JSON
cat > "$extensions/preview@oomfware.dev/extension.js" <<'JS'
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

export default class Preview {
	enable() {
		GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1500, () => {
			const file = Gio.File.new_for_path(GLib.getenv('PREVIEW_OUTPUT'));
			const stream = file.replace(null, false, Gio.FileCreateFlags.NONE, null);
			new Shell.Screenshot().screenshot(false, stream, () => {
				stream.close(null);
				console.log('preview: done');
				global.context.terminate();
			});
			return GLib.SOURCE_REMOVE;
		});
	}

	disable() {}
}
JS

unset WAYLAND_DISPLAY DISPLAY DBUS_SESSION_BUS_ADDRESS
env HOME="$work" XDG_CONFIG_HOME="$work/config" XDG_DATA_HOME="$work/home-data" \
	XDG_CACHE_HOME="$work/cache" XDG_STATE_HOME="$work/state" XDG_RUNTIME_DIR="$work/run" \
	XDG_DATA_DIRS="$work/data:/usr/local/share:/usr/share" \
	DCONF_PROFILE="$work/profile" DOORSTEP_CONFIG_DIR="$root/etc/doorstep" \
	PREVIEW_OUTPUT="$output" GDM_GREETER_TEST=1 \
	timeout -k 1 10 dbus-run-session -- gnome-shell --headless --mode=gdm \
	--wayland-display="doorstep-preview-$$" "$@" > "$work/log" 2>&1 || true

grep -iE 'doorstep|preview:|JS ERROR' "$work/log" | grep -v 'dbus-daemon' || true
test -s "$output"
