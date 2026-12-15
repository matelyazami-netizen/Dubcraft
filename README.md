# DubCraft

**Bande rythmo & détection pour le doublage.**
Logiciel libre (MIT) pour Mac (Apple Silicon) et Windows, conçu par **Mathias-Yacine El Yazami El Hassani**, ingénieur du son, chef de projet et adaptateur dans le doublage français.
*(anciennement « Rythmo Simple »)*

> English summary below.

DubCraft sert à détecter et à écrire une bande rythmo : on ouvre la vidéo, on pose les répliques sur la bande, on les cale à l'image et sur la voix, puis on exporte vers les logiciels de studio.

## Ce qu'il fait

- **Bande rythmo** sur 5 lignes, texte qui remplit son bloc et suit la voix (étirement, espacement des mots), choix de polices, mode projection plein écran pour le comédien avec forme d'onde.
- **Détection** au clavier (IN / OUT / coupe à la tête de lecture, trim, fusion, décalage à l'image, décalage en chaîne), à la souris, ou **automatique** : détection des voix hors ligne (Silero VAD) qui crée ou recale les blocs.
- **Écriture** dans les blocs : enchaînement au bloc suivant, didascalies au clavier ((h), (hh), (mh), rires, pleurs…), **OFF / demi-OFF** soulignés (trait plein / pointillés), intensité (cri, chuchoté), alerte de débit (syllabes par seconde).
- **Piste VO** : le texte original de tous les personnages sous les lignes VF.
- **Boucles** par projet, liste des boucles façon studio, lecture en boucle.
- **Formats** : import / export **CSV** (Latin-1, Windows-1252 ou UTF-8, colonne BOUCLE en option), **TTAL** (format de script de doublage Netflix), exports doublage (liste, lignage, croisille, texte). Les projets sont des fichiers `.rythmo.json`.
- **Vidéo** : la plupart des formats, y compris ProRes, MXF, AVI et MKV (copie de lecture automatique avec FFmpeg), choix de la piste audio, son séparé, gain et mono.
- **Prises de voix** test au micro, solo / mute, découpe aux silences.
- Raccourcis personnalisables : tableau dans [`docs/raccourcis.pdf`](docs/raccourcis.pdf).
- **Interface en français ou en anglais** : DubCraft suit la langue de l'ordinateur ; à changer dans Réglages › Langue.

## Installer (version prête à l'emploi)

Téléchargez le zip de la dernière version dans **Releases**, puis :

- **Mac (Apple Silicon)** : dossier `Mac`. Ouvrez Terminal, tapez `sh ` (avec l'espace), glissez `Installer-Mac.command` dans la fenêtre, Entrée. L'application n'est pas signée par Apple : le script l'autorise et la copie dans Applications.
- **Windows 64 bits** : dossier `Windows` › `DubCraft-win32-x64` › `DubCraft.exe` (pas d'installation). Si Windows bloque : *Informations complémentaires* › *Exécuter quand même*.

## Lancer depuis le code

Il faut [Node.js](https://nodejs.org/) 20 ou plus.

```sh
npm install
npm start            # lance DubCraft (télécharge ffmpeg pour votre machine au premier lancement)
npm run build        # construit Mac + Windows dans dist/
npm run build:mac    # ou une seule plateforme
npm run build:win
```

## Organisation du code

```
app/                 l'application
  index.html         interface et logique (un seul fichier : bande, détection, exports…)
  main.js            processus principal Electron (fenêtres, fichiers, ffmpeg)
  preload.js         pont sécurisé entre l'interface et main.js
  vad/               détection des voix (modèle Silero + ONNX Runtime)
  bin/               ffmpeg (téléchargé, non versionné)
scripts/             construction (ffmpeg.mjs, build.mjs)
packaging/           installateur Mac, LISEZ-MOI
docs/                tableau des raccourcis
```

## Contribuer

Les retours de détecteurs, d'adaptateurs et d'ingénieurs du son sont les bienvenus : ouvrez une *issue* pour un bug ou une idée, ou une *pull request*. Merci de ne jamais joindre de vidéos, scripts ou fichiers de production de vos clients.

## Licence

MIT © 2026 Mathias-Yacine El Yazami El Hassani — voir [`LICENSE`](LICENSE). Composants tiers (dont FFmpeg, sous GPL v3) : voir [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).

---

## English summary

**DubCraft** is a free, open-source (MIT) rythmo band and dubbing detection tool for macOS (Apple Silicon) and Windows, built for French dubbing workflows. It displays scrolling dialogue on a rythmo band synced to video, lets you spot lines by keyboard or with offline voice-activity detection (Silero VAD), supports OFF / half-OFF marking, a VO reference track, per-project loops, and imports/exports CSV and Netflix TTAL dubbing scripts. **The interface is available in English and French** (it follows your system language; change it in Settings › Language). Shortcut sheet: [`docs/shortcuts.pdf`](docs/shortcuts.pdf).

**Install:** download the latest zip from **Releases**. Mac (Apple Silicon): in the `Mac` folder, open Terminal, type `sh ` (with the space), drag `Installer-Mac.command` into the window and press Enter (the app isn't signed by Apple; the script authorises it and copies it to Applications). Windows: `Windows` › `DubCraft-win32-x64` › `DubCraft.exe`.

Run from source with `npm install && npm start`; build with `npm run build`. Created by Mathias-Yacine El Yazami El Hassani.
