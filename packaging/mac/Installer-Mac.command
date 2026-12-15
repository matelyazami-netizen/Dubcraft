#!/bin/sh
# DubCraft {{VERSION}} pour Mac (Apple Silicon) — bande rythmo & détection — installe l'application dans Applications.
# Usage : ouvrez Terminal, tapez « sh  » (avec l'espace), glissez ce fichier dans la fenêtre, puis Entrée.
cd "$(dirname "$0")" || exit 1
[ -d "DubCraft.app" ] || { echo "DubCraft.app introuvable à côté de ce fichier."; exit 1; }
echo "Autorisation de l'application (non signée par Apple)..."
xattr -cr "DubCraft.app"
codesign --force --deep --sign - "DubCraft.app" 2>/dev/null
echo "Installation dans Applications..."
if [ -w /Applications ]; then rm -rf "/Applications/DubCraft.app"; cp -R "DubCraft.app" /Applications/ && open -R "/Applications/DubCraft.app"; else open -R "DubCraft.app"; fi
[ -d "/Applications/Rythmo Simple.app" ] && echo "L'ancienne version « Rythmo Simple » est toujours dans Applications : vous pouvez la mettre à la corbeille (vos projets et réglages sont repris par DubCraft)."
echo "Terminé. Lancez DubCraft depuis Applications."
