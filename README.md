# AI 演示实验室 · Windows 播放器

面向讲解与现场放映的轻量桌面程序。双击打开，导入自包含 HTML、图片或 PPTX，直接从当前页放映。从「我的文件」继续上次的放映，或直接打开原版三星堆与橘乡智变 HTML 案例。

[下载轻量版 EXE](https://github.com/3037676975/ai-presentation-player/releases/latest/download/AI-Presentation-Player-Lite.exe) · [下载含案例的完整版 EXE](https://github.com/3037676975/ai-presentation-player/releases/latest/download/AI-Presentation-Player.exe) · [HTML 演示格式 1.0.0](docs/html-format.md) · [查看构建记录](https://github.com/3037676975/ai-presentation-player/actions)

## v0.5.1 · 修改模式 UI 预览

在画布左上角切换 **预览 / 修改**。预览保留大画面和翻页工具栏。修改时，画布下方出现会话框。点「开始放映」直接展示当前演示，不显示草稿。

- **视觉设计**　选择本机参考图，输入希望调整的画面内容。
- **交互动画**　记录 HTML 复刻、点击交互或动画要求。两种模式按页分别保留输入。
- **页面管理**　点击缩略图跳转，或点「编辑页面与备注」更名、排序、替换和删除页面。
- **界面预览阶段**　右下角箭头只保存本次会话的草稿，每页每种模式最多 10 条。范围选择只记录意图。草稿和参考图不写入导出文件，重新打开演示后不保留。语音识别、AI 生图、HTML 复刻与动画生成尚未接入。不会录音或上传素材。

### 三种界面设计稿

以下是设计参考图，语音波形与生成结果用于展示规划，实际功能以本版说明为准。点击图片可查看原图。

| 预览 | 修改 · 视觉设计 | 修改 · 交互动画 |
| --- | --- | --- |
| [![预览](docs/ui-preview.png)](docs/ui-preview.png) | [![视觉设计](docs/ui-visual.png)](docs/ui-visual.png) | [![交互动画](docs/ui-motion.png)](docs/ui-motion.png) |

<details><summary>轻量版的拖入区和最近播放</summary>

![轻量版的拖入区和最近播放](docs/lite.png)

</details>


### v0.5.0 放映与演讲

- 放映时右键打开精简菜单，可跳回上次查看页、打开目录、局部放大、黑白屏、使用激光笔、画笔和橡皮擦。放大后移动鼠标查看细节，单击恢复。
- 右键选择「演示者视图」或按 Alt + F5。Windows 扩展桌面下主屏显示讲者窗口，副屏供观众观看。可交换屏幕。讲者窗口预览当前页和下一页，显示备注与计时。交互页面预览不镜像实时交互状态。
- 单屏演练会在当前显示器显示备注。复制投影时不要开启。网页版仅支持单屏演练。双屏场景尚未在物理投影设备上验证，请提前试放。
- 支持导入 PPTX 讲者备注正文。旧记录请重新导入。导出的 HTML 包含备注，公开分享前请检查内容。
- 优化相邻页预加载、重复切页缓存和内嵌字体复用。首次跳到未缓存的大图页面仍需等待，准备期间尽可能保留上一页。


## 启动

**轻量版** `AI-Presentation-Player-Lite.exe` 打开即显示文件导入区，不内置案例资源。**完整版** `AI-Presentation-Player.exe` 包含两套交互案例。两版使用同一套独立渲染器，各自保留最近播放记录，均无需安装 PowerPoint、WPS 或 LibreOffice。

在 Windows 10 / 11 **64 位 x64** 上双击运行。程序使用 .NET Framework 4.8 和 [Microsoft Edge WebView2 Evergreen 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。缺少运行时的电脑需先安装。没有代码签名，请从本仓库下载并核对同一版本的 SHA256SUMS.txt。

可单独下载 [Player.html](https://github.com/3037676975/ai-presentation-player/releases/latest/download/Player.html)，使用新版 Edge 或 Chrome 打开。网页版本随附两个案例与界面资源，播放器无需登录或在线服务。

## 我的文件

轻量版和完整版每次启动都会短暂显示 Logo。首次打开完整版自动进入「三星堆·古蜀文明」第一页预览。按任意键或点击可跳过动画，开启系统减少动态效果时直接进入预览。之后启动默认进入「我的文件」，可查看「最近播放」和「演示案例」。在预览页点击左下角「我的文件」返回，点「返回预览」可继续查看当前演示。

- **最近播放** 只记录开始放映的演示。点击记录会打开上次放映的页面，按 Shift + F5 继续。最多保留 20 条，重复播放同一份文件会更新位置。导入的文件按文件名和内容区分。
- **本机副本** 在播放器本地保存。移动原文件后仍可继续查看。原文件有更新时请重新导入。移除或清空记录会删除相应的缓存副本，不会删除原文件和内置案例。重要修改请另存为 HTML。
- **隐私和存储** 播放记录不上传，也不会随分享文件导出。Windows 版与浏览器版分别存储。清理本机应用数据、清除站点数据或使用隐私浏览可能丢失记录。空间不足时会提示部分记录仅在本次会话中可用。早期版本没有保存的记录无法追溯。

![完整版的最近播放和两个内置案例](docs/recent.png)

## 两个互动案例

在「我的文件」点击案例卡片即可进入预览。两份演示均已内置在完整版 EXE 和网页版中。预览和放映直接渲染 HTML 复刻层，保留可交互的文字和图像。独立案例文件保留「原稿」对照功能。侧栏会给页名预留一行空间，超长页名悬停可查看全文。

在 [发布页](https://github.com/3037676975/ai-presentation-player/releases/latest) 下载 Sanxingdui.html（三星堆 · 古蜀文明，3 页）或 Citrus.html（橘乡智变，4 页）。将文件拖入播放器即可翻页和点击互动。运行 `python examples/build.py` 可从仓库模板与资源生成两个独立 HTML 文件，输出到 `examples/output/`。

[下载三星堆](https://github.com/3037676975/ai-presentation-player/releases/latest/download/Sanxingdui.html) · [下载橘乡智变](https://github.com/3037676975/ai-presentation-player/releases/latest/download/Citrus.html)

![三星堆第二页全屏放映效果](docs/sanxingdui.png)

## 快速上手

1. 点击「导入演示」或将文件拖入窗口。多选图片、独立的 HTML 文件可组成多页演示。「更多 → 追加页面」可继续添加。
2. 点击缩略图、页面管理或底部箭头预览。点击「交互」可显示或隐藏绿色圆点。点击圆点可触发对应按钮。「全屏预览」保留工作区。「开始放映」从当前页进入纯画面，默认隐藏交互圆点，按 H 切换，按 Esc 退出。
3. 「页面管理 → 编辑页面与备注」可改演示名和页名，前后移页、替换、删除或写备注。点击「应用修改」更新当前演示，点击「取消」可放弃草稿。另存为 HTML 可保存到磁盘。导出的文件包含备注与脚本，分享前请确认内容。
4. 放映时点击画面左侧返回，其他位置前进。放映时隐藏底部翻页键和页码。交互 HTML 可自行处理鼠标事件，使用滚轮、方向键或空格翻页，按 Esc 退出。自动放映每 6 秒翻页，到末页时停止。

| 快捷键 | 功能 |
| --- | --- |
| Ctrl + O / Ctrl + S | 导入 / 导出 |
| 滚轮向下 / 向上 | 鼠标停在预览或放映画面上时翻到下一页 / 上一页 |
| →、↓、PageDown、空格、Enter、N | 下一页 |
| ←、↑、PageUp、退格、P | 上一页 |
| Home / End | 首页 / 末页 |
| F5 / Shift + F5 | 从第一页放映 / 从当前页放映 |
| 数字后按 Enter | 直接跳到指定页 |
| B / W | 黑屏 / 白屏，再按一次或点击恢复 |
| Ctrl + P / Ctrl + A | 红色画笔 / 恢复指针 |
| E | 清除当前页的笔迹 |
| Esc | 退出放映 |
| H | 显示或隐藏交互圆点 |
| G / ? | 目录 / 指南 |

在放映模式中可以使用页码跳转、临时遮屏和画笔。切换页面会保留笔迹，退出放映时清除，不写入导出的文件。鼠标停在目录、弹窗和页面内的滚动区域时可直接滚动内容。

## HTML 演示格式

我们沿用三星堆 HTML 的 `open-html-presentation` 格式标记。格式版本为 `1.0.0`，两个案例和播放器新导出的文件都使用此标记。普通 HTML 可直接作为一页导入，多页文件用 `#deck` 提供页序和页面内容。

**[阅读文件结构、字段、交互与离线打包说明](docs/html-format.md)**

## 格式范围

- 普通 HTML 文件作为一张交互页面嵌入，支持内联 CSS、JavaScript 和数据 URI。依赖相对目录、外链资源、网络请求或本地存储的网页可能不完整。请使用可信文件。播放器导出的 HTML 可以重新导入继续编排。
- 图片支持 PNG、JPEG、WebP 与 GIF。
- PPTX 使用内嵌 [PPTXjs](https://github.com/meshesha/PPTXjs) 按原稿页序离线生成 HTML 与 SVG。使用 [mtx-decompressor 1.9.0](https://github.com/ChristopherVR/mtx-decompressor)（MPL-2.0）读取部分嵌入式 EOT 字体。导出的 HTML 可能包含字体数据，分发前请确认授权。支持母版与版式背景、中文字体与字重、组合缩放、内嵌图片裁切和透明度。可将结果另存为自包含 HTML。部分不兼容页面会自动使用简化预览并提示。**从旧版升级后，请重新导入原始 PPTX**，旧记录保存的图片不会自行更新。
- PPTX 为静态放映，不写回原稿，不执行宏。缺少原字体时会使用替代字体，图表、特殊形状和复杂文本排版可能有差异。暂不还原 PPTX 原生动画和音视频。自包含 HTML 演示继续支持交互。
- 一次导入最多 150 个文件，合计 100 MB，单个演示最多 200 页。PPTX 另有限制，详见 `src/pptx.js`。
- Windows 首次运行会在 `%LOCALAPPDATA%\AIPresentationLab\Player` 下缓存内置程序资源和 WebView2 配置。导入的内容由本机处理，分享会生成文件，不会自动上传。

## 从源码构建

Windows x64 环境需 Python 3、Node.js 20+、npm、NuGet CLI、.NET Framework 4.8 和 WebView2。先将 Python 及 NuGet CLI 加入 PATH，随后在 PowerShell 中执行

```powershell
.\windows\build.ps1
.\tests\windows.ps1
```

两款程序位于 `dist`。构建时使用锁定版本的 npm 依赖，仅读取并打包 PPTX 渲染模块，运行时不依赖 Node.js。构建脚本获取指定版本的 Microsoft WebView2 SDK，内嵌托管程序集与 x64 Loader，并随构建输出提供 SDK 许可文本。

仅构建离线页面时，安装 Python 3 和 Node.js，执行 `npm ci --ignore-scripts` 和 `python build.py`。界面、交互和 PPTX 解析代码在 `src`，Windows 宿主在 `windows`。仓库的 Windows Server 2022 工作流会执行编译和原生启动测试，检查内置页面、交互、放映模式、导入、导出和 PPTX 页序、母版透明度、字体、图片裁切与组合缩放。尚未在 Windows 10、11 桌面系统分别进行人工验收。

## 素材与许可

示例画面与标识取自本项目的设计稿。代码及素材未另行授予开源许可。依赖的 @meshesha/pptxjs 2.0.0 与 fflate 0.8.4 使用 MIT 许可，相关版权和许可文本已随代码嵌入两个程序及 HTML 文件。Microsoft Edge WebView2 SDK 遵循其随附许可。
