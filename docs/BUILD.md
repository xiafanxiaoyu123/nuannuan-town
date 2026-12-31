# 从源码运行 4.1.1

[返回首页](../README.md)　·　[账号与联机](ACCOUNT_SERVICE.md)　·　[玩家下载](https://github.com/xiafanxiaoyu123/nuannuan-town/releases/tag/v4.1.1)

想直接玩可以用 Release 的安装包。这里介绍开发用的本地版。它有独立的应用标识和数据目录，默认不连接玩家版账号、支付和资源更新服务。构建结果与玩家包的哈希不同。

## 浏览器中运行

使用 Node.js 24 或更高版本和随附的 npm。第一次安装会下载依赖。请在有写权限的新目录中执行命令。Windows 推荐较短的英文路径，便于后续编译 Android。

```sh
git clone --branch v4.1.1 --depth 1 https://github.com/xiafanxiaoyu123/nuannuan-town.git
cd nuannuan-town
npm ci
npm test
npm start
```

在浏览器打开 [本地小镇](http://127.0.0.1:5173/)。在这个开发地址默认进入自由试玩。需要体验常规进度或本机账号时，打开 [常规模式](http://127.0.0.1:5173/?sandbox=0)。试玩和常规进度使用不同的存档。停止服务按 Ctrl+C。

服务首次启动会创建 SQLite 数据文件。开始前请确认没有继承其他环境的数据库、管理员或支付配置。若要指定自己的测试目录，请参阅[账号服务说明](ACCOUNT_SERVICE.md)。根目录的 `launch.bat` 可在 Windows 安装完依赖后启动同一服务。

## 构建游戏

额外安装 Python 3.12，确保 Windows 可运行 `python`，其他平台可运行 `python3`。也可将 `PYTHON` 指向解释器的绝对路径。

| 命令 | 结果 |
| --- | --- |
| `npm run check` | 生成 TRTC 模块，检查版本、原生应用标识、依赖关系和 Node 脚本语法 |
| `npm test` | 先执行检查，再测试存档、玩法检索、离线模式及使用临时数据库的本机服务 |
| `npm run test:game` | 用内存测试存档运行 19 组专项检查，覆盖家具摆放、场景、判分、存档、大喵应援与抽签等。试玩隔离检查会写入并覆盖 `output/local-play-isolation/report.json`。Node 的 VM 模块可能显示实验功能提示 |
| `npm run build` | 先运行测试，再生成 ESM、网页单文件和可自托管的静态网页，按清单逐个核对文件 |
| `npm run build:hosts` | 额外把 ESM 资源放入 Android 需要的 `dist/` 和桌面端的 `desktop/dist/` |

构建完成会打印 `Local build` 所在目录，每次写入新的 `output/build-…/`。其中 `esm/` 是原生宿主加载的资源，`web/` 里有可直接打开的单文件和独立的 `site/`。自托管静态网页时请一起保留 `web/site/` 里的入口、资源清单、服务工作线程和带哈希的文件，入口是 `play.html`。根目录 `index.html` 是开发入口，需通过服务访问。

运行 `build:hosts` 前，请关闭占用旧目录的应用，并备份自行添加的文件。非空的生成目录中若缺少 `build-manifest.json`，构建会停止。若有清单，整个旧目录都会移到本次构建的 `previous/` 下，包括你加进去的文件。游戏资源请改 `js/`、`css/`、`assets/` 与根入口，然后重新构建。

玩家版和从源码构建的本地版使用各自的应用标识与默认存档目录。两版手动导出的照片可能保存在系统的同一个「暖暖的方块小镇」相册。

## Windows 桌面端

在项目根目录执行。桌面依赖安装时需要能下载 Electron。

```sh
npm run build:hosts
npm --prefix desktop ci
npm --prefix desktop start
```

桌面端使用 `app://game` 加载本机资源。开发版应用名为 `nikki-block-town-local`。没配置更新源时不会显示检查更新按钮。自托管账号使用 `desktop/release-config.example.json` 中的字段，详见[账号与联机](ACCOUNT_SERVICE.md)。不要把服务端凭据放进这个文件。

上面启动的是开发宿主。Release 的 Windows x64 下载已包含运行时和便携启动器，使用时请完整解压并保留运行库和许可文件。自行研究便携启动器时另需 Python 3.12 或更高版本和 `requirements-windows-build.txt` 中的依赖。

## Android 本地版

准备 JDK 21、Android SDK Platform 36、Build Tools 36、Platform Tools，设置好 `JAVA_HOME` 和 `ANDROID_HOME`。使用工程中的 Gradle 8.14.3 wrapper。首次编译需要访问 Gradle、Google Maven 和 Maven Central。应用支持 API 24 起的系统，横屏运行。

```sh
npm run build:hosts
cd apk
npm ci
npx --no-install cap sync android
cd android
```

在 Windows PowerShell 中执行

```powershell
.\gradlew.bat :app:assembleDebug
```

在 macOS 或 Linux 中执行

```sh
./gradlew :app:assembleDebug
```

输出为 `apk/android/app/build/outputs/apk/debug/app-debug.apk`。本地版显示为「暖暖的方块小镇（本地版）」，应用 ID 是 `com.nikkitown.blocktown.local`，由本机 Android 调试证书签名。它与 Release 玩家版分开安装，也不能替代玩家版进行覆盖升级。保留 Java 包和 Gradle namespace 对应的源码路径。首次构建和修改网页资源后都要同步 Capacitor。

## 常见问题

- **找不到 TRTC 或 Three.js**　先在根目录执行 `npm ci` 和 `npm run vendor`。这两个原始依赖由 npm 锁文件确定。
- **在手机上看到旋转提示**　把设备横过来。竖屏期间会暂停游戏输入。
- **两次打开看到不同进度**　先对照当前账号、试玩状态、存档位、协议、地址和端口。浏览器对不同来源使用独立存储，建议先导出备份再切换。
- **刚改完源码，宿主还是旧画面**　执行 `npm run build:hosts`。Android 还需重新执行 `cap sync android` 和编译。
