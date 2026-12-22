export interface ConfigChange {
    key: string;
    /** null removes the override, so the default applies again. */
    value: string | null;
}

export interface UpdateConfigsRequest {
    changes: ConfigChange[];
    restart_cron: boolean;
}
