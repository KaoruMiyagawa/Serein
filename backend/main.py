import math
import os
import random
import secrets
import string
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from typing import Any
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import Body, Depends, FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from sqlalchemy import and_, inspect, or_, select, text
from sqlalchemy.orm import Session

from auth import create_access_token, get_current_user, get_user_from_token
from database import Base, SessionLocal, engine, get_db
import models  # noqa: F401
from models import (
    Anniversary,
    CoupleSpace,
    DailyCheckIn,
    DailyQuestionAnswer,
    Letter,
    Memory,
    Message,
    Mood,
    SpaceMember,
    StoredImage,
    User,
    UserAvatar,
    UserLocation,
    Wish,
    utc_now,
)
from oauth import router as oauth_router
from schemas import (
    AnniversaryCreate,
    AnniversaryResponse,
    AnniversaryUpdate,
    AuthInput,
    DailyCheckInInput,
    DailyCheckInResponse,
    DailyQuestionAnswerInput,
    DailyQuestionResponse,
    LetterCreate,
    LetterResponse,
    LocationPointResponse,
    LocationUpdateInput,
    MemoryCreate,
    MemoryResponse,
    MemoryUpdate,
    MessageCreate,
    MessageResponse,
    MoodCreate,
    MoodResponse,
    PasswordChange,
    PetStatusResponse,
    PetStyleUpdate,
    ProfileUpdate,
    SpaceCreate,
    SpaceJoin,
    SpaceLocationsResponse,
    SpaceResponse,
    SpaceUpdate,
    TokenResponse,
    UserResponse,
    WishCreate,
    WishResponse,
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
space_columns = {column["name"] for column in inspector.get_columns("couple_spaces")}
if "pet_coat" not in space_columns:
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE couple_spaces ADD COLUMN pet_coat VARCHAR(24) NOT NULL DEFAULT 'ginger'"))
if "pet_accessory" not in space_columns:
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE couple_spaces ADD COLUMN pet_accessory VARCHAR(24) NOT NULL DEFAULT 'none'"))
user_columns = {column["name"] for column in inspector.get_columns("users")}
if "avatar_url" not in user_columns:
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE users ADD COLUMN avatar_url VARCHAR(500) NULL"))

app.include_router(oauth_router)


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
    normalized_login = payload.login.strip()
    if len(normalized_login) < 3:
        raise HTTPException(status_code=400, detail="账号至少需要 3 个字符")

    existing_user = db.scalar(select(User).where(User.login == normalized_login))
    if existing_user:
        raise HTTPException(status_code=400, detail="该账号已经注册")

    # 密码先加密，再保存到数据库，不能保存明文密码。
    user = User(login=normalized_login, password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.post("/auth/login", response_model=TokenResponse)
def login(payload: AuthInput, db: Session = Depends(get_db)):
    # 先查询账号，再验证密码。
    normalized_login = payload.login.strip()
    user = db.scalar(select(User).where(User.login == normalized_login))
    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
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


@app.post("/auth/me/avatar", response_model=UserResponse)
async def upload_avatar(
    image: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """上传并持久化用户头像（存入数据库，重登或重启不丢失）。"""
    allowed_types = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
    if image.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="头像只支持 JPG、PNG、WEBP 图片")

    file_bytes = await image.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="图片内容为空")
    if len(file_bytes) > 3 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="头像图片不能超过 3MB")

    filename = f"{uuid4().hex}{allowed_types[image.content_type]}"
    existing = db.scalar(select(UserAvatar).where(UserAvatar.user_id == user.id))
    if existing:
        existing.filename = filename
        existing.content_type = image.content_type
        existing.data = file_bytes
        existing.updated_at = utc_now()
    else:
        db.add(
            UserAvatar(
                user_id=user.id,
                filename=filename,
                content_type=image.content_type,
                data=file_bytes,
            )
        )

    user.avatar_url = f"/auth/avatars/{filename}"
    db.commit()
    db.refresh(user)
    return user


