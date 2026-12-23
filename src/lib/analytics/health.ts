import { getAnalyticsDatabase } from "./engine";

export async function checkAnalyticsEngine() {
  const startedAt = performance.now();

  const database = await getAnalyticsDatabase();
  const connection = await database.connect();

  try {
    const result = await connection.query(`
      SELECT
        40 + 2 AS answer,
        version() AS version
    `);

    const answer = Number(result.getChild("answer")?.get(0));
    const version = String(result.getChild("version")?.get(0));

    if (answer !== 42) {
      throw new Error("Analytics engine verification failed.");
    }

    return {
      answer,
      version,
      duration: Math.round(performance.now() - startedAt),
    };
  } finally {
    await connection.close();
  }
}
