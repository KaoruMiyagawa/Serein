# Serein · 沉沦

<p align="center">
  <strong>中文</strong> | <a href="./README.en.md">English</a>
</p>

> 沉沦 —— 一个只属于两个人的私密情侣日常空间。

Serein 是一个面向情侣的私人 Web / PWA 应用，强调简洁、私密、温柔、无广告和低打扰。它用于记录两个人的共同打卡与连击天数、今日心情、每日一问、时光信箱与火漆信封、共同愿望清单、重要纪念日、图文回忆时间线与私密实时聊天，并由一只会巡逻、撒娇、换装的像素小猫全程陪伴。

这是一个真实长期使用的个人项目，不以商业化为目标。

## 产品定位

- **简洁**：只保留情侣真正需要的内容，无社区、无推荐、无广告；功能收纳克制，界面留白呼吸感强
- **私密**：JWT 认证 + 情侣空间隔离，回忆与信件拍立得照片均走受保护鉴权接口，仅空间成员可读
- **温柔**：雾感暖白 × 私人手账感设计，支持随清晨 / 午后 / 傍晚 / 深夜暖黑自动流转的时段氛围
- **移动优先**：原生支持 PWA（可添加到手机主屏幕全屏使用），同时兼容电脑浏览器

## 核心功能

### 账号与情侣空间
- 手机号 / 邮箱注册与登录（`scrypt` 密码哈希 + JWT 认证），内置微信 / QQ OAuth 登录与账号绑定框架（配置对应环境变量即可启用）
- 创建情侣空间，通过 6 位邀请码绑定另一半（空间限两人，支持实时加入提醒）
- 个人昵称、空间名称、邀请码复制/刷新、密码修改、小猫开关与开屏重播

### 今日首页
- **双人连接胶囊 & 一键心跳轻拍**：一眼查看彼此当日心情与小状态；轻点中间 `♥` 或对方头像即可发送实时心跳轻拍（全屏柔和涟漪 + 双拍心跳微音效 + WebSocket 实时送达）
- **动态时段问候与四套氛围**：自动 / 清晨 / 午后 / 傍晚 / 深夜暖黑
- **仪式感今日共同打卡**：支持填写/修改当日打卡寄语、实时展示 **🔥 连续打卡天数** 与 **累计打卡天数**，双方共同完成时触发微光与暖金光泽动效
- **12 款情侣高频心情**：一键同步开心、想贴贴、想你、元气满满、嘴馋、委屈、气鼓鼓等 12 种心情与短备注，像素小猫同步冒泡回应专属台词
- **✨ 每日一问（双人解锁）**：极简可折叠卡片，每天更新一道走心问题，双方各自作答后同步翻牌揭晓彼此答案
- **未拆封新信件即时提醒**：收到另一半寄来的新信时，首页顶部弹出微晃信封提醒，轻触直达拆信动画

### 时光信箱 & 电影感信封转场
- **定制信纸与装饰**：4 种信纸质感（奶白 / 晚霞 / 雾岚 / 星夜）、5 色立体火漆印章、5 款复古锯齿邮票（星月 / 晚风 / 玫瑰 / 小猫 / 樱花，配 `SEREIN POST` 邮戳）
- **📷 拍立得附图**：写信时可顺手夹一张照片（≤ 5MB，走独立鉴权接口），拆信后以复古白边拍立得样式嵌在信纸中，支持点击查看大图
- **⏳ 时光胶囊信**：寄信时可设定未来解锁日期，到期前信封火漆呈金色时间锁并显示倒计时，到点方可拆封
- **全套 3D 仪式感转场**：寄信依次演绎「折信装封 → 3D 合盖贴邮票 → 火漆落印迸光 → 飞入邮箱 → 小红旗弹起」；收件人轻触呼吸发光的火漆印章即可「破封迸光 → 3D 翻盖 → 抽出信纸展开阅读」（支持重温拆信动画）
- **🔊 拟真微音效**：纯 Web Audio API 实时合成折纸、盖火漆、小红旗叮咚、破封、抽纸等轻触音效，信箱顶部支持一键静音

### 记录、愿望与回忆
- 杂志封面式相伴天数统计 + 极简双列 Bento 入口（时光信箱 / 共同愿望清单）
- **📝 共同愿望清单（情侣 100 件小事）**：抽屉式收纳不拉长主页面，支持添加、勾选完成与 **「✨ 一键存为回忆」**
- **重要纪念日列表**：支持新增、编辑与删除
- **垂直回忆时间线**：支持文字与照片回忆、**按月份筛选**、编辑、删除及全屏大图预览
- 悬浮「+ 记一笔」按钮 + 底部抽屉表单，主界面清爽不遮挡

### 私密实时聊天
- 基于 **WebSocket** 的实时双向推送与在线状态提示（断线自动重连、切回前台自动补拉漏收消息，并保留轮询兜底）
- 正序聊天流、自动滚底、时间戳格式化与未读消息红点提示

