import config from "@/config";
import { CONFIG_DEFINITIONS, ConfigDefinition } from "./definitions";

export type ConfigValue = string | number | boolean;

type ConfigNode = Record<string, unknown>;

function parentOf(root: object, path: string): { parent: ConfigNode; leaf: string } {
    const segments = path.split(".");
    const leaf = segments.pop()!;
    let parent = root as ConfigNode;
    for (const segment of segments) parent = parent[segment] as ConfigNode;
    return { parent, leaf };
}

// Taken before any override is applied, so it stays what the environment (or the code) says
const defaults = structuredClone(config);

/** The value used when no admin override exists. */
export function getDefaultValue(definition: ConfigDefinition): ConfigValue {
    const { parent, leaf } = parentOf(defaults, definition.path);
    return parent[leaf] as ConfigValue;
}

/** The value the app is using right now. */
export function getActiveValue(definition: ConfigDefinition): ConfigValue {
    const { parent, leaf } = parentOf(config, definition.path);
    return parent[leaf] as ConfigValue;
}

/** Replaces the whole set of overrides: a key that is missing from `overrides` goes back to its default. */
export function applyOverrides(overrides: ReadonlyMap<string, ConfigValue>): void {
    for (const definition of CONFIG_DEFINITIONS) {
        const { parent, leaf } = parentOf(config, definition.path);
        parent[leaf] = overrides.get(definition.key) ?? getDefaultValue(definition);
    }
}
