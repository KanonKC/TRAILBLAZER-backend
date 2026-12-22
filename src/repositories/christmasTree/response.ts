import { ChristmasOrnament, ChristmasTree, Widget } from "generated/prisma/client";

export interface ChristmasTreeWidget extends ChristmasTree {
    widget: Widget;
}

export type ChristmasOrnamentRecord = ChristmasOrnament;
