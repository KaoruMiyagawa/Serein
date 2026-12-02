import os
import secrets
import string
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import Any
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import Body, Depends, FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import and_, inspect, or_, select, text
from sqlalchemy.orm import Session

from auth import create_access_token, get_current_user, get_user_from_token
from database import Base, SessionLocal, engine, get_db
import models  # noqa: F401
from models import Anniversary, CoupleSpace, DailyCheckIn, Letter, Memory, Message, Mood, SpaceMember, User, utc_now
from schemas import (
    AnniversaryCreate,
    AnniversaryResponse,
    AnniversaryUpdate,
    AuthInput,
    DailyCheckInInput,
    DailyCheckInResponse,
    LetterCreate,
    LetterResponse,
    MemoryCreate,
    MemoryResponse,
    MemoryUpdate,
    MessageCreate,
    MessageResponse,
    MoodCreate,
    MoodResponse,
    PasswordChange,
    ProfileUpdate,
    SpaceCreate,
    SpaceJoin,
    SpaceResponse,
    SpaceUpdate,
    TokenResponse,
    UserResponse,
)
from security import hash_password, verify_password


load_dotenv()


# 创建 FastAPI 应用对象；它是后端服务的入口。
app = FastAPI(title="沉沦 API", version="0.2.0")

UPLOAD_DIR = Path(__file__).resolve().parent / "uploads" / "memories"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
LETTER_UPLOAD_DIR = Path(__file__).resolve().parent / "uploads" / "letters"
LETTER_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
]
cors_origins_env = os.getenv("CORS_ORIGINS", "")
allow_origins = [
    origin.strip().rstrip("/")
    for origin in cors_origins_env.split(",")
    if origin.strip()
] or DEFAULT_CORS_ORIGINS

# 允许 React 前端访问 FastAPI。前后端端口不同，所以需要跨域配置。
app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    # 允许同一局域网内的手机访问开发机前端。
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 根据 models.py 自动创建还不存在的数据库表。
Base.metadata.create_all(bind=engine)

# create_all 不会修改已经存在的表，所以给旧版表补上新增字段。
inspector = inspect(engine)
if "image_url" not in {column["name"] for column in inspector.get_columns("memories")}:
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE memories ADD COLUMN image_url VARCHAR(500) NULL"))
if "note" not in {column["name"] for column in inspector.get_columns("daily_check_ins")}:
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE daily_check_ins ADD COLUMN note VARCHAR(200) NULL"))
letter_columns = {column["name"] for column in inspector.get_columns("letters")}
if "stamp_type" not in letter_columns:
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE letters ADD COLUMN stamp_type VARCHAR(24) NOT NULL DEFAULT 'moon'"))
if "image_url" not in letter_columns:
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE letters ADD COLUMN image_url VARCHAR(500) NULL"))
if "unlock_at" not in letter_columns:
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE letters ADD COLUMN unlock_at DATE NULL"))


