from django.urls import path
from .views import (
    SwapRequestAcceptView,
    SwapRequestCompleteView,
    SwapRequestDeclineView,
    SwapRequestDetailWithdrawView,
    SwapRequestListCreateView,
)

urlpatterns = [
    path("", SwapRequestListCreateView.as_view(), name="request-list-create"),
    path("<int:pk>/", SwapRequestDetailWithdrawView.as_view(), name="request-detail-withdraw"),
    path("<int:pk>/accept/", SwapRequestAcceptView.as_view(), name="request-accept"),
    path("<int:pk>/decline/", SwapRequestDeclineView.as_view(), name="request-decline"),
    path("<int:pk>/complete/", SwapRequestCompleteView.as_view(), name="request-complete"),
    path("<int:pk>/withdraw/", SwapRequestDetailWithdrawView.as_view(), name="request-withdraw"),
]
