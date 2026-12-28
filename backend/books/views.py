from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Book
from .serializers import BookSerializer


class BookListCreateView(generics.ListCreateAPIView):
    serializer_class = BookSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def get_queryset(self):
        queryset = Book.objects.select_related("owner").filter(status=Book.Status.AVAILABLE)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search) | Q(author__icontains=search)
            )
        return queryset

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user, status=Book.Status.AVAILABLE)


class MyBooksListView(generics.ListAPIView):
    serializer_class = BookSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Book.objects.select_related("owner").filter(owner=self.request.user)


class BookDeleteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, pk):
        try:
            book = Book.objects.get(pk=pk)
        except Book.DoesNotExist:
            return Response({"detail": "Book not found."}, status=status.HTTP_404_NOT_FOUND)

        if book.owner_id != request.user.id:
            return Response(
                {"detail": "You do not have permission to delete this book."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if book.status != Book.Status.AVAILABLE:
            return Response(
                {"detail": "Cannot delete a book that is already reserved or exchanged."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        book.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
