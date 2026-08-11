import logging
import os
from logging.handlers import RotatingFileHandler
from app.config import settings


def _ensure_dir():
    os.makedirs(settings.log_dir, exist_ok=True)


def get_logger(name: str) -> logging.Logger:
    _ensure_dir()
    logger = logging.getLogger(name)
    if logger.handlers:
        return logger

    logger.setLevel(logging.INFO)
    fmt = logging.Formatter(
        "%(asctime)s [%(levelname)s] %(name)s — %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S",
    )

    fh = RotatingFileHandler(
        os.path.join(settings.log_dir, "app.log"),
        maxBytes=settings.log_max_bytes,
        backupCount=settings.log_backup_count,
        encoding="utf-8",
    )
    fh.setFormatter(fmt)
    logger.addHandler(fh)

    ch = logging.StreamHandler()
    ch.setFormatter(fmt)
    logger.addHandler(ch)

    return logger


api_logger = get_logger("api")
verify_logger = get_logger("verify")
nlp_logger = get_logger("nlp")
external_logger = get_logger("external")
