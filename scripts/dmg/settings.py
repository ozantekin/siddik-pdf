# dmgbuild ayarları (Finder/AppleScript gerektirmez; CI'da da çalışır).
# Kullanım: dmgbuild -s scripts/dmg/settings.py -D app="…/Sıddık PDF.app" -D bg=scripts/dmg/background.tiff "Sıddık PDF" out.dmg
import os
app = defines["app"]
appname = os.path.basename(app)
format = "UDZO"
files = [app]
symlinks = {"Applications": "/Applications"}
background = defines["bg"]
window_rect = ((200, 200), (600, 400))
icon_size = 110
text_size = 13
icon_locations = {appname: (160, 200), "Applications": (440, 200)}
show_status_bar = False
show_tab_view = False
show_toolbar = False
show_pathbar = False
show_sidebar = False
default_view = "icon-view"
arrange_by = None
