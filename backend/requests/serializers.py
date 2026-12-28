from rest_framework import serializers
from books.models import Book
from .models import SwapRequest


class SwapRequestSerializer(serializers.ModelSerializer):
    book_id = serializers.IntegerField(write_only=True)
    book_title = serializers.ReadOnlyField(source="book.title")
    book_author = serializers.ReadOnlyField(source="book.author")
    book_condition = serializers.ReadOnlyField(source="book.condition")
    book_status = serializers.ReadOnlyField(source="book.status")
    book_cover_url = serializers.ReadOnlyField(source="book.cover_url")
    owner_id = serializers.ReadOnlyField(source="book.owner.id")
    owner_username = serializers.ReadOnlyField(source="book.owner.username")
    requester_id = serializers.ReadOnlyField(source="requester.id")
    requester_username = serializers.ReadOnlyField(source="requester.username")

    class Meta:
        model = SwapRequest
        fields = [
            "id",
            "book",
            "book_id",
            "book_title",
            "book_author",
            "book_condition",
            "book_status",
            "book_cover_url",
            "owner_id",
            "owner_username",
            "requester",
            "requester_id",
            "requester_username",
            "status",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "book",
            "book_title",
            "book_author",
            "book_condition",
            "book_status",
            "book_cover_url",
            "owner_id",
            "owner_username",
            "requester",
            "requester_id",
            "requester_username",
            "status",
            "created_at",
        ]

    def validate_book_id(self, value):
        try:
            book = Book.objects.select_related("owner").get(pk=value)
        except Book.DoesNotExist:
            raise serializers.ValidationError("Book not found.")

        request = self.context.get("request")
        user = getattr(request, "user", None)

        if book.owner_id == user.id:
            raise serializers.ValidationError("You cannot request your own book.")

        if book.status != Book.Status.AVAILABLE:
            raise serializers.ValidationError("This book is not available for requests.")

        if SwapRequest.objects.filter(
            book=book,
            requester=user,
            status=SwapRequest.Status.PENDING,
        ).exists():
            raise serializers.ValidationError(
                "You already have a pending request for this book."
            )

        return value

    def create(self, validated_data):
        book_id = validated_data.pop("book_id")
        book = Book.objects.get(pk=book_id)
        return SwapRequest.objects.create(
            book=book,
            requester=self.context["request"].user,
            status=SwapRequest.Status.PENDING,
        )
