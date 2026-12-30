# Third-party notices

The repository's MIT license applies to original contributions that its contributors are entitled to license. It does not replace third-party licenses or grant rights to third-party characters, trademarks, names, or other protected material.

## Character and franchise material

This is an unofficial fan project. Nikki (暖暖), Momo (大喵), and related franchise names and character designs involve rights held by Papergames and/or their respective owners. No affiliation, endorsement, or permission from those owners is claimed. The source-code license grants no license to those third-party rights. See the Chinese explanation in [README.md](README.md).

The game renders its scenes using programmatic geometry. The screenshots in this repository were taken from the game using local demonstration saves and the in-game camera. They do not grant separate rights to the depicted character designs.

Some source comments retain links to official character or costume reference pages to identify the inspiration for the programmatic designs. Those links are citations only: they do not grant permission to copy official artwork, and the linked official images have not been downloaded or bundled in this repository.

## Audio

The game uses embedded interaction samples and scene music created with Sound, with playback and mixing handled by game code. The audio in `js/core/sound-bank.js` accompanies the game. The code license does not grant a separate license to use the audio as a music or sample library. Character dialogue is presented as text. No recorded or synthesized character voice collection is distributed here.

## Smiley Sans

The game ships the original WOFF2 font from [Smiley Sans 2.0.1](https://github.com/atelier-anchor/smiley-sans/releases/tag/v2.0.1), stored under the project's asset filename. Copyright (c) 2022--2024, atelierAnchor. The Reserved Font Names are Smiley and 得意黑. See the [SIL Open Font License 1.1 and copyright notice](assets/fonts/OFL.txt). The game also shows the text in Settings under 关于游戏与版本.

## Online rooms

The browser module is built from the pinned `trtc-sdk-v5` npm package. Its metadata lists Tencent Cloud Client R&D Center as author and ISC as license. The package, service, trademarks and embedded components retain their respective terms. The client module does not provide credentials for the hosted service. See [TRTC details](docs/licenses/TRTC.md) and the [server-side signature library notice](docs/licenses/tls-sig-api-v2-MIT.txt).

## Three.js

- Package: `three`
- Locked version: `0.170.0`
- Project: <https://github.com/mrdoob/three.js>
- License: MIT

`npm ci` installs the complete upstream license at `node_modules/three/LICENSE`. A copy is included in [docs/licenses/THREE-MIT.txt](docs/licenses/THREE-MIT.txt), and can also be read in the game settings.

```text
The MIT License

Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Optional native build dependencies

The following direct dependencies are declared by the native projects. Their own lockfiles record the exact versions and transitive dependencies. Their licenses are installed with the packages; keep the upstream notices when redistributing native binaries.

| Package / project | License | Source |
| --- | --- | --- |
| Electron | MIT, plus notices for bundled Chromium and other components | <https://github.com/electron/electron> |
| `@electron/packager` | BSD-2-Clause | <https://github.com/electron/packager> |
| `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` | MIT | <https://github.com/ionic-team/capacitor> |
| Gradle wrapper / Gradle | Apache-2.0 | <https://github.com/gradle/gradle> |
| Python runtime in Windows portable entry | PSF License and included component notices | <https://www.python.org/> |
| PyInstaller bootloader | GPL with the bootloader exception | <https://pyinstaller.org/en/stable/license.html> |

Android SDK, AndroidX, Android Gradle Plugin, and other dependencies are fetched by the Android toolchain and retain their respective licenses. This short inventory is not a replacement for the full notices of a packaged application. Electron builds include their upstream `LICENSE` and `LICENSES.chromium.html`; retain these with any redistributed runtime.

The Gradle 8.14.3 license and notices accompanying the included wrapper are preserved in [GRADLE-LICENSE.txt](docs/licenses/GRADLE-LICENSE.txt) and [GRADLE-NOTICE.txt](docs/licenses/GRADLE-NOTICE.txt).

The Windows portable entry bundles its Python runtime. Packaged builds include `launcher-LICENSES.txt` with the Python license and PyInstaller's full license/exception. Keep this file when redistributing the Windows package.