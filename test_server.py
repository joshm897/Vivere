import http.client
import threading
import unittest
from unittest.mock import patch

import server
from server import RequestRateLimiter, Walk, walk


class WalkSuggestionTests(unittest.TestCase):
    @patch("server.ask_model")
    def test_walk_omits_existing_and_duplicate_goal_names(self, ask_model):
        ask_model.return_value = Walk(
            reply="Here are some steps.",
            subgoals=[
                "INTERNSHIP!",
                "Build resume",
                "Create a portfolio",
                " create a portfolio ",
                "Practice interviews",
            ],
        )

        result = walk({
            "goals": [{"name": "Internship"}, {"name": "Build_resume"}],
            "already_suggested": [],
        })

        self.assertEqual(result["subgoals"], ["Create a portfolio", "Practice interviews"])

    def test_request_rate_limiter_limits_each_client_and_expires_old_requests(self):
        limiter = RequestRateLimiter(limit=2, window_seconds=60)

        self.assertEqual(limiter.allow("client-a", now=100), (True, 0))
        self.assertEqual(limiter.allow("client-a", now=110), (True, 0))
        self.assertEqual(limiter.allow("client-a", now=120), (False, 40))
        self.assertEqual(limiter.allow("client-b", now=120), (True, 0))
        self.assertEqual(limiter.allow("client-a", now=161), (True, 0))

    def test_api_returns_429_after_per_client_limit(self):
        httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            with patch("server.RATE_LIMITER", RequestRateLimiter(limit=2)), \
                 patch("server.walk", return_value={"reply": "ok", "subgoals": []}):
                conn = http.client.HTTPConnection("127.0.0.1", httpd.server_port)
                headers = {
                    "Content-Type": "application/json",
                    "X-Forwarded-For": "203.0.113.10, 198.51.100.20",
                }
                for _ in range(2):
                    conn.request("POST", "/api/walk", body="{}", headers=headers)
                    self.assertEqual(conn.getresponse().status, 200)
                conn.request("POST", "/api/walk", body="{}", headers=headers)
                response = conn.getresponse()
                self.assertEqual(response.status, 429)
                self.assertTrue(response.getheader("Retry-After"))
                conn.close()
        finally:
            httpd.shutdown()
            httpd.server_close()
            thread.join()


if __name__ == "__main__":
    unittest.main()
