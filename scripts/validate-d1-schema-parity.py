#!/usr/bin/env python3
"""Check PostgreSQL -> Drizzle D1 -> SQLite migration column parity."""
from pathlib import Path
import re
import sqlite3

PG_SCHEMA = Path("src/db/schema.ts").read_text(encoding="utf-8")
D1_SCHEMA = Path("src/db/d1-schema.ts").read_text(encoding="utf-8")
MIGRATIONS = Path("src/db/d1-migrations")


def table_columns(source: str, builder: str):
    result = {}
    pattern = re.compile(
        rf"export const \w+ = {builder}Table\("([^"]+)", \{{"
    )
    for match in pattern.finditer(source):
        table = match.group(1)
        start = match.end()
        # Column declarations end before the optional index callback or table close.
        endings = [
            pos for token in ("\n}, (table) => ({", "\n});")
            if (pos := source.find(token, start)) >= 0
        ]
        end = min(endings) if endings else len(source)
        block = source[start:end]
        columns = []
        for line in block.splitlines():
            field = re.match(r"\s*([A-Za-z_]\w*):\s*(.*)", line)
            if not field:
                continue
            prop, expression = field.groups()
            column = re.search(r'\("([^"]+)"', expression)
            if column:
                name = column.group(1)
            else:
                # Helper columns such as updatedAt: updatedAt() use the standard
                # snake_case form of their TypeScript property name.
                name = re.sub(r"(?<!^)([A-Z])", r"_\1", prop).lower()
            columns.append(name)
        result[table] = columns
    return result


pg = table_columns(PG_SCHEMA, "pg")
d1 = table_columns(D1_SCHEMA, "sqlite")
if set(pg) != set(d1):
    raise SystemExit(
        f"Table mismatch: PostgreSQL-only={sorted(set(pg)-set(d1))}, "
        f"D1-only={sorted(set(d1)-set(pg))}"
    )

connection = sqlite3.connect(":memory:")
try:
    for migration in sorted(MIGRATIONS.glob("*.sql")):
        connection.executescript(migration.read_text(encoding="utf-8"))

    failures = []
    for table in sorted(pg):
        pg_columns = set(pg[table])
        d1_columns = set(d1[table])
        sqlite_columns = {
            row[1] for row in connection.execute(f'PRAGMA table_info("{table}")')
        }
        if pg_columns != d1_columns:
            failures.append(
                f"{table}: PostgreSQL vs D1 schema; "
                f"missing={sorted(pg_columns-d1_columns)}, extra={sorted(d1_columns-pg_columns)}"
            )
        if d1_columns != sqlite_columns:
            failures.append(
                f"{table}: Drizzle D1 vs SQL migration; "
                f"missing={sorted(d1_columns-sqlite_columns)}, extra={sorted(sqlite_columns-d1_columns)}"
            )

    if failures:
        raise SystemExit("\n".join(failures))

    triggers = {
        row[0] for row in connection.execute(
            "SELECT name FROM sqlite_master WHERE type='trigger'"
        )
    }
    if "live_events_apply_like_to_avatar_preset" not in triggers:
        raise SystemExit("Missing D1 live-like aggregation trigger")

    print(
        f"Schema parity valid: {len(pg)} tables, "
        f"{sum(len(cols) for cols in pg.values())} columns, "
        f"{len(triggers)} trigger(s)."
    )
finally:
    connection.close()
