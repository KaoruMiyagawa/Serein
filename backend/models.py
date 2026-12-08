from datetime import date, datetime, timezone

from sqlalchemy import Date, DateTime, Float, ForeignKey, LargeBinary, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


def utc_now() -> datetime:
    # 统一以无时区 UTC 时间写入数据库，兼容 MySQL DATETIME 与现有历史数据。
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    # 这个 Python 类对应 MySQL 中的 users 表。
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)  # 用户编号
    login: Mapped[str] = mapped_column(String(160), unique=True, index=True)  # 手机号、邮箱或第三方占位账号
    password_hash: Mapped[str] = mapped_column(String(255), default="")  # 加密后的密码；纯第三方登录用户可为空串
    nickname: Mapped[str | None] = mapped_column(String(80), nullable=True)  # 昵称，可为空
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)  # 头像地址，可为空
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)  # 注册时间

    oauth_accounts: Mapped[list["OAuthAccount"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )

    @property
    def has_password(self) -> bool:
        return bool(self.password_hash)

    @property
    def bound_providers(self) -> list[str]:
        return sorted({account.provider for account in self.oauth_accounts})


class OAuthAccount(Base):
    # 记录用户绑定的第三方身份（微信 / QQ），支持一个账号同时绑定多个平台。
    __tablename__ = "oauth_accounts"
    __table_args__ = (
        UniqueConstraint("provider", "provider_user_id", name="uq_oauth_provider_user"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    provider: Mapped[str] = mapped_column(String(20), index=True)  # "wechat" | "qq"
    provider_user_id: Mapped[str] = mapped_column(String(128))  # unionid 或 openid
    provider_nickname: Mapped[str | None] = mapped_column(String(80), nullable=True)
    provider_avatar: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)

    user: Mapped[User] = relationship(back_populates="oauth_accounts")


class CoupleSpace(Base):
    # 一个情侣空间对应 MySQL 中的一条记录。
    __tablename__ = "couple_spaces"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    invite_code: Mapped[str] = mapped_column(String(6), unique=True, index=True)
    pet_coat: Mapped[str] = mapped_column(String(24), default="ginger")
    pet_accessory: Mapped[str] = mapped_column(String(24), default="none")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)

    # 一个空间可以有多个成员；第一版业务规则限制为两人。
    members: Mapped[list["SpaceMember"]] = relationship(back_populates="space")

    @property
    def member_count(self) -> int:
        return len(self.members)


class SpaceMember(Base):
    # 这张关系表记录“哪个用户加入了哪个情侣空间”。
    __tablename__ = "space_members"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)

    space: Mapped[CoupleSpace] = relationship(back_populates="members")


class DailyCheckIn(Base):
    # 每一条记录代表：某个用户在某个情侣空间完成了一天的打卡。
    __tablename__ = "daily_check_ins"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    check_in_date: Mapped[date] = mapped_column(Date, index=True)
    note: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class Anniversary(Base):
    # 一个情侣空间可以保存多个纪念日，例如在一起、生日、旅行日。
    __tablename__ = "anniversaries"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    title: Mapped[str] = mapped_column(String(80))
    anniversary_date: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class Message(Base):
    # 留言属于情侣空间，但要记录是谁写的，另一半才能看到来源。
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    content: Mapped[str] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class Mood(Base):
    # 每个人每天在同一个情侣空间里保存一条心情。
    __tablename__ = "moods"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    mood_date: Mapped[date] = mapped_column(Date, index=True)
    mood_type: Mapped[str] = mapped_column(String(30))
    note: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class Memory(Base):
    # 回忆属于情侣空间，两个人都可以看到。
    __tablename__ = "memories"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(100))
    content: Mapped[str] = mapped_column(String(1000))
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    memory_date: Mapped[date] = mapped_column(Date, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class Letter(Base):
    # 情侣信箱：用信封装好并盖上火漆印章寄给另一半的信件。
    __tablename__ = "letters"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(100))
    content: Mapped[str] = mapped_column(String(3000))
    sign_off: Mapped[str | None] = mapped_column(String(80), nullable=True)
    seal_color: Mapped[str] = mapped_column(String(24), default="crimson")
    paper_theme: Mapped[str] = mapped_column(String(24), default="cream")
    stamp_type: Mapped[str] = mapped_column(String(24), default="moon")
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    unlock_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    opened_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class Wish(Base):
    # 共同愿望清单（情侣 100 件小事）。
    __tablename__ = "wishes"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    creator_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    completed: Mapped[bool] = mapped_column(default=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class DailyQuestionAnswer(Base):
    # 每日一问：双方各自回答后同时解锁对方的答案。
    __tablename__ = "daily_question_answers"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    question_date: Mapped[date] = mapped_column(Date, index=True)
    answer: Mapped[str] = mapped_column(String(400))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class UserLocation(Base):
    # 情侣位置共享：每人每个空间保存最新一条位置状态，支持随时暂停与模糊保护。
    __tablename__ = "user_locations"
    __table_args__ = (
        UniqueConstraint("space_id", "user_id", name="uq_location_space_user"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    accuracy: Mapped[float | None] = mapped_column(Float, nullable=True)
    label: Mapped[str | None] = mapped_column(String(80), nullable=True)
    sharing_enabled: Mapped[bool] = mapped_column(default=True)
    fuzzy_mode: Mapped[bool] = mapped_column(default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class StoredImage(Base):
    # 将压缩后的回忆照片与信件配图直接持久化到数据库，避免 Render 临时磁盘重启后裂图。
    __tablename__ = "stored_images"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    space_id: Mapped[int] = mapped_column(ForeignKey("couple_spaces.id"), index=True)
    category: Mapped[str] = mapped_column(String(20), index=True)  # "memory" | "letter"
    filename: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    content_type: Mapped[str] = mapped_column(String(50))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class UserAvatar(Base):
    # 存储用户上传的裁剪压缩头像，每个用户仅保留最新一条记录。
    __tablename__ = "user_avatars"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True, index=True)
    filename: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    content_type: Mapped[str] = mapped_column(String(50))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
