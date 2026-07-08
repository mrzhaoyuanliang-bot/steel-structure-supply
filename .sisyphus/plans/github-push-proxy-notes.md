# GitHub 推送代理排障记录

> 仅记录 GitHub 推送失败时的终端代理检查结论。

- 关联功能：无，通用开发环境排障
- 日期：2026-07-06

## 现象

- Chrome 可以打开 GitHub，但终端执行 `git push origin feature/inventory-v2` 失败。
- 早期报错包括 `Recv failure: Connection reset by peer` 和 `Failed to connect to github.com port 443`。
- 代理配置恢复后，推送报错变为 `fetch first`，说明网络已通，剩余是 Git 分支 ahead/behind 问题。

## 已验证

- 本机系统代理入口为 `127.0.0.1:7892`。
- 代理程序监听端口可用：`lsof -nP -iTCP:7892 -sTCP:LISTEN`。
- 使用代理访问 GitHub 成功：
  - `HTTPS_PROXY=http://127.0.0.1:7892 HTTP_PROXY=http://127.0.0.1:7892 curl -I --max-time 15 https://github.com`
- GitHub 专用 Git 代理配置已设置：
  - `git config --global http.https://github.com.proxy http://127.0.0.1:7892`
- 设置后 `git ls-remote --heads origin feature/inventory-v2` 成功。
- `gh auth status` 正常时，推送失败不一定是 `gh` 问题；先看网络和代理。

## 临时判断

- 以后如果终端推不上 GitHub，优先检查 Git 是否仍走正确的本机代理入口。
- 换代理节点通常不影响配置；只要代理软件本机端口仍是 `7892`，Git 配置继续有效。
- 若代理软件关闭、端口变化或新节点不稳定，推送仍可能失败。

## 后续动作

- 遇到 GitHub 推送失败时，先运行 `scutil --proxy` 查看系统代理端口。
- 若端口不是 `7892`，同步更新 Git 配置，例如：
  - `git config --global http.https://github.com.proxy http://127.0.0.1:新端口`
- 网络确认通后，如出现 `fetch first`，再处理 Git 分支同步：`git pull --rebase origin feature/inventory-v2`。
