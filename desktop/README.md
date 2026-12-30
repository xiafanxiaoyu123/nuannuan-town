# Windows 开发宿主

[项目首页](../README.md)　·　[构建步骤](../docs/BUILD.md)　·　[账号配置](../docs/ACCOUNT_SERVICE.md)

在仓库根目录安装依赖后执行 `npm run build:hosts`、`npm --prefix desktop ci` 和 `npm --prefix desktop start`。桌面端从 `app://game` 打开 `desktop/dist/` 里的游戏，使用本地版独立目录保存进度。每次修改前端后请重新生成宿主资源。

## 更新配置

默认使用随包资源。未配置清单地址时，客户端隐藏检查更新入口。自托管时将 `release-config.example.json` 复制为同目录的 `release-config.json`，使用自己的 HTTPS 服务。不要把签名私钥放进这个目录。

- `apiBase` 指向自己的账号服务。留空可以使用本机存档。
- `updateManifestUrl`、`updatePublicKeyFile` 与 `updatePublicKeyId` 分别指定清单、验证公钥文件和公钥标识。只应启用自己可验证的更新源。
- `freeResourceUpdates` 影响权益判断，不会关闭签名或文件完整性验证。

更新器将资源放入独立版本目录。应用启动时决定本次加载的覆盖版本，未覆盖的文件仍从随包目录读取。更新中断时请先保存进度和错误提示，再检查服务配置。
