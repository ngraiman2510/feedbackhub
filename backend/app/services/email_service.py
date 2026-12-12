"""Sends email through Gmail SMTP. Never log an address, a link, or a token here."""

import logging
import smtplib
import ssl
from email.headerregistry import Address
from email.message import EmailMessage
from html import escape

from app.config import settings

logger = logging.getLogger(__name__)

SMTP_TIMEOUT_SECONDS = 10

_RESET_TEXT = """\
Hi,

We got a request to reset your {app_name} password. Open this link to choose a new one:

{link}

The link works once and expires in {minutes} minutes.

If you didn't ask for this, you can ignore this email. Your password stays the same.

{app_name}
"""

_RESET_HTML = """\
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f4f7;font-family:Arial,sans-serif;color:#1f2937">
    <div style="max-width:480px;margin:0 auto;padding:32px;background:#ffffff;border-radius:12px">
      <h1 style="margin:0 0 16px;font-size:20px">Reset your password</h1>
      <p style="line-height:1.5">We got a request to reset your {app_name} password.
        Use the button below to choose a new one.</p>
      <p style="margin:24px 0"><a href="{link}"
        style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#ffffff;\
text-decoration:none;border-radius:8px;font-weight:bold">Choose a new password</a></p>
      <p style="line-height:1.5">The link works once and expires in {minutes} minutes.</p>
      <p style="line-height:1.5;color:#6b7280">If you didn't ask for this, you can ignore this
        email. Your password stays the same.</p>
      <p style="font-size:12px;line-height:1.5;color:#6b7280">Button not working? Paste this into
        your browser:<br><span style="word-break:break-all">{link}</span></p>
    </div>
  </body>
</html>
"""


def _build_reset_message(recipient: str, link: str) -> EmailMessage:
    """Build the email. `Address` and `EmailMessage` reject line breaks in headers."""
    values = {
        "app_name": settings.APP_NAME,
        "link": link,
        "minutes": str(settings.PASSWORD_RESET_EXPIRE_MINUTES),
    }
    message = EmailMessage()
    message["Subject"] = f"Reset your {settings.APP_NAME} password"
    message["From"] = Address(settings.EMAIL_FROM_NAME, addr_spec=settings.SMTP_USERNAME)
    message["To"] = Address(addr_spec=recipient)
    message.set_content(_RESET_TEXT.format(**values))
    escaped = {key: escape(value) for key, value in values.items()}
    message.add_alternative(_RESET_HTML.format(**escaped), subtype="html")
    return message


def send_password_reset_email(recipient: str, link: str) -> bool:
    """Send a reset link and return whether it was sent. Never raises.

    Blocks for up to several timeouts, so call it from a background task.
    """
    if not settings.smtp_configured:
        logger.error("Password reset email not sent: SMTP is not configured")
        return False
    try:
        message = _build_reset_message(recipient, link)
        with smtplib.SMTP(
            settings.SMTP_HOST, settings.SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS
        ) as smtp:
            smtp.starttls(context=ssl.create_default_context())
            smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD.get_secret_value())
            smtp.send_message(message)
    except Exception as exc:
        # Only the type and code: the server's message can contain the address.
        code = exc.smtp_code if isinstance(exc, smtplib.SMTPResponseException) else None
        logger.error("Password reset email failed: %s (SMTP code %s)", type(exc).__name__, code)
        return False
    return True
