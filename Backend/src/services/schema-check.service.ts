import { supabaseAdmin } from "@/config/supabase";

/**
 * Columns the code relies on, keyed by table, with the migration that adds them.
 * Add an entry whenever a new migration introduces a column the API reads or writes.
 */
const EXPECTED_COLUMNS: Record<string, string[]> = {
  email_otps: ["attempts", "code_salt"], // 140, 141
  institution_invitations: ["token_hash", "expires_at"], // 144
  profile_export_tokens: ["include_cv"], // 145
  endorsements: ["email_sent_at"], // 145
};

const UNDEFINED_COLUMN = "42703";

type ProbeResult = { error: { code?: string; message: string } | null };

export interface SchemaProbeClient {
  from(table: string): {
    select(columns: string): { limit(count: number): PromiseLike<ProbeResult> };
  };
}

export interface SchemaCheckResult {
  /** "table.column" entries that the database does not have. */
  missing: string[];
  /** Tables that could not be probed (network, permissions…): status unknown. */
  unchecked: string[];
}

async function probe(client: SchemaProbeClient, table: string, columns: string[]) {
  const { error } = await client.from(table).select(columns.join(",")).limit(0);
  return error;
}

export async function findMissingColumns(
  client: SchemaProbeClient,
  expected: Record<string, string[]> = EXPECTED_COLUMNS,
): Promise<SchemaCheckResult> {
  const result: SchemaCheckResult = { missing: [], unchecked: [] };

  for (const [table, columns] of Object.entries(expected)) {
    const error = await probe(client, table, columns);
    if (!error) continue;
    if (error.code !== UNDEFINED_COLUMN) {
      result.unchecked.push(table);
      continue;
    }
    for (const column of columns) {
      const columnError = await probe(client, table, [column]);
      if (columnError?.code === UNDEFINED_COLUMN) result.missing.push(`${table}.${column}`);
    }
  }

  return result;
}

/** Logs (never throws) so a lagging schema is visible at boot without blocking the API. */
export async function checkDatabaseSchema(): Promise<void> {
  try {
    const { missing, unchecked } = await findMissingColumns(supabaseAdmin as unknown as SchemaProbeClient);
    if (missing.length > 0) {
      process.stderr.write(
        `[schema-check] Colonnes manquantes en base : ${missing.join(", ")}. ` +
          `Des migrations ne sont pas appliquées (voir Backend/supabase/migrations/).\n`,
      );
    }
    if (unchecked.length > 0) {
      process.stderr.write(`[schema-check] Vérification impossible pour : ${unchecked.join(", ")}\n`);
    }
  } catch (err) {
    process.stderr.write(`[schema-check] ${err instanceof Error ? err.message : String(err)}\n`);
  }
}
