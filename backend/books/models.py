from django.conf import settings
from django.db import models


class Book(models.Model):
    class Condition(models.TextChoices):
        LIKE_NEW = "Like New", "Like New"
        GOOD = "Good", "Good"
        FAIR = "Fair", "Fair"

    class Status(models.TextChoices):
        AVAILABLE = "available", "Available"
        RESERVED = "reserved", "Reserved"
        EXCHANGED = "exchanged", "Exchanged"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="books",
    )
    title = models.CharField(max_length=200)
    author = models.CharField(max_length=200)
    condition = models.CharField(
        max_length=20,
        choices=Condition.choices,
    )
    cover_url = models.URLField(blank=True, default="")
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.AVAILABLE,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.title} by {self.author} ({self.status})"
