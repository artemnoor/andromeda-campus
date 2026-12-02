from alembic import context

from campus.db.models import metadata
from campus.db.session import engine

if context.is_offline_mode():
    context.configure(
        url=engine.url.render_as_string(hide_password=False), target_metadata=metadata, literal_binds=True
    )
    with context.begin_transaction():
        context.run_migrations()
else:
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=metadata)
        with context.begin_transaction():
            context.run_migrations()
