"""Email/SMS delivery for optional account verification codes."""
from __future__ import annotations

import smtplib
from email.message import EmailMessage

import httpx

from ..config import settings


def channel_available(channel: str) -> bool:
    if channel == "email":
        return bool(settings.smtp_host and settings.auth_email_from)
    if channel == "sms":
        return bool(settings.twilio_account_sid and settings.twilio_auth_token and settings.twilio_from_number)
    return False


def send_code(channel: str, destination: str, code: str) -> None:
    message = f"Your RecruiMate verification code is {code}. It expires in {settings.auth_otp_expiry_minutes} minutes."
    if channel == "email":
        email = EmailMessage()
        email["Subject"] = "Your RecruiMate verification code"
        email["From"] = settings.auth_email_from
        email["To"] = destination
        email.set_content(message)
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            smtp.ehlo()
            if settings.smtp_starttls:
                smtp.starttls()
                smtp.ehlo()
            if settings.smtp_username:
                smtp.login(settings.smtp_username, settings.smtp_password)
            smtp.send_message(email)
        return

    url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json"
    response = httpx.post(
        url,
        data={"From": settings.twilio_from_number, "To": destination, "Body": message},
        auth=(settings.twilio_account_sid, settings.twilio_auth_token),
        timeout=10,
    )
    response.raise_for_status()
