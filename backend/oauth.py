import hashlib
import html
import json
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlencode, urlparse

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import HTMLResponse, RedirectResponse
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from auth import ALGORITHM, SECRET_KEY, create_access_token, get_current_user
from database import get_db
from models import OAuthAccount, User
from schemas import (
    OAuthBindUrlResponse,
    OAuthExchangeInput,
    OAuthExchangeResponse,
    OAuthProviderStatus,
    UserResponse,
)

router = APIRouter(prefix="/auth/oauth", tags=["oauth"])

PROVIDER_LABELS: dict[str, str] = {
    "wechat": "微信",
    "qq": "QQ",
}

LOCAL_ORIGIN_PATTERN = re.compile(
    r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$"
)

# 记录已经使用过的一次性 ticket jti，避免重放。
_used_tickets: dict[str, float] = {}


def _is_mock_enabled() -> bool:
    return os.getenv("OAUTH_MOCK_ENABLED", "").strip().lower() in {"1", "true", "yes", "on"}


def _default_frontend_url() -> str:
    configured = os.getenv("FRONTEND_URL", "").strip().rstrip("/")
    if configured:
        return configured
    cors_origins = [
        item.strip().rstrip("/")
        for item in os.getenv("CORS_ORIGINS", "").split(",")
        if item.strip()
    ]
    if cors_origins:
        return cors_origins[0]
    return "http://localhost:5173"


def _resolve_frontend_origin(candidate: str | None) -> str:
    fallback = _default_frontend_url()
    if not candidate:
        return fallback
    cleaned = candidate.strip().rstrip("/")
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return fallback
    origin = f"{parsed.scheme}://{parsed.netloc}"
    allowed = {
        item.strip().rstrip("/")
        for item in os.getenv("CORS_ORIGINS", "").split(",")
        if item.strip()
    }
    allowed.add(fallback)
    if origin in allowed or LOCAL_ORIGIN_PATTERN.match(origin):
        return origin
    return fallback


def _get_provider_config(provider: str) -> dict[str, str]:
    if provider == "wechat":
        return {
            "app_id": os.getenv("WECHAT_APP_ID", "").strip(),
            "app_secret": os.getenv("WECHAT_APP_SECRET", "").strip(),
            "redirect_uri": os.getenv("WECHAT_REDIRECT_URI", "").strip(),
        }
    if provider == "qq":
        return {
            "app_id": os.getenv("QQ_APP_ID", "").strip(),
            "app_secret": os.getenv("QQ_APP_KEY", "").strip(),
            "redirect_uri": os.getenv("QQ_REDIRECT_URI", "").strip(),
        }
    raise HTTPException(status_code=404, detail="不支持的第三方登录平台")


def _get_provider_mode(provider: str) -> str:
    config = _get_provider_config(provider)
    if config["app_id"] and config["app_secret"]:
        return "live"
    if _is_mock_enabled():
        return "mock"
    return "unconfigured"


def _build_callback_uri(request: Request, provider: str) -> str:
    configured = _get_provider_config(provider)["redirect_uri"]
    if configured:
        return configured
    return str(request.url_for("oauth_callback", provider=provider))


