from datetime import date, datetime, timezone

from pydantic import BaseModel, Field, field_serializer


def serialize_utc_datetime(value: datetime) -> str:
    # 数据库读出的无时区时间统一视为 UTC，序列化为带 Z 后缀的 ISO-8601 字符串。
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


class AuthInput(BaseModel):
    # 注册和登录时，前端必须提交的数据格式。
    login: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    # 返回给前端的用户信息；故意不返回 password_hash。
    id: int
    login: str
    nickname: str | None
    avatar_url: str | None = None
    has_password: bool = True
    bound_providers: list[str] = Field(default_factory=list)

    model_config = {"from_attributes": True}


class ProfileUpdate(BaseModel):
    nickname: str = Field(min_length=1, max_length=80)


class PasswordChange(BaseModel):
    old_password: str | None = Field(default=None, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class OAuthProviderStatus(BaseModel):
    provider: str
    label: str
    enabled: bool
    mode: str  # "live" | "mock" | "unconfigured"


class OAuthExchangeInput(BaseModel):
    ticket: str = Field(min_length=10, max_length=2048)


class OAuthExchangeResponse(TokenResponse):
    action: str  # "login" | "bind"
    provider: str


class OAuthBindUrlResponse(BaseModel):
    authorize_url: str


class SpaceCreate(BaseModel):
    name: str | None = Field(default=None, max_length=80)


class SpaceUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=80)


class SpaceJoin(BaseModel):
    invite_code: str = Field(min_length=6, max_length=6)


class SpaceResponse(BaseModel):
    id: int
    name: str | None
    invite_code: str
    member_count: int = 1
    pet_coat: str = "ginger"
    pet_accessory: str = "none"
    partner_nickname: str | None = None
    partner_avatar_url: str | None = None

    model_config = {"from_attributes": True}


class PetStyleUpdate(BaseModel):
    pet_coat: str = Field(default="ginger", max_length=24)
    pet_accessory: str = Field(default="none", max_length=24)


class PetStatusResponse(BaseModel):
    pet_coat: str
    pet_accessory: str
    fish_count: int
    unlocked_coats: list[str]
    unlocked_accessories: list[str]


class WishCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)


class WishResponse(BaseModel):
    id: int
    creator_id: int
    title: str
    completed: bool
    completed_at: datetime | None
    created_at: datetime

    @field_serializer("completed_at")
    def serialize_completed_at(self, value: datetime | None) -> str | None:
        return serialize_utc_datetime(value) if value else None

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        return serialize_utc_datetime(value)

    model_config = {"from_attributes": True}


class DailyQuestionAnswerInput(BaseModel):
    answer: str = Field(min_length=1, max_length=400)


class DailyQuestionResponse(BaseModel):
    question_date: str
    question_number: int
    question_text: str
    my_answer: str | None = None
    partner_answered: bool = False
    partner_answer: str | None = None
    unlocked: bool = False


class LocationUpdateInput(BaseModel):
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0, le=100000)
    label: str | None = Field(default=None, max_length=80)
    sharing_enabled: bool = True
    fuzzy_mode: bool = False


class LocationPointResponse(BaseModel):
    user_id: int
    latitude: float | None = None
    longitude: float | None = None
    accuracy: float | None = None
    label: str | None = None
    sharing_enabled: bool = True
    fuzzy_mode: bool = False
    updated_at: datetime

    @field_serializer("updated_at")
    def serialize_updated_at(self, value: datetime) -> str:
        return serialize_utc_datetime(value)

    model_config = {"from_attributes": True}


class SpaceLocationsResponse(BaseModel):
    my_location: LocationPointResponse | None = None
    partner_location: LocationPointResponse | None = None
    distance_meters: float | None = None


class DailyCheckInInput(BaseModel):
    note: str | None = Field(default=None, max_length=200)


class DailyCheckInResponse(BaseModel):
    # 返回今天两个人各自是否完成打卡、打卡寄语，以及累计/连续打卡天数统计。
    check_in_date: str
    my_checked_in: bool
    partner_checked_in: bool
    my_note: str | None = None
    partner_note: str | None = None
    total_days: int = 0
    both_total_days: int = 0
    current_streak_days: int = 0


class AnniversaryCreate(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    anniversary_date: date


class AnniversaryUpdate(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    anniversary_date: date


class AnniversaryResponse(BaseModel):
    id: int
    title: str
    anniversary_date: date

    model_config = {"from_attributes": True}


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=500)


class MessageResponse(BaseModel):
    id: int
    user_id: int
    content: str
    created_at: datetime

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        return serialize_utc_datetime(value)

    model_config = {"from_attributes": True}


class MoodCreate(BaseModel):
    mood_type: str = Field(min_length=1, max_length=30)
    note: str | None = Field(default=None, max_length=200)


class MoodResponse(BaseModel):
    id: int
    user_id: int
    mood_date: date
    mood_type: str
    note: str | None

    model_config = {"from_attributes": True}


class MemoryCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    content: str = Field(min_length=1, max_length=1000)
    memory_date: date


class MemoryUpdate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    content: str = Field(min_length=1, max_length=1000)
    memory_date: date


class MemoryResponse(BaseModel):
    id: int
    user_id: int
    title: str
    content: str
    image_url: str | None
    memory_date: date
    created_at: datetime

    @field_serializer("image_url")
    def serialize_image_url(self, value: str | None) -> str | None:
        if not value:
            return None
        legacy_prefix = "/uploads/memories/"
        if value.startswith(legacy_prefix):
            return f"/memories/images/{value[len(legacy_prefix):]}"
        return value

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        return serialize_utc_datetime(value)

    model_config = {"from_attributes": True}


class LetterCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    content: str = Field(min_length=1, max_length=3000)
    sign_off: str | None = Field(default=None, max_length=80)
    seal_color: str = Field(default="crimson", max_length=24)
    paper_theme: str = Field(default="cream", max_length=24)
    stamp_type: str = Field(default="moon", max_length=24)
    unlock_at: date | None = None


class LetterResponse(BaseModel):
    id: int
    sender_id: int
    title: str
    content: str
    sign_off: str | None
    seal_color: str
    paper_theme: str
    stamp_type: str = "moon"
    image_url: str | None = None
    unlock_at: date | None = None
    opened_at: datetime | None
    created_at: datetime

    @field_serializer("opened_at")
    def serialize_opened_at(self, value: datetime | None) -> str | None:
        if value is None:
            return None
        return serialize_utc_datetime(value)

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        return serialize_utc_datetime(value)

    model_config = {"from_attributes": True}
