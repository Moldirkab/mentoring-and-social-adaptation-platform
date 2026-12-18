"""Load FAKE demo data for local development. Never run against a real database.

    python -m app.seed

All names, emails and passwords below are invented test values.
"""

from datetime import date

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Organisation, Role, User
from app.security import hash_password

DEMO_PASSWORD = "DemoPass123"  # fake password shared by all demo accounts

ORGANISATIONS = [
    ("Demo NGO Almaty", "Almaty"),
    ("Demo NGO Astana", "Astana"),
]


def run() -> None:
    with SessionLocal() as db:
        orgs: dict[str, Organisation] = {}
        for name, city in ORGANISATIONS:
            org = db.scalar(select(Organisation).where(Organisation.name == name))
            if org is None:
                org = Organisation(name=name, city=city)
                db.add(org)
                db.flush()
            orgs[city] = org

        demo_users = [
            ("coordinator.almaty@example.org", Role.NGO_COORDINATOR, orgs["Almaty"], "Aigerim", "Demo", None),
            ("coordinator.astana@example.org", Role.NGO_COORDINATOR, orgs["Astana"], "Nurlan", "Demo", None),
            ("mentee.graduate@example.org", Role.MENTEE_GRADUATE, orgs["Almaty"], "Dana", "Demo", date(2006, 3, 14)),
            ("admin@example.org", Role.SYSTEM_ADMIN, None, "Admin", "Demo", None),
        ]
        for email, role, org, first, last, birth in demo_users:
            if db.scalar(select(User.id).where(User.email == email)) is None:
                db.add(
                    User(
                        email=email,
                        password_hash=hash_password(DEMO_PASSWORD),
                        role=role,
                        organisation_id=org.id if org else None,
                        first_name=first,
                        last_name=last,
                        birth_date=birth,
                        city=org.city if org else None,
                    )
                )
        db.commit()

        print("Demo organisations (for coordinators and mentees; mentors have no organisation):")
        for org in orgs.values():
            print(f"  {org.id}  {org.name}")
        print(f"Demo accounts use the password {DEMO_PASSWORD!r}.")


if __name__ == "__main__":
    run()
