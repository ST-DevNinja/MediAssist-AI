"""Gmail SMTP email delivery service for registration OTP verification."""

import asyncio
import smtplib
from email.message import EmailMessage
from email.utils import formatdate, make_msgid

from app.core.config import settings
from app.core.logging import logger


def _send_smtp_sync(to_email: str, full_name: str, otp_code: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = "Your MediAssist AI verification code"
    msg["From"] = f"MediAssist AI <{settings.SMTP_EMAIL}>"
    msg["To"] = to_email
    msg["Reply-To"] = settings.SMTP_EMAIL
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = make_msgid(domain="gmail.com")
    msg["X-Auto-Response-Suppress"] = "OOF, AutoReply"

    plain_body = (
        f"Hello {full_name},\n\n"
        f"Your MediAssist AI verification code is: {otp_code}\n\n"
        f"This code expires in {settings.OTP_EXPIRE_MINUTES} minutes.\n"
        f"If you did not request this registration, please ignore this email.\n\n"
        f"MediAssist AI (Pakistan Clinical Network)"
    )
    html_body = (
        "<div style=\"font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;"
        "border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;color:#0f172a;\">"
        "<h2 style=\"margin:0 0 12px;color:#0b1426;font-size:18px;\">MediAssist AI Verification</h2>"
        f"<p style=\"margin:0 0 16px;font-size:14px;\">Hello {full_name},</p>"
        "<p style=\"margin:0 0 12px;font-size:14px;\">Use the 6-digit code below to verify your account:</p>"
        f"<div style=\"font-size:28px;font-weight:700;letter-spacing:6px;padding:14px 18px;"
        f"background:#eff6ff;color:#1d4ed8;border-radius:10px;text-align:center;margin:0 0 16px;\">{otp_code}</div>"
        f"<p style=\"margin:0;font-size:12px;color:#64748b;\">Expires in {settings.OTP_EXPIRE_MINUTES} minutes. "
        "If you did not request this, you can safely ignore this email.</p>"
        "</div>"
    )

    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
        server.starttls()
        server.login(settings.SMTP_EMAIL, settings.SMTP_APP_PASSWORD)
        server.send_message(msg)


async def send_otp_email(to_email: str, full_name: str, otp_code: str) -> str:
    """Send a 6-digit OTP via Gmail SMTP, or fall back to dev console if SMTP is unconfigured."""
    if not settings.SMTP_EMAIL.strip() or not settings.SMTP_APP_PASSWORD.strip():
        logger.info(f"[DEV OTP] Email={to_email} | OTP={otp_code} (SMTP not configured)")
        return "dev_console"

    try:
        await asyncio.to_thread(_send_smtp_sync, to_email, full_name, otp_code)
        logger.info(f"[SMTP OTP] Sent verification OTP to {to_email}")
        return "smtp"
    except Exception as exc:
        logger.warning(f"Gmail SMTP send failed for {to_email}: {exc}")
        return "dev_console"
