CREATE TABLE IF NOT EXISTS genesi_state (
    name VARCHAR(64) PRIMARY KEY,
    payload LONGTEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS genesi_sessions (
    digest CHAR(64) PRIMARY KEY,
    expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS genesi_limits (
    digest CHAR(64) PRIMARY KEY,
    attempts INT NOT NULL,
    expires BIGINT NOT NULL
);
