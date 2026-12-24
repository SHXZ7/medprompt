import faiss
import numpy as np
from sentence_transformers import SentenceTransformer
import re
from threading import RLock
from typing import Callable

# 1. Load model
model = SentenceTransformer("all-MiniLM-L6-v2")

# In-memory indexes are scoped to authenticated users, never shared across accounts.
# They intentionally reset when the backend restarts.
_stores = {}
_store_lock = RLock()

# 3. Add text chunks
def add_texts_to_index(chunks: list[str], *, user_id: str):
    cleaned_chunks = [chunk.strip() for chunk in chunks if chunk and chunk.strip() and len(chunk.strip()) >= 20]
    if not cleaned_chunks:
        return

    with _store_lock:
        embeddings = model.encode(cleaned_chunks)
        if user_id not in _stores:
            _stores[user_id] = (faiss.IndexFlatL2(384), [])
        index, texts = _stores[user_id]
        index.add(np.array(embeddings, dtype="float32"))
        texts.extend(cleaned_chunks)

# 4. RAG-style search
def search_similar_chunks(query: str, top_k=5, threshold=0.45, *, user_id: str):
    with _store_lock:
        store = _stores.get(user_id)
        if store is None or store[0].ntotal == 0:
            return []
        index, stored_texts = store
        top_k = max(1, min(top_k, index.ntotal))
        q_embed = np.array(model.encode([query]), dtype="float32")
        distances, indices = index.search(q_embed, top_k)
        texts = list(stored_texts)

    results = []
    for dist, idx in zip(distances[0], indices[0]):
        if idx < 0 or idx >= len(texts):
            continue

        # Convert L2 distance → similarity (approx)
        similarity = 1 / (1 + dist)

        if similarity >= threshold:
            results.append(texts[idx])

    # If thresholding is too strict, fall back to nearest chunks instead of empty output.
    if not results:
        for idx in indices[0]:
            if idx < 0 or idx >= len(texts):
                continue
            candidate = texts[idx]
            if candidate not in results:
                results.append(candidate)

    return results


def verify_context(query: str, chunks: list[str], llm_call: Callable[[str], str]) -> list[str]:
    verified = []

    for chunk in chunks:
        prompt = f"""
Question: {query}
Context: {chunk}

Answer ONLY Yes or No:
Is this context useful to answer the question?
"""

        response = llm_call(prompt)

        if "yes" in response.lower():
            verified.append(chunk)

    return verified


def search_verified_chunks(
    query: str,
    llm_call: Callable[[str], str],
    top_k: int = 5,
    threshold: float = 0.45,
    *,
    user_id: str,
) -> list[str]:
    chunks = search_similar_chunks(query, top_k=top_k, threshold=threshold, user_id=user_id)
    return verify_context(query, chunks, llm_call)


def generate_answer(query: str, context: str, llm_call: Callable[[str], str]) -> str:
    prompt = f"""
Answer the question using ONLY the context below.

Context:
{context}

Question:
{query}
"""

    return llm_call(prompt)


def verify_answer(query: str, answer: str, context: str, llm_call: Callable[[str], str]) -> str:
    prompt = f"""
Question: {query}
Answer: {answer}
Context: {context}

Is the answer fully supported by the context?
Reply Yes or No and explain briefly.
"""

    return llm_call(prompt)


def compute_confidence(num_verified: int, total: int) -> float:
    if total == 0:
        return 0.0
    return num_verified / total


def answer_with_verification(
    query: str,
    llm_call: Callable[[str], str],
    top_k: int = 5,
    threshold: float = 0.45,
    *,
    user_id: str,
) -> dict[str, object]:
    chunks = search_similar_chunks(query, top_k=top_k, threshold=threshold, user_id=user_id)
    verified_chunks = verify_context(query, chunks, llm_call)
    confidence = compute_confidence(len(verified_chunks), len(chunks))

    if not verified_chunks:
        if chunks:
            fallback_context = "\n".join(chunks)
            fallback_answer = generate_answer(query, fallback_context, llm_call)
            return {
                "response": fallback_answer,
                "context": fallback_context,
                "verification": "No chunks passed LLM verification. Returned best-effort answer from nearest context.",
                "confidence": confidence,
            }

        return {
            "response": "I don't have enough relevant information.",
            "context": "",
            "verification": "No relevant chunks after context verification.",
            "confidence": confidence,
        }

    context = "\n".join(verified_chunks)
    answer = generate_answer(query, context, llm_call)
    verification = verify_answer(query, answer, context, llm_call)

    # Accept only a reply that opens with "Yes" (Markdown such as **Yes** is allowed).
    # The explanation after it can contain words like "normal" or "not".
    if not re.match(r"\W*yes\b", verification, re.IGNORECASE):
        return {
            "response": "The answer could not be verified from the available documents.",
            "context": context,
            "verification": verification,
            "confidence": confidence,
        }

    return {
        "response": answer,
        "context": context,
        "verification": verification,
        "confidence": confidence,
    }
