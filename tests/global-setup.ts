import { TEST_DATABASE_URL, prepareDatabase } from "../scripts/db-utils";

export default async function setup(): Promise<void> {
  await prepareDatabase(TEST_DATABASE_URL);
}
