from django.db import IntegrityError, transaction
from django.db.models import Q
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from books.models import Book
from .models import SwapRequest
from .serializers import SwapRequestSerializer


class SwapRequestListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        role = (request.query_params.get("role") or "").strip().lower()
        queryset = SwapRequest.objects.select_related(
            "book", "book__owner", "requester"
        )

        if role == "sent":
            queryset = queryset.filter(requester=request.user)
        elif role == "received":
            queryset = queryset.filter(book__owner=request.user)
        else:
            queryset = queryset.filter(
                Q(requester=request.user) | Q(book__owner=request.user)
            )

        serializer = SwapRequestSerializer(queryset, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = SwapRequestSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        try:
            swap_request = serializer.save()
        except IntegrityError:
            return Response(
                {"detail": "You already have a pending request for this book."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            SwapRequestSerializer(swap_request).data,
            status=status.HTTP_201_CREATED,
        )


class SwapRequestAcceptView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            swap_request = SwapRequest.objects.select_related("book").get(pk=pk)
        except SwapRequest.DoesNotExist:
            return Response({"detail": "Request not found."}, status=status.HTTP_404_NOT_FOUND)

        if swap_request.book.owner_id != request.user.id:
            return Response(
                {"detail": "Only the book owner can accept requests for this book."},
                status=status.HTTP_403_FORBIDDEN,
            )

        with transaction.atomic():
            book = Book.objects.select_for_update().get(pk=swap_request.book_id)
            swap_request = SwapRequest.objects.select_for_update().get(pk=pk)

            if swap_request.status != SwapRequest.Status.PENDING:
                return Response(
                    {"detail": "Only pending requests can be accepted."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if book.status != Book.Status.AVAILABLE:
                return Response(
                    {"detail": "This book is no longer available."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            swap_request.status = SwapRequest.Status.ACCEPTED
            swap_request.save(update_fields=["status"])

            book.status = Book.Status.RESERVED
            book.save(update_fields=["status"])

            SwapRequest.objects.filter(
                book=book,
                status=SwapRequest.Status.PENDING,
            ).exclude(pk=swap_request.pk).update(status=SwapRequest.Status.DECLINED)

        swap_request.refresh_from_db()
        return Response(SwapRequestSerializer(swap_request).data, status=status.HTTP_200_OK)


class SwapRequestDeclineView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            swap_request = SwapRequest.objects.select_related("book").get(pk=pk)
        except SwapRequest.DoesNotExist:
            return Response({"detail": "Request not found."}, status=status.HTTP_404_NOT_FOUND)

        if swap_request.book.owner_id != request.user.id:
            return Response(
                {"detail": "Only the book owner can decline requests for this book."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if swap_request.status != SwapRequest.Status.PENDING:
            return Response(
                {"detail": "Only pending requests can be declined."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        swap_request.status = SwapRequest.Status.DECLINED
        swap_request.save(update_fields=["status"])
        return Response(SwapRequestSerializer(swap_request).data, status=status.HTTP_200_OK)


class SwapRequestCompleteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            swap_request = SwapRequest.objects.select_related("book").get(pk=pk)
        except SwapRequest.DoesNotExist:
            return Response({"detail": "Request not found."}, status=status.HTTP_404_NOT_FOUND)

        if swap_request.book.owner_id != request.user.id:
            return Response(
                {"detail": "Only the book owner can complete an exchange."},
                status=status.HTTP_403_FORBIDDEN,
            )

        with transaction.atomic():
            book = Book.objects.select_for_update().get(pk=swap_request.book_id)
            swap_request = SwapRequest.objects.select_for_update().get(pk=pk)

            if swap_request.status != SwapRequest.Status.ACCEPTED:
                return Response(
                    {"detail": "Only accepted requests can be marked as completed."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            swap_request.status = SwapRequest.Status.COMPLETED
            swap_request.save(update_fields=["status"])

            book.status = Book.Status.EXCHANGED
            book.save(update_fields=["status"])

        swap_request.refresh_from_db()
        return Response(SwapRequestSerializer(swap_request).data, status=status.HTTP_200_OK)


class SwapRequestDetailWithdrawView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _withdraw(self, request, pk):
        try:
            swap_request = SwapRequest.objects.select_related("book").get(pk=pk)
        except SwapRequest.DoesNotExist:
            return Response({"detail": "Request not found."}, status=status.HTTP_404_NOT_FOUND)

        if swap_request.requester_id != request.user.id:
            return Response(
                {"detail": "You do not have permission to withdraw this request."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if swap_request.status != SwapRequest.Status.PENDING:
            return Response(
                {"detail": "You cannot withdraw a request after it has been processed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        swap_request.delete()
        return Response(
            {"detail": "Request withdrawn successfully."},
            status=status.HTTP_200_OK,
        )

    def delete(self, request, pk):
        return self._withdraw(request, pk)

    def post(self, request, pk):
        return self._withdraw(request, pk)
