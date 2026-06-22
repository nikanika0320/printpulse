from pydantic_settings import BaseSettings
from functools import lru_cache

class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://printwatch:changeme_secure_password@postgres:5432/printwatch"
    redis_url: str = "redis://redis:6379/0"
    secret_key: str = "please_change_this_to_a_random_hex_string_at_least_32_chars"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 7
    snmp_default_community: str = "public"
    snmp_timeout: int = 5
    snmp_retries: int = 2
    first_admin_email: str = "admin@company.local"
    first_admin_password: str = "Admin1234!"
    frontend_url: str = "http://localhost:3000"
    license_key: str = ""
    license_signing_secret: str = "dev_license_secret_change_in_production"

    model_config = {"env_file": ".env", "extra": "ignore"}

@lru_cache
def get_settings() -> Settings:
    return Settings()
