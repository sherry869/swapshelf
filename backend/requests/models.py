from django.conf import settings
from django.db import models
from django.db.models import Q


class SwapRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACCEPTED = "accepted", "Accepted"
        DECLINED = "declined", "Declined"
        COMPLETED = "completed", "Completed"

    book = models.ForeignKey(
        "books.Book",
        on_delete=models.CASCADE,
        related_name="swap_requests",
    )
    requester = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_requests",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["book", "requester"],
                condition=Q(status="pending"),
                name="unique_pending_request_per_book_and_requester",
            )
        ]

    def __str__(self) -> str:
        return f"Request #{self.id}: {self.requester} -> {self.book} ({self.status})"
