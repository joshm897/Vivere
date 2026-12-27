import unittest
from unittest.mock import patch

from server import Walk, walk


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


if __name__ == "__main__":
    unittest.main()
