#!/usr/bin/env bash
# ============================================================
#  618 数字孪生大屏 - 父目录便捷启动 (Git Bash / WSL / macOS)
#  从 618Documents/ 运行：./start-frontend.sh  或  bash start-frontend.sh
# ============================================================

set -e

# 切到脚本所在目录，再进入子项目
cd "$(dirname "$0")/digital-twin-dashboard"

if [ ! -f "package.json" ]; then
    echo
    echo -e "\033[0;31m[X] 未找到 package.json，请确认目录结构\033[0m"
    echo "    当前目录: $(pwd)"
    echo "    期望: .../618Documents/digital-twin-dashboard/"
    exit 1
fi

# 颜色
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo
echo -e "${BLUE}============================================================${NC}"
echo -e "${BLUE}  618 数字孪生大屏 - 前端开发服务${NC}"
echo -e "${BLUE}  Vue 3 + TypeScript + Vite${NC}"
echo -e "${BLUE}============================================================${NC}"
echo

# ---------- 1. 检查 Node.js ----------
if ! command -v node &> /dev/null; then
    echo -e "${RED}[X] 未检测到 Node.js，请先安装 Node.js 18+${NC}"
    echo "    下载地址: https://nodejs.org/"
    exit 1
fi
NODE_VER=$(node -v)
echo -e "${GREEN}[OK]${NC} Node.js 版本: $NODE_VER"

# ---------- 2. 检查 npm ----------
if ! command -v npm &> /dev/null; then
    echo -e "${RED}[X] 未检测到 npm，请安装 Node.js 后重试${NC}"
    exit 1
fi
echo -e "${GREEN}[OK]${NC} npm 已就绪"

# ---------- 3. 安装依赖 ----------
if [ ! -d "node_modules" ]; then
    echo
    echo -e "${YELLOW}[*] 首次运行，正在安装依赖（可能需要 1-3 分钟）...${NC}"
    npm install
    echo -e "${GREEN}[OK]${NC} 依赖安装完成"
else
    echo -e "${GREEN}[OK]${NC} 依赖已存在 (node_modules)"
fi

# ---------- 4. 启动开发服务 ----------
echo
echo -e "${BLUE}============================================================${NC}"
echo -e "${BLUE}  正在启动 Vite 开发服务器...${NC}"
echo -e "${BLUE}  按 Ctrl+C 可停止${NC}"
echo -e "${BLUE}============================================================${NC}"
echo

# 后台延时打开浏览器
(
    sleep 4
    URL="http://localhost:5173"
    if command -v start &> /dev/null; then
        start "$URL" 2>/dev/null
    elif command -v open &> /dev/null; then
        open "$URL" 2>/dev/null
    elif command -v xdg-open &> /dev/null; then
        xdg-open "$URL" 2>/dev/null
    fi
) &

npm run dev
