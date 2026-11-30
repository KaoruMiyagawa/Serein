# Serein · 沉沦

<p align="center">
  <strong>中文</strong> | <a href="./README.en.md">English</a>
</p>

> 沉沦 —— 一个只属于两个人的私密情侣日常空间。

Serein 是一个面向情侣的私人 Web / PWA 应用，强调简洁、私密、温柔、无广告和低打扰。它用于记录两个人的日常打卡与寄语、今日心情、重要纪念日、图文回忆时间线与私密实时聊天。

这是一个真实长期使用的个人项目，不以商业化为目标。

## 产品定位

- **简洁**：只保留情侣真正需要的内容，无社区、无推荐、无广告
- **私密**：JWT 认证 + 情侣空间隔离，回忆照片走受保护鉴权接口，仅空间成员可读
- **温柔**：雾感暖白 × 私人手账感设计，支持随清晨 / 午后 / 傍晚 / 深夜暖黑自动流转的时段氛围
- **移动优先**：原生支持 PWA（可添加到手机主屏幕全屏使用），同时兼容电脑浏览器

## 核心功能

### 账号与情侣空间
- 手机号 / 邮箱注册与登录（scrypt 密码哈希 + JWT 认证）
- 创建情侣空间，通过 6 位邀请码绑定另一半（空间限两人）
- 个人昵称、空间名称、邀请码复制/刷新与密码修改

### 今日首页
- 顶部双人连接胶囊：一眼查看彼此当日心情与小状态
- 动态时段问候语与四套空间氛围（自动 / 清晨 / 午后 / 傍晚 / 深夜暖黑）
- 仪式感今日共同打卡：支持填写/修改当日打卡寄语，双方共同完成时触发微光动效
- 一键情绪徽章与短备注同步

### 记录与回忆
- 杂志封面式相伴天数统计
- 重要纪念日列表：支持新增、编辑与删除
- 垂直回忆时间线：支持文字与照片回忆、**按月份筛选**、编辑、删除及点击全屏大图预览
- 悬浮「记一笔」按钮 + 底部抽屉表单，主界面保持清爽无表单堆砌

### 私密实时聊天
- 基于 **WebSocket** 的实时双向推送与在线状态提示（断线自动重连，并保留轮询兜底）
- 正序聊天流、自动滚底、时间戳格式化与未读消息红点提示

### 互动像素小猫吉祥物
- 锐利像素风陶土坐姿小猫（`crispEdges` 无模糊缩放）
- 支持手指/鼠标自由拖拽并自动贴边停靠，不遮挡内容
- 状态联动：点击 Q 弹互动、打卡/发消息/写回忆开心跳起冒像素爱心、收到未读消息举起像素小信封、深夜模式闭眼打盹

## 技术栈

### 前端
- React 19 + TypeScript + Vite 8
- 原生 CSS 变量多氛围主题系统
- PWA（`manifest.webmanifest` + 网络优先 `sw.js` + iOS/Android 专属图标）

### 后端
- Python + FastAPI + Uvicorn + WebSockets
- SQLAlchemy 2.x（支持 MySQL 与本地 SQLite）
- JWT (`python-jose`) + `hashlib.scrypt` 随机盐值密码哈希

## 项目结构

