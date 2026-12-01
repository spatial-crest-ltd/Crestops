"""Authentication (email + password, server-side sessions in an HttpOnly cookie) and team management.

Passwords: scrypt (stdlib) with a per-user salt. Sessions: random token in the cookie, only its
SHA-256 is stored, so a database leak does not leak live sessions. Revoked on logout / password change.
"""

import base64
import hashlib
import hmac
import re
import secrets
import time
from datetime import timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from . import models as m
from . import services
from .config import settings
from .db import get_db
from .permissions import ASSIGNABLE_ROLES, MANAGEABLE, require

COOKIE = "crestops_session"
SESSION_TTL = timedelta(days=7)
Role = Literal["proprietor", "supervisor", "operator", "technician"]

# ---------------------------------------------------------------- passwords

_N, _R, _P = 2**14, 8, 1


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    return f"scrypt${_N}${_R}${_P}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored:
        return False
    try:
        _, n, r, p, salt, dk = stored.split("$")
        candidate = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), n=int(n), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(candidate, base64.b64decode(dk))
    except (ValueError, TypeError):
        return False


def check_strength(password: str, email: str | None) -> None:
    if len(password) < 10:
        raise HTTPException(422, "Password must be at least 10 characters")
    if email and password.strip().lower() == email.strip().lower():
        raise HTTPException(422, "Password must not be your email address")
    if not (re.search(r"[A-Za-z]", password) and re.search(r"\d", password)):
        raise HTTPException(422, "Password must contain letters and numbers")


# ---------------------------------------------------------------- brute-force guard (per email + IP, in memory)

_failures: dict[str, list[float]] = {}
MAX_FAILURES, WINDOW_S = 5, 300


def _guard_key(email: str, request: Request) -> str:
    return f"{email.lower()}|{request.client.host if request.client else '?'}"


def _check_lockout(key: str) -> None:
    recent = [t for t in _failures.get(key, []) if time.time() - t < WINDOW_S]
    _failures[key] = recent
    if len(recent) >= MAX_FAILURES:
        raise HTTPException(429, "Too many failed attempts. Try again in a few minutes.")


# ---------------------------------------------------------------- sessions & dependencies


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _set_cookie(response: Response, token: str) -> None:
    # SameSite=Lax: the web app and API share a host (different ports = same site), so the cookie flows.
    # Not Secure because the demo runs over plain HTTP on the LAN; enable behind HTTPS in production.
    response.set_cookie(COOKIE, token, max_age=int(SESSION_TTL.total_seconds()), httponly=True, samesite="lax", path="/")


def session_user(db: Session, token: str | None) -> m.User | None:
    if not token:
        return None
    s = db.get(m.UserSession, _token_hash(token))
    now = services.now()
    if s is None or s.expires_at < now:
        return None
    user = db.get(m.User, s.user_id)
    if user is None or not user.active:
        return None
    if (now - s.last_seen_at) > timedelta(minutes=5):
        s.last_seen_at = now
        db.commit()
    return user


def authenticated(db: Annotated[Session, Depends(get_db)], crestops_session: Annotated[str | None, Cookie()] = None) -> m.User:
    user = session_user(db, crestops_session)
    if user is None:
        raise HTTPException(401, "Not signed in")
    return user


def current_user(user: Annotated[m.User, Depends(authenticated)]) -> m.User:
    """Every operational endpoint: signed in AND password already changed if required."""
    if user.must_change_password:
        raise HTTPException(403, "Password change required")
    return user


# ---------------------------------------------------------------- DTOs


class UserOut(BaseModel):
    user_id: str
    name: str
    role: Role
    organisation: str
    email: str | None = None
    active: bool = True
    must_change_password: bool = False
    last_login_at: str | None = None


def user_out(u: m.User, org_name: str = "") -> UserOut:
    return UserOut(
        user_id=u.user_id, name=u.name, role=u.role, organisation=org_name, email=u.email,  # type: ignore[arg-type]
        active=u.active, must_change_password=u.must_change_password,
        last_login_at=u.last_login_at.isoformat() if u.last_login_at else None,
    )


def org_name(db: Session) -> str:
    org = db.get(m.Organisation, settings.organisation_id)
    return org.name if org else ""


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(max_length=200)


class NewUserIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    role: Role


