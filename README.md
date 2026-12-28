# Doorstep

lets you customize the GNOME login screen.

## installing

```sh
mise install
pnpm install
pnpm run build
sudo ./scripts/install.sh
```

this installs into `/usr/local`; set `PREFIX` to change that. to uninstall:

```sh
doorstep reset
sudo ./scripts/install.sh --uninstall
```

## command line

```sh
doorstep                               # open the settings window
doorstep apply                         # apply your saved settings
doorstep apply --settings backup.json  # apply an exported file
doorstep reset                         # undo everything except copied keyboard layouts
```

## how it works

- most settings go into a dconf database that only the login screen reads
  (`/etc/dconf/db/gdm.d/99-doorstep`)
- the background and top bar are drawn by a small shell extension that only loads on the login
  screen. no system files are patched, so updates do not undo anything
- automatic login is set in GDM's own configuration file (`/etc/gdm/custom.conf`, or `/etc/gdm3` on
  Debian and Ubuntu); the rest of the file is kept
- images are copied to `/etc/doorstep`, so the originals can be moved or deleted

if the login screen ever misbehaves, log in on a text console (Ctrl+Alt+F3) and run
`sudo doorstep reset`.
