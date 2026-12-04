import * as auth from "./auth.js";
import * as content from "./content.js";
import * as media from "./media.js";
import * as operations from "./operations.js";

export * from "./auth.js";
export * from "./content.js";
export * from "./media.js";
export * from "./operations.js";

export const schema = {
  ...auth,
  ...content,
  ...media,
  ...operations,
};

export type DatabaseSchema = typeof schema;
