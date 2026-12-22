export interface ConfigOverrideChange {
    key: string;
    /** Text to store, or null to remove the override and go back to the default. */
    storedValue: string | null;
}
