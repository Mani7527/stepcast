"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * Something that only the browser knows and that stays as it is, such as what it can do. `before` is what the server's
 * HTML shows, and so does the first render, because the two have to agree.
 */
export const useBrowserValue = <T,>(read: () => T, before: T) => useSyncExternalStore(never, read, () => before);
