-- One row per issue that GitHub told us about.
CREATE TABLE issues (
    id          BIGSERIAL PRIMARY KEY,

    -- GitHub's X-GitHub-Delivery id. UNIQUE makes a repeated delivery
    -- of the same event impossible to store twice (idempotency).
    delivery_id TEXT        NOT NULL UNIQUE,

    repository  TEXT        NOT NULL,
    number      INTEGER     NOT NULL,
    title       TEXT        NOT NULL,
    body        TEXT        NOT NULL,
    html_url    TEXT        NOT NULL,

    -- Where the issue is in our pipeline. Later phases move it forward:
    -- received -> classified -> approved
    status      TEXT        NOT NULL DEFAULT 'received',

    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- An issue number is unique inside one repository.
    UNIQUE (repository, number)
);
