import { NewYearCountdown, Widget, WidgetType } from "generated/prisma/client";

export interface NewYearCountdownWidget extends NewYearCountdown {
    widget: Widget & { widget_type: WidgetType | null };
}