def _create_state_token(
    provider: str,
    frontend_origin: str,
    bind_user_id: int | None = None,
) -> str:
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    payload = {
        "purpose": "oauth_state",
        "provider": provider,
        "frontend_origin": frontend_origin,
        "bind_user_id": bind_user_id,
        "nonce": secrets.token_urlsafe(12),
        "exp": expires_at,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def _decode_state_token(state: str, expected_provider: str) -> dict:
    try:
        payload = jwt.decode(state, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError as exc:
        raise HTTPException(status_code=400, detail="授权状态无效或已过期，请重试") from exc

    if payload.get("purpose") != "oauth_state" or payload.get("provider") != expected_provider:
        raise HTTPException(status_code=400, detail="授权状态不匹配，请重试")
    return payload


def _create_exchange_ticket(user_id: int, action: str, provider: str) -> str:
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=2)
    payload = {
        "purpose": "oauth_ticket",
        "jti": secrets.token_urlsafe(16),
        "sub": str(user_id),
        "action": action,
        "provider": provider,
        "exp": expires_at,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def _consume_exchange_ticket(ticket: str) -> dict:
    now_ts = datetime.now(timezone.utc).timestamp()
    expired_keys = [key for key, exp_ts in _used_tickets.items() if exp_ts <= now_ts]
    for key in expired_keys:
        _used_tickets.pop(key, None)

    try:
        payload = jwt.decode(ticket, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError as exc:
        raise HTTPException(status_code=400, detail="登录票据无效或已过期，请重新登录") from exc

    if payload.get("purpose") != "oauth_ticket":
        raise HTTPException(status_code=400, detail="登录票据类型无效")

    jti = str(payload.get("jti") or "")
    if not jti or jti in _used_tickets:
        raise HTTPException(status_code=400, detail="登录票据已被使用，请重新登录")

    exp_ts = float(payload.get("exp") or (now_ts + 120))
    _used_tickets[jti] = exp_ts
    return payload


def _frontend_callback_redirect(frontend_origin: str, params: dict[str, str]) -> RedirectResponse:
    return RedirectResponse(
        url=f"{frontend_origin}/oauth/callback?{urlencode(params)}",
        status_code=status.HTTP_302_FOUND,
    )


def _build_authorize_url(request: Request, provider: str, state: str) -> str:
    mode = _get_provider_mode(provider)
    if mode == "mock":
        base_url = str(request.url_for("oauth_mock_page", provider=provider))
        return f"{base_url}?{urlencode({'state': state})}"

    config = _get_provider_config(provider)
    redirect_uri = _build_callback_uri(request, provider)

    if provider == "wechat":
        query = urlencode(
            {
                "appid": config["app_id"],
                "redirect_uri": redirect_uri,
                "response_type": "code",
                "scope": "snsapi_login",
                "state": state,
            }
        )
        return f"https://open.weixin.qq.com/connect/qrconnect?{query}#wechat_redirect"

    query = urlencode(
        {
            "response_type": "code",
            "client_id": config["app_id"],
            "redirect_uri": redirect_uri,
            "state": state,
            "scope": "get_user_info",
        }
    )
    return f"https://graph.qq.com/oauth2.0/authorize?{query}"


def _parse_qq_response(raw_text: str) -> dict:
    text = raw_text.strip()
    if text.startswith("callback("):
        match = re.search(r"callback\(\s*(\{.*\})\s*\)", text, re.DOTALL)
        if match:
            return json.loads(match.group(1))
    if text.startswith("{"):
        return json.loads(text)
    parsed = parse_qs(text)
    return {key: values[0] for key, values in parsed.items() if values}


async def _fetch_wechat_profile(code: str) -> dict[str, str | None]:
    config = _get_provider_config("wechat")
    async with httpx.AsyncClient(timeout=10.0) as client:
        token_resp = await client.get(
            "https://api.weixin.qq.com/sns/oauth2/access_token",
            params={
                "appid": config["app_id"],
                "secret": config["app_secret"],
                "code": code,
                "grant_type": "authorization_code",
            },
        )
        token_resp.raise_for_status()
        token_data = token_resp.json()
        if token_data.get("errcode"):
            raise RuntimeError(token_data.get("errmsg") or "微信授权码换取令牌失败")

        access_token = token_data.get("access_token")
        openid = token_data.get("openid")
        unionid = token_data.get("unionid")
        if not access_token or not openid:
            raise RuntimeError("微信返回缺少 openid 或 access_token")

        nickname = None
        avatar = None
        info_resp = await client.get(
            "https://api.weixin.qq.com/sns/userinfo",
            params={
                "access_token": access_token,
                "openid": openid,
                "lang": "zh_CN",
            },
        )
        if info_resp.is_success:
            info_data = info_resp.json()
            if not info_data.get("errcode"):
                nickname = info_data.get("nickname")
                avatar = info_data.get("headimgurl")
                unionid = info_data.get("unionid") or unionid

        return {
            "provider_user_id": str(unionid or openid),
            "nickname": str(nickname).strip()[:80] if nickname else None,
            "avatar": str(avatar).strip()[:500] if avatar else None,
        }


async def _fetch_qq_profile(code: str, redirect_uri: str) -> dict[str, str | None]:
    config = _get_provider_config("qq")
    async with httpx.AsyncClient(timeout=10.0) as client:
        token_resp = await client.get(
            "https://graph.qq.com/oauth2.0/token",
            params={
                "grant_type": "authorization_code",
                "client_id": config["app_id"],
                "client_secret": config["app_secret"],
                "code": code,
                "redirect_uri": redirect_uri,
                "fmt": "json",
            },
        )
        token_resp.raise_for_status()
        token_data = _parse_qq_response(token_resp.text)
        if token_data.get("error"):
            raise RuntimeError(token_data.get("error_description") or "QQ 授权码换取令牌失败")

        access_token = token_data.get("access_token")
        if not access_token:
            raise RuntimeError("QQ 返回缺少 access_token")

        me_resp = await client.get(
            "https://graph.qq.com/oauth2.0/me",
            params={"access_token": access_token, "fmt": "json"},
        )
        me_resp.raise_for_status()
        me_data = _parse_qq_response(me_resp.text)
        openid = me_data.get("openid")
        if not openid:
            raise RuntimeError(me_data.get("error_description") or "无法获取 QQ openid")

        nickname = None
        avatar = None
        info_resp = await client.get(
            "https://graph.qq.com/user/get_user_info",
            params={
                "access_token": access_token,
                "oauth_consumer_key": config["app_id"],
                "openid": openid,
            },
        )
        if info_resp.is_success:
            info_data = info_resp.json()
            if info_data.get("ret") == 0:
                nickname = info_data.get("nickname")
                avatar = info_data.get("figureurl_qq_2") or info_data.get("figureurl_qq_1")

        return {
            "provider_user_id": str(openid),
            "nickname": str(nickname).strip()[:80] if nickname else None,
            "avatar": str(avatar).strip()[:500] if avatar else None,
        }


def _generate_oauth_login(db: Session, provider: str, provider_user_id: str) -> str:
    digest = hashlib.sha256(f"{provider}:{provider_user_id}".encode("utf-8")).hexdigest()[:12]
    candidate = f"{provider}_{digest}"
    suffix = 0
    while db.scalar(select(User).where(User.login == candidate)):
        suffix += 1
        candidate = f"{provider}_{digest}_{suffix}"
    return candidate


@router.get("/providers", response_model=list[OAuthProviderStatus])
def list_oauth_providers():
    result: list[OAuthProviderStatus] = []
    for provider, label in PROVIDER_LABELS.items():
        mode = _get_provider_mode(provider)
        result.append(
            OAuthProviderStatus(
                provider=provider,
                label=label,
                enabled=mode in {"live", "mock"},
                mode=mode,
            )
        )
    return result


@router.get("/{provider}/login")
def oauth_login(
    provider: str,
    request: Request,
    frontend_origin: str | None = Query(default=None),
):
    if provider not in PROVIDER_LABELS:
        raise HTTPException(status_code=404, detail="不支持的第三方登录平台")

    resolved_origin = _resolve_frontend_origin(frontend_origin)
    mode = _get_provider_mode(provider)
    if mode == "unconfigured":
        label = PROVIDER_LABELS[provider]
        return _frontend_callback_redirect(
            resolved_origin,
            {"oauth_error": f"{label}登录尚未配置开放平台参数，可在后端 .env 开启配置或模拟模式"},
        )

    state = _create_state_token(provider=provider, frontend_origin=resolved_origin)
    authorize_url = _build_authorize_url(request, provider, state)
    return RedirectResponse(url=authorize_url, status_code=status.HTTP_302_FOUND)


@router.post("/{provider}/bind-url", response_model=OAuthBindUrlResponse)
def oauth_bind_url(
    provider: str,
    request: Request,
    frontend_origin: str | None = Query(default=None),
    user: User = Depends(get_current_user),
):
    if provider not in PROVIDER_LABELS:
        raise HTTPException(status_code=404, detail="不支持的第三方登录平台")

    mode = _get_provider_mode(provider)
    if mode == "unconfigured":
        label = PROVIDER_LABELS[provider]
        raise HTTPException(
            status_code=400,
            detail=f"{label}登录尚未配置开放平台参数，请先在 backend/.env 配置或开启 OAUTH_MOCK_ENABLED=true",
        )

    resolved_origin = _resolve_frontend_origin(frontend_origin)
    state = _create_state_token(
        provider=provider,
        frontend_origin=resolved_origin,
        bind_user_id=user.id,
    )
    authorize_url = _build_authorize_url(request, provider, state)
    return OAuthBindUrlResponse(authorize_url=authorize_url)


@router.get("/{provider}/mock", name="oauth_mock_page", response_class=HTMLResponse)
def oauth_mock_page(
    provider: str,
    request: Request,
    state: str = Query(...),
):
    if provider not in PROVIDER_LABELS or _get_provider_mode(provider) != "mock":
        raise HTTPException(status_code=404, detail="模拟授权页未启用")

    state_payload = _decode_state_token(state, provider)
    label = PROVIDER_LABELS[provider]
    action_text = "绑定到当前沉沦账号" if state_payload.get("bind_user_id") else "登录沉沦 Serein"
    accent = "#07c160" if provider == "wechat" else "#12b7f5"
    callback_url = html.escape(str(request.url_for("oauth_callback", provider=provider)))
    safe_state = html.escape(state)
    default_id = f"demo_{provider}_01"
    default_name = f"{label}测试用户"

    page_html = f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{label}模拟授权 · Serein</title>
  <style>
    body {{
      margin: 0; min-height: 100vh; display: grid; place-items: center;
      background: #f5efe8; color: #382e28; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      padding: 20px;
    }}
    .card {{
      width: min(100%, 380px); background: #fffdf9; border-radius: 24px;
      padding: 28px 24px; box-shadow: 0 20px 50px -20px rgba(56, 46, 40, 0.22);
      border: 1px solid rgba(92, 72, 58, 0.08);
    }}
    .badge {{
      display: inline-block; padding: 4px 10px; border-radius: 999px;
      background: rgba(196, 118, 100, 0.12); color: #a95d4c; font-size: 12px; margin-bottom: 12px;
    }}
    h1 {{ margin: 0 0 8px; font-size: 22px; }}
    p {{ margin: 0 0 18px; color: #8c7f75; font-size: 13px; line-height: 1.5; }}
    label {{ display: block; font-size: 12px; color: #8c7f75; margin-bottom: 6px; }}
    input {{
      width: 100%; box-sizing: border-box; padding: 11px 13px; border-radius: 12px;
      border: 1px solid rgba(92, 72, 58, 0.15); margin-bottom: 14px; font-size: 14px;
    }}
    button {{
      width: 100%; padding: 12px; border: 0; border-radius: 14px;
      background: {accent}; color: #fff; font-size: 14px; font-weight: 600; cursor: pointer;
    }}
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">本地开发模拟模式</span>
    <h1>{label}快捷授权</h1>
    <p>即将使用模拟{label}身份{action_text}。生产环境填入真实 AppID / Secret 后将自动切换为官方授权页。</p>
    <form method="get" action="{callback_url}">
      <input type="hidden" name="state" value="{safe_state}" />
      <label>模拟 OpenID（相同 OpenID 对应同一账号）</label>
      <input name="code" value="{default_id}" required />
      <label>模拟昵称</label>
      <input name="mock_nickname" value="{default_name}" maxlength="80" required />
      <button type="submit">确认授权并继续</button>
    </form>
  </div>
</body>
</html>"""
    return HTMLResponse(content=page_html)


@router.get("/{provider}/callback", name="oauth_callback")
async def oauth_callback(
    provider: str,
    request: Request,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    mock_nickname: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    if provider not in PROVIDER_LABELS:
        raise HTTPException(status_code=404, detail="不支持的第三方登录平台")

    fallback_origin = _default_frontend_url()
    if not state:
        return _frontend_callback_redirect(fallback_origin, {"oauth_error": "缺少授权状态参数，请重试"})

    try:
        state_payload = _decode_state_token(state, provider)
    except HTTPException as exc:
        return _frontend_callback_redirect(fallback_origin, {"oauth_error": str(exc.detail)})

    frontend_origin = _resolve_frontend_origin(state_payload.get("frontend_origin"))
    bind_user_id = state_payload.get("bind_user_id")
    label = PROVIDER_LABELS[provider]

    if not code:
        return _frontend_callback_redirect(frontend_origin, {"oauth_error": f"已取消{label}授权"})

    mode = _get_provider_mode(provider)
    try:
        if mode == "mock":
            profile = {
                "provider_user_id": code.strip()[:120],
                "nickname": (mock_nickname or f"{label}用户").strip()[:80],
                "avatar": None,
            }
        elif mode == "live":
            if provider == "wechat":
                profile = await _fetch_wechat_profile(code)
            else:
                profile = await _fetch_qq_profile(code, _build_callback_uri(request, provider))
        else:
            return _frontend_callback_redirect(frontend_origin, {"oauth_error": f"{label}登录尚未配置"})
    except Exception as exc:
        return _frontend_callback_redirect(
            frontend_origin,
            {"oauth_error": f"{label}授权失败：{exc}"},
        )

    provider_user_id = profile["provider_user_id"]
    if not provider_user_id:
        return _frontend_callback_redirect(frontend_origin, {"oauth_error": f"未获取到有效的{label}身份标识"})

    existing_account = db.scalar(
        select(OAuthAccount).where(
            OAuthAccount.provider == provider,
            OAuthAccount.provider_user_id == provider_user_id,
        )
    )

    if bind_user_id is not None:
        target_user = db.get(User, int(bind_user_id))
        if not target_user:
            return _frontend_callback_redirect(frontend_origin, {"oauth_error": "当前账号不存在，请重新登录后再绑定"})

        if existing_account and existing_account.user_id != target_user.id:
            return _frontend_callback_redirect(
                frontend_origin,
                {"oauth_error": f"该{label}账号已经绑定了其他沉沦账号"},
            )

        if existing_account:
            existing_account.provider_nickname = profile["nickname"]
            existing_account.provider_avatar = profile["avatar"]
        else:
            db.add(
                OAuthAccount(
                    user_id=target_user.id,
                    provider=provider,
                    provider_user_id=provider_user_id,
                    provider_nickname=profile["nickname"],
                    provider_avatar=profile["avatar"],
                )
            )
        if not target_user.avatar_url and profile["avatar"]:
            target_user.avatar_url = profile["avatar"]
        db.commit()
        ticket = _create_exchange_ticket(target_user.id, action="bind", provider=provider)
        return _frontend_callback_redirect(frontend_origin, {"ticket": ticket})

    if existing_account:
        user = db.get(User, existing_account.user_id)
        if not user:
            return _frontend_callback_redirect(frontend_origin, {"oauth_error": "关联账号异常，请联系管理员"})
        existing_account.provider_nickname = profile["nickname"]
        existing_account.provider_avatar = profile["avatar"]
        if not user.avatar_url and profile["avatar"]:
            user.avatar_url = profile["avatar"]
        db.commit()
    else:
        user = User(
            login=_generate_oauth_login(db, provider, provider_user_id),
            password_hash="",
            nickname=profile["nickname"] or f"{label}用户",
            avatar_url=profile["avatar"],
        )
        db.add(user)
        db.flush()
        db.add(
            OAuthAccount(
                user_id=user.id,
                provider=provider,
                provider_user_id=provider_user_id,
                provider_nickname=profile["nickname"],
                provider_avatar=profile["avatar"],
            )
        )
        db.commit()

    ticket = _create_exchange_ticket(user.id, action="login", provider=provider)
    return _frontend_callback_redirect(frontend_origin, {"ticket": ticket})


@router.post("/exchange", response_model=OAuthExchangeResponse)
def oauth_exchange(payload: OAuthExchangeInput, db: Session = Depends(get_db)):
    ticket_payload = _consume_exchange_ticket(payload.ticket)
    try:
        user_id = int(ticket_payload.get("sub") or "")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="登录票据中的用户信息无效") from exc

    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    return OAuthExchangeResponse(
        access_token=create_access_token(user.id),
        token_type="bearer",
        user=UserResponse.model_validate(user),
        action=str(ticket_payload.get("action") or "login"),
        provider=str(ticket_payload.get("provider") or ""),
    )


@router.delete("/{provider}/unbind", response_model=UserResponse)
def oauth_unbind(
    provider: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if provider not in PROVIDER_LABELS:
        raise HTTPException(status_code=404, detail="不支持的第三方登录平台")

    account = db.scalar(
        select(OAuthAccount).where(
            OAuthAccount.user_id == user.id,
            OAuthAccount.provider == provider,
        )
    )
    if not account:
        raise HTTPException(status_code=404, detail="当前账号尚未绑定该平台")

    remaining_oauth_count = len([item for item in user.oauth_accounts if item.id != account.id])
    if not user.has_password and remaining_oauth_count == 0:
        raise HTTPException(
            status_code=400,
            detail="请先设置登录密码或绑定其他平台，避免解绑后无法登录",
        )

    db.delete(account)
    db.commit()
    db.refresh(user)
    return user
