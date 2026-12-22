import { CountdownStyle } from "./style";

export interface UpdateNewYearCountdownServiceRequest {
    style?: CountdownStyle;
    finished_message?: string | null;
}
