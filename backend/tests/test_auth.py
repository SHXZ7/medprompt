"""Test that backend tools fail closed and only trust Supabase-verified users."""

import unittest
from unittest.mock import Mock, patch

import requests
from fastapi import Depends, FastAPI
import httpx

from services import auth_service


class AuthenticationTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        app = FastAPI()

        @app.post("/protected")
        def protected(user: dict = Depends(auth_service.require_user)):
            return user

        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://testserver")
        self.config = patch.multiple(auth_service, SUPABASE_URL="https://test.supabase.co", SUPABASE_KEY="public-test-key")
        self.config.start()

    async def asyncTearDown(self):
        await self.client.aclose()
        self.config.stop()

    async def test_anonymous_requests_are_rejected(self):
        self.assertEqual((await self.client.post("/protected")).status_code, 401)

    async def test_cookies_alone_do_not_authorize_backend_requests(self):
        self.client.cookies.set("medprompt_session", "untrusted")
        self.assertEqual((await self.client.post("/protected")).status_code, 401)

    async def test_malformed_authorization_is_rejected(self):
        for value in ["Basic credentials", "Bearer", "Bearer " + "x" * 8193]:
            with self.subTest(value=value[:20]):
                self.assertEqual((await self.client.post("/protected", headers={"Authorization": value})).status_code, 401)

    @patch("services.auth_service.requests.get")
    async def test_validated_user_is_returned_without_tokens(self, get):
        get.return_value = Mock(status_code=200)
        get.return_value.json.return_value = {"id": "alice-id", "email": "alice@example.com", "user_metadata": {"name": "Alice"}}
        response = await self.client.post("/protected", headers={"Authorization": "Bearer test-token"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"id": "alice-id", "email": "alice@example.com", "name": "Alice"})
        get.assert_called_once_with("https://test.supabase.co/auth/v1/user", headers={"apikey": "public-test-key", "Authorization": "Bearer test-token"}, timeout=10)

    @patch("services.auth_service.requests.get")
    async def test_expired_or_revoked_credentials_are_rejected(self, get):
        get.return_value = Mock(status_code=401)
        self.assertEqual((await self.client.post("/protected", headers={"Authorization": "Bearer expired"})).status_code, 401)

    @patch("services.auth_service.requests.get")
    async def test_provider_outage_fails_closed_without_logging_user_out(self, get):
        get.side_effect = requests.Timeout()
        self.assertEqual((await self.client.post("/protected", headers={"Authorization": "Bearer valid"})).status_code, 503)

    @patch("services.auth_service.requests.get")
    async def test_anonymous_supabase_users_are_not_accepted(self, get):
        get.return_value = Mock(status_code=200)
        get.return_value.json.return_value = {"id": "anonymous-id", "is_anonymous": True}
        self.assertEqual((await self.client.post("/protected", headers={"Authorization": "Bearer token"})).status_code, 401)

    async def test_missing_configuration_fails_closed(self):
        with patch.object(auth_service, "SUPABASE_URL", ""):
            self.assertEqual((await self.client.post("/protected", headers={"Authorization": "Bearer token"})).status_code, 503)


if __name__ == "__main__":
    unittest.main()
