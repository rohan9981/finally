"""Server entry point: uvicorn app.main:app"""

import os
from pathlib import Path

from dotenv import load_dotenv

from .server import create_app

PROJECT = Path(__file__).resolve().parents[2]

load_dotenv(PROJECT / ".env")

app = create_app(
    db_path=Path(os.environ.get("DATABASE_PATH") or PROJECT / "db" / "finally.db"),
    static_dir=Path(os.environ.get("STATIC_DIR") or PROJECT / "frontend" / "out"),
)
