/**
 * QR + table-session service — the "scan a code at the table" flow.
 * Idempotent: scanning an already-open session returns it, never duplicates.
 *
 * The URL encodes table label + seats directly so the landing page works
 * offline (no API call needed to resolve token → table).
 */
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { diningTables, qrCodes, tableSessions } from "../db/schema.js";
import { apiError, err, ok, type Result } from "../lib/result.js";

function newToken(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 24);
}

export interface QrCode {
  id: string;
  storeId: string;
  tableId: string | null;
  token: string;
  url: string;
  label: string | null;
  version: number;
  isActive: boolean;
  createdAt: number;
}

/** Provision (or replace) the active QR code for a table. */
export async function provisionQr(
  storeId: string,
  tableId: string,
  baseUrl: string,
): Promise<Result<QrCode>> {
  const db = getDb();
  const table = await db.query.diningTables.findFirst({
    where: and(eq(diningTables.id, tableId), eq(diningTables.storeId, storeId)),
  });
  if (!table) return err(apiError(404, "TABLE_NOT_FOUND", "Unknown table"));

  // Deactivate prior active code for this table.
  await db
    .update(qrCodes)
    .set({ isActive: false, rotatedAt: Date.now() })
    .where(and(eq(qrCodes.tableId, tableId), eq(qrCodes.isActive, true)));

  const token = newToken();
  const url = `${baseUrl}/t/${token}?t=${encodeURIComponent(table.label)}&s=${table.seats}`;

  const [row] = await db
    .insert(qrCodes)
    .values({
      id: crypto.randomUUID(),
      storeId,
      tableId,
      token,
      url,
      label: table.label,
      version: 1,
      isActive: true,
      scansCount: 0,
      createdAt: Date.now(),
    })
    .returning();

  if (!row) return err(apiError(500, "QR_INSERT_FAILED", "Failed to create QR code"));
  await db.update(diningTables).set({ activeQrCodeId: row.id, updatedAt: Date.now() }).where(eq(diningTables.id, tableId));

  return ok(row);
}

/** Rotate (re-mint) the active QR code for a table. */
export async function rotateQr(
  storeId: string,
  tableId: string,
  baseUrl: string,
): Promise<Result<QrCode>> {
  const db = getDb();
  const current = await db.query.qrCodes.findFirst({
    where: and(eq(qrCodes.tableId, tableId), eq(qrCodes.isActive, true)),
  });
  const nextVersion = (current?.version ?? 0) + 1;
  await db
    .update(qrCodes)
    .set({ isActive: false, rotatedAt: Date.now() })
    .where(and(eq(qrCodes.tableId, tableId), eq(qrCodes.isActive, true)));

  const table = await db.query.diningTables.findFirst({ where: eq(diningTables.id, tableId) });
  const token = newToken();
  const url = `${baseUrl}/t/${token}?t=${encodeURIComponent(table?.label ?? "")}&s=${table?.seats ?? 0}`;

  const [row] = await db
    .insert(qrCodes)
    .values({
      id: crypto.randomUUID(),
      storeId,
      tableId,
      token,
      url,
      label: table?.label ?? null,
      version: nextVersion,
      isActive: true,
      scansCount: 0,
      createdAt: Date.now(),
    })
    .returning();

  if (!row) return err(apiError(500, "QR_ROTATE_FAILED", "Failed to rotate QR code"));
  return ok(row);
}

export interface ScanResult {
  table: { id: string; label: string; seats: number; status: string };
  sessionId: string;
  isNew: boolean;
}

/** Resolve a scan → open (or reuse) a table session. */
export async function openSessionFromScan(token: string): Promise<Result<ScanResult>> {
  const db = getDb();
  const code = await db.query.qrCodes.findFirst({ where: eq(qrCodes.token, token) });
  if (!code || !code.isActive) return err(apiError(422, "INVALID_QR", "Invalid or inactive QR code"));
  if (!code.tableId) return err(apiError(422, "QR_NOT_BOUND", "QR code is not bound to a table"));

  // Increment scan count.
  await db.update(qrCodes).set({ scansCount: code.scansCount + 1 }).where(eq(qrCodes.id, code.id));

  // Reuse an open session if one exists.
  const existing = await db.query.tableSessions.findFirst({
    where: and(eq(tableSessions.tableId, code.tableId), eq(tableSessions.status, "open")),
  });
  if (existing) {
    const table = await db.query.diningTables.findFirst({ where: eq(diningTables.id, code.tableId) });
    return ok({
      table: { id: code.tableId, label: table?.label ?? "", seats: table?.seats ?? 0, status: table?.status ?? "free" },
      sessionId: existing.id,
      isNew: false,
    });
  }

  const [session] = await db
    .insert(tableSessions)
    .values({
      id: crypto.randomUUID(),
      storeId: code.storeId,
      tableId: code.tableId,
      qrCodeId: code.id,
      status: "open",
      openedAt: Date.now(),
    })
    .returning();

  if (!session) return err(apiError(500, "SESSION_OPEN_FAILED", "Failed to open table session"));
  await db.update(diningTables).set({ status: "occupied", updatedAt: Date.now() }).where(eq(diningTables.id, code.tableId));

  const table = await db.query.diningTables.findFirst({ where: eq(diningTables.id, code.tableId) });
  return ok({
    table: { id: code.tableId, label: table?.label ?? "", seats: table?.seats ?? 0, status: "occupied" },
    sessionId: session.id,
    isNew: true,
  });
}
