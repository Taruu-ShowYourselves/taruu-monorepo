/**
 * Code lifetime, in its own module so a channel can quote it in the message
 * body without importing the lifecycle (which imports the channels back).
 */

/** How long an issued code stays valid. */
export const CODE_TTL_SECONDS = 600; // 10 minutes

/** Code lifetime in seconds - what the send route reports as `expiresIn`. */
export function getCodeExpirySeconds(): number {
  return CODE_TTL_SECONDS;
}
