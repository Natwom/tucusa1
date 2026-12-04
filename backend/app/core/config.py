import os

from pydantic_settings import BaseSettings

_DEV_SECRET = "dev-secret-change-me"


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://tucusa:tucusa@localhost:5432/tucusa"
    SECRET_KEY: str = _DEV_SECRET
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720
    CORS_ORIGINS: str = "http://localhost:5173"

    # Used only to create the first super admin when none exists.
    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = ""

    class Config:
        env_file = ".env"


settings = Settings()

# Some providers give "postgres://", which SQLAlchemy 2.x rejects.
if settings.DATABASE_URL.startswith("postgres://"):
    settings.DATABASE_URL = settings.DATABASE_URL.replace("postgres://", "postgresql://", 1)

# Render sets the RENDER env var automatically. Refuse to run there with a weak key.
if os.getenv("RENDER") and (settings.SECRET_KEY == _DEV_SECRET or len(settings.SECRET_KEY) < 32):
    raise RuntimeError(
        "SECRET_KEY is missing, default, or too short. Set a random value of 32+ characters "
        "in the Render environment variables."
    )