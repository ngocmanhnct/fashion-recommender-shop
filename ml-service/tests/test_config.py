import pytest

from app.config import Settings

ENV_NAMES = [
    "MONGODB_URI",
    "RECOMPUTE_WORKER_ENABLED",
    "RECOMPUTE_POLL_SECONDS",
    "RECOMPUTE_BATCH_SIZE",
]


@pytest.fixture
def clear_env(monkeypatch):
    for name in ENV_NAMES:
        monkeypatch.delenv(name, raising=False)
    return monkeypatch


def test_defaults_match_local_dev(clear_env):
    settings = Settings.from_env()
    assert settings == Settings()
    assert settings.mongodb_uri == "mongodb://localhost:27018/fashionshop?directConnection=true"
    assert settings.worker_enabled is True
    assert settings.poll_interval_seconds == 2.0


def test_reads_environment(clear_env):
    clear_env.setenv("MONGODB_URI", "mongodb://mongo:27017/shop")
    clear_env.setenv("RECOMPUTE_WORKER_ENABLED", "false")
    clear_env.setenv("RECOMPUTE_POLL_SECONDS", "0.5")
    clear_env.setenv("RECOMPUTE_BATCH_SIZE", "10")
    settings = Settings.from_env()
    assert settings.mongodb_uri == "mongodb://mongo:27017/shop"
    assert settings.worker_enabled is False
    assert settings.poll_interval_seconds == 0.5
    assert settings.batch_size == 10


@pytest.mark.parametrize(
    ("value", "expected"),
    [("1", True), ("ON", True), ("yes", True), ("0", False), ("off", False), ("", True)],
)
def test_worker_enabled_flag(clear_env, value, expected):
    clear_env.setenv("RECOMPUTE_WORKER_ENABLED", value)
    assert Settings.from_env().worker_enabled is expected
