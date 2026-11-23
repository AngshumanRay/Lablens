import { en } from "./en";
import { hi } from "./hi";
import { bn } from "./bn";
import type { Lang } from "./langs";

export type Key = keyof typeof en;
/** Every language must define every key — TypeScript fails the build if one is missing. */
export type Dict = Record<Key, string>;

export const dictionaries: Record<Lang, Dict> = { en, hi, bn };
