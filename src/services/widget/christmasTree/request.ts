export interface CreateChristmasTreeServiceRequest {
    userId: string;
}

export interface UpdateChristmasTreeServiceRequest {
    enabled?: boolean;
    accepting?: boolean;
}

export interface SaveOrnamentServiceRequest {
    /** The last part of the viewer link: a Twitch username, or the Twitch id or random key of an older link. */
    publicKey: string;
    deviceId: string;
    x: number;
    y: number;
    scale: number;
    presetKey?: string;
    image?: Buffer;
}
