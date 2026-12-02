import argparse
import re
from getpass import getpass
from secrets import token_urlsafe

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from campus.db.models import staff_accounts
from campus.db.session import engine

ROLES = {"admin": "Администратор", "editor": "Редактор", "moderator": "Модератор"}
hasher = PasswordHasher()
dummy_hash = hasher.hash(token_urlsafe(32))


def account(username):
    with engine.connect() as db:
        return (
            db.execute(select(staff_accounts).where(staff_accounts.c.username == username))
            .mappings()
            .one_or_none()
        )


def verify(username, password):
    row = account(username)
    try:
        hasher.verify(row["password_hash"] if row else dummy_hash, password)
    except VerificationError:
        return None
    return row if row and row["active"] else None


def set_account(username, role, password):
    if not re.fullmatch(r"[a-z0-9][a-z0-9_.-]{2,63}", username):
        raise ValueError("Логин должен содержать 3–64 символа: a–z, 0–9, точка, дефис или подчёркивание.")
    if role not in ROLES:
        raise ValueError("Выберите роль сотрудника.")
    if not 14 <= len(password) <= 256:
        raise ValueError("Пароль должен содержать от 14 до 256 символов.")
    values = {
        "role": role,
        "password_hash": hasher.hash(password),
        "active": True,
        "version": token_urlsafe(24),
    }
    with engine.begin() as db:
        db.execute(
            insert(staff_accounts)
            .values(username=username, **values)
            .on_conflict_do_update(
                index_elements=["username"],
                set_=values,
            )
        )


def list_accounts():
    with engine.connect() as db:
        return (
            db.execute(
                select(staff_accounts.c.username, staff_accounts.c.role, staff_accounts.c.active).order_by(
                    staff_accounts.c.username
                )
            )
            .mappings()
            .all()
        )


def disable_account(username):
    with engine.begin() as db:
        changed = db.execute(
            staff_accounts.update()
            .where(staff_accounts.c.username == username)
            .values(active=False, version=token_urlsafe(24))
        ).rowcount
    if not changed:
        raise ValueError("Учётная запись не найдена.")


def main():
    parser = argparse.ArgumentParser(description="Управление доступом к Andromeda Campus")
    commands = parser.add_subparsers(dest="action", required=True)
    save = commands.add_parser("set", help="Создать учётную запись или обновить пароль и роль")
    save.add_argument("username")
    save.add_argument("role", choices=ROLES)
    commands.add_parser("disable", help="Отключить учётную запись").add_argument("username")
    commands.add_parser("list", help="Показать учётные записи и роли")
    args = parser.parse_args()
    if args.action == "set":
        password = getpass("Password: ")
        if password != getpass("Confirm password: "):
            parser.error("Пароли не совпадают.")
        try:
            set_account(args.username, args.role, password)
        except ValueError as exc:
            parser.error(str(exc))
    elif args.action == "disable":
        try:
            disable_account(args.username)
        except ValueError as exc:
            parser.error(str(exc))
    else:
        for username, role, active in list_accounts():
            print(f"{username}\t{role}\t{'active' if active else 'disabled'}")


if __name__ == "__main__":
    main()
