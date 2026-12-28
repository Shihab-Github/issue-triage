-- Makes room for the embedding vector of each issue, and an index to search them.

-- The pgvector image has the extension installed, but a database has to switch it on.
CREATE EXTENSION IF NOT EXISTS vector;

-- 1024 numbers per issue, from Titan Text Embeddings V2. NULL until the issue
-- has been embedded, so an issue is stored first and embedded afterwards.
ALTER TABLE issues ADD COLUMN embedding vector(1024);

-- HNSW is an index for nearest-neighbour search. vector_cosine_ops makes it
-- compare by cosine distance, which is the same measure as embedding.Cosine.
CREATE INDEX issues_embedding_idx ON issues USING hnsw (embedding vector_cosine_ops);
