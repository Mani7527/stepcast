// The two strings that belong to a published guide: its id, which is in the link, and its key, which lets someone change
// or delete it.

/** 32 letters and digits, without the ones that look alike. */
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

export const ID = /^[a-z0-9]{6,32}$/;
export const KEY = /^[a-z0-9]{24}$/;

/** Bytes as letters and digits. A byte has 8 times 32 values, so each of them is as likely as the others. */
export const spell = (bytes: Uint8Array) => Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");

const random = (length: number) => spell(crypto.getRandomValues(new Uint8Array(length)));

/** The key of a new guide. 24 characters of 5 bits each: nobody guesses that. */
export const newKey = () => random(24);

/** A name for something inside this browser, such as a step. */
export const uid = () => random(8);