class UserPatch(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    role: Role | None = None
    active: bool | None = None


class TempPasswordOut(BaseModel):
    user: UserOut
    temporary_password: str


def temp_password() -> str:
    alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    core = "".join(secrets.choice(alphabet) for _ in range(10))
    return f"{core[:5]}-{core[5:]}{secrets.randbelow(10)}"


# ---------------------------------------------------------------- routes

router = APIRouter()
Db = Annotated[Session, Depends(get_db)]


@router.post("/auth/login", response_model=UserOut)
def login(body: LoginIn, request: Request, response: Response, db: Db):
    email = body.email.strip().lower()
    key = _guard_key(email, request)
    _check_lockout(key)
    user = db.scalar(select(m.User).where(func.lower(m.User.email) == email))
    if user is None or not user.active or not verify_password(body.password, user.password_hash):
        _failures.setdefault(key, []).append(time.time())
        raise HTTPException(401, "Incorrect email or password")
    _failures.pop(key, None)
    token = secrets.token_urlsafe(32)
    now = services.now()
    db.add(m.UserSession(token_hash=_token_hash(token), user_id=user.user_id, created_at=now, expires_at=now + SESSION_TTL,
                         last_seen_at=now, user_agent=(request.headers.get("user-agent") or "")[:200]))
    user.last_login_at = now
    services.audit(db, user, "login", "user", user.user_id)
    db.commit()
    _set_cookie(response, token)
    return user_out(user, org_name(db))


@router.post("/auth/logout")
def logout(response: Response, db: Db, crestops_session: Annotated[str | None, Cookie()] = None):
    if crestops_session:
        db.execute(delete(m.UserSession).where(m.UserSession.token_hash == _token_hash(crestops_session)))
        db.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@router.get("/auth/me", response_model=UserOut)
def me(db: Db, user: Annotated[m.User, Depends(authenticated)]):
    return user_out(user, org_name(db))


@router.post("/auth/change-password", response_model=UserOut)
def change_password(
    body: ChangePasswordIn, response: Response, db: Db, user: Annotated[m.User, Depends(authenticated)],
    crestops_session: Annotated[str | None, Cookie()] = None,
):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(422, "Current password is incorrect")
    if body.new_password == body.current_password:
        raise HTTPException(422, "Choose a password different from the current one")
    check_strength(body.new_password, user.email)
    user.password_hash = hash_password(body.new_password)
    user.must_change_password = False
    # Sign out every other session; keep this one.
    keep = _token_hash(crestops_session) if crestops_session else ""
    db.execute(delete(m.UserSession).where(m.UserSession.user_id == user.user_id, m.UserSession.token_hash != keep))
    services.audit(db, user, "change_password", "user", user.user_id)
    db.commit()
    return user_out(user, org_name(db))


@router.get("/users", response_model=list[UserOut])
def users(db: Db, user: Annotated[m.User, Depends(current_user)]):
    """Assignment directory: who can receive a work order (name + role only, no emails or account data).
    The full staff list is the proprietor-only /team endpoint."""
    name = org_name(db)
    q = select(m.User).where(m.User.active).order_by(m.User.name)
    if user.role != "proprietor":
        q = q.where(m.User.role.in_(ASSIGNABLE_ROLES))
    return [UserOut(user_id=u.user_id, name=u.name, role=u.role, organisation=name) for u in db.scalars(q)]  # type: ignore[arg-type]


def _can_manage(actor: m.User, role: str) -> bool:
    return role in MANAGEABLE.get(actor.role, set())


@router.get("/team", response_model=list[UserOut])
def team(db: Db, user: Annotated[m.User, Depends(current_user)]):
    require(user, "manage_team")
    name = org_name(db)
    return [user_out(u, name) for u in db.scalars(select(m.User).order_by(m.User.active.desc(), m.User.role, m.User.name))]


@router.post("/team", response_model=TempPasswordOut, status_code=201)
def add_member(body: NewUserIn, db: Db, user: Annotated[m.User, Depends(current_user)]):
    require(user, "manage_team")
    if not _can_manage(user, body.role):
        raise HTTPException(403, f"A {user.role} cannot create {body.role} accounts")
    email = body.email.strip().lower()
    if db.scalar(select(m.User).where(func.lower(m.User.email) == email)):
        raise HTTPException(409, "An account with this email already exists")
    pw = temp_password()
    new = m.User(
        user_id=services.uid("u"), organisation_id=settings.organisation_id, name=body.name.strip(), role=body.role,
        email=email, password_hash=hash_password(pw), active=True, must_change_password=True, created_at=services.now(),
    )
    db.add(new)
    services.audit(db, user, "create_user", "user", new.user_id, role=body.role, email=email)
    db.commit()
    return TempPasswordOut(user=user_out(new, org_name(db)), temporary_password=pw)


def _managed_target(db: Session, actor: m.User, user_id: str) -> m.User:
    target = db.get(m.User, user_id)
    if target is None:
        raise HTTPException(404, "User not found")
    if not _can_manage(actor, target.role):
        raise HTTPException(403, f"A {actor.role} cannot manage {target.role} accounts")
    return target


@router.patch("/team/{user_id}", response_model=UserOut)
def edit_member(user_id: str, body: UserPatch, db: Db, user: Annotated[m.User, Depends(current_user)]):
    require(user, "manage_team")
    target = _managed_target(db, user, user_id)
    if target.user_id == user.user_id and (body.role or body.active is False):
        raise HTTPException(409, "You cannot change your own role or deactivate yourself")
    if body.role:
        if not _can_manage(user, body.role):
            raise HTTPException(403, f"A {user.role} cannot grant the {body.role} role")
        if target.role == "proprietor" and body.role != "proprietor" and _active_proprietors(db) <= 1:
            raise HTTPException(409, "There must always be at least one active proprietor")
        target.role = body.role
    if body.name:
        target.name = body.name.strip()
    if body.active is not None:
        if body.active is False and target.role == "proprietor" and _active_proprietors(db) <= 1:
            raise HTTPException(409, "There must always be at least one active proprietor")
        target.active = body.active
        if not body.active:
            db.execute(delete(m.UserSession).where(m.UserSession.user_id == target.user_id))
    services.audit(db, user, "update_user", "user", target.user_id, **body.model_dump(exclude_none=True))
    db.commit()
    return user_out(target, org_name(db))


@router.post("/team/{user_id}/reset-password", response_model=TempPasswordOut)
def reset_member_password(user_id: str, db: Db, user: Annotated[m.User, Depends(current_user)]):
    require(user, "manage_team")
    target = _managed_target(db, user, user_id)
    pw = temp_password()
    target.password_hash = hash_password(pw)
    target.must_change_password = True
    db.execute(delete(m.UserSession).where(m.UserSession.user_id == target.user_id))
    services.audit(db, user, "reset_password", "user", target.user_id)
    db.commit()
    return TempPasswordOut(user=user_out(target, org_name(db)), temporary_password=pw)


def _active_proprietors(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(m.User).where(m.User.role == "proprietor", m.User.active)) or 0
