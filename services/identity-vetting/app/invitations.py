"""Invitations by email for accounts that the administrator creates (FR-48).

The link works once. Only a hash of its token is stored, so the database does not contain working links.
"""

import hashlib
import secrets
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.mail import Mailer, try_send
from app.models import Invitation, Role, User, utcnow
from app.schemas import InvitationSent

_ROLE_NAMES = {
    Role.NGO_COORDINATOR: ("координатор", "үйлестіруші", "coordinator"),
    Role.ORPHANAGE_STAFF: ("сотрудник учреждения", "мекеме қызметкері", "institution staff member"),
}

_SUBJECT = "Путеводная звезда: приглашение / шақыру / invitation"

_TEXT = """\
Здравствуйте, {name}!

Для вас создан аккаунт на платформе «Путеводная звезда».
Роль: {role_ru}. Организация: {organisation}.
Откройте ссылку и придумайте пароль. Ссылка работает один раз в течение {hours} ч.

{link}

Если вы не ждали этого письма, не открывайте ссылку и никому её не пересылайте.

----------

Сәлеметсіз бе, {name}!

«Темірқазық» платформасында сізге аккаунт ашылды.
Рөлі: {role_kk}. Ұйым: {organisation}.
Жоғарыдағы сілтемені ашып, құпиясөз ойлап табыңыз. Сілтеме {hours} сағат ішінде бір рет қана жұмыс істейді.
Бұл хатты күтпеген болсаңыз, сілтемені ашпаңыз және ешкімге жібермеңіз.

----------

Hello, {name}!

An account has been created for you on the Guiding Star platform.
Role: {role_en}. Organisation: {organisation}.
Open the link above and choose a password. The link works once within {hours} hours.
If you did not expect this email, do not open the link and do not forward it.
"""


def _hash(token: str) -> str:
    # The token is random and long, so a fast hash is enough here, unlike for passwords.
    return hashlib.sha256(token.encode()).hexdigest()


def create_invitation(user: User, db: Session) -> str:
    """Return the token of a new link. An earlier link of the user stops working."""
    token = secrets.token_urlsafe(32)
    invitation = user.invitation or Invitation(user=user)
    invitation.token_hash = _hash(token)
    invitation.expires_at = utcnow() + timedelta(hours=get_settings().invitation_hours)
    db.add(invitation)
    return token


def send_invitation(user: User, token: str, mailer: Mailer) -> InvitationSent:
    """Call it after the commit: a slow mail server must not keep the transaction open."""
    settings = get_settings()
    role_ru, role_kk, role_en = _ROLE_NAMES[user.role]
    text = _TEXT.format(
        name=user.first_name,
        role_ru=role_ru,
        role_kk=role_kk,
        role_en=role_en,
        organisation=user.organisation.name,
        hours=settings.invitation_hours,
        # The part after "#" is not sent to servers, so the token does not appear in their logs.
        link=f"{settings.web_url.rstrip('/')}/invitation#{token}",
    )
    sent = try_send(mailer, user.email, _SUBJECT, text)
    return InvitationSent(email_sent=sent, expires_at=user.invitation.expires_at)


def find_invitation(token: str, db: Session, *, lock: bool = False) -> Invitation | None:
    """An invitation that can still be used. With `lock`, a second request waits until the first one has used it."""
    query = select(Invitation).where(Invitation.token_hash == _hash(token))
    if lock:
        query = query.with_for_update()
    invitation = db.scalar(query)
    if invitation is None or invitation.expires_at <= utcnow() or not invitation.user.is_active:
        return None
    return invitation
