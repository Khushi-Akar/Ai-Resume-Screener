import chromadb
from chromadb.utils import embedding_functions
from typing import List
import uuid
import re

# =========================
# CONFIG
# =========================

EMBEDDING_MODEL = "all-MiniLM-L6-v2"

chroma_client = chromadb.PersistentClient(path="./chroma_db")

embedding_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
    model_name=EMBEDDING_MODEL
)

# =========================
# TEXT CHUNKING (IMPROVED)
# =========================

def chunk_text(text: str, chunk_size: int = 500, overlap: int = 50) -> List[str]:
    """
    Sentence-aware chunking with overlap.
    Prevents context loss and avoids bad splits.
    """

    # Normalize whitespace
    text = " ".join(text.split())

    # Split into sentences
    sentences = re.split(r'(?<=[.!?]) +', text)

    chunks = []
    current_chunk = ""

    for sentence in sentences:
        # If adding sentence keeps chunk within limit
        if len(current_chunk) + len(sentence) <= chunk_size:
            current_chunk += " " + sentence
        else:
            if current_chunk.strip():
                chunks.append(current_chunk.strip())

            # overlap handling (keep last part of previous chunk)
            current_chunk = current_chunk[-overlap:] + " " + sentence if (overlap and current_chunk) else sentence

    if current_chunk.strip():
        chunks.append(current_chunk.strip())

    return chunks

# =========================
# STORE IN VECTOR DB
# =========================

def store_resume_in_vector_db(session_id: int, resume_text: str, jd_text: str) -> int:
    """
    Store resume + JD chunks in ChromaDB.
    Each session gets its own isolated collection.
    """

    collection_name = f"session_{session_id}"

    # Delete old session data if exists
    try:
        chroma_client.delete_collection(collection_name)
    except Exception:
        pass

    collection = chroma_client.create_collection(
        name=collection_name,
        embedding_function=embedding_fn
    )

    resume_chunks = chunk_text(resume_text)
    jd_chunks = chunk_text(jd_text)

    all_chunks = resume_chunks + jd_chunks

    all_ids = [str(uuid.uuid4()) for _ in all_chunks]

    all_metadata = (
        [{"source": "resume"} for _ in resume_chunks] +
        [{"source": "jd"} for _ in jd_chunks]
    )

    collection.add(
        documents=all_chunks,
        ids=all_ids,
        metadatas=all_metadata
    )

    return len(all_chunks)

# =========================
# RETRIEVAL (RAG SEARCH)
# =========================

def retrieve_relevant_context(session_id: int, query: str, n_results: int = 5) -> str:
    """
    Retrieve most relevant chunks for a query.
    """

    collection_name = f"session_{session_id}"

    try:
        collection = chroma_client.get_collection(
            name=collection_name,
            embedding_function=embedding_fn
        )
    except Exception as e:
        print("Collection not found or error:", e)
        return ""

    # Improve query quality
    query_text = f"{query} skills experience technologies requirements"

    results = collection.query(
        query_texts=[query_text],
        n_results=n_results
    )

    if results and results.get("documents"):
        chunks = results["documents"][0]
        return "\n\n".join(chunks)

    return ""

# =========================
# DELETE SESSION DATA
# =========================

def delete_session_vectors(session_id: int):
    """
    Delete all vectors for a session.
    """

    try:
        chroma_client.delete_collection(f"session_{session_id}")
    except Exception as e:
        print("Delete collection error:", e)