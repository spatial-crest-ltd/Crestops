"""Role permission matrix — the single source of truth (mirrored in client/src/stores/session.ts)."""

from fastapi import HTTPException

from . import models as m

PERMISSIONS: dict[str, set[str]] = {
    "review_report": {"supervisor", "proprietor"},
    "assign_work": {"operator", "supervisor", "proprietor"},
    "execute_work": {"technician", "supervisor", "proprietor"},
    "close_work": {"supervisor", "proprietor"},
    "manage_models": {"supervisor", "proprietor"},
    "manage_team": {"proprietor"},  # staff list and account administration: proprietor only
    "reset_demo": {"supervisor", "proprietor"},
}

# Who can receive a work order.
ASSIGNABLE_ROLES = {"technician", "supervisor"}

# Which roles each manager may create, edit, reset or deactivate.
MANAGEABLE: dict[str, set[str]] = {
    "proprietor": {"proprietor", "supervisor", "operator", "technician"},
}


def allowed(user: m.User, action: str) -> bool:
    return user.role in PERMISSIONS[action]


def require(user: m.User, action: str) -> None:
    if not allowed(user, action):
        roles = " or ".join(sorted(PERMISSIONS[action]))
        raise HTTPException(403, f"Requires role: {roles} (you are {user.role})")
