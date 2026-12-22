import config from "@/config";
import { ApiClient, HelixEventSubTransportOptions } from "@twurple/api";
import { AppTokenAuthProvider, AuthProvider, StaticAuthProvider } from "@twurple/auth";
import { UserIdResolvable } from "@twurple/common";

/** Follows the Twitch client ID and secret in `config`, which an admin can change while the app runs. */
class ConfigAppTokenAuthProvider implements AuthProvider {
    private provider?: AppTokenAuthProvider;
    private credentials = "";

    private current(): AppTokenAuthProvider {
        const { clientId, clientSecret } = config.twitch;
        const credentials = `${clientId}:${clientSecret}`;
        if (!this.provider || this.credentials !== credentials) {
            this.provider = new AppTokenAuthProvider(clientId, clientSecret, ["channel:read:subscriptions"]);
            this.credentials = credentials;
        }
        return this.provider;
    }

    get clientId() {
        return config.twitch.clientId;
    }

    getCurrentScopesForUser() {
        return this.current().getCurrentScopesForUser();
    }

    getAccessTokenForUser(user: UserIdResolvable, ...scopeSets: Array<string[] | undefined>) {
        return this.current().getAccessTokenForUser(user, ...scopeSets);
    }

    getAnyAccessToken() {
        return this.current().getAnyAccessToken();
    }

    getAppAccessToken(forceNew?: boolean) {
        return this.current().getAppAccessToken(forceNew);
    }
}

export const twitchAppAPI = new ApiClient({ authProvider: new ConfigAppTokenAuthProvider() });

export function createTwitchUserAPI(token: string): ApiClient {
    const provider = new StaticAuthProvider(config.twitch.clientId, token)
    return new ApiClient({ authProvider: provider })
}

export function createESTransport(route: string): HelixEventSubTransportOptions {
    return {
        method: "webhook",
        callback: `${config.origin}${route}`,
        // One stored secret instead of a throwaway random one, so signed routes can verify deliveries later
        secret: config.twitch.eventSubSecret
    }
}