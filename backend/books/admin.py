from django.contrib import admin
from .models import Book


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "author", "condition", "owner", "status", "created_at")
    list_filter = ("status", "condition")
    search_fields = ("title", "author", "owner__username")
