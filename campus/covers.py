from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from starlette.exceptions import HTTPException
from starlette.responses import Response

from campus.db import models as m
from campus.db.session import engine

MAX_UPLOAD = 5 * 1024 * 1024


def prepare_cover(content: bytes, *, size: tuple[int, int] = (1600, 1000)) -> bytes:
    if len(content) > MAX_UPLOAD:
        raise ValueError("Размер файла должен быть не больше 5 МБ.")
    try:
        with Image.open(BytesIO(content), formats=("JPEG", "PNG", "WEBP")) as source:
            if source.width * source.height > 24_000_000:
                raise ValueError("Изображение должно быть не больше 24 мегапикселей.")
            edited = ImageOps.exif_transpose(source)
            edited.thumbnail(size, Image.Resampling.LANCZOS)
            with BytesIO() as output:
                edited.convert("RGBA" if edited.has_transparency_data else "RGB").save(
                    output, format="WEBP", quality=86
                )
                return output.getvalue()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ValueError("Выберите корректное изображение JPG, PNG или WebP.") from exc


def cover_response(slug: str, *, published_only: bool) -> Response:
    return club_image_response(
        m.club_covers, slug, published_only=published_only, missing="Обложка не найдена"
    )


def logo_response(slug: str, *, published_only: bool) -> Response:
    return club_image_response(m.club_logos, slug, published_only=published_only, missing="Логотип не найден")


def club_image_response(table, slug: str, *, published_only: bool, missing: str) -> Response:
    query = select(table.c.content).where(table.c.organization == slug)
    if published_only:
        query = query.join(m.organizations).where(m.organizations.c.publication == "published")
    with engine.connect() as db:
        content = db.scalar(query)
    if content is None:
        raise HTTPException(404, missing)
    return Response(
        content,
        media_type="image/webp",
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )
