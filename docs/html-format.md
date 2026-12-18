# AI 演示实验室的 HTML 演示格式

本项目沿用三星堆文件的 `open-html-presentation` 标记，格式版本为 `1.0.0`。这是项目使用的文件约定，和播放器的版本号分别管理。文件扩展名仍为 `.html`。

## 从已有演示开始

1. 首次打开播放器会进入三星堆预览。在左下角「我的文件」可选择三星堆或橘乡智变。两个案例分别包含 3 页和 4 页。也可直接导入已有的单文件 HTML。
2. 一次选择多个 HTML 时，播放器会按文件列表顺序合并各文件中的页面。可以在「修改演示」调整顺序、名称和备注。
3. 点击「分享 → 导出离线演示」。得到的 HTML 含当前演示、备注和播放脚本，可以双击打开，也能再次导入。最近播放记录和另一份案例的内容不会写入文件。

[三星堆源模板](../examples/Sanxingdui.html.in) · [橘乡智变源模板](../examples/Citrus.html.in) · [下载已打包的完整 HTML](https://github.com/3037676975/ai-presentation-player/releases/latest)

## 播放器如何识别文件

| 文件中的内容 | 导入行为 |
| --- | --- |
| 普通自包含 HTML | 整个文件作为一个 16∶9 交互页面 |
| 只有描述信息 `#html-presentation-manifest` | 仍按单页导入，文件自身可以处理内部交互 |
| 有效的 `script#deck[type="application/json"]` | 按 `pages` 顺序创建缩略图、页码和可独立切换的页面 |
| 旧版本导出的无版本号 `#deck` | 兼容读取，重新导出后补充格式标记 |
| 不支持的格式或主版本 | 给出导入错误，保留当前演示 |

## 两段 JSON 的用途

第一段是文档描述。播放器和案例导出的标记如下。下方的 `pages` 数量、标题和交互状态应当和实际内容一致。

```html
<script id="html-presentation-manifest" type="application/json">
{
  "format": "open-html-presentation",
  "formatVersion": "1.0.0",
  "title": "三星堆·古蜀文明",
  "creator": "AI 演示实验室",
  "entry": "self-contained-html",
  "deckId": "deck",
  "packaging": {"singleFile": true, "assetsEmbedded": true, "externalRuntimeDependencies": []},
  "player": {"embedded": true},
  "content": {"pages": 3, "interactive": true, "supportsOffline": true}
}
</script>
```

第二段是实际导入的页面数据。它必须位于文档中独立的 `<script id="deck" type="application/json">` 标签内，标签内容为 JSON 对象。根对象字段如下。

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `format` | 字符串 | 新文件写入 `open-html-presentation` |
| `formatVersion` | 字符串 | 当前写入 `1.0.0`，播放器接受兼容的 1.x.y |
| `title` | 字符串 | 演示名称，导入单文件时优先显示此名称 |
| `pages` | 数组 | 1 至 200 个页面，按放映顺序排列 |

每个页面都需要以下字段。

| 字段 | 含义 |
| --- | --- |
| `kind` | `html` 表示交互页面，`image` 表示图片。早期内置页面类型仅用于兼容旧文件 |
| `name` | 侧栏与目录里的名称 |
| `ratio` | 有限正数，等于宽除以高。16∶9 写作 `1.7777777777777777` |
| `src` | HTML 页填写独立 HTML 字符串，图片页使用 PNG、JPEG、WebP 或 GIF 的 base64 数据 URI |
| `notes` | 可选字符串，备注只在预览界面显示，导出文件仍含此字段 |

用程序生成文件时，先序列化再把 JSON 中的 `<` 转义为 `\u003c`，避免页内脚本提前结束外层标签。以下代码适用于已有页面数据的导出器。

```js
const deck = {format: 'open-html-presentation', formatVersion: '1.0.0', title, pages};
const json = JSON.stringify(deck).replace(/</g, '\\u003c');
const payload = '<script id="deck" type="application/json">' + json + '<' + '/script>';
```

这两段 JSON 提供描述和数据。要支持直接双击播放，还要嵌入渲染逻辑。最简单的方法是将文件导入播放器，再用「分享」导出。完整生成逻辑见 [播放器导出代码](../src/player.js) 和 [案例打包程序](../examples/build.py)。

## 交互和离线约束

- HTML 页面与缩略图运行在仅允许脚本的隔离框架内。内嵌样式、内联脚本、图片、字体和音视频应随文件提供。相对路径、外部 CDN、联网接口和父窗口存储均不可依赖。
- 每页应能独立初始化，不要依赖前一页仍在运行。缩略图也会初始化页面，避免自动播放声音或在加载时触发翻页。
- 可用 `button`、带链接的 `a`、`role="button"` 或 `data-hotspot` 标识可点击区域。预览显示圆点，放映时默认隐藏，按 H 切换。隐藏圆点后原按钮仍可交互。
- 如有自定义缩放或画布交互，可给相应元素加上 `data-wheel-local`。播放器会把该区域的滚轮操作留给内容自身。
- 页内主动翻页可使用 `parent.postMessage({playerKey:'PageDown'}, '*')` 或 `PageUp`。播放器只接受当前展示框架发送的受支持的按键。自行接管方向键时请调用 `preventDefault()`，避免重复翻页。
- 文件批次最多 150 个文件、合计 100 MB。只打开可信内容。交互 HTML 可以执行内联脚本。

## 构建与核验

运行 `python build.py` 可同时生成 `dist/Player.html`、`examples/output/Sanxingdui.html` 和 `examples/output/Citrus.html`。三个文件都可离线使用。两个模板以资源占位符减少仓库中的重复数据，发布的 HTML 已展开全部资源。

[构建测试](../tests/examples.cjs) 会打开两个内置案例，再分别导入原始 HTML，检查缩略图、交互、放映和重新打开的页码。[Windows 启动测试](../tests/smoke.js) 还会核对导出文件的标记、页面数据和重新导入结果。