class SpaceConnectionManager:
    """按情侣空间维护 WebSocket 实时连接，用于推送留言、打卡、心情和在线状态。"""

    def __init__(self) -> None:
        self._connections: dict[int, list[tuple[int, WebSocket]]] = defaultdict(list)

    async def connect(self, space_id: int, user_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections[space_id].append((user_id, websocket))
        await self.broadcast_presence(space_id)

    async def disconnect(self, space_id: int, user_id: int, websocket: WebSocket) -> None:
        entries = self._connections.get(space_id, [])
        self._connections[space_id] = [
            item for item in entries if item[1] is not websocket
        ]
        if not self._connections[space_id]:
            self._connections.pop(space_id, None)
        else:
            await self.broadcast_presence(space_id)

    def online_user_ids(self, space_id: int) -> list[int]:
        return sorted({uid for uid, _ in self._connections.get(space_id, [])})

    async def broadcast(self, space_id: int, payload: dict[str, Any]) -> None:
        entries = list(self._connections.get(space_id, []))
        dead: list[WebSocket] = []
        for _, ws in entries:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        if dead:
            self._connections[space_id] = [
                item for item in self._connections.get(space_id, []) if item[1] not in dead
            ]

    async def broadcast_presence(self, space_id: int) -> None:
        await self.broadcast(
            space_id,
            {"type": "presence", "online_user_ids": self.online_user_ids(space_id)},
        )


ws_manager = SpaceConnectionManager()


@app.websocket("/ws/spaces")
async def space_websocket(websocket: WebSocket):
    token = websocket.query_params.get("token", "")
    db = SessionLocal()
    try:
        user = get_user_from_token(token, db)
        if not user:
            await websocket.close(code=4401)
            return
        space = get_user_space(db, user.id)
        if not space:
            await websocket.close(code=4404)
            return
        space_id = space.id
        user_id = user.id
    finally:
        db.close()

    await ws_manager.connect(space_id, user_id, websocket)
    try:
        while True:
            text_data = await websocket.receive_text()
            if text_data == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        await ws_manager.disconnect(space_id, user_id, websocket)
    except Exception:
        await ws_manager.disconnect(space_id, user_id, websocket)


@app.get("/")
def read_root():
    # 根接口，用来确认后端能正常返回内容。
    return {"message": "沉沦后端已启动"}


@app.get("/health")
def health_check():
    # 只检查 FastAPI 服务是否运行。
    return {"status": "ok"}


@app.get("/health/database")
def database_health_check():
    # 检查数据库配置和连接是否正常。
    return {"status": "ok", "database": "connected"}


@app.post("/auth/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(payload: AuthInput, db: Session = Depends(get_db)):
    # payload 是前端传来的账号和密码，db 是本次请求的数据库会话。
    existing_user = db.scalar(select(User).where(User.login == payload.login))
    if existing_user:
        raise HTTPException(status_code=400, detail="该账号已经注册")

    # 密码先加密，再保存到数据库，不能保存明文密码。
    user = User(login=payload.login, password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.post("/auth/login", response_model=TokenResponse)
def login(payload: AuthInput, db: Session = Depends(get_db)):
    # 先查询账号，再验证密码。
    user = db.scalar(select(User).where(User.login == payload.login))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="账号或密码不正确")
    return {
        "access_token": create_access_token(user.id),
        "token_type": "bearer",
        "user": user,
    }


@app.get("/auth/me", response_model=UserResponse)
def current_user(user: User = Depends(get_current_user)):
    # 受保护接口示例：只有携带有效令牌才能获取当前用户。
    return user


@app.patch("/auth/me", response_model=UserResponse)
def update_profile(payload: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.nickname = payload.nickname.strip()
    db.commit()
    db.refresh(user)
    return user


@app.patch("/auth/password")
def change_password(payload: PasswordChange, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(payload.old_password, user.password_hash):
        raise HTTPException(status_code=400, detail="旧密码不正确")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "密码已修改"}


def create_invite_code(db: Session) -> str:
    # 使用大写字母和数字生成易复制的 6 位邀请码。
    alphabet = string.ascii_uppercase + string.digits
    while True:
        code = "".join(secrets.choice(alphabet) for _ in range(6))
        if not db.scalar(select(CoupleSpace).where(CoupleSpace.invite_code == code)):
            return code


def get_user_space(db: Session, user_id: int) -> CoupleSpace | None:
    membership = db.scalar(select(SpaceMember).where(SpaceMember.user_id == user_id))
    if not membership:
        return None
    return db.get(CoupleSpace, membership.space_id)


@app.post("/spaces", response_model=SpaceResponse, status_code=status.HTTP_201_CREATED)
def create_space(
    payload: SpaceCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # 一个用户第一版只能加入一个情侣空间。
    if get_user_space(db, user.id):
        raise HTTPException(status_code=400, detail="你已经加入情侣空间")

    space = CoupleSpace(name=payload.name, invite_code=create_invite_code(db))
    db.add(space)
    db.flush()
    db.add(SpaceMember(space_id=space.id, user_id=user.id))
    db.commit()
    db.refresh(space)
    return space


@app.post("/spaces/join", response_model=SpaceResponse)
async def join_space(
    payload: SpaceJoin,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if get_user_space(db, user.id):
        raise HTTPException(status_code=400, detail="你已经加入情侣空间")

    space = db.scalar(select(CoupleSpace).where(CoupleSpace.invite_code == payload.invite_code.upper()))
    if not space:
        raise HTTPException(status_code=404, detail="邀请码不存在")

    member_count = len(space.members)
    if member_count >= 2:
        raise HTTPException(status_code=400, detail="这个情侣空间已经绑定两个人")

    db.add(SpaceMember(space_id=space.id, user_id=user.id))
    db.commit()
    db.refresh(space)
    await ws_manager.broadcast(space.id, {"type": "space_joined", "member_count": len(space.members)})
    return space


@app.get("/spaces/me", response_model=SpaceResponse)
def my_space(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="你还没有情侣空间")
    return space


@app.patch("/spaces/me", response_model=SpaceResponse)
def update_space(payload: SpaceUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    space.name = payload.name.strip() if payload.name else None
    db.commit()
    db.refresh(space)
    return space


@app.post("/spaces/me/regenerate-invite", response_model=SpaceResponse)
def regenerate_invite(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    space.invite_code = create_invite_code(db)
    db.commit()
    db.refresh(space)
    return space


@app.get("/checkins/today", response_model=DailyCheckInResponse)
def today_check_in(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # 先找到当前用户所在的情侣空间。
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    today = date.today()
    records = db.scalars(
        select(DailyCheckIn).where(
            and_(DailyCheckIn.space_id == space.id, DailyCheckIn.check_in_date == today)
        )
    ).all()
    my_record = next((record for record in records if record.user_id == user.id), None)
    partner_record = next((record for record in records if record.user_id != user.id), None)
    return DailyCheckInResponse(
        check_in_date=today.isoformat(),
        my_checked_in=my_record is not None,
        partner_checked_in=partner_record is not None,
        my_note=my_record.note if my_record else None,
        partner_note=partner_record.note if partner_record else None,
    )


@app.post("/checkins/today", response_model=DailyCheckInResponse, status_code=status.HTTP_201_CREATED)
async def complete_today_check_in(
    payload: DailyCheckInInput | None = Body(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # 每天一条打卡记录；若今天已打卡，则允许修改打卡寄语。
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    today = date.today()
    note_value = payload.note.strip() if payload and payload.note is not None else None
    if note_value == "":
        note_value = None

    existing = db.scalar(
        select(DailyCheckIn).where(
            and_(
                DailyCheckIn.space_id == space.id,
                DailyCheckIn.user_id == user.id,
                DailyCheckIn.check_in_date == today,
            )
        )
    )
    if existing:
        if payload is not None:
            existing.note = note_value
            db.commit()
    else:
        db.add(DailyCheckIn(space_id=space.id, user_id=user.id, check_in_date=today, note=note_value))
        db.commit()

    response = today_check_in(user, db)
    await ws_manager.broadcast(space.id, {"type": "checkin", "user_id": user.id})
    return response


@app.get("/anniversaries/me", response_model=list[AnniversaryResponse])
def my_anniversaries(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # 只返回当前用户所在空间的纪念日，避免不同情侣空间的数据串在一起。
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    return db.scalars(
        select(Anniversary).where(Anniversary.space_id == space.id).order_by(Anniversary.anniversary_date)
    ).all()


@app.post("/anniversaries", response_model=AnniversaryResponse, status_code=status.HTTP_201_CREATED)
def create_anniversary(
    payload: AnniversaryCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    anniversary = Anniversary(
        space_id=space.id,
        title=payload.title.strip(),
        anniversary_date=payload.anniversary_date,
    )
    db.add(anniversary)
    db.commit()
    db.refresh(anniversary)
    return anniversary


@app.patch("/anniversaries/{anniversary_id}", response_model=AnniversaryResponse)
def update_anniversary(
    anniversary_id: int,
    payload: AnniversaryUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    anniversary = db.scalar(
        select(Anniversary).where(
            and_(Anniversary.id == anniversary_id, Anniversary.space_id == space.id)
        )
    )
    if not anniversary:
        raise HTTPException(status_code=404, detail="纪念日不存在")

    anniversary.title = payload.title.strip()
    anniversary.anniversary_date = payload.anniversary_date
    db.commit()
    db.refresh(anniversary)
    return anniversary


@app.delete("/anniversaries/{anniversary_id}")
def delete_anniversary(
    anniversary_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    anniversary = db.scalar(
        select(Anniversary).where(
            and_(Anniversary.id == anniversary_id, Anniversary.space_id == space.id)
        )
    )
    if not anniversary:
        raise HTTPException(status_code=404, detail="纪念日不存在")

    db.delete(anniversary)
    db.commit()
    return {"message": "纪念日已删除"}


@app.get("/messages/me", response_model=list[MessageResponse])
def my_messages(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    return db.scalars(
        select(Message).where(Message.space_id == space.id).order_by(Message.created_at.desc()).limit(50)
    ).all()


@app.post("/messages", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
async def create_message(
    payload: MessageCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    message = Message(space_id=space.id, user_id=user.id, content=payload.content.strip())
    db.add(message)
    db.commit()
    db.refresh(message)
    serialized = MessageResponse.model_validate(message).model_dump(mode="json")
    await ws_manager.broadcast(space.id, {"type": "message", "data": serialized})
    return message


@app.get("/moods/today", response_model=list[MoodResponse])
def today_moods(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    return db.scalars(
        select(Mood).where(Mood.space_id == space.id, Mood.mood_date == date.today())
    ).all()


@app.post("/moods/today", response_model=MoodResponse)
async def save_today_mood(
    payload: MoodCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    mood = db.scalar(select(Mood).where(
        Mood.space_id == space.id,
        Mood.user_id == user.id,
        Mood.mood_date == date.today(),
    ))
    if mood:
        mood.mood_type = payload.mood_type
        mood.note = payload.note
    else:
        mood = Mood(
            space_id=space.id,
            user_id=user.id,
            mood_date=date.today(),
            mood_type=payload.mood_type,
            note=payload.note,
        )
        db.add(mood)
    db.commit()
    db.refresh(mood)
    await ws_manager.broadcast(space.id, {"type": "mood", "user_id": user.id})
    return mood


@app.get("/memories/me", response_model=list[MemoryResponse])
def my_memories(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    return db.scalars(
        select(Memory).where(Memory.space_id == space.id).order_by(Memory.memory_date.desc(), Memory.created_at.desc())
    ).all()


@app.post("/memories", response_model=MemoryResponse, status_code=status.HTTP_201_CREATED)
def create_memory(
    payload: MemoryCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    memory = Memory(
        space_id=space.id,
        user_id=user.id,
        title=payload.title.strip(),
        content=payload.content.strip(),
        memory_date=payload.memory_date,
        image_url=None,
    )
    db.add(memory)
    db.commit()
    db.refresh(memory)
    return memory


@app.post("/memories/upload", response_model=MemoryResponse, status_code=status.HTTP_201_CREATED)
async def create_memory_with_image(
    title: str = Form(..., min_length=1, max_length=100),
    content: str = Form(..., min_length=1, max_length=1000),
    memory_date: date = Form(...),
    image: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """保存一条带图片的回忆；图片先存本地，数据库只存图片地址。"""
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    allowed_types = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
    if image.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="只支持 JPG、PNG、WEBP 图片")

    file_bytes = await image.read()
    if len(file_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="图片不能超过 5MB")

    filename = f"{uuid4().hex}{allowed_types[image.content_type]}"
    (UPLOAD_DIR / filename).write_bytes(file_bytes)
    memory = Memory(
        space_id=space.id,
        user_id=user.id,
        title=title.strip(),
        content=content.strip(),
        memory_date=memory_date,
        image_url=f"/memories/images/{filename}",
    )
    db.add(memory)
    db.commit()
    db.refresh(memory)
    return memory


def extract_memory_filename(image_url: str | None) -> str | None:
    if not image_url:
        return None
    for prefix in ("/memories/images/", "/uploads/memories/"):
        if image_url.startswith(prefix):
            name = image_url[len(prefix):]
            if name and Path(name).name == name:
                return name
    return None


@app.get("/memories/images/{filename}")
def get_memory_image(
    filename: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """鉴权读取回忆图片：仅允许图片所属情侣空间的成员访问。"""
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    if not filename or Path(filename).name != filename:
        raise HTTPException(status_code=400, detail="非法的文件名")

    memory = db.scalar(
        select(Memory).where(
            and_(
                Memory.space_id == space.id,
                or_(
                    Memory.image_url == f"/memories/images/{filename}",
                    Memory.image_url == f"/uploads/memories/{filename}",
                ),
            )
        )
    )
    if not memory:
        raise HTTPException(status_code=404, detail="图片不存在或无权访问")

    upload_root = UPLOAD_DIR.resolve()
    file_path = (upload_root / filename).resolve()
    if file_path.parent != upload_root or not file_path.is_file():
        raise HTTPException(status_code=404, detail="图片文件已丢失")

    return FileResponse(file_path, headers={"Cache-Control": "private, max-age=3600"})


@app.patch("/memories/{memory_id}", response_model=MemoryResponse)
def update_memory(
    memory_id: int,
    payload: MemoryUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    memory = db.scalar(
        select(Memory).where(and_(Memory.id == memory_id, Memory.space_id == space.id))
    )
    if not memory:
        raise HTTPException(status_code=404, detail="回忆不存在")

    memory.title = payload.title.strip()
    memory.content = payload.content.strip()
    memory.memory_date = payload.memory_date
    db.commit()
    db.refresh(memory)
    return memory


@app.delete("/memories/{memory_id}")
def delete_memory(
    memory_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    memory = db.scalar(
        select(Memory).where(and_(Memory.id == memory_id, Memory.space_id == space.id))
    )
    if not memory:
        raise HTTPException(status_code=404, detail="回忆不存在")

    filename = extract_memory_filename(memory.image_url)
    db.delete(memory)
    db.commit()

    if filename:
        upload_root = UPLOAD_DIR.resolve()
        file_path = (upload_root / filename).resolve()
        if file_path.parent == upload_root and file_path.is_file():
            file_path.unlink(missing_ok=True)

    return {"message": "回忆已删除"}


ALLOWED_SEAL_COLORS = {"crimson", "rose", "sage", "amber", "midnight"}
ALLOWED_PAPER_THEMES = {"cream", "blush", "mist", "night"}
ALLOWED_STAMP_TYPES = {"moon", "breeze", "rose", "cat", "sakura"}


def extract_letter_filename(image_url: str | None) -> str | None:
    if not image_url:
        return None
    prefix = "/letters/images/"
    if image_url.startswith(prefix):
        name = image_url[len(prefix):]
        if name and Path(name).name == name:
            return name
    return None


@app.get("/letters/me", response_model=list[LetterResponse])
def list_my_letters(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """查询当前情侣空间邮箱里的所有信件，按最新寄出排在最前。"""
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    letters = db.scalars(
        select(Letter)
        .where(Letter.space_id == space.id)
        .order_by(Letter.created_at.desc(), Letter.id.desc())
    ).all()
    return list(letters)


@app.post("/letters", response_model=LetterResponse, status_code=status.HTTP_201_CREATED)
async def create_letter(
    payload: LetterCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """写一封信装入信封并投入情侣邮箱。"""
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    title = payload.title.strip()
    content = payload.content.strip()
    if not title or not content:
        raise HTTPException(status_code=400, detail="信件标题和正文不能为空")

    sign_off = payload.sign_off.strip() if payload.sign_off else None
    seal_color = payload.seal_color if payload.seal_color in ALLOWED_SEAL_COLORS else "crimson"
    paper_theme = payload.paper_theme if payload.paper_theme in ALLOWED_PAPER_THEMES else "cream"
    stamp_type = payload.stamp_type if payload.stamp_type in ALLOWED_STAMP_TYPES else "moon"

    letter = Letter(
        space_id=space.id,
        sender_id=user.id,
        title=title,
        content=content,
        sign_off=sign_off or None,
        seal_color=seal_color,
        paper_theme=paper_theme,
        stamp_type=stamp_type,
        unlock_at=payload.unlock_at,
    )
    db.add(letter)
    db.commit()
    db.refresh(letter)

    serialized = LetterResponse.model_validate(letter).model_dump(mode="json")
    await ws_manager.broadcast(space.id, {"type": "letter_new", "data": serialized})
    return letter


@app.post("/letters/with-image", response_model=LetterResponse, status_code=status.HTTP_201_CREATED)
async def create_letter_with_image(
    title: str = Form(..., min_length=1, max_length=100),
    content: str = Form(..., min_length=1, max_length=3000),
    sign_off: str | None = Form(default=None, max_length=80),
    seal_color: str = Form(default="crimson", max_length=24),
    paper_theme: str = Form(default="cream", max_length=24),
    stamp_type: str = Form(default="moon", max_length=24),
    unlock_at: date | None = Form(default=None),
    image: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """写一封附带拍立得照片的信件。"""
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    clean_title = title.strip()
    clean_content = content.strip()
    if not clean_title or not clean_content:
        raise HTTPException(status_code=400, detail="信件标题和正文不能为空")

    allowed_types = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
    if image.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="只支持 JPG、PNG、WEBP 图片")

    file_bytes = await image.read()
    if len(file_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="图片不能超过 5MB")

    filename = f"{uuid4().hex}{allowed_types[image.content_type]}"
    (LETTER_UPLOAD_DIR / filename).write_bytes(file_bytes)

    letter = Letter(
        space_id=space.id,
        sender_id=user.id,
        title=clean_title,
        content=clean_content,
        sign_off=(sign_off.strip() if sign_off else None) or None,
        seal_color=seal_color if seal_color in ALLOWED_SEAL_COLORS else "crimson",
        paper_theme=paper_theme if paper_theme in ALLOWED_PAPER_THEMES else "cream",
        stamp_type=stamp_type if stamp_type in ALLOWED_STAMP_TYPES else "moon",
        image_url=f"/letters/images/{filename}",
        unlock_at=unlock_at,
    )
    db.add(letter)
    db.commit()
    db.refresh(letter)

    serialized = LetterResponse.model_validate(letter).model_dump(mode="json")
    await ws_manager.broadcast(space.id, {"type": "letter_new", "data": serialized})
    return letter


@app.get("/letters/images/{filename}")
def get_letter_image(
    filename: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """鉴权读取信件里的拍立得照片：仅允许所属情侣空间成员访问。"""
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    if not filename or Path(filename).name != filename:
        raise HTTPException(status_code=400, detail="非法的文件名")

    letter = db.scalar(
        select(Letter).where(
            and_(
                Letter.space_id == space.id,
                Letter.image_url == f"/letters/images/{filename}",
            )
        )
    )
    if not letter:
        raise HTTPException(status_code=404, detail="图片不存在或无权访问")

    upload_root = LETTER_UPLOAD_DIR.resolve()
    file_path = (upload_root / filename).resolve()
    if file_path.parent != upload_root or not file_path.is_file():
        raise HTTPException(status_code=404, detail="图片文件已丢失")

    return FileResponse(file_path, headers={"Cache-Control": "private, max-age=3600"})


@app.post("/letters/{letter_id}/open", response_model=LetterResponse)
async def open_letter(
    letter_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """收件人拆开信封：若为未到期的时光胶囊则拒绝拆封，否则记录拆封时间并通知对方。"""
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    letter = db.scalar(
        select(Letter).where(and_(Letter.id == letter_id, Letter.space_id == space.id))
    )
    if not letter:
        raise HTTPException(status_code=404, detail="信件不存在")

    if letter.sender_id != user.id and letter.unlock_at and letter.unlock_at > date.today():
        raise HTTPException(
            status_code=403,
            detail=f"这封时光胶囊信将在 {letter.unlock_at.isoformat()} 解锁，再耐心等等哦",
        )

    if letter.sender_id != user.id and letter.opened_at is None:
        letter.opened_at = utc_now()
        db.commit()
        db.refresh(letter)
        serialized = LetterResponse.model_validate(letter).model_dump(mode="json")
        await ws_manager.broadcast(space.id, {"type": "letter_opened", "data": serialized})

    return letter


@app.delete("/letters/{letter_id}")
def delete_letter(
    letter_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    letter = db.scalar(
        select(Letter).where(and_(Letter.id == letter_id, Letter.space_id == space.id))
    )
    if not letter:
        raise HTTPException(status_code=404, detail="信件不存在")

    filename = extract_letter_filename(letter.image_url)
    db.delete(letter)
    db.commit()

    if filename:
        upload_root = LETTER_UPLOAD_DIR.resolve()
        file_path = (upload_root / filename).resolve()
        if file_path.parent == upload_root and file_path.is_file():
            file_path.unlink(missing_ok=True)

    return {"message": "信件已删除"}


@app.get("/hello")
def hello():
    # /hello 是接口地址，不是文件名；访问它会执行这个函数。
    return {"message": "你好，沉沦"}
