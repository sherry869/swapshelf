from rest_framework import serializers
from .models import Book


class BookSerializer(serializers.ModelSerializer):
    owner_username = serializers.ReadOnlyField(source="owner.username")
    owner_id = serializers.ReadOnlyField(source="owner.id")

    class Meta:
        model = Book
        fields = [
            "id",
            "owner",
            "owner_id",
            "owner_username",
            "title",
            "author",
            "condition",
            "cover_url",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "owner", "owner_id", "owner_username", "status", "created_at"]

    def validate_title(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Book title cannot be blank.")
        return cleaned

    def validate_author(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Author cannot be blank.")
        return cleaned
