export interface RecapPeriod {
    start: Date;
    end: Date;
}

export interface ActivationCountBySlug {
    slug: string | null;
    count: number;
}

export interface RankedActor {
    name: string;
    count: number;
}

export interface WidgetTypeAppearance {
    displayName: string;
    themeColor: string | null;
}

export interface ProfileStats {
    memberSince: Date;
    widgetCount: number;
    uploadedFileCount: number;
    uploadedSizeKb: number;
    audioDurationMs: number;
}
