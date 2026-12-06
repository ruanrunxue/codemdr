# codemdr

在浏览器学习本地开源代码仓。需要 Git 和 Node.js 24.12 或更新的 24.x 版本。

```sh
npm ci
npm start
```

打开终端打印的本机地址，在首页输入仓库链接并按 Enter。在弹窗中选择工作区绝对路径，确认下载位置。默认只取远端默认分支最新一次提交。学习记录默认保存在用户目录下的 `.codemdr`，可以通过 `CODEMDR_HOME` 指定其他位置。

运行 `npm run typecheck` 检查类型。浏览器测试运行 `npm test`，可用 `CHROMIUM_PATH` 指定 Chromium，或用 `npx playwright install chromium` 安装。

## 在浏览器学习

点击顶栏的模型选择器（首次显示「codemdr」），选择 ChatGPT 或其他 Pi 支持的登录方式，完成授权后选择可用模型。平台默认在自己的数据目录中管理 Pi 配置。设置 `PI_CODING_AGENT_DIR` 可以显式使用已有的 Pi 账号和模型配置。源码摘录会交给所选模型处理。

从项目概览开始，在侧栏的学习路线中选课。切换到「源码书」可阅读当前提交的篇、章、节目录和总览正文。Pi 使用 `textbook` 编排流程，由 `textbook-init` 登记教材项目，`textbook-outline` 编写全书设计与目录，`textbook-chapter` 按章撰写总览。三个阶段均使用 `tech-doc-style-chinese` 校对中文技术文风。重新打开时复用已保存的书稿。在底部输入框切换提问范围，按 Enter 发送，Shift+Enter 换行。点击引用或教学图会打开阅读面板，手机上全屏显示。选择流程图节点后可以追问该步骤，关闭面板回到原消息。重启后，从「最近学习」选择仓库即可续学。

界面采用 shadcn/ui 的 New York 组件和 Neutral 配色。项目概览图和源码流程图均由 draw.io 官方 MCP 在本地绘制。第一次构建会从 GitHub 和 npm 下载固定版本的 MCP 服务、浏览器查看器及其依赖。打开已有课程时会复用 SQLite 中的节点、源码引用和追问。点击「下载 draw.io 图」可在 draw.io 编辑器中继续编辑。[官方 MCP App Server](https://github.com/jgraph/drawio-mcp/tree/b7941af5541ba45edb72d6db164302294bf6cb40/mcp-app-server)

![在源码流程图中选中「跳过文件」，查看分支条件和对应源码行](docs/images/source-flow.png)

## 核对教学效果

自动回归使用真实 Git、SQLite、Pi SDK、CodeGraph 和浏览器。测试模型端点返回可复现的课程，分支问答需要成功执行只读工具并取得样例源码。验证真实模型的教学质量时，在浏览器选择自己的模型，导入一个含已知条件分支的小仓库。分别核对条件、两个去向、图中箭头与所引代码行，再切换课程并重启平台，核对同一知识点的追问是否保留。

已配置模型后，可设置 `CODEMDR_LIVE_PI_DIR` 为 Pi 配置目录，`CODEMDR_LIVE_MODEL` 为菜单中的完整模型名称（格式为 `provider / model`），执行 `npm run test:live`。该用例通过真实模型服务学习一个已知条件分支的 Git 样例，并核对工具返回的源码、节点追问和重启恢复。
