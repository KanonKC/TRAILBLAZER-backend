import { BadRequestError } from "@/errors";

export interface ConfigFieldError {
    key: string;
    message: string;
}

export class InvalidConfigError extends BadRequestError {
    constructor(public readonly fieldErrors: ConfigFieldError[]) {
        super("Some values are not valid");
    }

    toJSON() {
        return { ...super.toJSON(), field_errors: this.fieldErrors };
    }
}
