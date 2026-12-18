/** A translation of an English section: exactly its keys, each a string. */
export type Dict<T> = { readonly [K in keyof T]: string };
