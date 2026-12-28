<p align="center">
  <img src="data/dev.oomfware.Doorstep.svg" alt="" width="100" height="100">
</p>

<h1 align="center">Doorstep</h1>

<p align="center"><strong>configuration editor for GNOME login screen</strong></p>

<p align="center">
  <img src="docs/screenshot.png" alt="Doorstep's Appearance page, with options for the menu style, accent color, background, and top bar">
</p>

---

Doorstep needs GDM and GNOME Shell 49 to 51.

## command line

```sh
doorstep                               # open the settings window
doorstep apply                         # apply your saved settings
doorstep apply --settings backup.json  # apply an exported file
doorstep refresh                       # adapt applied settings to an updated GDM
doorstep reset                         # undo everything except copied keyboard layouts
```

the Arch package runs `doorstep refresh` when GDM's dconf profile changes.
