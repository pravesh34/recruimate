"""Tests for email-verified registration (one-time code) flow."""
from __future__ import annotations

import uuid

import pytest

from app.api import auth as auth_api


@pytest.fixture
def otp(monkeypatch):
    """Turn on email verification with a fake delivery channel."""
    sent: list[tuple[str, str, str]] = []
    monkeypatch.setattr(auth_api.settings, "auth_verify_email_enabled", True)
    monkeypatch.setattr(auth_api, "channel_available", lambda channel: True)
    monkeypatch.setattr(
        auth_api,
        "send_code",
        lambda channel, destination, code: sent.append((channel, destination, code)),
    )
    return sent


def _email() -> str:
    return f"otp-{uuid.uuid4().hex[:10]}@example.com"


def test_register_sends_a_code_and_withholds_tokens(client, otp):
    email = _email()
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "Str0ngPassw0rd", "display_name": "OTP"},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["verification_required"] == ["email"]
    assert "access_token" not in body
    assert len(otp) == 1
    channel, destination, code = otp[0]
    assert channel == "email"
    assert destination == email
    assert len(code) == 6 and code.isdigit()


def test_registration_completes_with_the_right_code(client, otp):
    email = _email()
    client.post("/api/auth/register", json={"email": email, "password": "Str0ngPassw0rd"})
    code = otp[-1][2]

    wrong = client.post(
        "/api/auth/register/complete",
        json={"email": email, "code": "000000" if code != "000000" else "111111", "password": "Str0ngPassw0rd"},
    )
    assert wrong.status_code == 400

    response = client.post(
        "/api/auth/register/complete",
        json={"email": email, "code": code, "password": "Str0ngPassw0rd"},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["access_token"]
    assert body["user"]["email"] == email
    assert body["user"]["email_verified"] is True

    # The code is single use.
    again = client.post(
        "/api/auth/register/complete",
        json={"email": email, "code": code, "password": "Str0ngPassw0rd"},
    )
    assert again.status_code == 400


def test_registering_again_while_pending_reissues_the_code(client, otp):
    """A candidate who never received the code must not be stranded."""
    email = _email()
    first = client.post("/api/auth/register", json={"email": email, "password": "Str0ngPassw0rd"})
    assert first.status_code == 201

    second = client.post("/api/auth/register", json={"email": email, "password": "Str0ngPassw0rd"})
    assert second.status_code == 201, second.text
    assert second.json()["verification_required"] == ["email"]
    assert len(otp) == 2
    # Only the newest code works.
    assert otp[0][2] != otp[1][2]
    response = client.post(
        "/api/auth/register/complete",
        json={"email": email, "code": otp[1][2], "password": "Str0ngPassw0rd"},
    )
    assert response.status_code == 201, response.text


def test_registering_an_existing_account_conflicts(client, otp):
    email = _email()
    client.post("/api/auth/register", json={"email": email, "password": "Str0ngPassw0rd"})
    client.post(
        "/api/auth/register/complete",
        json={"email": email, "code": otp[-1][2], "password": "Str0ngPassw0rd"},
    )
    response = client.post("/api/auth/register", json={"email": email, "password": "Str0ngPassw0rd"})
    assert response.status_code == 409


def test_login_is_blocked_until_the_email_is_verified(client, otp):
    email = _email()
    client.post("/api/auth/register", json={"email": email, "password": "Str0ngPassw0rd"})

    blocked = client.post("/api/auth/login", json={"email": email, "password": "Str0ngPassw0rd"})
    # A pending account has no password yet, so the failure stays the same
    # message as a wrong password: no account enumeration.
    assert blocked.status_code == 401
    assert blocked.json()["detail"] == "Incorrect email or password."

    client.post(
        "/api/auth/register/complete",
        json={"email": email, "code": otp[-1][2], "password": "Str0ngPassw0rd"},
    )
    allowed = client.post("/api/auth/login", json={"email": email, "password": "Str0ngPassw0rd"})
    assert allowed.status_code == 200, allowed.text
    assert allowed.json()["access_token"]


def test_registration_without_verification_issues_tokens_directly(client, monkeypatch):
    """With verification off, registration is a single step."""
    monkeypatch.setattr(auth_api.settings, "auth_verify_email_enabled", False)
    email = _email()
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "Str0ngPassw0rd", "display_name": "Local"},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["access_token"]
    assert "verification_required" not in body
