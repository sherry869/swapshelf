import os
from django.core.exceptions import ImproperlyConfigured
from .base import *  # noqa: F401, F403

DEBUG = False

if SECRET_KEY.startswith("django-insecure-") or SECRET_KEY.startswith("YOUR_"):
    raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set to a secure value in production.")

if not os.environ.get("DATABASE_URL") or os.environ.get("DATABASE_URL", "").startswith("YOUR_"):
    raise ImproperlyConfigured("DATABASE_URL must be configured for production (Neon PostgreSQL).")

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = os.environ.get("SECURE_SSL_REDIRECT", "True").lower() in ("1", "true", "yes")
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
