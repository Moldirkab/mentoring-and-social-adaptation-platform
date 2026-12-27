"""Sending emails through an SMTP server."""

import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.config import get_settings

logger = logging.getLogger("uvicorn.error")

_TIMEOUT_SECONDS = 10


class MailError(Exception):
    """The email was not accepted by the mail server."""


class Mailer:
    def send(self, to: str, subject: str, text: str) -> None:
        settings = get_settings()
        if not settings.smtp_host:
            raise MailError("SMTP_HOST is not set")
        message = EmailMessage()
        try:
            message["From"] = settings.email_from
            message["To"] = to
            message["Subject"] = subject
            message.set_content(text)
            with self._connect() as smtp:
                if settings.smtp_username:
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(message)
        except (smtplib.SMTPException, OSError, ValueError) as error:
            raise MailError(type(error).__name__) from error

    @staticmethod
    def _connect() -> smtplib.SMTP:
        settings = get_settings()
        address = (settings.smtp_host, settings.smtp_port)
        if settings.smtp_security == "tls":
            return smtplib.SMTP_SSL(*address, timeout=_TIMEOUT_SECONDS, context=ssl.create_default_context())
        smtp = smtplib.SMTP(*address, timeout=_TIMEOUT_SECONDS)
        if settings.smtp_security == "starttls":
            try:
                smtp.starttls(context=ssl.create_default_context())
            except Exception:
                smtp.close()
                raise
        return smtp


def get_mailer() -> Mailer:
    return Mailer()


def try_send(mailer: Mailer, to: str, subject: str, text: str) -> bool:
    """Send an email. A failure is logged without the address and the text, which may contain a secret link."""
    try:
        mailer.send(to, subject, text)
    except MailError as error:
        logger.warning("An email was not sent: %s", error)
        return False
    return True
