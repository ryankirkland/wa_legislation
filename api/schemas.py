from __future__ import annotations

from pydantic import BaseModel, EmailStr, Field
from typing import Literal


class HealthResponse(BaseModel):
    status: str


class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class AuthResponse(BaseModel):
    token: str
    user_id: int
    email: str


class MeResponse(BaseModel):
    user_id: int
    email: str


class FollowRequest(BaseModel):
    entity_type: Literal["bill", "legislator", "committee", "category"]
    entity_key: str


class FollowItem(BaseModel):
    entity_type: str
    entity_key: str
    created_at: str
