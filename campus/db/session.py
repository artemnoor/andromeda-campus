import os

from sqlalchemy import create_engine

engine = create_engine(
    os.environ.get("CAMPUS_DATABASE_URL", "postgresql+psycopg://campus@127.0.0.1:55439/campus"),
    pool_pre_ping=True,
)
