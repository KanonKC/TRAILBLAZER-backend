export interface CreateChristmasTree {
    twitch_id: string;
    owner_id: string;
    overlay_key: string;
    public_key: string;
}

export interface UpdateChristmasTree {
    accepting?: boolean;
    public_key?: string;
    overlay_key?: string;
}

export interface UpsertChristmasOrnament {
    tree_id: string;
    device_id: string;
    preset_key: string | null;
    image_key: string | null;
    x: number;
    y: number;
    scale: number;
}
