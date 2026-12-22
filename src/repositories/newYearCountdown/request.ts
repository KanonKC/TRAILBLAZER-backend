import { CountdownStyle } from "@/services/widget/newYearCountdown/style";

export interface CreateNewYearCountdown {
    twitch_id: string;
    owner_id: string;
    overlay_key: string;
    style: CountdownStyle;
}

export interface UpdateNewYearCountdown {
    style?: CountdownStyle;
    finished_message?: string | null;
}
