# codemdr

在浏览器学习本地开源代码仓。需要 Git 和 Node.js 24.12 或更新的 24.x 版本。

```sh
npm ci
npm start
```

打开终端打印的本机地址，输入仓库链接和工作区绝对路径，确认下载位置。默认只取远端默认分支最新一次提交。学习记录默认保存在用户目录下的 `.codemdr`，可以通过 `CODEMDR_HOME` 指定其他位置。

运行 `npm run typecheck` 检查类型。浏览器测试运行 `npm test`，可用 `CHROMIUM_PATH` 指定 Chromium，或用 `npx playwright install chromium` 安装。
