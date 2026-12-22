export interface CreateChristmasTreeServiceRequest {
    userId: string;
}

export interface UpdateChristmasTreeServiceRequest {
    enabled?: boolean;
    accepting?: boolean;
}

export interface SaveOrnamentServiceRequest {
    publicKey: string;
    deviceId: string;
    x: number;
    y: number;
    scale: number;
    presetKey?: string;
    image?: Buffer;
}
