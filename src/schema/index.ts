import { moduleDrizzleSchemaMetadata } from "@ekklesia/module-database/drizzle";
import { records } from "./tables.js";

// The schema entrypoint Core loads: plain ownership and foreign-key metadata, and nothing else.
// The Drizzle table objects stay in `./tables.ts`, where this module's own code imports them.
const metadata = moduleDrizzleSchemaMetadata("example", {
  records,
});

export default metadata;
