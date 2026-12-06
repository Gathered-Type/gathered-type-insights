import { collectors } from "@/collectors";
import { pool } from "@/db/client";

export const LIBRARY_SOURCE_ID_SETTING = "INSIGHTS_LIBRARY_SOURCE_ID";

/** Disabled collectors still own their IDs. Warn only when no collector recognizes a stored ID. */
export async function unrecognizedSourceIds(connection: Pick<ReturnType<typeof pool>, "query"> = pool()) {
  const { rows } = await connection.query<{ source: string }>(
    `select source from properties where source <> all($1)
     union select source from download_book_links where source <> all($1)
     union select source from collection_runs where source <> all($1)
     order by source`,
    [collectors.map(({ source }) => source)],
  );
  return rows.map(({ source }) => source);
}
