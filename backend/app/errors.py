"""Errors that are shown to the user as {"error": message}."""


class AppError(Exception):
    """An expected failure, with the HTTP status to report it as."""

    def __init__(self, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status = status
