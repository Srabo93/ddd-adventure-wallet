import { pg } from "./db";
import {
  MoneyDeposited,
  MoneyWithdrawn,
  WalletEventType,
  WalletInitialized,
  type WalletEvents,
} from "../events/WalletEvents";

function serializeEvent(event: WalletEvents) {
  const base = {
    type: event.type,
    aggregateId: event.aggregateId,
    version: event.version,
    timestamp: event.timestamp,
  };

  switch (event.type) {
    case WalletEventType.WalletInitialized:
      return { ...base, balance: event.balance };
    case WalletEventType.MoneyDeposited:
      return { ...base, amount: event.amount };
    case WalletEventType.MoneyWithdrawn:
      return { ...base, withdraw: event.withdraw };
  }
}

export async function append(
  events: WalletEvents[],
  originalVersion: number,
  aggregateId: string
) {
  if (events.length === 0) return;

  const latestVersion = await getLatestVersion(aggregateId);

  if (latestVersion > originalVersion) {
    throw new Error(
      `Optimistic lock failure: expected version ${originalVersion}, but found ${latestVersion}`,
    );
  }

  const firstEvent = events[0];
  if (!firstEvent) return;

  const expectedVersion = latestVersion + 1;
  if (firstEvent.version !== expectedVersion) {
    throw new Error(
      `Version mismatch: first new event should have version ${expectedVersion}, but got ${firstEvent.version}`,
    );
  }

  await pg.begin(async (sql) => {
    for (const event of events) {
      await sql`insert into wallet_events (aggregate_id,version,event_type,payload,created_at)
        values(
          ${aggregateId},
          ${event.version},
          ${event.type},
          ${serializeEvent(event)},
          ${event.timestamp}
        )
      `;
    }
  });
}

function deserializeEvent(row: {
  event_type: string;
  payload: {
    timestamp: string;
    aggregateId: string;
    version: number;
    balance?: number;
    amount?: number;
    withdraw?: number;
  };
}) {
  const { event_type, payload } = row;
  const timestamp = new Date(payload.timestamp);

  switch (event_type) {
    case WalletEventType.WalletInitialized:
      return new WalletInitialized(
        event_type,
        payload.aggregateId,
        payload.version,
        payload.balance!,
        timestamp,
      );

    case WalletEventType.MoneyDeposited:
      return new MoneyDeposited(
        event_type,
        payload.aggregateId,
        payload.version,
        payload.amount!,
        timestamp,
      );

    case WalletEventType.MoneyWithdrawn:
      return new MoneyWithdrawn(
        event_type,
        payload.aggregateId,
        payload.version,
        payload.withdraw!,
        timestamp,
      );

    default:
      throw new Error(`Unknown event type ${event_type}`);
  }
}

export async function getAllEvents(aggregateId: string) {
  const rows = await pg`
  select event_type, payload from wallet_events 
  where aggregate_id = ${aggregateId}
  order by version asc
`;
  return rows.map(deserializeEvent);
}

export async function getLatestVersion(aggregateId: string): Promise<number> {
  const result = await pg`
    select max(version) as version from wallet_events 
    where aggregate_id = ${aggregateId}
  `;
  return result[0]?.version ?? 0;
}
