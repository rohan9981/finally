"""SQLite connection, schema creation and default data."""

import sqlite3
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4

from ..timeutil import now_iso

SCHEMA = Path(__file__).with_name("schema.sql")
DEFAULT_WATCHLIST = (
    "AAPL", "GOOGL", "MSFT", "AMZN", "TSLA", "NVDA", "META", "JPM", "V", "NFLX",
)


class Database:
    """One SQLite connection, used only from the event loop.

    Statements commit immediately unless they run inside transaction().
    Never await inside a transaction: other requests share this connection.
    """

    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(path, isolation_level=None, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.executescript(SCHEMA.read_text(encoding="utf-8"))
        self._seed()

    def execute(self, sql: str, params: Iterable = ()) -> sqlite3.Cursor:
        return self._conn.execute(sql, tuple(params))

    def executemany(self, sql: str, rows: Iterable[Iterable]) -> None:
        with self.transaction():
            self._conn.executemany(sql, rows)

    @contextmanager
    def transaction(self) -> Iterator[None]:
        """Commit everything in the block, or nothing if it raises."""
        self._conn.execute("BEGIN IMMEDIATE")
        try:
            yield
        except BaseException:
            self._conn.execute("ROLLBACK")
            raise
        self._conn.execute("COMMIT")

    def close(self) -> None:
        self._conn.close()

    def _seed(self) -> None:
        """Add default data to a new database, and never to an existing one."""
        with self.transaction():
            if self.execute("SELECT 1 FROM users_profile").fetchone():
                return
            now = now_iso()
            self.execute("INSERT INTO users_profile (created_at) VALUES (?)", (now,))
            self._conn.executemany(
                "INSERT INTO watchlist (id, ticker, added_at) VALUES (?, ?, ?)",
                [(str(uuid4()), ticker, now) for ticker in DEFAULT_WATCHLIST],
            )