```text
.
├── backend/
│   ├── main.py              # FastAPI 接口、图片鉴权与 WebSocket 实时通道
│   ├── models.py            # 数据库模型（用户、空间、打卡、心情、纪念日、回忆、留言）
│   ├── schemas.py           # Pydantic 请求与响应模型（UTC ISO-8601 序列化）
│   ├── database.py          # 数据库连接（兼容 MySQL 与 SQLite）
│   ├── auth.py              # JWT 签发与校验（复用给 HTTP 与 WebSocket）
│   ├── security.py          # scrypt 密码哈希与校验
│   ├── seed_dev.py          # 本地开发测试账号初始化脚本
│   ├── requirements.txt     # Python 依赖清单
│   ├── .env.example         # 后端环境变量示例
│   └── uploads/memories/    # 本地存储的回忆图片（仅经鉴权接口访问）
├── frontend/
│   ├── index.html           # 页面入口与 PWA / iOS 图标声明
│   ├── vercel.json          # Vercel SPA 路由重写配置
│   ├── .env.example         # 前端环境变量示例
│   ├── public/
│   │   ├── manifest.webmanifest
│   │   ├── sw.js            # 网络优先 Service Worker
│   │   ├── serein-icon.svg
│   │   ├── apple-touch-icon.png
│   │   ├── serein-icon-192.png
│   │   └── serein-icon-512.png
│   └── src/
│       ├── App.tsx          # 应用主状态、WebSocket 连接与导航
│       ├── App.css          # 四时段氛围主题与全局样式
│       ├── api.ts           # API / WebSocket 工具与时间格式化
│       ├── types.ts         # 共享 TypeScript 类型定义
│       ├── Pet.tsx / Pet.css # 可拖拽贴边的像素小猫组件
│       └── components/
│           ├── AuthView.tsx   # 登录、注册与空间绑定页
│           ├── TodayTab.tsx   # 今日首页（打卡寄语、心情徽章）
│           ├── RecordsTab.tsx # 纪念日、回忆时间线、按月筛选与底部抽屉
│           ├── ChatTab.tsx    # WebSocket 实时私密聊天室
│           ├── MeTab.tsx      # 个人资料、邀请码、氛围切换与账号设置
│           └── AuthImage.tsx  # 带 JWT 鉴权的私密图片加载组件
├── render.yaml              # Render 后端 Blueprint 一键部署配置
├── run-backend.sh           # Linux/macOS/WSL 后端快捷启动脚本
└── README.md
```

## 本地运行

### 1. 启动后端

```bash
cd backend
cp .env.example .env
```

在 `backend/.env` 中配置 `DATABASE_URL`（如 MySQL 连接串或本地调试用 `sqlite:///./serein.db`）、`SECRET_KEY` 以及可选的 `CORS_ORIGINS`（多个前端地址用英文逗号分隔）。

```bash
python -m venv .venv
source .venv/bin/activate  # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

- 后端地址：<http://127.0.0.1:8000>
- 接口文档：<http://127.0.0.1:8000/docs>

### 2. 启动前端

可选复制 `frontend/.env.example` 为 `frontend/.env.local` 并设置 `VITE_API_BASE_URL`（未配置时默认指向当前主机的 `8000` 端口，方便局域网手机调试）：

```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```

- 前端地址：<http://localhost:5173>

## 线上部署（Render 免费体验方案）

仓库已内置 [render.yaml](render.yaml) 和 [frontend/vercel.json](frontend/vercel.json)：

1. **后端（Render Web Service）**：在 Render 新建 Blueprint 导入本仓库，设置 `CORS_ORIGINS` 为前端域名，部署后获得后端地址。
2. **前端（Render Static Site 或 Vercel）**：
   - Root Directory：`frontend`
   - Build Command：`npm install && npm run build`
   - Publish Directory：`dist`
   - 环境变量：`VITE_API_BASE_URL=<你的后端地址>`（末尾不加 `/`）
   - SPA 重写规则：`/*` → `/index.html`
3. 手机浏览器打开前端 HTTPS 网址后，选择「添加到主屏幕」即可作为独立 PWA 使用。

> 如需长期稳定保存大量照片与数据，建议将后端迁至带持久化磁盘的云服务器或挂载 MySQL + 对象存储（如 Cloudflare R2），并定期备份数据库。

## 隐私说明

本项目仅用于个人学习与两人私密使用。所有回忆图片均通过 `GET /memories/images/{filename}` 进行 JWT 与情侣空间成员双重校验，不暴露公开静态目录。正式长期部署时请妥善保管 `SECRET_KEY`、开启 HTTPS 并做好数据备份。
