"""Exercise real FAISS indexes with deterministic, offline test embeddings."""

import importlib.util
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np


class FakeEmbeddings:
    def encode(self, values):
        return np.array([[1.0] + [0.0] * 383 for _ in values], dtype="float32")


class DocumentIsolationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        path = Path(__file__).resolve().parents[1] / "utils" / "rag.py"
        spec = importlib.util.spec_from_file_location("isolated_rag_under_test", path)
        cls.rag = importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules, {"sentence_transformers": SimpleNamespace(SentenceTransformer=lambda _: FakeEmbeddings())}):
            spec.loader.exec_module(cls.rag)

    def setUp(self):
        self.rag._stores.clear()

    def test_new_account_cannot_search_other_accounts_documents(self):
        self.rag.add_texts_to_index(["Alex has a glucose reading recorded in their private lab report."], user_id="alex")
        self.assertEqual(self.rag.search_similar_chunks("glucose", user_id="sam"), [])
        self.assertEqual(len(self.rag.search_similar_chunks("glucose", user_id="alex")), 1)

    def test_search_and_verification_stay_scoped_to_the_current_user(self):
        self.rag.add_texts_to_index(["Alex private report: glucose reading is 110 mg/dL."], user_id="alex")
        self.rag.add_texts_to_index(["Sam private report: BMI measurement is 24.2 kg/m2."], user_id="sam")
        context = self.rag.search_verified_chunks("report", lambda _: "Yes", user_id="sam")
        self.assertEqual(len(context), 1)
        self.assertIn("Sam private report", context[0])
        self.assertNotIn("Alex", " ".join(context))


if __name__ == "__main__":
    unittest.main()
