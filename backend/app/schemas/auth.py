"""Authentication and user profile Pydantic schemas."""

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserRegisterRequest(BaseModel):
    """Payload for new user registration."""

    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class UserLoginRequest(BaseModel):
    """Payload for user login."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserProfileUpdateRequest(BaseModel):
    """Payload for updating the authenticated user's profile."""

    full_name: str | None = Field(default=None, min_length=2, max_length=120)


class UserResponse(BaseModel):
    """Public user profile returned by API (never exposes password hashes)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: EmailStr
    full_name: str
    is_active: bool
    created_at: datetime


class AuthResponse(BaseModel):
    """Authentication response containing JWT bearer token and user info."""

    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class LogoutResponse(BaseModel):
    """Response confirming token revocation."""

    message: str
