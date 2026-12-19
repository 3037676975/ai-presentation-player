### v0.4.2 更新

- 新增 [mtx-decompressor 1.9.0](https://github.com/ChristopherVR/mtx-decompressor)（MPL-2.0），支持读取部分 PPTX 内嵌 EOT 字体，预览、放映和导出 HTML 共用。
- 修复组合内文字和描边放大、组合填色丢失、水平或垂直线消失、段落行距重复计算及空行影响后续字号的问题。
- 请重新导入原始 PPTX。导出 HTML 包含演示字体数据，请确认授权后再分发。

### 独立播放 PPTX

本版没有 Office 自动化接口，无需安装或启动 PowerPoint、WPS、LibreOffice，也无需上传演示文件。两款 EXE 内置同一套 PPTXjs 渲染代码，文字和矢量图形随窗口缩放。

- 改进主题、母版与版式背景，处理中文字体、字重、组合缩放、图片裁切和透明度。
- 从旧版升级后，请重新导入原始 .pptx。最近播放里旧的静态图片无法自动恢复成新版渲染结果。
- PPTX 为静态放映。缺失的字体会被替换，复杂图表、特殊图形和排版可能有差异。暂不还原 PPTX 原生动画、音视频或宏。遇到部分不兼容页面会提示使用简化预览。

### 下载选择

- **AI-Presentation-Player-Lite.exe** 轻量版，直接导入自己的演示，不附带两套案例。支持拖放、最近播放、画笔、滚轮翻页、导出 HTML 等功能。
- **AI-Presentation-Player.exe** 完整版，内置三星堆和橘乡智变。首次启动自动进入三星堆。两个版本分别保留最近播放记录。
- Windows 10 / 11 x64 需要 .NET Framework 4.8 与 Edge WebView2 运行时。程序未签名，请核对 SHA256SUMS.txt。也可用新版 Chrome 或 Edge 打开 Player.html。

### 三星堆

三页统一适配 16∶9 放映。调整封面、副标题、正文、牌匾与馆名位置，修复文字压住面具、底部背景重复、数据与说明重叠。单独下载 Sanxingdui.html 和 Citrus.html 可在浏览器中播放，或导入任一版本。