### 活体像素小猫吉祥物 & 小猫衣橱
- **像素小猫开屏动画**：打开软件时小猫轻盈跳两步（留爪印 🐾）、眯眼「喵～ ♪」一声并展开主页面（支持右上角跳过与设置页重播）
- **7 种实时自主日常动作**：左右巡逻漫步（自动转身）、突发跑酷冲刺、360° 翻滚打滚、歪头洗脸舔爪、伸大懒腰、开心连跳、趴下打盹 `zZz`；依然支持自由拖拽
- **5 种拟真合成猫叫**：连点小猫轮流触发经典软萌「喵～」、喉咙颤音「咪噜～」、治愈呼噜噜、撒娇双连短叫与软绵绵小哈欠
- **🐱 小猫衣橱换装**：打卡、写信、记回忆、完成愿望自动攒 🐟 小鱼干，可解锁 4 种毛色（暖橘 / 三花 / 奶牛 / 银渐层）与 5 种配饰（小红围巾 / 蝴蝶结 / 小墨镜 / 小金冠），全站与开屏动画同步换装
- **贴心陪伴开关**：在「我」页设置里可随时一键隐藏/开启像素小猫与自动开屏

## 技术栈

### 前端
- React 19 + TypeScript + Vite 8
- 原生 CSS 变量多氛围主题系统 + 统一微交互与动效预设（支持 `prefers-reduced-motion`）
- Web Audio API 纯代码拟真音效合成（零外部音频依赖）
- PWA（`manifest.webmanifest` + 网络优先 `sw.js` + iOS/Android 专属图标）

### 后端
- Python + FastAPI + Uvicorn + WebSockets
- SQLAlchemy 2.x（支持 MySQL 与本地 SQLite，内置轻量字段自动补齐）
- JWT (`python-jose`) + `hashlib.scrypt` 随机盐值密码哈希

## 项目结构

```text
.
├── backend/
│   ├── main.py              # FastAPI 接口、鉴权图片流与 WebSocket 实时广播中心
│   ├── oauth.py             # 微信 / QQ OAuth 登录、绑定与模拟授权路由
│   ├── models.py            # 数据库模型（用户、OAuth、空间、打卡、心情、纪念日、回忆、留言、信件、愿望、每日一问）
│   ├── schemas.py           # Pydantic 请求与响应模型（UTC ISO-8601 序列化）
│   ├── database.py          # 数据库连接（兼容 MySQL 与 SQLite）
│   ├── auth.py              # JWT 签发与校验（复用给 HTTP 与 WebSocket）
│   ├── security.py          # scrypt 密码哈希与校验
│   ├── seed_dev.py          # 本地开发测试账号初始化脚本
│   ├── requirements.txt     # Python 依赖清单
│   ├── .env.example         # 后端环境变量示例
│   └── uploads/             # 本地存储的回忆与信件拍立得图片（仅经鉴权接口访问）
├── frontend/
│   ├── index.html           # 页面入口与 PWA / iOS 图标声明
│   ├── vercel.json          # Vercel SPA 路由重写配置
│   ├── .env.example         # 前端环境变量示例
│   ├── public/              # PWA manifest、Service Worker 与应用图标
│   └── src/
│       ├── App.tsx          # 应用主状态、WebSocket 实时同步与导航
│       ├── App.css          # 四时段氛围主题、微交互与统一动效语言
│       ├── api.ts           # API / WebSocket 工具与时间格式化
│       ├── types.ts         # 共享 TypeScript 类型与 12 款心情配置
│       ├── mailboxSound.ts  # 纯 Web Audio API 拟真信箱音效与 5 种猫叫合成引擎
│       ├── Pet.tsx / Pet.css # 实时自主活动、可拖拽的像素小猫宠物
│       └── components/
│           ├── AuthView.tsx          # 登录、注册、OAuth 与空间绑定页
│           ├── CatSplashIntro.tsx    # 像素小猫跳两步喵一声开屏动画
│           ├── PixelCatSvg.tsx       # 共享像素小猫 SVG（支持多毛色与配饰）
│           ├── TodayTab.tsx          # 今日首页（心跳轻拍、打卡连击、12心情、每日一问）
│           ├── RecordsTab.tsx        # 纪念日、时光信箱/愿望 Bento、回忆时间线
│           ├── MailboxStudio.tsx     # 全屏沉浸式情侣信箱（写信/火漆/邮票/胶囊/拍立得/拆信）
│           ├── WishListSheet.tsx     # 共同愿望清单抽屉（支持一键转回忆）
│           ├── PetWardrobeModal.tsx  # 像素小猫小鱼干换装衣橱
│           ├── ChatTab.tsx           # WebSocket 实时私密聊天室
│           ├── MeTab.tsx             # 个人资料、邀请码、氛围、小猫开关与衣橱入口
│           └── AuthImage.tsx         # 带 JWT 鉴权的私密图片加载组件
├── render.yaml              # Render 后端 Blueprint 一键部署配置
├── run-backend.sh           # Linux/macOS/WSL 后端快捷启动脚本
├── README.md                # 中文说明
└── README.en.md             # 英文说明
```

## 本地运行

### 1. 启动后端

```bash
cd backend
cp .env.example .env
```

在 `backend/.env` 中配置 `DATABASE_URL`（如 MySQL 连接串或本地调试用 `sqlite:///./serein.db`）、`SECRET_KEY` 以及可选的 `CORS_ORIGINS`（多个前端地址用英文逗号分隔）。如需开启 QQ / 微信登录，可填入对应的 `QQ_APP_ID` / `QQ_APP_KEY` 或设置 `OAUTH_MOCK_ENABLED=true` 进行本地模拟调试。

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

## 线上部署（Render + Vercel）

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

本项目仅用于个人学习与两人私密使用。所有回忆图片（`GET /memories/images/{filename}`）与信件拍立得图片（`GET /letters/images/{filename}`）均经过 JWT 与情侣空间成员双重校验，不暴露公开静态目录。正式长期部署时请妥善保管 `SECRET_KEY`、开启 HTTPS 并做好数据备份。
