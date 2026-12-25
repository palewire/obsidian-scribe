/** A failure the agent can read and act on. Messages never contain note text. */
export class VaultError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "VaultError";
    }
}
