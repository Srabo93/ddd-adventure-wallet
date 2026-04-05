import { SQL } from "bun";

export const pg = new SQL("postgres://myuser:mypassword@localhost:5432/cqrs");

await pg`create table if not exists wallet_events(
    id             bigserial primary key,
    aggregate_id   varchar(255) not null,
    version        integer not null,
    event_type     varchar(100) not null,
    payload        jsonb not null,
    created_at     timestamptz not null,
    constraint uq_wallet_events_aggregate_version 
        unique (aggregate_id, version)
)`;

await pg`create index if not exists idx_wallet_events_aggregate 
    on wallet_events(aggregate_id, version)`;

console.log("Database initialized");
