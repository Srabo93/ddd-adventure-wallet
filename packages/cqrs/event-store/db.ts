import { SQL } from "bun";

export const pg = new SQL("postgres://myuser:mypassword@localhost:5432/cqrs");

await pg`create table if not exists wallet_events(
    id             bigserial primary key,
    occured_at     timestamptz not null,
    version        integer not null,
    aggregate_id   varchar(255) not null,
    event_type     varchar(100) not null,
    payload        jsonb not null
)`;

await pg`create unique index if not exists idx_wallet_events_aggregate 
    on wallet_events(aggregate_id, version)`;

await pg`create table if not exists wallet_balance_projection (
    wallet_id varchar(255) primary key,
    balance integer not null default 0,
    version integer not null
)`;

await pg`create table if not exists wallet_history_projection (
    id bigserial primary key,
    wallet_id varchar(255) not null,
    event_type varchar(100) not null,
    amount integer,
    occured_at timestamptz not null
)`;

await pg`create index if not exists idx_wallet_history_wallet 
    on wallet_history_projection(wallet_id, occured_at)`;

console.log("Database initialized");
