# GitHub Pages 发布配置

这是纯静态项目介绍页，不包含 API Key、运行记录或生图后端。

在仓库 Settings → Pages 中：

- Source：Deploy from a branch
- Branch：main
- Folder：/docs

保存后，项目站点将发布在 GitHub 返回的 Pages URL。所有页面资源使用相对路径，可直接在仓库子路径运行。页面源码按钮会根据 Pages 域名和仓库路径指向对应仓库。

如使用 GitHub CLI，可执行：

```sh
gh api --method POST repos/OWNER/REPO/pages \
  -f 'source[branch]=main' -f 'source[path]=/docs'
```

如果 Pages 已启用，更新发布源应使用 PUT。用 `gh api repos/OWNER/REPO/pages` 读取实际返回的 `html_url`，并等待构建状态为 built 后访问验证。

GitHub Pages 无法运行本项目的 Node 生图后端。使用生成界面请在本地运行项目，并在「API 设置」填入自己的密钥。
