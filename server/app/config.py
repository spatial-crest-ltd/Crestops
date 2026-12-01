from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://crestops:crestops@localhost:5432/crestops"
    storage_dir: Path = Path("./storage")
    # Browser origins allowed to call the API (localhost + LAN addresses on the dev/prod ports).
    cors_origin_regex: str = r"^https?://(localhost|127\.0\.0\.1|10(\.\d+){3}|192\.168(\.\d+){2})(:\d+)?$"
    simulator_enabled: bool = True
    simulator_tick_s: float = 2.0
    facility_id: str = "fac-crestfield"
    organisation_id: str = "org-spatialcrest"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
settings.storage_dir.mkdir(parents=True, exist_ok=True)
