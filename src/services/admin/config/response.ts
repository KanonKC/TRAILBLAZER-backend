import { ConfigFieldType } from "@/config/definitions";

export interface AdminConfigField {
    key: string;
    type: ConfigFieldType;
    label: string;
    description: string | null;
    unit: string | null;
    min: number | null;
    max: number | null;
    /** Where the default comes from. */
    default_source: "env" | "code";
    /** Always null for a secret; see has_default. */
    default_value: string | null;
    has_default: boolean;
    /** Always null for a secret; see is_overridden. */
    override_value: string | null;
    is_overridden: boolean;
    /** The stored value cannot be used (for example CONFIG_ENCRYPTION_KEY changed), so the default applies. */
    is_unreadable: boolean;
    needs_cron_restart: boolean;
    /** Saved, but the running schedule still uses the previous value. */
    is_waiting_for_restart: boolean;
    /** When the saved cron expression matches next, or null for other types. */
    next_run_at: string | null;
    updated_at: string | null;
    updated_by: string | null;
}

export interface AdminConfigSection {
    id: string;
    title: string;
    description: string | null;
    fields: AdminConfigField[];
}

export interface AdminConfigResponse {
    /** False while the server has no usable CONFIG_ENCRYPTION_KEY: secrets then cannot be saved. */
    can_store_secrets: boolean;
    sections: AdminConfigSection[];
}

export interface RevealedSecret {
    default_value: string;
    override_value: string | null;
}
