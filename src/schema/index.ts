import type { ModuleSchemaMetadataDefinition } from "@ekklesia/module-database";
import { moduleDrizzleSchemaMetadata } from "@ekklesia/module-database/drizzle";
import { records } from "./tables.js";

// The schema entrypoint Core loads: plain ownership and foreign-key metadata, and nothing else.
// The Drizzle table objects stay in `./tables.ts`, where this module's own code imports them.
//
// The annotation is deliberate. Without it the declaration build has to name the inferred type
// through a package this module does not depend on directly, and fails (TS2883).
const metadata: ModuleSchemaMetadataDefinition = moduleDrizzleSchemaMetadata("example", {
  records,
});

export default metadata;
