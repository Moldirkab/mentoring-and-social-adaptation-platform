"""One-time links by email: confirming an address after self-registration and resetting a password (FR-14).

Only a hash of the token is stored, so the database does not contain working links.
"""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.mail import Mailer, try_send
from app.models import EmailLink, LinkPurpose, Role, User, utcnow
from app.security import generate_link_token, hash_token

# Requests are public, so without a pause anyone could fill someone else's mailbox.
RESEND_PAUSE = timedelta(minutes=1)

# The emails do not contain the name: anyone can register with someone else's address and write anything as a name.
_VERIFY_SUBJECT = "Путеводная звезда: подтвердите email / email растаңыз / confirm your email"
_VERIFY_TEXT = """\
Здравствуйте!

Этот адрес указали при регистрации на платформе «Путеводная звезда».
Откройте ссылку, чтобы подтвердить его. Ссылка работает один раз в течение {lifetime} ч.

{link}

Если вы не регистрировались, не открывайте ссылку и никому её не пересылайте.

----------

Сәлеметсіз бе!

Бұл мекенжай «Темірқазық» платформасында тіркелу кезінде көрсетілді.
Оны растау үшін жоғарыдағы сілтемені ашыңыз. Сілтеме {lifetime} сағат ішінде бір рет қана жұмыс істейді.
Сіз тіркелмеген болсаңыз, сілтемені ашпаңыз және ешкімге жібермеңіз.

----------

Hello!

This address was used to register on the Guiding Star platform.
Open the link above to confirm it. The link works once within {lifetime} hours.
If you did not register, do not open the link and do not forward it.
"""

_RESET_SUBJECT = "Путеводная звезда: новый пароль / жаңа құпиясөз / new password"
_RESET_TEXT = """\
Здравствуйте!

Кто-то попросил сменить пароль вашего аккаунта на платформе «Путеводная звезда».
Откройте ссылку и придумайте новый пароль. Ссылка работает один раз в течение {lifetime} мин.

{link}

Если это были не вы, ничего не делайте: пароль не изменится. Никому не пересылайте это письмо.

----------

Сәлеметсіз бе!

«Темірқазық» платформасындағы аккаунтыңыздың құпиясөзін ауыстыру сұралды.
Жоғарыдағы сілтемені ашып, жаңа құпиясөз ойлап табыңыз. Сілтеме {lifetime} минут ішінде бір рет қана жұмыс істейді.
Бұл сіз болмасаңыз, ештеңе істемеңіз: құпиясөз өзгермейді. Бұл хатты ешкімге жібермеңіз.

----------

Hello!

Someone asked to change the password of your account on the Guiding Star platform.
Open the link above and choose a new password. The link works once within {lifetime} minutes.
If it was not you, do nothing: the password will not change. Do not forward this email.
"""


def create_link(user: User, purpose: LinkPurpose) -> str:
    """Return the token of a new link. An earlier link for the same purpose stops working."""
    settings = get_settings()
    lifetime = (
        timedelta(hours=settings.email_verification_hours)
        if purpose == LinkPurpose.VERIFY_EMAIL
        else timedelta(minutes=settings.password_reset_minutes)
    )
    token = generate_link_token()
    now = utcnow()
    link = next((link for link in user.email_links if link.purpose == purpose), None)
    if link is None:
        link = EmailLink(purpose=purpose)
        user.email_links.append(link)
    link.token_hash = hash_token(token)
    link.created_at = now
    link.expires_at = now + lifetime
    return token


def send_link(address: str, purpose: LinkPurpose, token: str, mailer: Mailer) -> bool:
    """Call it after the commit: a slow mail server must not keep the transaction open."""
    settings = get_settings()
    if purpose == LinkPurpose.VERIFY_EMAIL:
        path, subject, text = "verify-email", _VERIFY_SUBJECT, _VERIFY_TEXT
        lifetime = settings.email_verification_hours
    else:
        path, subject, text = "reset-password", _RESET_SUBJECT, _RESET_TEXT
        lifetime = settings.password_reset_minutes
    # The part after "#" is not sent to servers, so the token does not appear in their logs.
    link = f"{settings.web_url.rstrip('/')}/{path}#{token}"
    return try_send(mailer, address, subject, text.format(link=link, lifetime=lifetime))


def send_first_verification(user: User, token: str, db: Session, mailer: Mailer) -> bool:
    """Send the link of a new account. After a failure the user can ask for another one without a pause."""
    sent = send_link(user.email, LinkPurpose.VERIFY_EMAIL, token, mailer)
    if not sent:
        user.email_links.clear()
        db.commit()
    return sent


def request_link(email: str, purpose: LinkPurpose, db: Session) -> str | None:
    """Create a link for the owner of the address. None means that no email should be sent."""
    # The lock makes simultaneous requests wait, so only the first one creates a link.
    user = db.scalar(select(User).where(User.email == email).with_for_update())
    if user is None or not user.is_active:
        return None
    if purpose == LinkPurpose.VERIFY_EMAIL and user.email_verified:
        return None
    # The email of a child is typed by staff and never confirmed. Staff give the child a new temporary password.
    if purpose == LinkPurpose.RESET_PASSWORD and user.role == Role.MENTEE_MINOR:
        return None
    if any(link.purpose == purpose and link.created_at > utcnow() - RESEND_PAUSE for link in user.email_links):
        return None
    token = create_link(user, purpose)
    db.commit()
    return token


def find_link(token: str, purpose: LinkPurpose, db: Session) -> EmailLink | None:
    """A link that can still be used. A second request with the same link waits until the first one has used it."""
    this_link = (EmailLink.token_hash == hash_token(token), EmailLink.purpose == purpose)
    # The user is locked first, as in request_link. The link is read after that, when it may already be gone.
    user = db.scalar(select(User).join(User.email_links).where(*this_link).with_for_update(of=User))
    if user is None or not user.is_active:
        return None
    link = db.scalar(select(EmailLink).where(*this_link))
    return link if link and link.expires_at > utcnow() else None
