#!/bin/zsh
cd "${0:A:h}"
STUDIO_NODE="${STUDIO_NODE:-$(command -v node)}"
STUDIO_FALLBACK="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"
if [[ -x "$STUDIO_FALLBACK" && ( -z "$STUDIO_NODE" || "$STUDIO_NODE" == *ChatGPT.app* ) ]]; then STUDIO_NODE="$STUDIO_FALLBACK"; fi
if [[ -z "$STUDIO_NODE" ]]; then print '请先安装 Node.js 24。'; read -k 1; exit 1; fi
print '造景 Studio：启动后请打开 http://127.0.0.1:5173'
"$STUDIO_NODE" scripts/dev.mjs
read -k 1 '?服务已停止，按任意键关闭。'
