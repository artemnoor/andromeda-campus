# Workspace-local PostgreSQL on Windows. The cluster listens on loopback only.
param([string]$PostgresBin = 'C:/Program Files/PostgreSQL/17/bin')
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    New-Item -ItemType Directory -Force .runtime | Out-Null
    if (-not (Test-Path .runtime/pg/PG_VERSION)) {
        & "$PostgresBin/initdb.exe" -D .runtime/pg -U campus -A trust --encoding=UTF8 --locale=C
        if ($LASTEXITCODE -ne 0) { throw "initdb failed with exit code $LASTEXITCODE" }
    }
    & "$PostgresBin/pg_ctl.exe" -D .runtime/pg status
    if ($LASTEXITCODE -ne 0) {
        & "$PostgresBin/pg_ctl.exe" -D .runtime/pg -l .runtime/postgres.log -o '-h 127.0.0.1 -p 55439' start
        if ($LASTEXITCODE -ne 0) { throw "pg_ctl failed with exit code $LASTEXITCODE" }
    }
    & "$PostgresBin/psql.exe" -h 127.0.0.1 -p 55439 -U campus -d campus -c 'select 1' *> $null
    if ($LASTEXITCODE -ne 0) {
        & "$PostgresBin/createdb.exe" -h 127.0.0.1 -p 55439 -U campus campus
        if ($LASTEXITCODE -ne 0) { throw "createdb failed with exit code $LASTEXITCODE" }
    }
    $env:CAMPUS_DATABASE_URL = 'postgresql+psycopg://campus@127.0.0.1:55439/campus'
    uv sync --locked
    if ($LASTEXITCODE -ne 0) { throw "uv sync failed with exit code $LASTEXITCODE" }
    uv run alembic upgrade head
    if ($LASTEXITCODE -ne 0) { throw "Migration failed with exit code $LASTEXITCODE" }
    uv run python -m campus.seed
    if ($LASTEXITCODE -ne 0) { throw "Seed failed with exit code $LASTEXITCODE" }
    uv run uvicorn campus.api:app --host 127.0.0.1 --port 8001
} finally {
    Pop-Location
}

