export interface UpdateWidget {
    enabled?: boolean;
    overlay_key?: string;
}

export interface ListWidgetFilters {
    enabled?: boolean,
    excludeIds?: string[]
}

/** The viewer behind a widget activation (greeted chatter, raider). */
export interface ActivationActor {
    twitchId: string;
    name: string;
}