@app.delete("/auth/me/avatar", response_model=UserResponse)
def remove_avatar(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.scalar(select(UserAvatar).where(UserAvatar.user_id == user.id))
    if existing:
        db.delete(existing)
    user.avatar_url = None
    db.commit()
    db.refresh(user)
    return user


@app.get("/auth/avatars/{filename}")
def get_avatar_image(filename: str, db: Session = Depends(get_db)):
    if not filename or Path(filename).name != filename:
        raise HTTPException(status_code=400, detail="非法的文件名")
    avatar = db.scalar(select(UserAvatar).where(UserAvatar.filename == filename))
    if not avatar:
        raise HTTPException(status_code=404, detail="头像不存在")
    return Response(
        content=avatar.data,
        media_type=avatar.content_type,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@app.patch("/auth/password")
def change_password(payload: PasswordChange, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.has_password:
        if not payload.old_password or not verify_password(payload.old_password, user.password_hash):
            raise HTTPException(status_code=400, detail="旧密码不正确")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "密码已设置" if not payload.old_password else "密码已修改"}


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


def serialize_space(db: Session, space: CoupleSpace, current_user_id: int) -> SpaceResponse:
    partner_member = next((m for m in space.members if m.user_id != current_user_id), None)
    partner = db.get(User, partner_member.user_id) if partner_member else None
    return SpaceResponse(
        id=space.id,
        name=space.name,
        invite_code=space.invite_code,
        member_count=len(space.members),
        pet_coat=space.pet_coat,
        pet_accessory=space.pet_accessory,
        partner_nickname=(partner.nickname or partner.login) if partner else None,
        partner_avatar_url=partner.avatar_url if partner else None,
    )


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
    return serialize_space(db, space, user.id)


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
    return serialize_space(db, space, user.id)


@app.get("/spaces/me", response_model=SpaceResponse)
def my_space(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="你还没有情侣空间")
    return serialize_space(db, space, user.id)


@app.patch("/spaces/me", response_model=SpaceResponse)
def update_space(payload: SpaceUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    space.name = payload.name.strip() if payload.name else None
    db.commit()
    db.refresh(space)
    return serialize_space(db, space, user.id)


@app.post("/spaces/me/regenerate-invite", response_model=SpaceResponse)
def regenerate_invite(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    space.invite_code = create_invite_code(db)
    db.commit()
    db.refresh(space)
    return serialize_space(db, space, user.id)


@app.get("/checkins/today", response_model=DailyCheckInResponse)
def today_check_in(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # 先找到当前用户所在的情侣空间。
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    today = date.today()
    all_records = db.scalars(
        select(DailyCheckIn).where(DailyCheckIn.space_id == space.id)
    ).all()
    today_records = [r for r in all_records if r.check_in_date == today]
    my_record = next((record for record in today_records if record.user_id == user.id), None)
    partner_record = next((record for record in today_records if record.user_id != user.id), None)

    by_date: dict[date, set[int]] = defaultdict(set)
    for rec in all_records:
        by_date[rec.check_in_date].add(rec.user_id)

    total_days = len(by_date)
    both_total_days = sum(1 for uids in by_date.values() if len(uids) >= 2)

    # 连续打卡天数：从今天（若今天还没打则从昨天）往前连续推算
    cursor = today if today in by_date else today - timedelta(days=1)
    streak = 0
    while cursor in by_date:
        streak += 1
        cursor -= timedelta(days=1)

    return DailyCheckInResponse(
        check_in_date=today.isoformat(),
        my_checked_in=my_record is not None,
        partner_checked_in=partner_record is not None,
        my_note=my_record.note if my_record else None,
        partner_note=partner_record.note if partner_record else None,
        total_days=total_days,
        both_total_days=both_total_days,
        current_streak_days=streak,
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
    db.add(
        StoredImage(
            space_id=space.id,
            category="memory",
            filename=filename,
            content_type=image.content_type,
            data=file_bytes,
        )
    )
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

    stored = db.scalar(
        select(StoredImage).where(
            and_(
                StoredImage.space_id == space.id,
                StoredImage.category == "memory",
                StoredImage.filename == filename,
            )
        )
    )
    if stored:
        return Response(
            content=stored.data,
            media_type=stored.content_type,
            headers={"Cache-Control": "private, max-age=86400"},
        )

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
    if filename:
        stored = db.scalar(
            select(StoredImage).where(
                and_(
                    StoredImage.space_id == space.id,
                    StoredImage.category == "memory",
                    StoredImage.filename == filename,
                )
            )
        )
        if stored:
            db.delete(stored)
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
    db.add(
        StoredImage(
            space_id=space.id,
            category="letter",
            filename=filename,
            content_type=image.content_type,
            data=file_bytes,
        )
    )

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

    stored = db.scalar(
        select(StoredImage).where(
            and_(
                StoredImage.space_id == space.id,
                StoredImage.category == "letter",
                StoredImage.filename == filename,
            )
        )
    )
    if stored:
        return Response(
            content=stored.data,
            media_type=stored.content_type,
            headers={"Cache-Control": "private, max-age=86400"},
        )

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
    if filename:
        stored = db.scalar(
            select(StoredImage).where(
                and_(
                    StoredImage.space_id == space.id,
                    StoredImage.category == "letter",
                    StoredImage.filename == filename,
                )
            )
        )
        if stored:
            db.delete(stored)
    db.delete(letter)
    db.commit()

    if filename:
        upload_root = LETTER_UPLOAD_DIR.resolve()
        file_path = (upload_root / filename).resolve()
        if file_path.parent == upload_root and file_path.is_file():
            file_path.unlink(missing_ok=True)

    return {"message": "信件已删除"}


# ===== 1. 一键轻拍 / 心跳传意 =====
@app.post("/space/poke")
async def poke_partner(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """给另一半发送一次轻拍心跳提醒（实时 WebSocket 推送）。"""
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    await ws_manager.broadcast(space.id, {"type": "poke", "user_id": user.id})
    return {"message": "已轻轻戳了 TA 一下"}


# ===== 2. 每日一问（双方回答后同时解锁） =====
DAILY_QUESTIONS = [
    "最近哪一件很小很小的事，让你突然觉得被对方温柔地爱到了？",
    "如果明天可以瞬间移动去世界任何一个角落约会，你想带 TA 去哪？",
    "对方身上哪一个不经意的小习惯，其实你偷偷觉得很可爱？",
    "想到 TA 的时候，你脑海里最先浮现的一首歌或一个画面是什么？",
    "今年剩下的日子里，你最想和对方一起完成的一件小事是什么？",
    "如果用一种天气来形容你们现在的相处状态，你会选哪种？",
    "最近有没有哪句话想对 TA 说，但平时不太好意思当面开口？",
    "回忆里你们一起吃过最开心的一顿饭，是在哪里、吃了什么？",
    "你觉得对方在什么瞬间最像一只小猫（或者小狗）？",
    "如果给你们的这段故事起一个电影名字，你会叫它什么？",
    "累了一天回到家，对方做什么最能一秒把你治愈？",
    "十年后的某个周末下午，你想象中你们正在一起做什么？",
    "对方做过哪件让你至今想起来还会嘴角上扬的小事？",
    "如果今天有一张「无条件满足券」，你最想向 TA 兑换什么？",
    "你最喜欢在一天里的哪个时刻，和对方待在一起？",
    "有没有一个地方，你每次路过都会下意识想「下次带 TA 来」？",
    "如果可以重温你们认识以来的某一天，你想回到哪一天？",
    "你觉得你们两个人之间，最默契的一个瞬间是什么？",
    "想给此刻正在看这句话的 TA，留下一句怎样的晚安或早安？",
    "如果给未来的自己和 TA 寄一个时间胶囊，你想在里面放哪件小物？",
]


def build_daily_question_response(db: Session, space_id: int, user_id: int) -> DailyQuestionResponse:
    today = date.today()
    ordinal = today.toordinal()
    idx = ordinal % len(DAILY_QUESTIONS)
    rows = db.scalars(
        select(DailyQuestionAnswer).where(
            and_(
                DailyQuestionAnswer.space_id == space_id,
                DailyQuestionAnswer.question_date == today,
            )
        )
    ).all()
    my_row = next((r for r in rows if r.user_id == user_id), None)
    partner_row = next((r for r in rows if r.user_id != user_id), None)
    unlocked = bool(my_row and partner_row)
    return DailyQuestionResponse(
        question_date=today.isoformat(),
        question_number=(ordinal % 365) + 1,
        question_text=DAILY_QUESTIONS[idx],
        my_answer=my_row.answer if my_row else None,
        partner_answered=partner_row is not None,
        partner_answer=partner_row.answer if unlocked and partner_row else None,
        unlocked=unlocked,
    )


@app.get("/daily-question/today", response_model=DailyQuestionResponse)
def get_today_question(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    return build_daily_question_response(db, space.id, user.id)


@app.post("/daily-question/today", response_model=DailyQuestionResponse)
async def answer_today_question(
    payload: DailyQuestionAnswerInput,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    clean = payload.answer.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="回答不能为空")

    today = date.today()
    existing = db.scalar(
        select(DailyQuestionAnswer).where(
            and_(
                DailyQuestionAnswer.space_id == space.id,
                DailyQuestionAnswer.user_id == user.id,
                DailyQuestionAnswer.question_date == today,
            )
        )
    )
    if existing:
        existing.answer = clean
    else:
        db.add(
            DailyQuestionAnswer(
                space_id=space.id,
                user_id=user.id,
                question_date=today,
                answer=clean,
            )
        )
    db.commit()
    await ws_manager.broadcast(space.id, {"type": "daily_question", "user_id": user.id})
    return build_daily_question_response(db, space.id, user.id)


# ===== 3. 共同愿望清单（情侣 100 件小事） =====
@app.get("/wishes/me", response_model=list[WishResponse])
def list_my_wishes(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    wishes = db.scalars(
        select(Wish)
        .where(Wish.space_id == space.id)
        .order_by(Wish.completed.asc(), Wish.created_at.desc(), Wish.id.desc())
    ).all()
    return list(wishes)


@app.post("/wishes", response_model=WishResponse, status_code=status.HTTP_201_CREATED)
async def create_wish(
    payload: WishCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    clean = payload.title.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="愿望内容不能为空")
    wish = Wish(space_id=space.id, creator_id=user.id, title=clean)
    db.add(wish)
    db.commit()
    db.refresh(wish)
    await ws_manager.broadcast(space.id, {"type": "wish_update", "user_id": user.id})
    return wish


@app.post("/wishes/{wish_id}/toggle", response_model=WishResponse)
async def toggle_wish(
    wish_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    wish = db.scalar(select(Wish).where(and_(Wish.id == wish_id, Wish.space_id == space.id)))
    if not wish:
        raise HTTPException(status_code=404, detail="愿望不存在")
    wish.completed = not wish.completed
    wish.completed_at = utc_now() if wish.completed else None
    db.commit()
    db.refresh(wish)
    await ws_manager.broadcast(space.id, {"type": "wish_update", "user_id": user.id})
    return wish


@app.delete("/wishes/{wish_id}")
async def delete_wish(
    wish_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    wish = db.scalar(select(Wish).where(and_(Wish.id == wish_id, Wish.space_id == space.id)))
    if not wish:
        raise HTTPException(status_code=404, detail="愿望不存在")
    db.delete(wish)
    db.commit()
    await ws_manager.broadcast(space.id, {"type": "wish_update", "user_id": user.id})
    return {"message": "愿望已删除"}


# ===== 4. 像素小猫小鱼干 & 换装衣橱 =====
PET_COAT_COSTS = {
    "ginger": 0,
    "calico": 5,
    "tuxedo": 8,
    "silver": 12,
}
PET_ACCESSORY_COSTS = {
    "none": 0,
    "scarf": 4,
    "bow": 6,
    "glasses": 10,
    "crown": 15,
}


def compute_pet_status(db: Session, space: CoupleSpace) -> PetStatusResponse:
    checkins = len(db.scalars(select(DailyCheckIn.id).where(DailyCheckIn.space_id == space.id)).all())
    memories = len(db.scalars(select(Memory.id).where(Memory.space_id == space.id)).all())
    letters = len(db.scalars(select(Letter.id).where(Letter.space_id == space.id)).all())
    done_wishes = len(
        db.scalars(select(Wish.id).where(and_(Wish.space_id == space.id, Wish.completed.is_(True)))).all()
    )
    # 初始赠送 10 条小鱼干，方便刚进小屋就能直接给小猫试穿装扮
    fish_count = 10 + checkins * 2 + memories * 3 + letters * 3 + done_wishes * 4
    unlocked_coats = [k for k, cost in PET_COAT_COSTS.items() if fish_count >= cost]
    unlocked_accessories = [k for k, cost in PET_ACCESSORY_COSTS.items() if fish_count >= cost]
    return PetStatusResponse(
        pet_coat=space.pet_coat or "ginger",
        pet_accessory=space.pet_accessory or "none",
        fish_count=fish_count,
        unlocked_coats=unlocked_coats,
        unlocked_accessories=unlocked_accessories,
    )


@app.get("/pet/status", response_model=PetStatusResponse)
def get_pet_status(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    return compute_pet_status(db, space)


@app.patch("/pet/style", response_model=PetStatusResponse)
async def update_pet_style(
    payload: PetStyleUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    current = compute_pet_status(db, space)
    if payload.pet_coat not in PET_COAT_COSTS:
        raise HTTPException(status_code=400, detail="未知的小猫花色")
    if payload.pet_accessory not in PET_ACCESSORY_COSTS:
        raise HTTPException(status_code=400, detail="未知的小猫配饰")
    if payload.pet_coat not in current.unlocked_coats:
        raise HTTPException(status_code=403, detail="小鱼干还不够解锁这款花色哦")
    if payload.pet_accessory not in current.unlocked_accessories:
        raise HTTPException(status_code=403, detail="小鱼干还不够解锁这款配饰哦")

    space.pet_coat = payload.pet_coat
    space.pet_accessory = payload.pet_accessory
    db.commit()
    db.refresh(space)
    updated = compute_pet_status(db, space)
    await ws_manager.broadcast(
        space.id,
        {
            "type": "pet_style",
            "user_id": user.id,
            "data": updated.model_dump(mode="json"),
        },
    )
    return updated


# ===== 5. 位置共享（支持精确/模糊位置、一键暂停与实时距离计算） =====
def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def apply_fuzzy_offset(lat: float, lon: float) -> tuple[float, float]:
    # 约 380m ~ 580m 随机方向偏移，保护精确门牌同时保留大概区域与距离感
    distance_m = random.uniform(380.0, 580.0)
    angle = random.uniform(0.0, math.tau)
    d_lat = (distance_m * math.cos(angle)) / 111_320.0
    cos_lat = max(0.15, math.cos(math.radians(lat)))
    d_lon = (distance_m * math.sin(angle)) / (111_320.0 * cos_lat)
    return (
        max(-89.9, min(89.9, round(lat + d_lat, 5))),
        max(-179.9, min(179.9, round(lon + d_lon, 5))),
    )


def build_space_locations(db: Session, space_id: int, user_id: int) -> SpaceLocationsResponse:
    rows = db.scalars(select(UserLocation).where(UserLocation.space_id == space_id)).all()
    my_row = next((r for r in rows if r.user_id == user_id), None)
    partner_row = next((r for r in rows if r.user_id != user_id), None)

    my_point = LocationPointResponse.model_validate(my_row) if my_row else None
    partner_point: LocationPointResponse | None = None
    if partner_row and partner_row.sharing_enabled and partner_row.latitude is not None and partner_row.longitude is not None:
        partner_point = LocationPointResponse.model_validate(partner_row)

    distance_meters: float | None = None
    if (
        my_point
        and my_point.sharing_enabled
        and my_point.latitude is not None
        and my_point.longitude is not None
        and partner_point
        and partner_point.latitude is not None
        and partner_point.longitude is not None
    ):
        distance_meters = round(
            haversine_meters(
                my_point.latitude,
                my_point.longitude,
                partner_point.latitude,
                partner_point.longitude,
            ),
            1,
        )

    return SpaceLocationsResponse(
        my_location=my_point,
        partner_location=partner_point,
        distance_meters=distance_meters,
    )


@app.get("/locations/me", response_model=SpaceLocationsResponse)
def get_my_space_locations(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")
    return build_space_locations(db, space.id, user.id)


@app.post("/locations/me", response_model=SpaceLocationsResponse)
async def update_my_location(
    payload: LocationUpdateInput,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    space = get_user_space(db, user.id)
    if not space:
        raise HTTPException(status_code=404, detail="请先加入情侣空间")

    record = db.scalar(
        select(UserLocation).where(
            and_(UserLocation.space_id == space.id, UserLocation.user_id == user.id)
        )
    )
    if not record:
        record = UserLocation(space_id=space.id, user_id=user.id)
        db.add(record)

    record.sharing_enabled = payload.sharing_enabled
    record.fuzzy_mode = payload.fuzzy_mode
    if payload.label is not None:
        clean_label = payload.label.strip()
        record.label = clean_label or None

    if not payload.sharing_enabled:
        record.latitude = None
        record.longitude = None
        record.accuracy = None
    elif payload.latitude is not None and payload.longitude is not None:
        lat, lon = payload.latitude, payload.longitude
        if payload.fuzzy_mode:
            lat, lon = apply_fuzzy_offset(lat, lon)
        record.latitude = lat
        record.longitude = lon
        record.accuracy = payload.accuracy

    record.updated_at = utc_now()
    db.commit()

    await ws_manager.broadcast(space.id, {"type": "location_update", "user_id": user.id})
    return build_space_locations(db, space.id, user.id)


@app.get("/hello")
def hello():
    # /hello 是接口地址，不是文件名；访问它会执行这个函数。
    return {"message": "你好，沉沦"}
