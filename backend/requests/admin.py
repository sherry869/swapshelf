from django.contrib import admin
from .models import SwapRequest


@admin.register(SwapRequest)
class SwapRequestAdmin(admin.ModelAdmin):
    list_display = ("id", "book", "requester", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("book__title", "requester__username", "book__owner__username")
