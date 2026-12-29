import json
import re
from django.contrib.auth import get_user_model
from django.core import mail
from django.test import Client, TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.authtoken.models import Token

from books.models import Book
from requests.models import SwapRequest

User = get_user_model()


class SwapShelfAPITests(TestCase):
    def setUp(self):
        self.client = Client()
        self.alice = User.objects.create_user(
            username="alice", email="alice@campus.edu", password="password123"
        )
        self.bob = User.objects.create_user(
            username="bob", email="bob@campus.edu", password="password123"
        )
        self.charlie = User.objects.create_user(
            username="charlie", email="charlie@campus.edu", password="password123"
        )

        self.books_url = reverse("book-list-create")
        self.my_books_url = reverse("my-books-list")
        self.requests_url = reverse("request-list-create")

    def _auth_headers(self, user):
        token, _ = Token.objects.get_or_create(user=user)
        return {"HTTP_AUTHORIZATION": f"Token {token.key}"}

    def test_student_register_login_me_and_logout(self):
        # Missing email should be rejected
        missing_email_res = self.client.post(
            reverse("auth-register"),
            data=json.dumps({
                "username": "diana",
                "password": "securepassword123",
            }),
            content_type="application/json",
        )
        self.assertEqual(missing_email_res.status_code, status.HTTP_400_BAD_REQUEST)

        register_res = self.client.post(
            reverse("auth-register"),
            data=json.dumps({
                "username": "diana",
                "email": "diana@campus.edu",
                "password": "securepassword123",
            }),
            content_type="application/json",
        )
        self.assertEqual(register_res.status_code, status.HTTP_201_CREATED)
        register_data = register_res.json()
        self.assertIn("token", register_data)
        self.assertEqual(register_data["user"]["username"], "diana")
        self.assertEqual(register_data["user"]["email"], "diana@campus.edu")

        headers = {"HTTP_AUTHORIZATION": f"Token {register_data['token']}"}

        me_res = self.client.get(reverse("auth-me"), **headers)
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.json()["username"], "diana")

        logout_res = self.client.post(reverse("auth-logout"), **headers)
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        # Token should be invalidated after logout
        me_after_logout = self.client.get(reverse("auth-me"), **headers)
        self.assertEqual(me_after_logout.status_code, status.HTTP_401_UNAUTHORIZED)

        login_res = self.client.post(
            reverse("auth-login"),
            data=json.dumps({"username": "diana", "password": "securepassword123"}),
            content_type="application/json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertIn("token", login_res.json())

    def test_password_reset_via_email_flow(self):
        res = self.client.post(
            reverse("auth-password-reset"),
            data=json.dumps({"email": "alice@campus.edu"}),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)

        body = mail.outbox[0].body
        match = re.search(r"reset_uid=([^&\s]+)&reset_token=([^\s]+)", body)
        self.assertIsNotNone(match)
        uid, token = match.group(1), match.group(2)

        confirm_res = self.client.post(
            reverse("auth-password-reset-confirm"),
            data=json.dumps({
                "uid": uid,
                "token": token,
                "new_password": "newsecurepassword99",
            }),
            content_type="application/json",
        )
        self.assertEqual(confirm_res.status_code, status.HTTP_200_OK)

        # Log in with the new password
        login_res = self.client.post(
            reverse("auth-login"),
            data=json.dumps({"username": "alice@campus.edu", "password": "newsecurepassword99"}),
            content_type="application/json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertIn("token", login_res.json())

    def test_book_creation_and_listing(self):
        # Unauthenticated cannot create a book
        unauth_res = self.client.post(
            self.books_url,
            data=json.dumps({
                "title": "Clean Code",
                "author": "Robert Martin",
                "condition": "Good",
            }),
            content_type="application/json",
        )
        self.assertEqual(unauth_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Alice creates a book
        create_res = self.client.post(
            self.books_url,
            data=json.dumps({
                "title": "Clean Code",
                "author": "Robert Martin",
                "condition": "Good",
            }),
            content_type="application/json",
            **self._auth_headers(self.alice),
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        create_data = create_res.json()
        self.assertEqual(create_data["owner_username"], "alice")
        self.assertEqual(create_data["status"], Book.Status.AVAILABLE)

        # Reserved book should NOT appear in public available listing
        Book.objects.create(
            owner=self.bob,
            title="Reserved Book",
            author="Some Author",
            condition=Book.Condition.FAIR,
            status=Book.Status.RESERVED,
        )

        # Public listing shows only available books and supports search
        list_res = self.client.get(self.books_url)
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        list_data = list_res.json()
        self.assertEqual(len(list_data), 1)
        self.assertEqual(list_data[0]["title"], "Clean Code")

        search_res = self.client.get(f"{self.books_url}?search=martin")
        self.assertEqual(len(search_res.json()), 1)

        empty_search_res = self.client.get(f"{self.books_url}?search=nonexistent")
        self.assertEqual(len(empty_search_res.json()), 0)

    def test_request_creation(self):
        book = Book.objects.create(
            owner=self.alice,
            title="The Pragmatic Programmer",
            author="Andy Hunt",
            condition=Book.Condition.LIKE_NEW,
        )
        res = self.client.post(
            self.requests_url,
            data=json.dumps({"book_id": book.id}),
            content_type="application/json",
            **self._auth_headers(self.bob),
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        data = res.json()
        self.assertEqual(data["status"], SwapRequest.Status.PENDING)
        self.assertEqual(data["requester_username"], "bob")
        self.assertEqual(data["owner_username"], "alice")

    def test_prevent_requesting_own_book(self):
        book = Book.objects.create(
            owner=self.alice,
            title="Atomic Habits",
            author="James Clear",
            condition=Book.Condition.GOOD,
        )
        res = self.client.post(
            self.requests_url,
            data=json.dumps({"book_id": book.id}),
            content_type="application/json",
            **self._auth_headers(self.alice),
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(SwapRequest.objects.count(), 0)

    def test_prevent_duplicate_pending_requests(self):
        book = Book.objects.create(
            owner=self.alice,
            title="Deep Work",
            author="Cal Newport",
            condition=Book.Condition.GOOD,
        )
        first = self.client.post(
            self.requests_url,
            data=json.dumps({"book_id": book.id}),
            content_type="application/json",
            **self._auth_headers(self.bob),
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)

        second = self.client.post(
            self.requests_url,
            data=json.dumps({"book_id": book.id}),
            content_type="application/json",
            **self._auth_headers(self.bob),
        )
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(SwapRequest.objects.count(), 1)

    def test_prevent_unauthorized_acceptance(self):
        book = Book.objects.create(
            owner=self.alice,
            title="Designing Data-Intensive Applications",
            author="Martin Kleppmann",
            condition=Book.Condition.LIKE_NEW,
        )
        swap_request = SwapRequest.objects.create(book=book, requester=self.bob)

        # Bob (requester) cannot accept
        bob_res = self.client.post(
            reverse("request-accept", args=[swap_request.id]),
            **self._auth_headers(self.bob),
        )
        self.assertEqual(bob_res.status_code, status.HTTP_403_FORBIDDEN)

        # Charlie (unrelated user) cannot accept
        charlie_res = self.client.post(
            reverse("request-accept", args=[swap_request.id]),
            **self._auth_headers(self.charlie),
        )
        self.assertEqual(charlie_res.status_code, status.HTTP_403_FORBIDDEN)

        swap_request.refresh_from_db()
        book.refresh_from_db()
        self.assertEqual(swap_request.status, SwapRequest.Status.PENDING)
        self.assertEqual(book.status, Book.Status.AVAILABLE)

    def test_accept_request_reserves_book_and_declines_other_pending_requests(self):
        book = Book.objects.create(
            owner=self.alice,
            title="Introduction to Algorithms",
            author="CLRS",
            condition=Book.Condition.FAIR,
        )
        req_bob = SwapRequest.objects.create(book=book, requester=self.bob)
        req_charlie = SwapRequest.objects.create(book=book, requester=self.charlie)

        res = self.client.post(
            reverse("request-accept", args=[req_bob.id]),
            **self._auth_headers(self.alice),
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json()["status"], SwapRequest.Status.ACCEPTED)

        req_bob.refresh_from_db()
        req_charlie.refresh_from_db()
        book.refresh_from_db()

        self.assertEqual(req_bob.status, SwapRequest.Status.ACCEPTED)
        self.assertEqual(req_charlie.status, SwapRequest.Status.DECLINED)
        self.assertEqual(book.status, Book.Status.RESERVED)

        # Book no longer appears in available books
        list_res = self.client.get(self.books_url)
        self.assertEqual(len(list_res.json()), 0)

    def test_complete_exchange_updates_request_and_book_status(self):
        book = Book.objects.create(
            owner=self.alice,
            title="The Alchemist",
            author="Paulo Coelho",
            condition=Book.Condition.LIKE_NEW,
            status=Book.Status.RESERVED,
        )
        swap_request = SwapRequest.objects.create(
            book=book,
            requester=self.bob,
            status=SwapRequest.Status.ACCEPTED,
        )

        # Non-owner cannot complete
        forbidden_res = self.client.post(
            reverse("request-complete", args=[swap_request.id]),
            **self._auth_headers(self.bob),
        )
        self.assertEqual(forbidden_res.status_code, status.HTTP_403_FORBIDDEN)

        # Owner can complete
        res = self.client.post(
            reverse("request-complete", args=[swap_request.id]),
            **self._auth_headers(self.alice),
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json()["status"], SwapRequest.Status.COMPLETED)

        swap_request.refresh_from_db()
        book.refresh_from_db()
        self.assertEqual(swap_request.status, SwapRequest.Status.COMPLETED)
        self.assertEqual(book.status, Book.Status.EXCHANGED)

    def test_withdraw_pending_request(self):
        book = Book.objects.create(
            owner=self.alice,
            title="Ikigai",
            author="Héctor García",
            condition=Book.Condition.GOOD,
        )
        swap_request = SwapRequest.objects.create(book=book, requester=self.bob)

        # Another user cannot withdraw Bob's request
        forbidden_res = self.client.delete(
            reverse("request-detail-withdraw", args=[swap_request.id]),
            **self._auth_headers(self.charlie),
        )
        self.assertEqual(forbidden_res.status_code, status.HTTP_403_FORBIDDEN)

        # Bob withdraws his own pending request
        res = self.client.delete(
            reverse("request-detail-withdraw", args=[swap_request.id]),
            **self._auth_headers(self.bob),
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertFalse(SwapRequest.objects.filter(pk=swap_request.id).exists())

    def test_prevent_withdrawal_after_acceptance(self):
        book = Book.objects.create(
            owner=self.alice,
            title="Sapiens",
            author="Yuval Noah Harari",
            condition=Book.Condition.GOOD,
            status=Book.Status.RESERVED,
        )
        swap_request = SwapRequest.objects.create(
            book=book,
            requester=self.bob,
            status=SwapRequest.Status.ACCEPTED,
        )

        res = self.client.delete(
            reverse("request-detail-withdraw", args=[swap_request.id]),
            **self._auth_headers(self.bob),
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(SwapRequest.objects.filter(pk=swap_request.id).exists())

    def test_private_requests_visibility_between_students(self):
        book = Book.objects.create(
            owner=self.alice,
            title="Thinking, Fast and Slow",
            author="Daniel Kahneman",
            condition=Book.Condition.GOOD,
        )
        SwapRequest.objects.create(book=book, requester=self.bob)

        # Charlie is neither the owner nor the requester, so he sees 0 requests
        charlie_res = self.client.get(
            self.requests_url,
            **self._auth_headers(self.charlie),
        )
        self.assertEqual(charlie_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(charlie_res.json()), 0)

        # Alice (owner) sees it
        alice_res = self.client.get(
            self.requests_url,
            **self._auth_headers(self.alice),
        )
        self.assertEqual(len(alice_res.json()), 1)

        # Bob (requester) sees it
        bob_res = self.client.get(
            self.requests_url,
            **self._auth_headers(self.bob),
        )
        self.assertEqual(len(bob_res.json()), 1)
