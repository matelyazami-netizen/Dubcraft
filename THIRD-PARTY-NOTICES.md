# Composants tiers

DubCraft est publié sous licence MIT (voir `LICENSE`). Il s'appuie sur les composants suivants, chacun sous sa propre licence.

| Composant | Rôle dans DubCraft | Licence | Où |
|---|---|---|---|
| [Electron](https://www.electronjs.org/) 33 | Application de bureau Mac / Windows | MIT | téléchargé à la construction |
| [FFmpeg](https://ffmpeg.org/) 6.0, binaires [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) | Copies de lecture des vidéos (ProRes, MXF, MKV…), audio | **GNU GPL v3** | téléchargé à la construction dans `app/bin/` — pas dans ce dépôt |
| [Silero VAD](https://github.com/snakers4/silero-vad) | Détection des voix | MIT | `app/vad/silero_vad.onnx` |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.20.1 | Exécute le modèle Silero | MIT | `app/vad/ort*` |
| Dancing Script, Caveat, Inter, Oswald, Sofia Sans Condensed, Atkinson Hyperlegible Next, Nunito, Courier Prime, Kalam | Polices de la bande | SIL Open Font License 1.1 | intégrées dans `app/index.html` |
| Roboto Condensed | Police de la bande | Apache License 2.0 | intégrée dans `app/index.html` |

**FFmpeg est sous GPL v3.** Il n'est pas dans ce dépôt : il est téléchargé à la construction et livré à côté de l'application, comme programme séparé (DubCraft l'appelle en ligne de commande). Si vous distribuez une version construite de DubCraft, joignez `app/bin/LISEZ-MOI-ffmpeg.txt` et indiquez où obtenir le code source de FFmpeg (https://ffmpeg.org/download.html), comme le demande la GPL.

Les textes complets des licences Silero, ONNX Runtime et OFL sont dans `app/vad/`.
