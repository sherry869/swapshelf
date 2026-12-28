from django.urls import path
from .views import BookDeleteView, BookListCreateView, MyBooksListView

urlpatterns = [
    path("", BookListCreateView.as_view(), name="book-list-create"),
    path("mine/", MyBooksListView.as_view(), name="my-books-list"),
    path("<int:pk>/", BookDeleteView.as_view(), name="book-delete"),
]
